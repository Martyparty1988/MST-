import React, { useState, useEffect } from 'react';
import Dashboard from './components/Dashboard';
import ProjectManagement from './components/ProjectManagement';
import TeamManagement from './components/TeamManagement';
import DataManagement from './components/DataManagement';
import Performance from './components/Performance';
import ToolsManagement from './components/ToolsManagement';
import Login from './components/Login';
import { syncData, fetchDataFromCloud } from './services/googleSheetService';
import { LayoutGrid, Users, Database, CloudLightning, Loader2, Sun, Glasses, Activity, Home, Plus, Wrench, Trophy } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { UserProfile } from './types';

function App() {
    const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
    const [page, setPage] = useState<'dashboard' | 'projects' | 'team' | 'data' | 'performance' | 'tools'>('dashboard');
    const [syncStatus, setSyncStatus] = useState('');
    const [isAutoSyncing, setIsAutoSyncing] = useState(false);

    // History API Navigation Support
    const navigate = (newPage: typeof page) => {
        if (page !== newPage) {
            setPage(newPage);
            const currentParams = window.location.search;
            window.history.pushState({ page: newPage }, '', `${currentParams}#${newPage}`);
        }
    };

    useEffect(() => {
        const handlePopState = (event: PopStateEvent) => {
            if (event.state && event.state.page) {
                setPage(event.state.page);
            } else {
                // Default to hash or dashboard
                const hash = window.location.hash.replace('#', '') as any;
                if (['dashboard', 'projects', 'team', 'data', 'performance', 'tools'].includes(hash)) {
                    setPage(hash);
                } else {
                    setPage('dashboard');
                }
            }
        };

        window.addEventListener('popstate', handlePopState);

        // Initial page from Hash or Query Param
        const params = new URLSearchParams(window.location.search);
        const hash = window.location.hash.replace('#', '') as any;

        if (['dashboard', 'projects', 'team', 'data', 'performance', 'tools'].includes(hash)) {
            setPage(hash);
        } else if (params.get('tab')) {
            setPage('team');
        }

        return () => window.removeEventListener('popstate', handlePopState);
    }, []);

    // Visual Feedback for Pending Changes
    const pendingChanges = useLiveQuery(() => db.syncQueue.where('status').equals('PENDING').count());
    const hasPendingChanges = (pendingChanges || 0) > 0;

    const [isSunlightMode, setIsSunlightMode] = useState(() => {
        return localStorage.getItem('MST_SUNLIGHT_MODE') === 'true';
    });

    // Restore session
    useEffect(() => {
        const restoreSession = async () => {
            const users = await db.users.toArray();
            if (users.length > 0) {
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
        setPage('dashboard');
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

    // Background Auto-Import Logic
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
        <div className={`min-h-screen flex flex-col font-sans transition-colors duration-300 ${isSunlightMode ? 'text-slate-900 bg-[#F8FAFC]' : 'text-slate-200 bg-[#020617]'}`}>

            {/* Enterprise Header (Simplified) */}
            <header className={`sticky top-0 z-50 border-b backdrop-blur-xl px-4 py-3 flex justify-between items-center transition-all ${isSunlightMode ? 'bg-white/90 border-slate-200' : 'bg-[#0B1120]/80 border-white/10'}`}>
                <div className="flex items-center gap-3" onClick={() => setPage('dashboard')}>
                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center border shadow-sm ${isSunlightMode ? 'bg-slate-100 border-slate-300' : 'bg-slate-800 border-white/10'}`}>
                        <Activity size={18} className="text-blue-500" />
                    </div>
                    <h1 className={`font-bold text-lg tracking-tight leading-none ${isSunlightMode ? 'text-slate-900' : 'text-white'}`}>MST</h1>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        onClick={toggleSunlightMode}
                        className={`p-2 rounded-lg transition-all active:scale-95 ${isSunlightMode ? 'bg-slate-200 text-slate-800' : 'bg-white/5 text-slate-400 hover:text-yellow-400 hover:bg-white/10'}`}
                    >
                        {isSunlightMode ? <Glasses size={18} strokeWidth={2.5} /> : <Sun size={18} />}
                    </button>

                    <button
                        onClick={handleSync}
                        className={`relative px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-2 active:scale-95 transition-all border ${isSunlightMode
                            ? 'bg-blue-600 text-white border-blue-700'
                            : 'bg-blue-600/20 text-blue-400 border-blue-500/30 hover:bg-blue-600 hover:text-white'
                            }`}
                    >
                        {isAutoSyncing || syncStatus ? <Loader2 size={14} className="animate-spin" /> : <CloudLightning size={14} />}
                        {hasPendingChanges && !isAutoSyncing && !syncStatus && (
                            <span className="absolute -top-1 -right-1 flex h-3 w-3">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-3 w-3 bg-rose-500"></span>
                            </span>
                        )}
                    </button>
                </div>
            </header>

            {/* Main Content Area */}
            <main className="flex-1 p-4 w-full max-w-lg mx-auto mb-6">
                {page === 'dashboard' && <Dashboard user={currentUser} onNavigate={navigate} />}
                {page === 'projects' && <ProjectManagement user={currentUser} highContrast={isSunlightMode} />}
                {page === 'team' && (
                    <TeamManagement
                        user={currentUser}
                        initialTab={(() => {
                            const t = new URLSearchParams(window.location.search).get('tab');
                            return (t === 'stats' ? 'performance' : t) as any;
                        })()}
                    />
                )}
                {page === 'data' && <DataManagement user={currentUser} onLogout={handleLogout} />}
                {page === 'performance' && <Performance user={currentUser} />}
                {page === 'tools' && <ToolsManagement user={currentUser} />}
            </main>

            {/* FAB (Floating Action Button) - Quick Action */}
            <div className="fixed bottom-24 right-4 z-40">
                <button
                    onClick={() => setPage('projects')} // In future iterations, this opens a specific modal
                    className="w-14 h-14 rounded-full bg-gradient-to-r from-blue-600 to-cyan-500 shadow-[0_0_20px_rgba(37,99,235,0.5)] flex items-center justify-center text-white active:scale-90 transition-transform border border-white/20"
                >
                    <Plus size={28} strokeWidth={3} />
                </button>
            </div>

            {/* Bottom Navigation Bar (Fixed) */}
            <nav className={`fixed bottom-0 w-full z-50 border-t pb-safe backdrop-blur-xl transition-colors ${isSunlightMode
                ? 'bg-white border-slate-200'
                : 'bg-[#0B1120]/90 border-white/10'
                }`}>
                <div className="flex justify-around items-center h-16 max-w-lg mx-auto px-2">
                    <button
                        onClick={() => navigate('dashboard')}
                        className={`flex flex-col items-center justify-center w-14 h-full gap-1 transition-all ${page === 'dashboard' ? 'text-blue-500' : 'text-slate-500 hover:text-slate-300'}`}
                    >
                        <Home size={20} strokeWidth={page === 'dashboard' ? 2.5 : 2} />
                        <span className="text-[9px] font-bold">Domů</span>
                    </button>

                    <button
                        onClick={() => navigate('projects')}
                        className={`flex flex-col items-center justify-center w-14 h-full gap-1 transition-all ${page === 'projects' ? 'text-blue-500' : 'text-slate-500 hover:text-slate-300'}`}
                    >
                        <LayoutGrid size={20} strokeWidth={page === 'projects' ? 2.5 : 2} />
                        <span className="text-[9px] font-bold">Projekty</span>
                    </button>

                    {/* Middle Spacer for FAB */}
                    <div className="w-12"></div>

                    <button
                        onClick={() => navigate('team')}
                        className={`flex flex-col items-center justify-center w-14 h-full gap-1 transition-all ${page === 'team' ? 'text-blue-500' : 'text-slate-500 hover:text-slate-300'}`}
                    >
                        <Users size={20} strokeWidth={page === 'team' ? 2.5 : 2} />
                        <span className="text-[9px] font-bold">Tým</span>
                    </button>

                    <button
                        onClick={() => navigate('tools')}
                        className={`flex flex-col items-center justify-center w-14 h-full gap-1 transition-all ${page === 'tools' ? 'text-blue-500' : 'text-slate-500 hover:text-slate-300'}`}
                    >
                        <Wrench size={20} strokeWidth={page === 'tools' ? 2.5 : 2} />
                        <span className="text-[9px] font-bold">Nářadí</span>
                    </button>

                    <button
                        onClick={() => navigate('performance')}
                        className={`flex flex-col items-center justify-center w-14 h-full gap-1 transition-all ${page === 'performance' ? 'text-blue-500' : 'text-slate-500 hover:text-slate-300'}`}
                    >
                        <Trophy size={20} strokeWidth={page === 'performance' ? 2.5 : 2} />
                        <span className="text-[9px] font-bold">Výkon</span>
                    </button>
                </div>
            </nav>
        </div>
    );
}

export default App;