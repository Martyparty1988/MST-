import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { Tool, UserProfile } from '../types';
import { Wrench, User, RotateCcw, Plus, Search, Zap, Hammer, Package, AlertCircle, CheckCircle } from 'lucide-react';

interface Props {
    user: UserProfile;
}

const ToolsManagement: React.FC<Props> = ({ user }) => {
    const tools = useLiveQuery(() => db.tools.toArray());
    const team = useLiveQuery(() => db.team.toArray());
    const [filter, setFilter] = useState('');
    const [showAddModal, setShowAddModal] = useState(false);

    // Form State
    const [newTool, setNewTool] = useState({ name: '', type: 'PowerTool', notes: '' });

    const handleBorrow = async (toolId: string) => {
        // Assign to current user
        await db.tools.update(toolId, {
            status: 'Borrowed',
            borrowedBy: user.id,
            borrowedAt: Date.now()
        });

        // Add to Sync Queue
        await db.syncQueue.add({
            action: 'UPDATE_TOOL',
            payload: { id: toolId, status: 'Borrowed', borrowedBy: user.id, borrowedAt: Date.now() },
            timestamp: Date.now(),
            status: 'PENDING'
        });
    };

    const handleReturn = async (toolId: string) => {
        await db.tools.update(toolId, {
            status: 'Available',
            borrowedBy: undefined,
            borrowedAt: undefined
        });

        // Add to Sync Queue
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

    const filteredTools = tools?.filter(t => t.name.toLowerCase().includes(filter.toLowerCase()));

    // Helper for Visuals
    const getToolIcon = (type: string) => {
        if (type === 'PowerTool') return <Zap size={16} className="text-amber-400" />;
        if (type === 'HandTool') return <Hammer size={16} className="text-emerald-400" />;
        return <Package size={16} className="text-slate-400" />;
    };

    const getToolColor = (type: string) => {
        if (type === 'PowerTool') return 'border-amber-500/50';
        if (type === 'HandTool') return 'border-emerald-500/50';
        return 'border-slate-500/50';
    };

    return (
        <div className="space-y-4 pb-24 animate-fade-in p-2">
            <div className="flex justify-between items-center mb-2">
                <h2 className="text-2xl font-black text-white tracking-tight flex items-center gap-2">
                    <Wrench className="text-blue-500" /> Nářadí
                </h2>
                <button
                    onClick={() => setShowAddModal(true)}
                    className="p-3 bg-blue-600 rounded-xl text-white shadow-lg shadow-blue-600/30 active:scale-95 transition-transform hover:bg-blue-500"
                >
                    <Plus size={20} strokeWidth={3} />
                </button>
            </div>

            {/* Search - Premium Input */}
            <div className="relative group">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <Search className="text-slate-500 group-focus-within:text-blue-400 transition-colors" size={18} />
                </div>
                <input
                    type="text"
                    placeholder="Hledat vrtačku, pilu..."
                    className="glass-input pl-12 bg-slate-900/50 focus:bg-slate-900"
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                />
            </div>

            {/* Tools List */}
            <div className="space-y-3">
                {filteredTools?.map(tool => {
                    const holder = team?.find(m => m.id === tool.borrowedBy);
                    const isMyTool = tool.borrowedBy === user.id;

                    return (
                        <div key={tool.id} className={`glass-panel p-4 flex justify-between items-center border-l-[3px] ${getToolColor(tool.type)}`}>
                            <div className="flex-1">
                                <div className="flex items-center gap-2 mb-1">
                                    <div className="p-1.5 rounded-md bg-white/5">
                                        {getToolIcon(tool.type)}
                                    </div>
                                    <span className={`font-bold text-sm ${tool.status === 'Available' ? 'text-slate-200' : 'text-slate-400'}`}>
                                        {tool.name}
                                    </span>
                                </div>

                                <div className="text-xs text-slate-500 flex items-center gap-2 pl-9">
                                    {tool.status === 'Available' ? (
                                        <div className="flex items-center gap-1 text-emerald-400">
                                            <CheckCircle size={10} />
                                            <span className="font-semibold">Skladem</span>
                                        </div>
                                    ) : (
                                        <div className="flex items-center gap-1 text-amber-500/80">
                                            <User size={10} />
                                            <span className={isMyTool ? 'font-bold text-blue-400' : ''}>
                                                {isMyTool ? 'Mám půjčeno já' : (holder?.name || 'Vypůjčeno')}
                                            </span>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Actions */}
                            <div className="pl-4">
                                {tool.status === 'Available' && (
                                    <button
                                        onClick={() => handleBorrow(tool.id)}
                                        className="px-4 py-2 text-xs font-bold bg-blue-500/10 text-blue-400 border border-blue-500/20 rounded-xl hover:bg-blue-500 hover:text-white transition-all"
                                    >
                                        Půjčit
                                    </button>
                                )}
                                {isMyTool && (
                                    <button
                                        onClick={() => handleReturn(tool.id)}
                                        className="px-4 py-2 text-xs font-bold bg-rose-500/10 text-rose-400 border border-rose-500/20 rounded-xl hover:bg-rose-500 hover:text-white transition-all flex items-center gap-1"
                                    >
                                        <RotateCcw size={12} /> Vrátit
                                    </button>
                                )}
                                {!isMyTool && tool.status !== 'Available' && (
                                    <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center opacity-50">
                                        <User size={14} className="text-slate-500" />
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Add Modal (Glass Overlay) */}
            {showAddModal && (
                <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in">
                    <div className="glass-panel w-full max-w-sm space-y-5 p-6 border-t border-white/10 sm:border animate-slide-up">
                        <div className="flex justify-between items-center border-b border-white/5 pb-3">
                            <h3 className="text-lg font-bold text-white">Přidat nové nářadí</h3>
                            <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-white p-2">✕</button>
                        </div>

                        <div className="space-y-3">
                            <div>
                                <label className="text-xs font-bold text-slate-400 mb-1.5 block uppercase tracking-wider">Název</label>
                                <input
                                    className="glass-input bg-slate-900 border-slate-700 focus:border-blue-500"
                                    value={newTool.name}
                                    onChange={e => setNewTool({ ...newTool, name: e.target.value })}
                                    placeholder="Např. Aku Vrtačka Makita"
                                    autoFocus
                                />
                            </div>

                            <div>
                                <label className="text-xs font-bold text-slate-400 mb-1.5 block uppercase tracking-wider">Typ</label>
                                <div className="grid grid-cols-3 gap-2">
                                    {['PowerTool', 'HandTool', 'Other'].map(type => (
                                        <button
                                            key={type}
                                            onClick={() => setNewTool({ ...newTool, type })}
                                            className={`p-3 rounded-xl border text-xs font-bold transition-all ${newTool.type === type
                                                    ? 'bg-blue-600 border-blue-500 text-white shadow-lg shadow-blue-900/50'
                                                    : 'bg-slate-900/50 border-slate-700 text-slate-400 hover:bg-slate-800'
                                                }`}
                                        >
                                            {type === 'PowerTool' && 'Elektrické'}
                                            {type === 'HandTool' && 'Ruční'}
                                            {type === 'Other' && 'Ostatní'}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        <div className="flex gap-3 pt-2">
                            <button
                                onClick={() => setShowAddModal(false)}
                                className="glass-button flex-1 py-3.5 text-sm hover:bg-white/5"
                            >
                                Zrušit
                            </button>
                            <button
                                onClick={handleAddTool}
                                className="glass-button-primary flex-1 py-3.5 text-sm shadow-xl shadow-blue-600/20"
                            >
                                Přidat do skladu
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ToolsManagement;
