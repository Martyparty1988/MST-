import React, { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { UserProfile, TableStatus, TableType } from '../types';
import { TrendingUp, DollarSign, Clock, Award, Hammer } from 'lucide-react';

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

    if (!stats) return <div className="p-10 text-center text-slate-500">Načítám statistiky...</div>;

    return (
        <div className="space-y-4 pb-24 animate-fade-in p-2">
            <h2 className="text-2xl font-black text-white tracking-tight mb-4">Můj Výkon</h2>

            {/* Total Earnings Card */}
            <div className="glass-panel p-6 bg-gradient-to-br from-indigo-900/50 to-purple-900/50 border-indigo-500/30">
                <div className="flex items-center gap-3 mb-2">
                    <div className="p-2 rounded-full bg-indigo-500/20 text-indigo-300">
                        <DollarSign size={24} />
                    </div>
                    <span className="text-sm font-bold text-indigo-200 uppercase tracking-wider">Výdělek (Tento měsíc)</span>
                </div>
                <div className="text-5xl font-black text-white tracking-tighter">
                    {stats.totalEarnings.toLocaleString('cs-CZ')} <span className="text-lg text-indigo-300 font-medium">Kč</span>
                </div>
            </div>

            {/* Breakdown Grid */}
            <div className="grid grid-cols-2 gap-3">
                {/* Hourly */}
                <div className="glass-panel p-4">
                    <div className="flex items-center gap-2 mb-2 text-slate-400">
                        <Clock size={16} />
                        <span className="text-xs font-bold uppercase">Hodinová mzda</span>
                    </div>
                    <div className="text-xl font-bold text-slate-200">
                        {stats.hourlyEarnings.toLocaleString()} Kč
                    </div>
                    <div className="text-xs text-slate-500 font-medium mt-1">
                        {stats.totalHours} odprac. hodin
                    </div>
                </div>

                {/* Piecework */}
                <div className="glass-panel p-4">
                    <div className="flex items-center gap-2 mb-2 text-emerald-400">
                        <Hammer size={16} />
                        <span className="text-xs font-bold uppercase">Úkolová mzda</span>
                    </div>
                    <div className="text-xl font-bold text-emerald-300">
                        {stats.pieceworkEarnings.toLocaleString()} Kč
                    </div>
                    <div className="text-xs text-slate-500 font-medium mt-1">
                        {stats.finishedTablesCount} hotových stolů
                    </div>
                </div>
            </div>

            {/* Gamification / Motivation */}
            <div className="glass-panel p-5 relative overflow-hidden">
                <div className="absolute top-0 right-0 p-4 opacity-10">
                    <Award size={100} />
                </div>
                <h3 className="text-lg font-bold text-white mb-1">Skvělá práce! 🔥</h3>
                <p className="text-sm text-slate-400 mb-4">
                    Jsi v top 20% montérů tento týden. Jen tak dál!
                </p>

                {/* Progress Bar (Fake data for now) */}
                <div className="w-full bg-slate-800 rounded-full h-2.5 mb-1">
                    <div className="bg-gradient-to-r from-blue-500 to-cyan-400 h-2.5 rounded-full" style={{ width: '75%' }}></div>
                </div>
                <div className="flex justify-between text-[10px] text-slate-500 font-bold uppercase">
                    <span>Junior</span>
                    <span>Senior</span>
                    <span>Master</span>
                </div>
            </div>
        </div>
    );
};

export default Performance;
