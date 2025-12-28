import React, { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { UserProfile, TableStatus, TableType } from '../types';
import { TrendingUp, DollarSign, Clock, Award, Hammer, Zap, Crown, Star } from 'lucide-react';

interface Props {
    user: UserProfile;
}

const Performance: React.FC<Props> = ({ user }) => {
    // 1. Get User Data & Team Data
    const teamMember = useLiveQuery(() => db.team.get(user.id));
    const allTables = useLiveQuery(() => db.projectTables.toArray());
    const attendance = useLiveQuery(() => db.attendance.where('memberId').equals(user.id).toArray());
    const projects = useLiveQuery(() => db.projects.toArray());

    const stats = useMemo(() => {
        if (!teamMember || !allTables || !attendance || !projects) return null;

        const hourlyRate = teamMember.hourlyRate || 0;

        // --- Calculate Hours Worked (This Month) ---
        const now = new Date();
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

        let totalHours = 0;
        attendance.forEach(record => {
            // For simplicity, considering records from this month
            const dateParts = record.date.split('-'); // YYYY-MM-DD
            const recordDate = new Date(Number(dateParts[0]), Number(dateParts[1]) - 1, Number(dateParts[2])).getTime();

            if (recordDate >= startOfMonth) {
                if (record.checkOut && record.checkIn) {
                    totalHours += (record.checkOut - record.checkIn) / 3600000;
                } else if (record.checkIn && record.date === now.toISOString().split('T')[0]) {
                    // Still working today, calculate until now
                    totalHours += (Date.now() - record.checkIn) / 3600000;
                }
            }
        });

        const hourlyEarnings = Math.round(totalHours * hourlyRate);

        // --- Calculate Piecework (Tables) ---
        let finishedTablesCount = 0;
        let pieceworkEarnings = 0;

        const myTables = allTables.filter(t => t.completedBy === user.id && t.status === TableStatus.Completed);

        myTables.forEach(table => {
            const project = projects.find(p => p.id === table.projectId);
            if (project && table.completedAt && table.completedAt >= startOfMonth) {
                finishedTablesCount++;
                const prices = project.tablePrices || { small: 0, medium: 0, large: 0 };

                if (table.type === TableType.Small) pieceworkEarnings += prices.small;
                else if (table.type === TableType.Medium) pieceworkEarnings += prices.medium;
                else if (table.type === TableType.Large) pieceworkEarnings += prices.large;
            }
        });

        const totalEarnings = hourlyEarnings + pieceworkEarnings;

        return {
            totalHours: totalHours.toFixed(1),
            hourlyEarnings,
            finishedTablesCount,
            pieceworkEarnings,
            totalEarnings
        };

    }, [teamMember, allTables, attendance, projects, user.id]);

    if (!stats) return <div className="p-10 text-center text-slate-500 animate-pulse">Načítám statistiky...</div>;

    // Gamification Logic
    const targetEarnings = 40000; // Monthly Target
    const progressPercent = Math.min((stats.totalEarnings / targetEarnings) * 100, 100);

    let rankName = 'Nováček';
    let rankColor = 'text-slate-400';
    if (stats.totalEarnings > 10000) { rankName = 'Zkušený'; rankColor = 'text-blue-400'; }
    if (stats.totalEarnings > 25000) { rankName = 'Profík'; rankColor = 'text-purple-400'; }
    if (stats.totalEarnings > 40000) { rankName = 'Mistr'; rankColor = 'text-amber-400'; }

    return (
        <div className="space-y-4 pb-24 animate-fade-in p-2">
            <h2 className="text-2xl font-black text-white tracking-tight mb-4 flex items-center gap-2">
                <Crown className="text-amber-400" size={24} fill="currentColor" />
                Můj Výkon
            </h2>

            {/* Total Earnings Card - Premium */}
            <div className="glass-panel p-6 bg-gradient-to-br from-indigo-900/40 to-purple-900/40 border-indigo-500/30 relative overflow-hidden">
                <div className="absolute -right-4 -top-4 opacity-10 rotate-12">
                    <DollarSign size={100} />
                </div>

                <div className="relative z-10">
                    <div className="flex items-center gap-3 mb-2">
                        <div className="p-2 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                            <DollarSign size={20} />
                        </div>
                        <span className="text-xs font-bold text-indigo-200 uppercase tracking-wider">Výdělek (Tento měsíc)</span>
                    </div>
                    <div className="text-5xl font-black text-white tracking-tighter drop-shadow-xl">
                        {stats.totalEarnings.toLocaleString('cs-CZ')} <span className="text-xl text-indigo-300 font-medium">Kč</span>
                    </div>
                </div>
            </div>

            {/* Breakdown Grid */}
            <div className="grid grid-cols-2 gap-3">
                {/* Hourly */}
                <div className="glass-panel p-4 hover:bg-slate-800/50 transition-colors">
                    <div className="flex items-center gap-2 mb-3 text-slate-400">
                        <Clock size={16} />
                        <span className="text-[10px] font-bold uppercase tracking-widest">Hodinová mzda</span>
                    </div>
                    <div className="text-2xl font-bold text-slate-200">
                        {stats.hourlyEarnings.toLocaleString()} Kč
                    </div>
                    <div className="text-xs text-slate-500 font-medium mt-1">
                        {stats.totalHours} hod.
                    </div>
                </div>

                {/* Piecework */}
                <div className="glass-panel p-4 hover:bg-slate-800/50 transition-colors">
                    <div className="flex items-center gap-2 mb-3 text-emerald-400">
                        <Hammer size={16} />
                        <span className="text-[10px] font-bold uppercase tracking-widest">Úkolová mzda</span>
                    </div>
                    <div className="text-2xl font-bold text-emerald-300">
                        {stats.pieceworkEarnings.toLocaleString()} Kč
                    </div>
                    <div className="text-xs text-slate-500 font-medium mt-1">
                        {stats.finishedTablesCount} stolů
                    </div>
                </div>
            </div>

            {/* Gamification / Motivation - Animated */}
            <div className="glass-panel p-6 relative overflow-hidden bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-900/40 border-indigo-500/20">
                <div className="absolute top-0 right-0 p-4 opacity-10 animate-pulse-slow">
                    <Award size={120} />
                </div>

                <div className="relative z-10">
                    <div className="flex justify-between items-end mb-4">
                        <div>
                            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Aktuální Rank</span>
                            <div className={`text-2xl font-black ${rankColor} flex items-center gap-2 mt-1 drop-shadow-lg`}>
                                <Star size={20} fill="currentColor" className="opacity-80" />
                                {rankName}
                            </div>
                        </div>
                        <div className="text-right">
                            <div className="text-[10px] font-bold text-slate-500 uppercase">Level Progress</div>
                            <div className="text-xl font-bold text-white">{Math.round(progressPercent)}%</div>
                        </div>
                    </div>

                    {/* Progress Bar */}
                    <div className="w-full bg-slate-950/50 rounded-full h-3 p-[2px] border border-white/5">
                        <div
                            className="bg-gradient-to-r from-blue-600 via-indigo-500 to-purple-500 h-full rounded-full shadow-[0_0_15px_rgba(99,102,241,0.5)] transition-all duration-1000 ease-out relative overflow-hidden"
                            style={{ width: `${progressPercent}%` }}
                        >
                            <div className="animate-shimmer"></div>
                        </div>
                    </div>

                    <div className="mt-4 flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                        <div className={`px-2 py-1 rounded text-[10px] font-bold border ${stats.totalEarnings > 0 ? 'bg-blue-500/20 text-blue-300 border-blue-500/30' : 'bg-slate-800 text-slate-500 border-slate-700'}`}>
                            NOVÁČEK
                        </div>
                        <div className={`px-2 py-1 rounded text-[10px] font-bold border ${stats.totalEarnings > 10000 ? 'bg-purple-500/20 text-purple-300 border-purple-500/30' : 'bg-slate-800 text-slate-500 border-slate-700'}`}>
                            ZKUŠENÝ
                        </div>
                        <div className={`px-2 py-1 rounded text-[10px] font-bold border ${stats.totalEarnings > 25000 ? 'bg-amber-500/20 text-amber-300 border-amber-500/30' : 'bg-slate-800 text-slate-500 border-slate-700'}`}>
                            MISTR
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Performance;
