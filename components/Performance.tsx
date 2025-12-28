import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { UserProfile, TableStatus, TableType, TeamMember, Project } from '../types';
import { TrendingUp, DollarSign, Clock, Award, Hammer, Zap, Crown, Star, ChevronRight, Medal, Info, History, Target } from 'lucide-react';

interface Props {
    user: UserProfile;
}

const Performance: React.FC<Props> = ({ user }) => {
    const [viewMode, setViewMode] = useState<'month' | 'lifetime'>('month');

    // 1. Get All Necessary Data
    const teamMember = useLiveQuery(() => db.team.get(user.id));
    const allMembers = useLiveQuery(() => db.team.toArray());
    const allTables = useLiveQuery(() => db.projectTables.toArray());
    const allAttendance = useLiveQuery(() => db.attendance.toArray());
    const projects = useLiveQuery(() => db.projects.toArray());

    const stats = useMemo(() => {
        if (!teamMember || !allTables || !allAttendance || !projects || !allMembers) return null;

        const now = new Date();
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

        const calculateStats = (member: TeamMember, isLifetime: boolean) => {
            const memberAttendance = allAttendance.filter(a => a.memberId === member.id);
            const memberTables = allTables.filter(t => t.completedBy === member.id && t.status === TableStatus.Completed);
            const hourlyRate = member.hourlyRate || 0;

            // Hourly Calculation
            let totalHours = 0;
            memberAttendance.forEach(record => {
                const dateParts = record.date.split('-');
                const recordDate = new Date(Number(dateParts[0]), Number(dateParts[1]) - 1, Number(dateParts[2])).getTime();

                if (isLifetime || recordDate >= startOfMonth) {
                    if (record.checkOut && record.checkIn) {
                        totalHours += (record.checkOut - record.checkIn) / 3600000;
                    } else if (!isLifetime && record.checkIn && record.date === now.toISOString().split('T')[0]) {
                        // Include current ongoing shift if looking at month view
                        totalHours += (Date.now() - record.checkIn) / 3600000;
                    }
                }
            });

            const hourlyEarnings = Math.round(totalHours * hourlyRate);

            // Piecework Calculation
            let pieceworkEarnings = 0;
            const tableBreakdown = { [TableType.Small]: 0, [TableType.Medium]: 0, [TableType.Large]: 0 };

            memberTables.forEach(table => {
                const project = projects.find(p => p.id === table.projectId);
                if (project && (isLifetime || (table.completedAt && table.completedAt >= startOfMonth))) {
                    tableBreakdown[table.type]++;
                    const prices = project.tablePrices || { small: 0, medium: 0, large: 0 };
                    if (table.type === TableType.Small) pieceworkEarnings += prices.small;
                    else if (table.type === TableType.Medium) pieceworkEarnings += prices.medium;
                    else if (table.type === TableType.Large) pieceworkEarnings += prices.large;
                }
            });

            const finishedTablesCount = tableBreakdown[TableType.Small] + tableBreakdown[TableType.Medium] + tableBreakdown[TableType.Large];

            return {
                memberId: member.id,
                memberName: member.name,
                totalEarnings: hourlyEarnings + pieceworkEarnings,
                hourlyEarnings,
                pieceworkEarnings,
                totalHours: totalHours.toFixed(1),
                finishedTablesCount,
                tableBreakdown
            };
        };

        const myMonthStats = calculateStats(teamMember, false);
        const myLifetimeStats = calculateStats(teamMember, true);

        // Leaderboard based on current view mode
        const leaderBoard = allMembers
            .map(m => calculateStats(m, viewMode === 'lifetime'))
            .sort((a, b) => b.totalEarnings - a.totalEarnings);

        return {
            me: viewMode === 'lifetime' ? myLifetimeStats : myMonthStats,
            lifetime: myLifetimeStats,
            leaderBoard
        };

    }, [teamMember, allMembers, allTables, allAttendance, projects, viewMode]);

    if (!stats) return (
        <div className="flex flex-col items-center justify-center p-20 space-y-4">
            <div className="w-12 h-12 border-4 border-blue-500/20 border-t-blue-500 rounded-full animate-spin"></div>
            <p className="text-slate-500 font-medium animate-pulse">Připravuji tvé statistiky...</p>
        </div>
    );

    const { me, lifetime, leaderBoard } = stats;

    // Rank System Config
    const ranks = [
        { name: 'Nováček', min: 0, color: 'text-slate-400', bg: 'bg-slate-500/10', border: 'border-slate-500/20', icon: <Star size={16} /> },
        { name: 'Zkušený', min: 25000, color: 'text-blue-400', bg: 'bg-blue-500/10', border: 'border-blue-500/20', icon: <Zap size={16} /> },
        { name: 'Profík', min: 75000, color: 'text-purple-400', bg: 'bg-purple-500/10', border: 'border-purple-500/20', icon: <Award size={16} /> },
        { name: 'Mistr', min: 200000, color: 'text-amber-400', bg: 'bg-amber-500/10', border: 'border-amber-500/20', icon: <Crown size={16} /> }
    ];

    // Rank is always calculated from LIFETIME earnings for prestige
    const currentRankIndex = [...ranks].reverse().findIndex(r => lifetime.totalEarnings >= r.min);
    const currentRank = ranks[ranks.length - 1 - currentRankIndex] || ranks[0];
    const nextRank = ranks[ranks.indexOf(currentRank) + 1];

    const progressToNext = nextRank
        ? Math.min(((lifetime.totalEarnings - currentRank.min) / (nextRank.min - currentRank.min)) * 100, 100)
        : 100;

    const remainingToNext = nextRank ? nextRank.min - lifetime.totalEarnings : 0;

    return (
        <div className="space-y-6 pb-24 animate-fade-in p-1">
            <header className="flex flex-col gap-4">
                <div className="flex justify-between items-start">
                    <div>
                        <h2 className="text-2xl font-black tracking-tight flex items-center gap-2">
                            Výkon a Hodnosti
                        </h2>
                        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mt-1">
                            Sleduj svůj progres a odměny
                        </p>
                    </div>
                    <div className={`px-3 py-1.5 rounded-xl border flex items-center gap-2 text-xs font-black uppercase tracking-tight ${currentRank.bg} ${currentRank.color} ${currentRank.border} shadow-sm`}>
                        {currentRank.icon}
                        {currentRank.name}
                    </div>
                </div>

                {/* Switcher */}
                <div className="flex bg-slate-800/50 p-1 rounded-xl border border-white/5">
                    <button
                        onClick={() => setViewMode('month')}
                        className={`flex-1 py-2 text-[10px] font-black uppercase tracking-wider rounded-lg transition-all ${viewMode === 'month' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-500 hover:text-slate-300'}`}
                    >
                        Tento měsíc
                    </button>
                    <button
                        onClick={() => setViewMode('lifetime')}
                        className={`flex-1 py-2 text-[10px] font-black uppercase tracking-wider rounded-lg transition-all ${viewMode === 'lifetime' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-500 hover:text-slate-300'}`}
                    >
                        Celkově
                    </button>
                </div>
            </header>

            {/* Main Earnings Card */}
            <div className="glass-panel p-6 bg-gradient-to-br from-blue-600/20 via-transparent to-indigo-600/20 border-blue-500/30">
                <div className="flex justify-between items-center mb-4">
                    <div className="p-2 bg-blue-500/20 rounded-lg border border-blue-500/30">
                        <DollarSign className="text-blue-400" size={20} />
                    </div>
                    <div className="text-[10px] font-black text-slate-500 uppercase tracking-widest bg-slate-900/50 px-2 py-1 rounded-md border border-white/5">
                        {viewMode === 'month' ? 'Výplatní termín' : 'Celkový kariérní výdělek'}
                    </div>
                </div>

                <div className="space-y-1">
                    <div className="flex items-baseline gap-2">
                        <span className="text-5xl font-black tracking-tighter text-white">
                            {me.totalEarnings.toLocaleString('cs-CZ')}
                        </span>
                        <span className="text-xl font-bold text-blue-400">Kč</span>
                    </div>
                    <p className="text-xs font-medium text-slate-500">
                        {viewMode === 'month' ? 'Předpokládaná částka k vyplacení' : 'Odpracováno celkem'}
                    </p>
                </div>

                <div className="mt-8 pt-6 border-t border-white/5 space-y-4">
                    <div className="flex justify-between items-end">
                        <div className="flex items-center gap-2">
                            <Target size={14} className="text-indigo-400" />
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                                Pokrok k hodnosti {nextRank?.name || 'MISTR'}
                            </span>
                        </div>
                        <span className="text-xs font-black text-white">{Math.round(progressToNext)}%</span>
                    </div>
                    <div className="h-3 w-full bg-slate-900/80 rounded-full overflow-hidden p-0.5 border border-white/5">
                        <div
                            className="h-full bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-500 rounded-full transition-all duration-1000 ease-out relative shadow-[0_0_10px_rgba(99,102,241,0.5)]"
                            style={{ width: `${progressToNext}%` }}
                        >
                            <div className="absolute inset-0 bg-white/20 animate-pulse"></div>
                        </div>
                    </div>
                    {remainingToNext > 0 && (
                        <div className="flex items-center gap-2 text-[10px] text-slate-500 italic">
                            <Info size={12} />
                            Zbývá vyrobit hodnotu <span className="text-white font-bold">{remainingToNext.toLocaleString()} Kč</span> pro nový rank
                        </div>
                    )}
                </div>
            </div>

            {/* Dynamic Stats Grid */}
            <div className="grid grid-cols-2 gap-3">
                <div className="glass-panel p-4 border-slate-700/50 hover:border-blue-500/30 transition-colors">
                    <div className="flex items-center gap-2 mb-3">
                        <div className="w-8 h-8 rounded-lg bg-blue-500/10 flex items-center justify-center text-blue-400">
                            <Clock size={16} />
                        </div>
                        <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Docházka</span>
                    </div>
                    <div className="text-xl font-black text-white">{me.hourlyEarnings.toLocaleString()} Kč</div>
                    <div className="text-[10px] text-slate-500 font-bold mt-1">{me.totalHours} hod. celkem</div>
                </div>

                <div className="glass-panel p-4 border-slate-700/50 hover:border-emerald-500/30 transition-colors">
                    <div className="flex items-center gap-2 mb-3">
                        <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-400">
                            <Hammer size={16} />
                        </div>
                        <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Úkolovka</span>
                    </div>
                    <div className="text-xl font-black text-white">{me.pieceworkEarnings.toLocaleString()} Kč</div>
                    <div className="text-[10px] text-slate-500 font-bold mt-1">{me.finishedTablesCount} stolů celkem</div>
                </div>
            </div>

            {/* Piecework Details */}
            <section className="glass-panel p-5 bg-slate-900/30">
                <h3 className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                    <History size={14} /> Rozpis dokončených stolů
                </h3>
                <div className="space-y-3">
                    {[TableType.Small, TableType.Medium, TableType.Large].map(type => (
                        <div key={type} className="flex items-center justify-between group">
                            <div className="flex items-center gap-3">
                                <div className={`w-10 h-10 rounded-xl flex items-center justify-center border font-black text-sm shadow-inner transition-all group-hover:scale-110 ${type === TableType.Small ? 'bg-slate-800 text-slate-400 border-slate-700' :
                                        type === TableType.Medium ? 'bg-blue-900/40 text-blue-400 border-blue-800/50' :
                                            'bg-amber-900/40 text-amber-400 border-amber-800/50'
                                    }`}>
                                    {type}
                                </div>
                                <div>
                                    <div className="text-xs font-bold text-white">Stůl typ {type}</div>
                                    <div className="text-[10px] text-slate-500">{me.tableBreakdown[type]} ks dokončeno</div>
                                </div>
                            </div>
                            <div className="text-right">
                                <div className="text-xs font-black text-slate-300">
                                    {/* Calculated as a rough estimate since projects have different prices, 
                                        but we show the total for this type */}
                                    {/* We'll just show the count in a nice way if we don't want to store per-type earnings in memory */}
                                    <div className="px-2 py-0.5 rounded bg-white/5 border border-white/5 font-mono">
                                        x {me.tableBreakdown[type]}
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </section>

            {/* Roadmap of Ranks */}
            <section className="glass-panel p-5 overflow-hidden">
                <h3 className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-6 flex items-center gap-2">
                    <Medal size={14} /> Kariérní Roadmapa
                </h3>
                <div className="relative space-y-6">
                    {/* Vertical Line */}
                    <div className="absolute left-[19px] top-2 bottom-2 w-0.5 bg-slate-800"></div>

                    {ranks.map((r, idx) => {
                        const isUnlocked = lifetime.totalEarnings >= r.min;
                        const isCurrent = currentRank.name === r.name;

                        return (
                            <div key={r.name} className={`relative flex items-center gap-4 transition-all duration-500 ${isUnlocked ? 'opacity-100' : 'opacity-40 grayscale'}`}>
                                <div className={`z-10 w-10 h-10 rounded-xl flex items-center justify-center border shadow-lg transition-transform ${isCurrent ? 'scale-110 ring-2 ring-blue-500 ring-offset-4 ring-offset-[#020617] bg-blue-600 border-blue-400 text-white' :
                                        isUnlocked ? `bg-slate-800 border-slate-600 ${r.color}` :
                                            'bg-slate-900 border-slate-800 text-slate-700'
                                    }`}>
                                    {isUnlocked ? <Star size={18} fill={isCurrent ? 'white' : 'currentColor'} /> : <Star size={18} />}
                                </div>
                                <div className="flex-1">
                                    <div className="flex items-center gap-2">
                                        <span className={`text-sm font-black ${isCurrent ? 'text-white' : 'text-slate-300'}`}>{r.name}</span>
                                        {isCurrent && <span className="text-[8px] px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30 font-black uppercase tracking-tighter">Aktuální</span>}
                                    </div>
                                    <div className="text-[10px] font-bold text-slate-500">
                                        {isUnlocked ? 'Odemčeno' : `Vyžaduje výdělek ${r.min.toLocaleString()} Kč`}
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </section>

            {/* Premium Leaderboard */}
            <section className="glass-panel p-5 bg-gradient-to-b from-transparent to-white/[0.02]">
                <div className="flex justify-between items-center mb-6">
                    <h3 className="text-[10px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-2">
                        <TrendingUp size={14} /> Legendy Týmu
                    </h3>
                    <div className="text-[9px] font-bold text-slate-400 italic">
                        Stav k: {new Date().toLocaleDateString('cs-CZ')}
                    </div>
                </div>

                <div className="space-y-2">
                    {leaderBoard.slice(0, 5).map((entry, index) => (
                        <div
                            key={entry.memberId}
                            className={`group flex items-center justify-between p-3 rounded-xl transition-all duration-300 ${entry.memberId === user.id
                                    ? 'bg-blue-600/10 border border-blue-500/20 shadow-[0_0_15px_rgba(59,130,246,0.1)]'
                                    : 'hover:bg-white/5 border border-transparent'
                                }`}
                        >
                            <div className="flex items-center gap-3">
                                <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-black text-xs transition-transform group-hover:scale-110 ${index === 0 ? 'bg-gradient-to-br from-amber-300 to-amber-600 text-amber-950 shadow-lg' :
                                        index === 1 ? 'bg-gradient-to-br from-slate-200 to-slate-400 text-slate-800' :
                                            index === 2 ? 'bg-gradient-to-br from-orange-400 to-orange-700 text-orange-950' :
                                                'bg-slate-800 text-slate-500'
                                    }`}>
                                    {index + 1}
                                </div>
                                <div>
                                    <div className={`text-xs font-black ${entry.memberId === user.id ? 'text-blue-400' : 'text-white'}`}>
                                        {entry.memberName} {entry.memberId === user.id && '✨'}
                                    </div>
                                    <div className="text-[9px] font-bold text-slate-500">
                                        {entry.finishedTablesCount} stolů • {entry.totalHours} hod.
                                    </div>
                                </div>
                            </div>
                            <div className="text-right">
                                <div className="text-sm font-black text-white leading-none">
                                    {entry.totalEarnings.toLocaleString()}
                                </div>
                                <div className="text-[9px] font-bold text-slate-500 mt-1">Kč</div>
                            </div>
                        </div>
                    ))}
                </div>

                <div className="mt-6 flex justify-center">
                    <button className="text-[10px] font-black text-blue-500 uppercase tracking-widest flex items-center gap-1 hover:text-blue-400 transition-colors">
                        Zobrazit kompletní žebříček <ChevronRight size={12} />
                    </button>
                </div>
            </section>
        </div>
    );
};

export default Performance;


