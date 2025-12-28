import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { Tool, UserProfile } from '../types';
import { Wrench, User, RotateCcw, Plus, Search, Zap, Hammer, Package, AlertTriangle, CheckCircle, AlertOctagon, RefreshCw, XCircle, Battery, ChevronDown } from 'lucide-react';

interface Props {
    user: UserProfile;
}

type FilterType = 'ALL' | 'MINE' | 'AVAILABLE' | 'ISSUES';

const ToolsManagement: React.FC<Props> = ({ user }) => {
    const tools = useLiveQuery(() => db.tools.toArray());
    const team = useLiveQuery(() => db.team.toArray());

    const [search, setSearch] = useState('');
    const [activeTab, setActiveTab] = useState<FilterType>('ALL');
    const [showAddModal, setShowAddModal] = useState(false);

    // Action State
    const [managingTool, setManagingTool] = useState<Tool | null>(null);
    const [assigningTool, setAssigningTool] = useState<Tool | null>(null);
    const [assignTargetId, setAssignTargetId] = useState('');

    // Form w/ specific types
    const [newTool, setNewTool] = useState({ name: '', type: 'PowerTool', notes: '' });

    const isAdmin = user.role === 'admin';

    const handleBorrowCheck = (tool: Tool) => {
        if (isAdmin) {
            setAssigningTool(tool);
            setAssignTargetId(''); // Reset selection
        } else {
            // Regular user just assigns to self
            handleBorrowConfirm(tool.id, user.id);
        }
    }

    const handleBorrowConfirm = async (toolId: string, memberId: string) => {
        if (!memberId) return;

        await db.tools.update(toolId, {
            status: 'Borrowed',
            borrowedBy: memberId,
            borrowedAt: Date.now()
        });
        await db.syncQueue.add({
            action: 'UPDATE_TOOL',
            payload: { id: toolId, status: 'Borrowed', borrowedBy: memberId },
            timestamp: Date.now(),
            status: 'PENDING'
        });
        setAssigningTool(null);
    };

    const handleReturn = async (toolId: string) => {
        await db.tools.update(toolId, {
            status: 'Available',
            borrowedBy: undefined,
            borrowedAt: undefined
        });
        await db.syncQueue.add({
            action: 'UPDATE_TOOL',
            payload: { id: toolId, status: 'Available' },
            timestamp: Date.now(),
            status: 'PENDING'
        });
    };

    const handleReportIssue = async (toolId: string, status: 'Broken' | 'Lost') => {
        await db.tools.update(toolId, { status });
        setManagingTool(null);
        await db.syncQueue.add({
            action: 'UPDATE_TOOL',
            payload: { id: toolId, status },
            timestamp: Date.now(),
            status: 'PENDING'
        });
    };

    const handleFix = async (toolId: string) => {
        await db.tools.update(toolId, { status: 'Available' });
        await db.syncQueue.add({
            action: 'UPDATE_TOOL',
            payload: { id: toolId, status: 'Available' },
            timestamp: Date.now(),
            status: 'PENDING'
        });
    };

    const handleAddTool = async () => {
        if (!newTool.name) return;
        const id = `tool_${Date.now()}`;
        const toolData: Tool = {
            id,
            name: newTool.name,
            type: newTool.type as any,
            status: 'Available',
            notes: newTool.notes
        };
        await db.tools.add(toolData);
        setShowAddModal(false);
        setNewTool({ name: '', type: 'PowerTool', notes: '' });
    };

    const getFilteredTools = () => {
        if (!tools) return [];
        let filtered = tools.filter(t => t.name.toLowerCase().includes(search.toLowerCase()));

        if (activeTab === 'MINE') {
            filtered = filtered.filter(t => t.borrowedBy === user.id);
        } else if (activeTab === 'AVAILABLE') {
            filtered = filtered.filter(t => t.status === 'Available');
        } else if (activeTab === 'ISSUES') {
            filtered = filtered.filter(t => t.status === 'Broken' || t.status === 'Lost');
        }
        return filtered;
    };

    const currentTools = getFilteredTools();

    // Helper for Visuals
    const getToolIcon = (type: string) => {
        if (type === 'PowerTool') return <Zap size={18} className="text-amber-400" />;
        if (type === 'HandTool') return <Hammer size={18} className="text-emerald-400" />;
        if (type === 'Battery') return <Battery size={18} className="text-green-400" />;
        return <Package size={18} className="text-blue-400" />;
    };

    const getStatusBadge = (status: string, holderName?: string) => {
        switch (status) {
            case 'Available':
                return (
                    <div className="flex items-center gap-1.5 text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20">
                        <CheckCircle size={10} />
                        <span className="text-[10px] font-bold uppercase tracking-wide">Skladem</span>
                    </div>
                );
            case 'Borrowed':
                return (
                    <div className="flex items-center gap-1.5 text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded-md border border-blue-500/20">
                        <User size={10} />
                        <span className="text-[10px] font-bold uppercase tracking-wide truncate max-w-[100px]">{holderName || 'Půjčeno'}</span>
                    </div>
                );
            case 'Broken':
                return (
                    <div className="flex items-center gap-1.5 text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded-md border border-amber-500/20">
                        <AlertTriangle size={10} />
                        <span className="text-[10px] font-bold uppercase tracking-wide">Poškozeno</span>
                    </div>
                );
            case 'Lost':
                return (
                    <div className="flex items-center gap-1.5 text-red-500 bg-red-500/10 px-2 py-0.5 rounded-md border border-red-500/20">
                        <XCircle size={10} />
                        <span className="text-[10px] font-bold uppercase tracking-wide">Ztraceno</span>
                    </div>
                );
            default: return null;
        }
    };

    return (
        <div className="space-y-4 pb-24 animate-fade-in p-2">

            {/* Header */}
            <header className="flex justify-between items-center mb-1">
                <div>
                    <h2 className="text-2xl font-black text-white tracking-tight flex items-center gap-2">
                        <Wrench className="text-blue-500" /> Nářadí
                    </h2>
                    <p className="text-slate-400 text-xs font-medium pl-1">Správa vybavení a zápůjčky</p>
                </div>
                <button
                    onClick={() => setShowAddModal(true)}
                    className="glass-button w-10 h-10 flex items-center justify-center rounded-xl bg-blue-600 border-blue-500 text-white shadow-lg shadow-blue-900/40 hover:scale-105 transition-all"
                >
                    <Plus size={24} />
                </button>
            </header>

            {/* Quick Stats / Tabs */}
            <div className="bg-slate-900/50 p-1 rounded-xl flex gap-1 border border-white/5 overflow-x-auto no-scrollbar">
                {[
                    { id: 'ALL', label: 'Vše', icon: Wrench },
                    { id: 'MINE', label: 'Moje', icon: User },
                    { id: 'AVAILABLE', label: 'Skladem', icon: CheckCircle },
                    { id: 'ISSUES', label: 'Problémy', icon: AlertTriangle }
                ].map((tab) => (
                    <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id as FilterType)}
                        className={`
                            flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap flex-1 justify-center
                            ${activeTab === tab.id
                                ? 'bg-slate-800 text-white shadow-sm border border-slate-700'
                                : 'text-slate-500 hover:text-slate-300 hover:bg-slate-800/50'
                            }
                        `}
                    >
                        <tab.icon size={14} />
                        {tab.label}
                    </button>
                ))}
            </div>

            {/* Search */}
            <div className="relative">
                <Search className="absolute left-3 top-3 text-slate-500" size={16} />
                <input
                    type="text"
                    placeholder="Hledat..."
                    className="glass-input pl-10 py-2.5 text-sm"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                />
            </div>

            {/* List */}
            <div className="space-y-3 min-h-[300px]">
                {currentTools.length === 0 ? (
                    <div className="text-center py-10 opacity-50">
                        <Wrench size={48} className="mx-auto mb-3 text-slate-600" />
                        <p className="text-slate-500 font-medium">Žádné nástroje nenalezeny</p>
                    </div>
                ) : (
                    currentTools.map(tool => {
                        const holder = team?.find(m => m.id === tool.borrowedBy);
                        const isMyTool = tool.borrowedBy === user.id;

                        return (
                            <div
                                key={tool.id}
                                className={`glass-panel p-4 flex flex-col gap-3 transition-all hover:bg-slate-800/30 ${tool.status === 'Broken' ? 'border-amber-500/20 bg-amber-500/5' : ''} ${tool.status === 'Lost' ? 'border-red-500/20 bg-red-500/5' : ''}`}
                            >
                                <div className="flex justify-between items-center">
                                    <div className="flex items-center gap-3">
                                        <div className={`p-2 rounded-lg ${tool.status === 'Available' ? 'bg-slate-800' : 'bg-slate-900'} border border-white/5`}>
                                            {getToolIcon(tool.type)}
                                        </div>
                                        <div>
                                            <h3 className="font-bold text-sm text-slate-200">{tool.name}</h3>
                                            <div className="mt-1">{getStatusBadge(tool.status, isMyTool ? 'Já' : holder?.name)}</div>
                                        </div>
                                    </div>

                                    {/* Action Button */}
                                    <div className="flex items-center gap-2">
                                        {tool.status === 'Available' && (
                                            <button
                                                onClick={() => handleBorrowCheck(tool)}
                                                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-lg transition-colors shadow-lg shadow-blue-900/20"
                                            >
                                                {isAdmin ? 'Přiřadit' : 'Půjčit'}
                                            </button>
                                        )}
                                        {isMyTool && tool.status === 'Borrowed' && (
                                            <button onClick={() => handleReturn(tool.id)} className="px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold rounded-lg transition-colors flex items-center gap-1">
                                                <RotateCcw size={12} /> Vrátit
                                            </button>
                                        )}
                                        {/* Admin can return anyone's tool */}
                                        {isAdmin && tool.status === 'Borrowed' && !isMyTool && (
                                            <button onClick={() => handleReturn(tool.id)} className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-600/50 text-xs font-bold rounded-lg transition-colors flex items-center gap-1">
                                                <RotateCcw size={12} /> Vrátit
                                            </button>
                                        )}
                                        {(tool.status === 'Broken' || tool.status === 'Lost') && isAdmin && (
                                            <button onClick={() => handleFix(tool.id)} className="px-3 py-1.5 bg-emerald-600/20 hover:bg-emerald-600 hover:text-white text-emerald-400 border border-emerald-600/30 text-xs font-bold rounded-lg transition-all flex items-center gap-1">
                                                <RefreshCw size={12} /> Opravit
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {/* Quick Settings / Issues (Admin or User's tool) */}
                                {(isMyTool || isAdmin) && tool.status !== 'Broken' && tool.status !== 'Lost' && (
                                    <div className="border-t border-white/5 pt-2 flex justify-end">
                                        <button
                                            onClick={() => setManagingTool(managingTool?.id === tool.id ? null : tool)}
                                            className="text-[10px] font-bold text-slate-500 hover:text-slate-300 flex items-center gap-1 px-2 py-1 rounded hover:bg-white/5 transition-colors"
                                        >
                                            <AlertOctagon size={12} /> Nahlásit problém
                                        </button>
                                    </div>
                                )}

                                {/* Issue Manager Popup Inline */}
                                {managingTool?.id === tool.id && (
                                    <div className="bg-slate-950 p-3 rounded-lg border border-white/10 animate-fade-in mt-2 gap-2 flex flex-col">
                                        <p className="text-xs font-bold text-slate-400">Co se stalo s nástrojem?</p>
                                        <div className="flex gap-2">
                                            <button
                                                onClick={() => handleReportIssue(tool.id, 'Broken')}
                                                className="flex-1 py-2 bg-amber-900/30 border border-amber-500/30 text-amber-500 hover:bg-amber-900/50 rounded-lg text-xs font-bold transition-all"
                                            >
                                                Poškozeno
                                            </button>
                                            <button
                                                onClick={() => handleReportIssue(tool.id, 'Lost')}
                                                className="flex-1 py-2 bg-red-900/30 border border-red-500/30 text-red-500 hover:bg-red-900/50 rounded-lg text-xs font-bold transition-all"
                                            >
                                                Ztraceno
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                    })
                )}
            </div>

            {/* Assign Modal (Admin Only) */}
            {assigningTool && (
                <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-sm animate-fade-in">
                    <div className="glass-panel w-full max-w-sm p-6 border animate-slide-up">
                        <h3 className="text-lg font-bold text-white mb-1">Přiřadit nástroj</h3>
                        <p className="text-sm text-slate-400 mb-4">{assigningTool.name}</p>

                        <label className="text-xs font-bold text-slate-500 uppercase block mb-2">Vyberte pracovníka</label>
                        <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                            {team?.map(member => (
                                <button
                                    key={member.id}
                                    onClick={() => setAssignTargetId(member.id)}
                                    className={`w-full flex items-center gap-3 p-3 rounded-xl border transition-all ${assignTargetId === member.id
                                            ? 'bg-blue-600 border-blue-500 text-white'
                                            : 'bg-slate-900/50 border-white/5 text-slate-300 hover:bg-slate-800'
                                        }`}
                                >
                                    <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs ${assignTargetId === member.id ? 'bg-white/20' : 'bg-slate-800'
                                        }`}>
                                        {member.name.charAt(0)}
                                    </div>
                                    <span className="font-bold text-sm">{member.name}</span>
                                    {assignTargetId === member.id && <CheckCircle size={16} className="ml-auto" />}
                                </button>
                            ))}
                        </div>

                        <div className="flex gap-3 mt-6">
                            <button onClick={() => setAssigningTool(null)} className="glass-button flex-1 py-3 text-sm">Zrušit</button>
                            <button
                                onClick={() => handleBorrowConfirm(assigningTool.id, assignTargetId)}
                                disabled={!assignTargetId}
                                className="glass-button-primary flex-1 py-3 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                Potvrdit
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Add Modal */}
            {showAddModal && (
                <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-4 bg-slate-950/90 backdrop-blur-sm animate-fade-in">
                    <div className="glass-panel w-full max-w-sm space-y-5 p-6 border-t border-white/10 sm:border animate-slide-up">
                        <div className="flex justify-between items-center border-b border-white/5 pb-3">
                            <h3 className="text-lg font-bold text-white">Nové nářadí</h3>
                            <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-white p-2">✕</button>
                        </div>

                        <div className="space-y-4">
                            <div>
                                <label className="text-xs font-bold text-slate-400 mb-1 block uppercase">Název</label>
                                <input
                                    className="glass-input bg-slate-900 border-slate-700 focus:border-blue-500"
                                    value={newTool.name}
                                    onChange={e => setNewTool({ ...newTool, name: e.target.value })}
                                    placeholder="Např. Vrtačka Hilti"
                                    autoFocus
                                />
                            </div>

                            <div>
                                <label className="text-xs font-bold text-slate-400 mb-2 block uppercase">Kategorie</label>
                                <div className="grid grid-cols-2 gap-2">
                                    {[
                                        { id: 'PowerTool', label: 'Elektro', icon: Zap },
                                        { id: 'HandTool', label: 'Ruční', icon: Hammer },
                                        { id: 'Battery', label: 'Baterie', icon: Battery },
                                        { id: 'Other', label: 'Jiné', icon: Package }
                                    ].map(type => (
                                        <button
                                            key={type.id}
                                            onClick={() => setNewTool({ ...newTool, type: type.id })}
                                            className={`
                                                flex items-center gap-2 p-3 rounded-xl border text-xs font-bold transition-all justify-center
                                                ${newTool.type === type.id
                                                    ? 'bg-blue-600 border-blue-500 text-white shadow-lg'
                                                    : 'bg-slate-900/50 border-slate-700 text-slate-400 hover:bg-slate-800'
                                                }
                                            `}
                                        >
                                            <type.icon size={16} />
                                            {type.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        <div className="flex gap-3 pt-2">
                            <button onClick={() => setShowAddModal(false)} className="glass-button flex-1 py-3 text-sm">Zrušit</button>
                            <button onClick={handleAddTool} className="glass-button-primary flex-1 py-3 text-sm">Přidat</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ToolsManagement;
