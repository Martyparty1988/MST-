import React, { useState, useEffect } from 'react';
import ProjectManagement from './components/ProjectManagement';
import TeamManagement from './components/TeamManagement';
import DataManagement from './components/DataManagement';
import Login from './components/Login';
import { syncData, fetchDataFromCloud } from './services/googleSheetService';
import { LayoutGrid, Users, Database, CloudLightning, Loader2, Sun, Glasses, Activity } from 'lucide-react';
import { db } from './db';
import { UserProfile } from './types';

function App() {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [page, setPage] = useState<'projects' | 'team' | 'data'>('projects');
  const [syncStatus, setSyncStatus] = useState('');
  const [isAutoSyncing, setIsAutoSyncing] = useState(false);
  const [isSunlightMode, setIsSunlightMode] = useState(() => {
    return localStorage.getItem('MST_SUNLIGHT_MODE') === 'true';
  });

  // Restore session
  useEffect(() => {
    const restoreSession = async () => {
        const users = await db.users.toArray();
        if (users.length > 0) {
            // Restore the first user found for demo
            setCurrentUser(users[0]);
        }
    };
    restoreSession();
  }, []);

  // Apply Sunlight Mode Class to Body
  useEffect(() => {
    if (isSunlightMode) {
        document.body.classList.add('sunlight-mode');
    } else {
        document.body.classList.remove('sunlight-mode');
    }
    localStorage.setItem('MST_SUNLIGHT_MODE', String(isSunlightMode));
  }, [isSunlightMode]);

  const toggleSunlightMode = () => {
      setIsSunlightMode(!isSunlightMode);
  };

  const handleLogin = (user: UserProfile) => {
      setCurrentUser(user);
      setPage('projects');
  };

  const handleLogout = async () => {
      await db.users.clear();
      setCurrentUser(null);
  };

  const handleSync = async () => {
    setSyncStatus('Sync...');
    const result = await syncData();
    setSyncStatus(result.success ? 'OK' : 'ERR');
    setTimeout(() => setSyncStatus(''), 3000);
  };

  // Background Auto-Import Logic (Only if Admin)
  useEffect(() => {
    if (!currentUser || currentUser.role !== 'admin') return;

    const checkAutoImport = async () => {
        const intervalMinStr = localStorage.getItem('MST_AUTO_IMPORT_INTERVAL');
        const intervalMin = intervalMinStr ? parseInt(intervalMinStr) : 0;
        
        if (intervalMin === 0) return;

        const lastImportStr = localStorage.getItem('MST_LAST_AUTO_IMPORT');
        const lastImport = lastImportStr ? parseInt(lastImportStr) : 0;
        const now = Date.now();
        const elapsedMinutes = (now - lastImport) / 60000;

        if (navigator.onLine && elapsedMinutes >= intervalMin && !isAutoSyncing) {
            console.log('[MST] Auto-Import Triggered');
            setIsAutoSyncing(true);
            try {
                const result = await fetchDataFromCloud();
                if (result.success) {
                    localStorage.setItem('MST_LAST_AUTO_IMPORT', now.toString());
                    await db.logs.add({
                        action: 'AUTO_IMPORT',
                        details: 'Background fetch success',
                        timestamp: now,
                        user: 'System'
                    });
                }
            } catch (e) {
                console.error('[MST] Auto-import failed', e);
            } finally {
                setIsAutoSyncing(false);
            }
        }
    };

    const intervalId = setInterval(checkAutoImport, 30000);
    return () => clearInterval(intervalId);
  }, [isAutoSyncing, currentUser]);

  if (!currentUser) {
      return <Login onLogin={handleLogin} />;
  }

  return (
    <div className={`min-h-screen flex flex-col font-sans transition-colors duration-300 ${isSunlightMode ? 'text-slate-900' : 'text-slate-200'}`}>
      
      {/* Enterprise Header */}
      <header className={`sticky top-0 z-50 border-b backdrop-blur-xl px-4 py-3 flex justify-between items-center transition-all ${isSunlightMode ? 'bg-white/90 border-slate-200' : 'bg-[#0B1120]/80 border-white/10'}`}>
        <div className="flex items-center gap-3">
           <div className={`w-9 h-9 rounded-lg flex items-center justify-center border shadow-sm ${isSunlightMode ? 'bg-slate-100 border-slate-300' : 'bg-slate-800 border-white/10'}`}>
              <Activity size={18} className="text-blue-500" />
           </div>
          <div className="flex flex-col">
              <h1 className={`font-bold text-sm tracking-tight leading-none ${isSunlightMode ? 'text-slate-900' : 'text-white'}`}>MST</h1>
              <span className="text-[10px] opacity-60 font-bold uppercase tracking-wider">{currentUser.role === 'admin' ? 'Admin Console' : 'Field View'}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
            <button 
                onClick={toggleSunlightMode}
                className={`p-2 rounded-lg transition-all active:scale-95 ${isSunlightMode ? 'bg-slate-200 text-slate-800' : 'bg-white/5 text-slate-400 hover:text-yellow-400 hover:bg-white/10'}`}
                title="Vysoký kontrast / Sunlight Mode"
            >
                {isSunlightMode ? <Glasses size={18} strokeWidth={2.5}/> : <Sun size={18} />}
            </button>

            <button 
              onClick={handleSync}
              className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-2 active:scale-95 transition-all border ${
                  isSunlightMode 
                  ? 'bg-blue-600 text-white border-blue-700' 
                  : 'bg-blue-600/20 text-blue-400 border-blue-500/30 hover:bg-blue-600 hover:text-white'
              }`}
            >
                {isAutoSyncing || syncStatus ? <Loader2 size={14} className="animate-spin" /> : <CloudLightning size={14} />}
                {syncStatus || 'SYNC'}
            </button>
        </div>
      </header>

      {/* Navigation Pills */}
      <div className={`px-4 mt-4 sticky top-[65px] z-40 transition-opacity ${isSunlightMode ? 'opacity-100' : 'opacity-100'}`}>
        <div className={`p-1 flex justify-between items-center rounded-xl border backdrop-blur-xl ${isSunlightMode ? 'bg-slate-200/80 border-slate-300' : 'bg-slate-900/60 border-white/10 shadow-2xl'}`}>
           
           <button 
              onClick={() => setPage('projects')}
              className={`flex-1 flex items-center justify-center py-2.5 rounded-lg transition-all duration-300 gap-2 ${page === 'projects' ? (isSunlightMode ? 'bg-white text-black shadow-sm' : 'bg-slate-800 text-white shadow-lg shadow-blue-900/20 border border-white/10') : 'text-slate-500 hover:text-slate-300'}`}>
              <LayoutGrid size={16} strokeWidth={page === 'projects' ? 2.5 : 2} />
              <span className="text-[10px] font-bold uppercase tracking-wide">Projekty</span>
           </button>
           
           <button 
              onClick={() => setPage('team')}
              className={`flex-1 flex items-center justify-center py-2.5 rounded-lg transition-all duration-300 gap-2 ${page === 'team' ? (isSunlightMode ? 'bg-white text-black shadow-sm' : 'bg-slate-800 text-white shadow-lg shadow-blue-900/20 border border-white/10') : 'text-slate-500 hover:text-slate-300'}`}>
              <Users size={16} strokeWidth={page === 'team' ? 2.5 : 2} />
              <span className="text-[10px] font-bold uppercase tracking-wide">Tým</span>
           </button>
           
           <button 
              onClick={() => setPage('data')}
              className={`flex-1 flex items-center justify-center py-2.5 rounded-lg transition-all duration-300 gap-2 ${page === 'data' ? (isSunlightMode ? 'bg-white text-black shadow-sm' : 'bg-slate-800 text-white shadow-lg shadow-blue-900/20 border border-white/10') : 'text-slate-500 hover:text-slate-300'}`}>
              <Database size={16} strokeWidth={page === 'data' ? 2.5 : 2} />
              <span className="text-[10px] font-bold uppercase tracking-wide">Data</span>
           </button>

        </div>
      </div>

      {/* Main Content Area */}
      <main className="flex-1 p-4 w-full max-w-lg mx-auto mb-6">
        {page === 'projects' && <ProjectManagement user={currentUser} highContrast={isSunlightMode} />}
        {page === 'team' && <TeamManagement user={currentUser} />}
        {page === 'data' && <DataManagement user={currentUser} onLogout={handleLogout} />}
      </main>
    </div>
  );
}

export default App;