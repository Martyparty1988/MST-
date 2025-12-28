import React, { useState } from 'react';









import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { Tool, UserProfile } from '../types';
import { Wrench, User, RotateCcw, Plus, Search } from 'lucide-react';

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

    return (
        <div className="space-y-4 pb-24 animate-fade-in p-2">
            <div className="flex justify-between items-center mb-2">
                <h2 className="text-2xl font-black text-white tracking-tight">Nářadí</h2>
                <button
                    onClick={() => setShowAddModal(true)}
                    className="p-2 bg-blue-600 rounded-lg text-white shadow-lg shadow-blue-600/20 active:scale-95 transition-transform"
                >
                    <Plus size={20} />
                </button>
            </div>

            {/* Search */}
            <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
                <input
                    type="text"
                    placeholder="Hledat vrtačku..."
                    className="glass-input pl-10"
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
                        <div key={tool.id} className="glass-panel p-4 flex justify-between items-center">
                            <div>
                                <div className="flex items-center gap-2">
                                    <Wrench size={16} className={tool.status === 'Available' ? 'text-emerald-400' : 'text-slate-500'} />
                                    <span className={`font-bold ${tool.status === 'Available' ? 'text-slate-200' : 'text-slate-400'}`}>
                                        {tool.name}
                                    </span>
                                </div>
                                <div className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                                    {tool.status === 'Available' ? (
                                        <span className="text-emerald-500 font-bold">K dispozici</span>
                                    ) : (
                                        <>
                                            <User size={12} />
                                            <span className={isMyTool ? 'text-blue-400 font-bold' : ''}>
                                                {isMyTool ? 'Mám půjčeno já' : (holder?.name || 'Někdo má půjčeno')}
                                            </span>
                                        </>
                                    )}
                                </div>
                            </div>

                            {/* Actions */}
                            <div>
                                {tool.status === 'Available' && (
                                    <button
                                        onClick={() => handleBorrow(tool.id)}
                                        className="px-3 py-1.5 text-xs font-bold bg-blue-600/20 text-blue-400 border border-blue-500/30 rounded-lg hover:bg-blue-600 hover:text-white transition-all"
                                    >
                                        Půjčit si
                                    </button>
                                )}
                                {isMyTool && (
                                    <button
                                        onClick={() => handleReturn(tool.id)}
                                        className="px-3 py-1.5 text-xs font-bold bg-rose-600/20 text-rose-400 border border-rose-500/30 rounded-lg hover:bg-rose-600 hover:text-white transition-all flex items-center gap-1"
                                    >
                                        <RotateCcw size={12} /> Vrátit
                                    </button>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Add Modal (Simple overlay) */}
            {showAddModal && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                    <div className="glass-panel p-6 w-full max-w-sm space-y-4">
                        <h3 className="text-lg font-bold text-white">Přidat nářadí</h3>

                        <div>
                            <label className="text-xs text-slate-400 mb-1 block">Název</label>
                            <input
                                className="glass-input"
                                value={newTool.name}
                                onChange={e => setNewTool({ ...newTool, name: e.target.value })}
                                placeholder="Např. Aku Vrtačka Makita"
                            />
                        </div>

                        <div>
                            <label className="text-xs text-slate-400 mb-1 block">Typ</label>
                            <select
                                className="glass-input bg-slate-900"
                                value={newTool.type}
                                onChange={e => setNewTool({ ...newTool, type: e.target.value })}
                            >
                                <option value="PowerTool">Elektrické</option>
                                <option value="HandTool">Ruční</option>
                                <option value="Other">Ostatní</option>
                            </select>
                        </div>

                        <div className="flex gap-2 pt-2">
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
