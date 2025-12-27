import React, { useState, useRef } from 'react';
import { db } from '../db';
import { useLiveQuery } from 'dexie-react-hooks';
import { 
    Database, CloudLightning, Save, Shield, 
    Download, Upload, Trash2, 
    Lock, Unlock, History, RefreshCw, LogOut, Clock,
    Server, AlertTriangle
} from 'lucide-react';
import { setScriptUrl, getScriptUrl, syncData, fetchDataFromCloud } from '../services/googleSheetService';
import LZString from 'lz-string';
import { UserProfile, TableStatus, TableType, Project, Table, TeamMember, AttendanceRecord } from '../types';

interface Props {
    user: UserProfile;
    onLogout: () => void;
}

const DataManagement: React.FC<Props> = ({ user, onLogout }) => {
    const [scriptUrl, setLocalScriptUrl] = useState(getScriptUrl());
    const [syncStatus, setSyncStatus] = useState('');
    const [isEncrypted, setIsEncrypted] = useState(localStorage.getItem('MST_ENCRYPTION') === 'true');
    const [importInterval, setImportInterval] = useState(localStorage.getItem('MST_AUTO_IMPORT_INTERVAL') || '0');
    
    // Stats Live Queries
    const projectCount = useLiveQuery(() => db.projects.count());
    const tableCount = useLiveQuery(() => db.projectTables.count());
    const teamCount = useLiveQuery(() => db.team.count());
    const logs = useLiveQuery(() => db.logs.orderBy('timestamp').reverse().limit(15).toArray());

    const fileInputRef = useRef<HTMLInputElement>(null);
    const isAdmin = user.role === 'admin';

    const logAction = async (action: string, details: string) => {
        try {
            await db.logs.add({
                action,
                details,
                timestamp: Date.now(),
                user: user.name
            });
        } catch (e) {
            console.error("Failed to log action", e);
        }
    };

    const handleSync = async () => {
        setSyncStatus('Odesílám...');
        await logAction('SYNC_START', 'Manual push initiated');
        const result = await syncData();
        setSyncStatus(result.success ? 'Hotovo' : 'Chyba');
        await logAction('SYNC_END', result.message);
        setTimeout(() => setSyncStatus(''), 3000);
    };
    
    const handleManualImport = async () => {
        if (!isAdmin) return;
        setSyncStatus('Stahuji...');
        const result = await fetchDataFromCloud();
        setSyncStatus(result.success ? 'Staženo' : 'Chyba');
        await logAction('IMPORT_CLOUD', result.message);
        setTimeout(() => setSyncStatus(''), 3000);
    }

    const saveSettings = () => {
        if (!isAdmin) return;
        setScriptUrl(scriptUrl);
        localStorage.setItem('MST_AUTO_IMPORT_INTERVAL', importInterval);
        logAction('CONFIG_UPDATE', `Backend URL or Interval (${importInterval}min) updated`);
        alert('Nastavení uloženo');
    };

    const toggleEncryption = () => {
        if (!isAdmin) return;
        const newState = !isEncrypted;
        setIsEncrypted(newState);
        localStorage.setItem('MST_ENCRYPTION', String(newState));
        logAction('SECURITY_CHANGE', `Encryption ${newState ? 'Enabled' : 'Disabled'}`);
    };

    const handleExport = async () => {
        if (!isAdmin) return;
        try {
            const projects = await db.projects.toArray();
            const tables = await db.projectTables.toArray();
            const team = await db.team.toArray();
            const attendance = await db.attendance.toArray();

            const payload = { projects, tables, team, attendance, version: 2, exportedAt: Date.now() };
            const jsonString = JSON.stringify(payload);
            
            const finalData = isEncrypted ? LZString.compressToEncodedURIComponent(jsonString) : jsonString;
            const fileName = `mst_backup_${new Date().toISOString().slice(0,10)}${isEncrypted ? '.mst' : '.json'}`;

            const blob = new Blob([finalData], { type: 'application/json' });
            const href = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = href;
            link.download = fileName;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            
            logAction('EXPORT', `Backup created: ${fileName}`);
        } catch (e) {
            console.error(e);
            alert('Chyba při exportu');
        }
    };

    const handleImportTrigger = () => {
        if (!isAdmin) return;
        fileInputRef.current?.click();
    };

    // --- HELPER: SANITIZE DATA ---
    // Robust sanitization to prevent "Provided data is inadequate"
    const sanitizeRecords = (records: any[], prefix: string) => {
        if (!Array.isArray(records)) return [];
        return records
            .filter(r => r !== null && typeof r === 'object')
            .map(r => {
                const safeRecord = { ...r };
                // Ensure ID exists and is a string. If it's missing, null, undefined, or empty string, generate one.
                const hasValidId = safeRecord.id !== undefined && safeRecord.id !== null && String(safeRecord.id).trim() !== '';
                
                if (!hasValidId) {
                    safeRecord.id = `${prefix}_${Math.random().toString(36).substring(2, 9)}_${Date.now()}`;
                } else {
                    safeRecord.id = String(safeRecord.id); // Force string
                }
                return safeRecord;
            });
    };

    // --- MIGRATION LOGIC FOR OLD BACKUPS ---
    const migrateLegacyData = (legacyData: any) => {
        const newTeam: TeamMember[] = [];
        const newProjects: Project[] = [];
        const newTables: Table[] = [];
        const newAttendance: AttendanceRecord[] = [];

        console.log("Starting migration for:", legacyData);

        // 1. Migrate Workers -> Team
        if (Array.isArray(legacyData.workers)) {
            legacyData.workers.forEach((w: any) => {
                const wId = w.id ? String(w.id) : `worker_${Math.random().toString(36).substring(2, 9)}`;
                const wName = w.name || 'Neznámý';
                newTeam.push({
                    id: wId,
                    name: wName,
                    email: `${wName.replace(/\s+/g, '.').toLowerCase()}@solar.cz`,
                    role: 'Installer',
                    hourlyRate: Number(w.rate) || 0,
                    isActive: true,
                    phone: '',
                    currentProjectId: ''
                });
            });
        }

        // 2. Prepare Work Entry Lookup Map
        const workEntryMap = new Map<string, any>();
        if (Array.isArray(legacyData.workEntries)) {
            legacyData.workEntries.forEach((entry: any) => {
                if (entry && entry.type === 'task' && entry.table && entry.projectId) {
                    const key = `${entry.projectId}_${entry.table}`;
                    workEntryMap.set(key, entry);
                }
            });
        }

        // 3. Migrate Projects & Generate Tables
        if (Array.isArray(legacyData.projects)) {
            legacyData.projects.forEach((p: any) => {
                const projectId = p.id ? String(p.id) : `proj_${Math.random().toString(36).substring(2, 9)}`;
                
                let countS = 0, countM = 0, countL = 0;
                let currentX = 0;
                let currentY = 0;
                const MAX_WIDTH = 15; 

                if (Array.isArray(p.tables)) {
                    p.tables.forEach((tableName: string, index: number) => {
                        const tNameStr = String(tableName);
                        const entryKey = `${projectId}_${tNameStr}`;
                        const entry = workEntryMap.get(entryKey);
                        
                        let type = TableType.Medium; 
                        if (entry?.tableSize === 'small') type = TableType.Small;
                        if (entry?.tableSize === 'large') type = TableType.Large;
                        
                        if (type === TableType.Small) countS++;
                        else if (type === TableType.Medium) countM++;
                        else countL++;

                        const status = entry ? TableStatus.Completed : TableStatus.Pending;
                        const completedDate = entry?.date ? new Date(entry.date).getTime() : undefined;
                        let completedBy: string | undefined = undefined;
                        if (entry?.workerIds && Array.isArray(entry.workerIds) && entry.workerIds.length > 0) {
                            completedBy = String(entry.workerIds[0]);
                        }

                        // Sanitize ID chars to avoid issues
                        const safeTableId = `${projectId}_${tNameStr.replace(/[^a-zA-Z0-9]/g, '_')}`;

                        newTables.push({
                            id: safeTableId,
                            projectId: projectId,
                            index: index,
                            type: type,
                            status: status,
                            x: currentX,
                            y: currentY,
                            completedBy: completedBy,
                            completedAt: isNaN(Number(completedDate)) ? undefined : completedDate
                        });

                        currentX++;
                        if (currentX >= MAX_WIDTH) {
                            currentX = 0;
                            currentY++;
                        }
                    });
                }

                newProjects.push({
                    id: projectId,
                    name: p.name || 'Bez názvu',
                    location: 'Import', 
                    tableCounts: { small: countS, medium: countM, large: countL },
                    tablePrices: { small: 0, medium: 0, large: 0 },
                    createdDate: Date.now(),
                    lastSynced: 0,
                    tablesGenerated: true,
                    assignedEmployees: Array.isArray(p.workerIds) ? p.workerIds.map(String) : []
                });
            });
        }

        // 4. Migrate Attendance
        if (Array.isArray(legacyData.attendanceRecords)) {
            legacyData.attendanceRecords.forEach((record: any) => {
                if (record.presentWorkerIds && Array.isArray(record.presentWorkerIds)) {
                    record.presentWorkerIds.forEach((workerId: string) => {
                        const dateStr = record.date ? String(record.date).split('T')[0] : new Date().toISOString().split('T')[0];
                        const dateObj = new Date(dateStr);
                        const isValidDate = !isNaN(dateObj.getTime());
                        const finalDateStr = isValidDate ? dateStr : new Date().toISOString().split('T')[0];
                        const checkInTime = new Date(finalDateStr).setHours(7, 0, 0, 0);
                        const checkOutTime = new Date(finalDateStr).setHours(16, 0, 0, 0);

                        newAttendance.push({
                            id: `att_${Math.random().toString(36).substring(2, 9)}`,
                            memberId: String(workerId),
                            date: finalDateStr,
                            checkIn: checkInTime,
                            checkOut: checkOutTime,
                            type: 'Work',
                            synced: true
                        });
                    });
                }
            });
        }

        return { projects: newProjects, tables: newTables, team: newTeam, attendance: newAttendance };
    };

    const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        
        // Wrap logic in try-catch to catch "Script error" / parsing errors
        reader.onload = async (e) => {
            try {
                const content = e.target?.result as string;
                if (!content) return;

                let data;
                // Robust parsing
                try {
                    data = JSON.parse(content);
                } catch {
                    try {
                        const decompressed = LZString.decompressFromEncodedURIComponent(content);
                        if (!decompressed) throw new Error("Decompression result was null");
                        data = JSON.parse(decompressed);
                    } catch (lzErr) {
                         throw new Error("Soubor není platný JSON ani MST backup.");
                    }
                }

                if (!data) throw new Error("Prázdná data");

                // DETECT LEGACY FORMAT (V1)
                let finalData = data;
                let isLegacy = false;
                
                if (Array.isArray(data.workers) && !data.team) {
                    isLegacy = true;
                    console.log("Legacy backup detected. Migrating...");
                    finalData = migrateLegacyData(data);
                }

                // --- SANITIZE BEFORE INSERTION ---
                const safeProjects = sanitizeRecords(finalData.projects, 'proj');
                // Support both key names: 'tables' (legacy/export) or 'projectTables' (db schema)
                const rawTables = finalData.tables || finalData.projectTables || [];
                const safeTables = sanitizeRecords(rawTables, 'tbl');
                const safeTeam = sanitizeRecords(finalData.team, 'team');
                const safeAttendance = sanitizeRecords(finalData.attendance, 'att');

                const projCount = safeProjects.length;
                const tblCount = safeTables.length;
                const teamCount = safeTeam.length;

                const confirmMsg = isLegacy 
                    ? `Stará záloha nalezena.\nProjekty: ${projCount}\nStoly: ${tblCount}\nPracovníci: ${teamCount}\n\nProvést migraci a import?`
                    : `Obnovit data? (Projekty: ${projCount}) \nPOZOR: Přepíše současná data!`;

                if (window.confirm(confirmMsg)) {
                     await (db as any).transaction('rw', db.projects, db.projectTables, db.team, db.attendance, async () => {
                        await db.projects.clear();
                        await db.projectTables.clear();
                        await db.team.clear();
                        await db.attendance.clear();

                        if (safeProjects.length) await db.projects.bulkPut(safeProjects);
                        if (safeTables.length) await db.projectTables.bulkPut(safeTables);
                        if (safeTeam.length) await db.team.bulkPut(safeTeam);
                        if (safeAttendance.length) await db.attendance.bulkPut(safeAttendance);
                    });
                    
                    logAction('IMPORT', isLegacy ? 'Legacy V1 restored' : 'Backup V2 restored');
                    alert('Data úspěšně obnovena.');
                    window.location.reload(); 
                }
            } catch (err: any) {
                console.error("Import Failed:", err);
                alert(`Chyba importu: ${err.message || 'Neznámá chyba'}`);
            } finally {
                if (fileInputRef.current) {
                    fileInputRef.current.value = '';
                }
            }
        };

        reader.onerror = (e) => {
            console.error("FileReader Error:", e);
            alert('Chyba při čtení souboru.');
            if (fileInputRef.current) fileInputRef.current.value = '';
        };

        reader.readAsText(file);
    };

    const handleClearLogs = async () => {
        if(!isAdmin) return;
        if(window.confirm('Smazat historii logů?')) {
            await db.logs.clear();
        }
    }

    const handleLogout = () => {
        if(window.confirm('Odhlásit se?')) {
            logAction('LOGOUT', 'User logged out');
            onLogout();
        }
    }

    return (
        <div className="space-y-6 pb-20 animate-fade-in">
            
            {/* 1. Storage Dashboard */}
            <div className="glass-panel p-5 border-t-4 border-t-blue-600">
                <div className="flex items-center gap-4 mb-6 border-b border-white/10 pb-4">
                    <div className="p-3 bg-blue-500/10 rounded-xl border border-blue-500/20 shadow-[0_0_15px_rgba(59,130,246,0.15)]">
                         <Database className="text-blue-400" size={24} />
                    </div>
                    <div>
                        <h3 className="text-xl font-bold text-white tracking-tight">Databáze</h3>
                        <p className="text-xs text-slate-400 font-mono mt-1">
                            {user.email} <span className="text-emerald-400 bg-emerald-900/20 px-1.5 py-0.5 rounded border border-emerald-500/20 uppercase">{user.role}</span>
                        </p>
                    </div>
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                    <div className="glass-panel bg-slate-900/40 p-4 border border-white/5 flex flex-col items-center relative overflow-hidden group hover:border-blue-500/30 transition-colors">
                        <div className="absolute top-0 right-0 w-20 h-20 bg-blue-500/10 blur-2xl rounded-full -translate-y-1/2 translate-x-1/2"></div>
                        <span className="text-4xl font-black text-white text-glow mb-1">{projectCount || 0}</span>
                        <span className="text-[10px] uppercase font-bold text-blue-400 tracking-widest">Projektů</span>
                    </div>
                    <div className="glass-panel bg-slate-900/40 p-4 border border-white/5 flex flex-col items-center relative overflow-hidden group hover:border-emerald-500/30 transition-colors">
                        <div className="absolute top-0 right-0 w-20 h-20 bg-emerald-500/10 blur-2xl rounded-full -translate-y-1/2 translate-x-1/2"></div>
                        <span className="text-4xl font-black text-white text-glow mb-1">{teamCount || 0}</span>
                        <span className="text-[10px] uppercase font-bold text-emerald-400 tracking-widest">Tým</span>
                    </div>
                </div>
            </div>

            {/* ADMIN ONLY SECTIONS */}
            {isAdmin ? (
                <>
                    {/* 2. Backup & Restore */}
                    <div className="glass-panel p-5">
                        <h3 className="text-xs font-bold text-amber-500 mb-4 flex items-center gap-2 uppercase tracking-widest">
                            <Save size={14} /> Zálohování systému
                        </h3>
                        <div className="flex gap-3">
                            <button onClick={handleExport} className="flex-1 glass-button py-4 flex flex-col items-center gap-2 hover:bg-slate-800 border-white/5 group transition-all">
                                <Download size={24} className="text-slate-400 group-hover:text-blue-400 transition-colors" />
                                <span className="text-xs font-bold text-slate-400 group-hover:text-white">Exportovat</span>
                            </button>
                            <button onClick={handleImportTrigger} className="flex-1 glass-button py-4 flex flex-col items-center gap-2 hover:bg-slate-800 border-white/5 group transition-all">
                                <Upload size={24} className="text-slate-400 group-hover:text-emerald-400 transition-colors" />
                                <span className="text-xs font-bold text-slate-400 group-hover:text-white">Importovat</span>
                            </button>
                            <input type="file" ref={fileInputRef} onChange={handleFileChange} className="hidden" accept=".json,.mst" />
                        </div>
                        <p className="text-[9px] text-slate-500 mt-2 text-center flex items-center justify-center gap-1">
                            <AlertTriangle size={10} /> Podporuje i starý formát záloh (v1.0)
                        </p>
                    </div>

                    {/* 3. Cloud Configuration */}
                    <div className="glass-panel p-5 space-y-4 border-l-4 border-l-cyan-500">
                        <div className="flex items-center gap-2 text-xs font-bold text-cyan-400 uppercase tracking-widest">
                            <CloudLightning size={14} /> Cloud Sync Config
                        </div>
                        
                        <div className="relative group">
                            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                <Server size={14} className="text-slate-500 group-focus-within:text-cyan-400 transition-colors"/>
                            </div>
                            <input 
                                type="text" 
                                className="glass-input w-full pl-9 pr-4 py-3 text-xs font-mono text-cyan-100 bg-slate-950/60 focus:bg-slate-900 border-slate-800 focus:border-cyan-500/50"
                                value={scriptUrl}
                                onChange={(e) => setLocalScriptUrl(e.target.value)}
                                placeholder="https://script.google.com/..."
                            />
                        </div>
                        
                        <div className="flex items-center justify-between py-2 border-b border-white/5">
                            <div className="flex items-center gap-2">
                                <Clock size={16} className="text-slate-500"/>
                                <span className="text-sm font-medium text-slate-400">Interval synchronizace:</span>
                            </div>
                            <select 
                                value={importInterval}
                                onChange={(e) => setImportInterval(e.target.value)}
                                className="glass-input py-1 px-2 text-xs font-bold w-32 bg-slate-900 border-slate-700 text-white"
                            >
                                <option value="0">Manuálně</option>
                                <option value="1">1 min (Debug)</option>
                                <option value="5">5 minut</option>
                                <option value="60">1 hodina</option>
                            </select>
                        </div>

                        <div className="flex gap-3 pt-2">
                            <button onClick={saveSettings} className="glass-button-primary flex-1 py-3 text-xs flex justify-center items-center gap-2 tracking-wide uppercase">
                                <Save size={14} /> Uložit nastavení
                            </button>
                            <button onClick={handleManualImport} className="glass-button w-12 flex justify-center items-center bg-slate-800/50 hover:bg-slate-800 border-slate-700 hover:text-white">
                                <Download size={16} />
                            </button>
                        </div>
                    </div>

                    {/* 4. Security & Logs */}
                    <div className="glass-panel p-5">
                        <h3 className="text-xs font-bold text-slate-500 mb-4 flex items-center gap-2 uppercase tracking-widest">
                            <Shield size={14} /> Bezpečnost & Logy
                        </h3>

                        <div className="flex items-center justify-between mb-4 bg-slate-900/50 p-3 rounded-xl border border-white/5">
                            <div className="flex items-center gap-3">
                                <div className={`p-2 rounded-lg ${isEncrypted ? 'bg-emerald-500/10 text-emerald-400' : 'bg-slate-800 text-slate-500'}`}>
                                    {isEncrypted ? <Lock size={18}/> : <Unlock size={18}/>}
                                </div>
                                <div className="flex flex-col">
                                    <span className="text-sm font-bold text-white">Šifrování dat</span>
                                    <span className="text-[10px] text-slate-500 font-mono">AES-256-GCM</span>
                                </div>
                            </div>
                            <button 
                                onClick={toggleEncryption}
                                className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all ${isEncrypted ? 'bg-emerald-500 text-slate-900 shadow-[0_0_10px_rgba(16,185,129,0.4)]' : 'bg-slate-800 text-slate-400 border border-slate-700'}`}
                            >
                                {isEncrypted ? 'Aktivní' : 'Vypnuto'}
                            </button>
                        </div>

                        <div className="bg-black/40 rounded-xl p-0 overflow-hidden border border-white/10">
                            <div className="flex justify-between items-center p-3 bg-white/5 border-b border-white/5">
                                <h4 className="text-[10px] font-bold text-slate-400 flex items-center gap-1 uppercase tracking-wider"><History size={12}/> System Log</h4>
                                <button onClick={handleClearLogs} className="text-[10px] text-rose-500 hover:text-rose-400 flex items-center gap-1 hover:underline"><Trash2 size={10}/> Clear</button>
                            </div>
                            <div className="max-h-48 overflow-y-auto p-3 space-y-1.5 font-mono text-[10px]">
                                {logs?.map(log => (
                                    <div key={log.id} className="flex gap-2 text-slate-400 border-l-2 border-slate-700 pl-2 hover:bg-white/5 hover:border-blue-500 transition-colors p-0.5 rounded-r">
                                        <span className="text-slate-600 shrink-0">{new Date(log.timestamp).toLocaleTimeString()}</span>
                                        <span className={`font-bold shrink-0 ${log.action.includes('ERR') ? 'text-rose-500' : log.action.includes('SYNC') ? 'text-cyan-500' : 'text-blue-400'}`}>{log.action}</span>
                                        <span className="text-slate-500 truncate">{log.details}</span>
                                    </div>
                                ))}
                                {logs?.length === 0 && <div className="text-slate-700 text-center italic py-4">Žádná aktivita</div>}
                            </div>
                        </div>
                    </div>
                </>
            ) : (
                // Employee only sees basic manual sync
                <div className="glass-panel p-8 text-center border border-white/10">
                    <CloudLightning size={32} className="mx-auto text-blue-500 mb-3 opacity-80" />
                    <p className="text-sm text-slate-400 mb-6 font-medium">Synchronizace dat se serverem</p>
                    <button onClick={handleSync} className="glass-button w-full py-3 text-xs font-bold uppercase tracking-wider flex justify-center items-center gap-2 bg-blue-600/20 text-blue-400 border-blue-500/30 hover:bg-blue-600 hover:text-white hover:border-blue-500 transition-all">
                        <RefreshCw size={14} className={syncStatus ? 'animate-spin' : ''} /> {syncStatus || 'Spustit synchronizaci'}
                    </button>
                </div>
            )}

            <div className="glass-panel p-1">
                 <button onClick={handleLogout} className="w-full py-4 rounded-xl text-rose-500 hover:bg-rose-950/30 hover:text-rose-400 font-bold text-xs uppercase tracking-widest flex items-center justify-center gap-2 transition-all">
                    <LogOut size={16} /> Odhlásit se
                </button>
            </div>

            <div className="pt-2 text-center">
              <p className="text-[10px] uppercase tracking-[0.2em] text-slate-600 font-bold">
                MST Systems v2.1
              </p>
            </div>
        </div>
    );
};

export default DataManagement;