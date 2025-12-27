import LZString from 'lz-string';
import { db } from '../db';
import { SyncPayload } from '../types';

// In a real app, this URL comes from the deployed Google Apps Script Web App
const SCRIPT_URL = localStorage.getItem('MST_SCRIPT_URL') || '';

export const setScriptUrl = (url: string) => {
  localStorage.setItem('MST_SCRIPT_URL', url);
};

export const getScriptUrl = () => {
  return localStorage.getItem('MST_SCRIPT_URL') || '';
};

export const syncData = async (): Promise<{ success: boolean; message: string }> => {
  const url = getScriptUrl();
  if (!url) {
    return { success: false, message: 'Není nastavena URL Google Apps Scriptu.' };
  }

  try {
    // 1. Gather all data from IndexedDB
    const projects = await db.projects.toArray();
    const tables = await db.projectTables.toArray();
    const team = await db.team.toArray();
    const attendance = await db.attendance.toArray();

    const payload: SyncPayload = {
      projects,
      tables,
      team,
      attendance
    };

    // 2. Compress data
    const jsonString = JSON.stringify(payload);
    const compressed = LZString.compressToEncodedURIComponent(jsonString);

    // 3. Send to Google Sheets
    const response = await fetch(url, {
      method: 'POST',
      body: JSON.stringify({ data: compressed }), 
    });

    const result = await response.json();

    if (result.status === 'success') {
      // Update sync timestamps locally
      const now = Date.now();
      if (projects.length > 0) {
        await db.projects.where('id').anyOf(projects.map(p => p.id)).modify({ lastSynced: now });
      }
      if (attendance.length > 0) {
        await db.attendance.where('id').anyOf(attendance.map(a => a.id)).modify({ synced: true });
      }
      return { success: true, message: 'Synchronizace proběhla úspěšně.' };
    } else {
      return { success: false, message: 'Chyba serveru: ' + result.message };
    }

  } catch (error) {
    console.error('Sync error:', error);
    return { success: false, message: 'Chyba při synchronizaci. Zkontrolujte připojení.' };
  }
};

export const fetchDataFromCloud = async (): Promise<{ success: boolean; message: string }> => {
    const url = getScriptUrl();
    if (!url) return { success: false, message: 'Chybí URL' };

    try {
        // GET Request to GAS
        const response = await fetch(url, { method: 'GET' });
        const result = await response.json();

        if (result.status === 'success' && result.data) {
             const success = await importData(result.data);
             if (success) {
                 return { success: true, message: 'Data stažena.' };
             } else {
                 return { success: false, message: 'Chyba dekomprese.' };
             }
        }
        return { success: false, message: 'Žádná data.' };
    } catch (e) {
        console.error(e);
        return { success: false, message: 'Chyba sítě.' };
    }
};

// Robust sanitization to prevent Dexie DataErrors
const sanitize = (list: any[], prefix: string) => {
    if (!Array.isArray(list)) return [];
    return list
        .filter(i => i && typeof i === 'object')
        .map(i => {
            const item = { ...i };
            // Ensure ID exists and is a string. If it's missing, null, undefined, or empty string, generate one.
            // Note: We accept number 0 as valid ID source, but convert to string "0".
            const hasValidId = item.id !== undefined && item.id !== null && String(item.id).trim() !== '';
            
            if (!hasValidId) {
                item.id = `${prefix}_${Math.random().toString(36).substring(2, 9)}_${Date.now()}`;
            } else {
                item.id = String(item.id);
            }
            return item;
        });
}

export const importData = async (compressedData: string) => {
    // Decompress and populate DB
    try {
        let json: string | null = null;
        try {
            json = LZString.decompressFromEncodedURIComponent(compressedData);
        } catch (lzError) {
            console.error("LZString Decompression Error:", lzError);
            return false;
        }

        if(!json) {
            console.error("Decompression result is null/empty");
            return false;
        }
        
        let data: any;
        try {
             data = JSON.parse(json);
        } catch(e) {
             console.error("JSON parse error", e);
             return false;
        }

        if (!data) return false;
        
        const projects = sanitize(data.projects, 'proj');
        const tables = sanitize(data.tables || data.projectTables, 'tbl');
        const team = sanitize(data.team, 'team');
        const attendance = sanitize(data.attendance, 'att');

        await (db as any).transaction('rw', db.projects, db.projectTables, db.team, db.attendance, async () => {
            // Strategy: Overwrite local data with cloud data
            await db.projects.clear();
            await db.projectTables.clear();
            await db.team.clear();
            await db.attendance.clear();

            if (projects.length) await db.projects.bulkPut(projects);
            if (tables.length) await db.projectTables.bulkPut(tables);
            if (team.length) await db.team.bulkPut(team);
            if (attendance.length) await db.attendance.bulkPut(attendance);
        });
        return true;
    } catch (e) {
        console.error('Import Data Error:', e);
        return false;
    }
}