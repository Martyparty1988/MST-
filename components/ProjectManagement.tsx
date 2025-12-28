import React, { useState } from 'react';
import { db } from '../db';
import { Project, Table, TableType, TableStatus, UserProfile } from '../types';
import CanvasMap from './CanvasMap';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, MapPin, ArrowLeft, CheckCircle, AlertCircle, LayoutList, Trash2, Search, Pencil, X, Check, Hash, Coins, ChevronRight } from 'lucide-react';

const generateId = () => {
    return Math.random().toString(36).substring(2) + Date.now().toString(36);
};

// Power constants in kWp
const POWER = {
    SMALL: 6,
    MEDIUM: 10,
    LARGE: 15
};

const calculateTotalPowerMW = (counts: { small: number; medium: number; large: number }) => {
    const totalKWp = (counts.small * POWER.SMALL) + (counts.medium * POWER.MEDIUM) + (counts.large * POWER.LARGE);
    return (totalKWp / 1000).toFixed(2);
};

interface Props {
    user: UserProfile;
    highContrast?: boolean;
}

const ProjectManagement: React.FC<Props> = ({ user, highContrast }) => {
    const [view, setView] = useState<'list' | 'create' | 'detail'>('list');
    const [activeProject, setActiveProject] = useState<Project | null>(null);

    // Form state
    const [form, setForm] = useState({
        name: '', location: '',
        small: 0, medium: 0, large: 0,
        priceS: 0, priceM: 0, priceL: 0
    });

    // Quick Input State
    const [quickInput, setQuickInput] = useState('');
    const [quickType, setQuickType] = useState<TableType>(TableType.Small);
    const [lastActionMsg, setLastActionMsg] = useState('');

    // Search and Filter State
    const [searchQuery, setSearchQuery] = useState('');
    const [filterStatus, setFilterStatus] = useState<'all' | 'completed' | 'active'>('all');

    // Edit Mode State in Detail
    const [isEditing, setIsEditing] = useState(false);
    const [editForm, setEditForm] = useState({ name: '', location: '' });

    const projects = useLiveQuery(() => db.projects.toArray());
    const team = useLiveQuery(() => db.team.toArray()) || [];
    const attendance = useLiveQuery(() => db.attendance.toArray()) || [];

    const activeTables = useLiveQuery(
        () => activeProject ? db.projectTables.where('projectId').equals(activeProject.id).toArray() : Promise.resolve([]),
        [activeProject]
    );

    const allTables = useLiveQuery(() => db.projectTables.toArray()) || [];

    const isAdmin = user.role === 'admin';

    const handleCreateProject = async () => {
        if (!form.name) return;

        const projectId = generateId();
        const newProject: Project = {
            id: projectId,
            name: form.name,
            location: form.location,
            tableCounts: { small: form.small, medium: form.medium, large: form.large },
            tablePrices: { small: form.priceS, medium: form.priceM, large: form.priceL },
            createdDate: Date.now(),
            lastSynced: 0,
            tablesGenerated: true,
            assignedEmployees: []
        };

        // Auto-generate grid layout
        const tables: Table[] = [];
        let currentX = 0;
        let currentY = 0;
        const MAX_WIDTH_ITEMS = 20;

        const addTables = (count: number, type: TableType) => {
            for (let i = 0; i < count; i++) {
                tables.push({
                    id: `${projectId}_${type}_${i}`,
                    projectId,
                    index: i,
                    type,
                    status: TableStatus.Pending,
                    x: currentX,
                    y: currentY
                });
                currentX++;
                if (currentX >= MAX_WIDTH_ITEMS) {
                    currentX = 0;
                    currentY++;
                }
            }
        };

        addTables(form.small, TableType.Small);
        addTables(form.medium, TableType.Medium);
        addTables(form.large, TableType.Large);

        await (db as any).transaction('rw', db.projects, db.projectTables, async () => {
            await db.projects.add(newProject);
            await db.projectTables.bulkAdd(tables);
        });

        setForm({ name: '', location: '', small: 0, medium: 0, large: 0, priceS: 0, priceM: 0, priceL: 0 });
        setView('list');
    };

    const handleDeleteProject = async (e: React.MouseEvent, projectId: string) => {
        e.stopPropagation();
        if (window.confirm("Opravdu chcete smazat tento projekt a všechna jeho data?")) {
            await (db as any).transaction('rw', db.projects, db.projectTables, async () => {
                await db.projectTables.where('projectId').equals(projectId).delete();
                await db.projects.delete(projectId);
            });
            if (activeProject?.id === projectId) {
                setView('list');
                setActiveProject(null);
            }
        }
    }

    const handleSaveEdit = async () => {
        if (activeProject && editForm.name) {
            await db.projects.update(activeProject.id, {
                name: editForm.name,
                location: editForm.location
            });
            setActiveProject({ ...activeProject, name: editForm.name, location: editForm.location });
            setIsEditing(false);
        }
    }

    const parseRange = (input: string): number[] => {
        const parts = input.split(',');
        const indices: number[] = [];
        parts.forEach(part => {
            const trimmed = part.trim();
            if (trimmed.includes('-')) {
                const [start, end] = trimmed.split('-').map(n => parseInt(n));
                if (!isNaN(start) && !isNaN(end)) {
                    for (let i = start; i <= end; i++) {
                        indices.push(i - 1);
                    }
                }
            } else {
                const num = parseInt(trimmed);
                if (!isNaN(num)) {
                    indices.push(num - 1);
                }
            }
        });
        return indices;
    };

    const handleQuickSubmit = async (status: TableStatus) => {
        if (!activeProject || !quickInput) return;

        const indices = parseRange(quickInput);
        if (indices.length === 0) {
            setLastActionMsg('Neplatný formát čísel.');
            return;
        }

        const targetIds = indices.map(idx => `${activeProject.id}_${quickType}_${idx}`);

        const updatedCount = await db.projectTables
            .where('id')
            .anyOf(targetIds)
            .modify({
                status: status,
                completedBy: status === TableStatus.Completed ? user.id : undefined,
                completedAt: status === TableStatus.Completed ? Date.now() : undefined
            });

        setLastActionMsg(`Aktualizováno ${updatedCount} stolů.`);
        setQuickInput('');
        setTimeout(() => setLastActionMsg(''), 3000);
    };

    const updateTableStatus = async (tableId: string, status: TableStatus) => {
        await db.projectTables.update(tableId, {
            status: status,
            completedBy: status === TableStatus.Completed ? user.id : undefined,
            completedAt: status === TableStatus.Completed ? Date.now() : undefined
        });
    };

    const toggleTableStatus = async (tableId: string) => {
        const table = activeTables?.find(t => t.id === tableId);
        if (table) {
            let newStatus = TableStatus.Pending;
            if (table.status === TableStatus.Pending) newStatus = TableStatus.Completed;
            else if (table.status === TableStatus.Completed) newStatus = TableStatus.Issue;
            else newStatus = TableStatus.Pending;

            await updateTableStatus(tableId, newStatus);
        }
    };

    const handleAddNote = async (tableId: string, note: string) => {
        // Since the Table schema doesn't have a 'note' field yet (based on types.ts),
        // we will log this action to the audit log or just alert for now.
        // In a real implementation, we would update the table record.
        console.log(`Note for table ${tableId}: ${note}`);

        // Simulating action log
        await db.logs.add({
            action: 'NOTE_ADDED',
            details: `Table ${tableId}: ${note}`,
            timestamp: Date.now(),
            user: user.name
        });

        setLastActionMsg('Poznámka uložena do logu.');
        setTimeout(() => setLastActionMsg(''), 3000);
    };

    const getStats = (tables: Table[]) => {
        const total = tables.length;
        const completed = tables.filter(t => t.status === TableStatus.Completed).length;
        const issues = tables.filter(t => t.status === TableStatus.Issue).length;
        const percent = total === 0 ? 0 : Math.round((completed / total) * 100);
        return { total, completed, issues, percent };
    }

    const calculateFinancials = (project: Project, tables: Table[]) => {
        const completedTables = tables.filter(t => t.status === TableStatus.Completed);
        let totalPieceMoney = 0;
        completedTables.forEach(t => {
            if (t.type === TableType.Small) totalPieceMoney += (project.tablePrices?.small || 0);
            if (t.type === TableType.Medium) totalPieceMoney += (project.tablePrices?.medium || 0);
            if (t.type === TableType.Large) totalPieceMoney += (project.tablePrices?.large || 0);
        });

        const assignedMembers = team.filter(m => m.currentProjectId === project.id);
        let totalHours = 0;
        assignedMembers.forEach(m => {
            const memberRecords = attendance.filter(a => a.memberId === m.id && a.type === 'Work' && a.checkOut);
            const memberHours = memberRecords.reduce((acc, r) => acc + ((r.checkOut || 0) - r.checkIn), 0) / 3600000;
            totalHours += memberHours;
        });

        const effectiveHourlyRate = totalHours > 0 ? (totalPieceMoney / totalHours) : 0;

        return {
            totalCost: totalPieceMoney,
            totalHours: Math.round(totalHours),
            effectiveHourlyRate: Math.round(effectiveHourlyRate),
            activeWorkers: assignedMembers.length
        };
    };

    const filteredProjects = projects?.filter(p => {
        const matchesSearch = p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
            p.location.toLowerCase().includes(searchQuery.toLowerCase());
        if (!matchesSearch) return false;
        if (filterStatus === 'all') return true;
        const pTables = allTables.filter(t => t.projectId === p.id);
        const stats = getStats(pTables);
        if (filterStatus === 'completed') return stats.percent === 100;
        if (filterStatus === 'active') return stats.percent < 100;
        return true;
    });

    if (view === 'create') {
        if (!isAdmin) {
            setView('list');
            return null;
        }
        return (
            <div className="glass-panel p-6 animate-fade-in pb-20">
                <h2 className="text-2xl font-bold mb-6 text-white text-glow">Nový Projekt</h2>
                <div className="space-y-4">
                    <div>
                        <label className="text-xs font-semibold ml-1 text-slate-400">Název</label>
                        <input className="glass-input mt-1" placeholder="Zadejte název..." value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
                    </div>
                    <div>
                        <label className="text-xs font-semibold ml-1 text-slate-400">Lokace</label>
                        <div className="relative">
                            <MapPin className="absolute left-3 top-3.5 text-slate-500" size={16} />
                            <input className="glass-input pl-10 mt-1" placeholder="GPS nebo adresa" value={form.location} onChange={e => setForm({ ...form, location: e.target.value })} />
                        </div>
                    </div>

                    <div className="bg-slate-900/50 rounded-xl p-4 mt-4 border border-slate-700/50">
                        <h3 className="text-sm font-bold mb-3 text-slate-300 flex items-center gap-2">
                            <LayoutList size={16} className="text-blue-500" /> Konfigurace Stolů
                        </h3>

                        <div className="grid grid-cols-3 gap-2 text-center mb-1">
                            <span className="text-[10px] font-bold text-slate-500">Typ</span>
                            <span className="text-[10px] font-bold text-slate-500">Počet (ks)</span>
                            <span className="text-[10px] font-bold text-emerald-500">Cena (Kč)</span>
                        </div>

                        <div className="grid grid-cols-3 gap-2 mb-2">
                            <div className="flex items-center justify-center font-bold text-slate-300 text-xs">Malý ({POWER.SMALL}kWp)</div>
                            <input type="number" className="glass-input text-center font-mono" value={form.small} onChange={e => setForm({ ...form, small: parseInt(e.target.value) || 0 })} />
                            <input type="number" className="glass-input text-center font-mono border-emerald-900/50 focus:border-emerald-500" placeholder="0" value={form.priceS} onChange={e => setForm({ ...form, priceS: parseInt(e.target.value) || 0 })} />
                        </div>

                        <div className="grid grid-cols-3 gap-2 mb-2">
                            <div className="flex items-center justify-center font-bold text-slate-300 text-xs">Střední ({POWER.MEDIUM}kWp)</div>
                            <input type="number" className="glass-input text-center font-mono" value={form.medium} onChange={e => setForm({ ...form, medium: parseInt(e.target.value) || 0 })} />
                            <input type="number" className="glass-input text-center font-mono border-emerald-900/50 focus:border-emerald-500" placeholder="0" value={form.priceM} onChange={e => setForm({ ...form, priceM: parseInt(e.target.value) || 0 })} />
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                            <div className="flex items-center justify-center font-bold text-slate-300 text-xs">Velký ({POWER.LARGE}kWp)</div>
                            <input type="number" className="glass-input text-center font-mono" value={form.large} onChange={e => setForm({ ...form, large: parseInt(e.target.value) || 0 })} />
                            <input type="number" className="glass-input text-center font-mono border-emerald-900/50 focus:border-emerald-500" placeholder="0" value={form.priceL} onChange={e => setForm({ ...form, priceL: parseInt(e.target.value) || 0 })} />
                        </div>

                        <div className="mt-4 pt-3 border-t border-white/5 flex justify-between items-center">
                            <span className="text-xs font-bold text-slate-400">Celkový výkon:</span>
                            <span className="text-lg font-black text-blue-400">{calculateTotalPowerMW({ small: form.small, medium: form.medium, large: form.large })} MW</span>
                        </div>
                    </div>

                    <div className="flex gap-3 pt-4">
                        <button className="glass-button px-6 py-3 text-slate-400 hover:text-white" onClick={() => setView('list')}>Zrušit</button>
                        <button className="glass-button-primary flex-1 py-3" onClick={handleCreateProject}>Vytvořit</button>
                    </div>
                </div>
            </div>
        );
    }

    if (view === 'detail' && activeProject) {
        const stats = activeTables ? getStats(activeTables) : { total: 0, completed: 0, issues: 0, percent: 0 };
        const financials = isAdmin && activeTables ? calculateFinancials(activeProject, activeTables) : null;

        return (
            <div className="flex flex-col h-full space-y-4 animate-fade-in pb-20">
                {/* Header */}
                <div className="glass-panel p-3 flex justify-between items-center sticky top-0 z-40 bg-slate-900/80 backdrop-blur-xl border-b border-white/10">
                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => { setView('list'); setIsEditing(false); }}
                            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 active:scale-95 transition-all"
                        >
                            <ArrowLeft size={20} />
                        </button>
                        {isEditing ? (
                            <input
                                className="glass-input py-1 px-2 text-sm font-bold w-full max-w-[150px]"
                                value={editForm.name}
                                onChange={e => setEditForm({ ...editForm, name: e.target.value })}
                            />
                        ) : (
                            <h2 className="font-bold text-base text-white truncate max-w-[180px]">{activeProject.name}</h2>
                        )}
                    </div>

                    <div className="flex gap-2">
                        {isAdmin && (
                            isEditing ? (
                                <>
                                    <button onClick={handleSaveEdit} className="p-2 bg-emerald-600 text-white rounded-lg shadow-lg"><Check size={18} /></button>
                                    <button onClick={() => setIsEditing(false)} className="p-2 bg-slate-700 text-white rounded-lg shadow-lg"><X size={18} /></button>
                                </>
                            ) : (
                                <button onClick={() => { setIsEditing(true); setEditForm({ name: activeProject.name, location: activeProject.location }) }} className="p-2 text-slate-400 hover:text-blue-400 transition-colors">
                                    <Pencil size={18} />
                                </button>
                            )
                        )}
                    </div>
                </div>

                {/* --- FINANCIAL DASHBOARD (ADMIN ONLY) --- */}
                {isAdmin && financials && (
                    <div className="glass-panel p-4 bg-gradient-to-br from-slate-800 to-slate-900 border-emerald-900/30">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-xs font-bold text-emerald-500 uppercase flex items-center gap-2 tracking-wider">
                                <Coins size={14} /> Finanční Efektivita
                            </h3>
                            <span className="text-[10px] bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded text-emerald-400 font-bold">
                                {financials.activeWorkers} aktivní
                            </span>
                        </div>

                        <div className="grid grid-cols-2 gap-3 mb-2">
                            <div className="bg-slate-950/50 p-3 rounded-xl border border-white/5">
                                <span className="text-[10px] text-slate-500 font-bold block uppercase mb-1">Cena díla</span>
                                <span className="text-xl font-black text-white">{financials.totalCost.toLocaleString()} <span className="text-sm text-slate-500">Kč</span></span>
                            </div>
                            <div className="bg-slate-950/50 p-3 rounded-xl border border-white/5">
                                <span className="text-[10px] text-slate-500 font-bold block uppercase mb-1">Efektivní mzda</span>
                                <span className="text-xl font-black text-emerald-400">{financials.effectiveHourlyRate} <span className="text-sm text-slate-500">Kč/h</span></span>
                            </div>
                        </div>
                    </div>
                )}

                {/* --- QUICK INPUT PANEL --- */}
                <div className="glass-panel p-4 border-l-4 border-l-blue-600">
                    <div className="flex justify-between items-center mb-2">
                        <h3 className="text-sm font-bold text-white flex items-center gap-2">
                            <Hash size={16} className="text-blue-500" /> Rychlé zadání
                        </h3>
                        {lastActionMsg && <span className="text-xs font-bold text-emerald-400 animate-pulse">{lastActionMsg}</span>}
                    </div>

                    <div className="space-y-3">
                        {/* 1. Select Type */}
                        <div className="flex gap-2 bg-slate-950/50 p-1 rounded-xl">
                            {[TableType.Small, TableType.Medium, TableType.Large].map(type => (
                                <button
                                    key={type}
                                    onClick={() => setQuickType(type)}
                                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-all ${quickType === type ? 'bg-slate-700 text-white shadow-sm' : 'text-slate-500 hover:text-slate-300'}`}
                                >
                                    {type}
                                </button>
                            ))}
                        </div>

                        {/* 2. Input Numbers */}
                        <div className="relative">
                            <input
                                type="text"
                                inputMode="numeric"
                                className="glass-input pl-3 pr-10 text-lg font-mono font-bold tracking-widest text-center text-white"
                                placeholder="např. 1-5, 8"
                                value={quickInput}
                                onChange={e => setQuickInput(e.target.value)}
                            />
                            <div className="absolute right-3 top-3.5 text-slate-500 text-[10px] font-bold">
                                {quickType}
                            </div>
                        </div>

                        {/* 3. Actions */}
                        <div className="flex gap-3">
                            <button
                                onClick={() => handleQuickSubmit(TableStatus.Issue)}
                                className="flex-1 bg-red-900/30 hover:bg-red-900/50 text-red-500 border border-red-900/50 py-3 rounded-xl font-bold active:scale-95 transition-all flex justify-center items-center gap-2"
                            >
                                <AlertCircle size={18} />
                            </button>
                            <button
                                onClick={() => handleQuickSubmit(TableStatus.Completed)}
                                className="flex-[3] bg-emerald-600 hover:bg-emerald-500 text-white py-3 rounded-xl font-bold shadow-[0_0_15px_rgba(16,185,129,0.4)] active:scale-95 transition-all flex justify-center items-center gap-2"
                            >
                                <CheckCircle size={18} /> HOTOVO
                            </button>
                        </div>
                    </div>
                </div>

                {/* Progress Bar */}
                <div className="glass-panel px-4 py-3">
                    <div className="flex justify-between text-xs font-bold text-slate-400 mb-2">
                        <span>Postup</span>
                        <span className="text-white">{stats.completed} / {stats.total} ({stats.percent}%)</span>
                    </div>
                    <div className="w-full bg-slate-950 rounded-full h-2 overflow-hidden border border-white/5">
                        <div className="bg-gradient-to-r from-emerald-600 to-cyan-500 h-2 rounded-full transition-all duration-500 shadow-[0_0_10px_rgba(16,185,129,0.5)]" style={{ width: `${stats.percent}%` }}></div>
                    </div>
                </div>

                {/* Canvas Visualization */}
                <div className="flex-1 overflow-hidden rounded-2xl shadow-2xl border border-white/10 min-h-[350px]">
                    {activeTables && (
                        <CanvasMap
                            tables={activeTables}
                            onTableClick={toggleTableStatus}
                            onTableUpdate={updateTableStatus}
                            onAddNote={handleAddNote}
                            highContrast={highContrast}
                        />
                    )}
                </div>
            </div>
        )
    }

    return (
        <div className="space-y-4">
            <div className="flex justify-between items-end px-2">
                <div>
                    <h2 className="text-3xl font-bold text-white text-glow">Projekty</h2>
                    <p className="text-slate-400 text-sm font-medium">
                        {isAdmin ? 'Správa výstavby (Admin)' : 'Moje Úkoly'}
                    </p>
                </div>
                {isAdmin && (
                    <button
                        className="glass-button w-12 h-12 flex items-center justify-center rounded-full hover:bg-blue-600 hover:text-white border-blue-500/30"
                        onClick={() => setView('create')}>
                        <Plus size={24} />
                    </button>
                )}
            </div>

            {/* Filters & Search */}
            <div className="glass-panel p-2 flex gap-2">
                <div className="relative flex-1">
                    <Search className="absolute left-3 top-3 text-slate-500" size={16} />
                    <input
                        className="bg-transparent pl-9 pr-2 py-2 w-full text-sm outline-none text-white placeholder-slate-500"
                        placeholder="Hledat..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                    />
                </div>
                <select
                    className="bg-slate-800/50 rounded-lg text-xs font-bold text-slate-300 px-3 outline-none border border-white/10"
                    value={filterStatus}
                    onChange={(e) => setFilterStatus(e.target.value as any)}
                >
                    <option value="all">Vše</option>
                    <option value="active">Běží</option>
                    <option value="completed">Hotovo</option>
                </select>
            </div>

            {!filteredProjects || filteredProjects.length === 0 ? (
                <div className="glass-panel p-8 text-center text-slate-500">
                    <p className="mb-4 opacity-70">Žádné projekty nenalezeny.</p>
                    {projects && projects.length === 0 && isAdmin && (
                        <button className="text-blue-400 font-bold hover:text-blue-300" onClick={() => setView('create')}>Vytvořit první</button>
                    )}
                </div>
            ) : (
                <div className="grid gap-4 pb-20">
                    {filteredProjects.map(p => {
                        const pTables = allTables.filter(t => t.projectId === p.id);
                        const stats = getStats(pTables);

                        return (
                            <div
                                key={p.id}
                                onClick={() => { setActiveProject(p); setView('detail'); }}
                                className="glass-panel p-5 cursor-pointer hover:bg-slate-800/50 transition-all active:scale-[0.98] group relative overflow-hidden border-l-4 border-l-blue-600"
                            >
                                {/* Decorative Background Glow */}
                                <div className={`absolute -right-10 -top-10 w-32 h-32 rounded-full blur-3xl opacity-20 transition-all ${stats.percent === 100 ? 'bg-emerald-500' : 'bg-blue-600'}`}></div>

                                <div className="flex justify-between items-start relative z-10">
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <h3 className="font-bold text-lg text-white group-hover:text-blue-200 transition-colors">{p.name}</h3>
                                            <span className="text-[10px] bg-blue-500/10 text-blue-400 px-2 py-0.5 rounded border border-blue-500/20 font-black">
                                                {calculateTotalPowerMW(p.tableCounts)} MW
                                            </span>
                                        </div>
                                        <div className="flex items-center text-slate-400 text-xs mt-1">
                                            <MapPin size={12} className="mr-1" />
                                            {p.location}
                                        </div>
                                    </div>
                                    <ChevronRight className="text-slate-600" size={20} />
                                </div>

                                <div className="mt-5">
                                    <div className="flex justify-between text-[10px] text-slate-400 font-bold mb-1 uppercase tracking-wider">
                                        <span>Progres</span>
                                        <span className={stats.percent === 100 ? 'text-emerald-400' : 'text-blue-400'}>{stats.percent}%</span>
                                    </div>
                                    <div className="w-full bg-slate-950/80 rounded-full h-1.5 overflow-hidden">
                                        <div className={`h-1.5 rounded-full transition-all duration-500 shadow-[0_0_8px_rgba(0,0,0,0.5)] ${stats.percent === 100 ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]' : 'bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.6)]'}`} style={{ width: `${stats.percent}%` }}></div>
                                    </div>
                                </div>

                                <div className="mt-4 flex gap-2 relative z-10">
                                    <span className="text-[10px] bg-slate-900/50 border border-white/5 px-2 py-1 rounded text-slate-400 font-mono">S:{p.tableCounts.small}</span>
                                    <span className="text-[10px] bg-slate-900/50 border border-white/5 px-2 py-1 rounded text-slate-400 font-mono">M:{p.tableCounts.medium}</span>
                                    <span className="text-[10px] bg-slate-900/50 border border-white/5 px-2 py-1 rounded text-slate-400 font-mono">L:{p.tableCounts.large}</span>

                                    {isAdmin && (
                                        <button
                                            onClick={(e) => handleDeleteProject(e, p.id)}
                                            className="ml-auto text-slate-600 hover:text-red-500 transition-colors"
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

export default ProjectManagement;