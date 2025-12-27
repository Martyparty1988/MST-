import React, { useState, useEffect } from 'react';
import { db } from '../db';
import { useLiveQuery } from 'dexie-react-hooks';
import { 
    Sun, CloudRain, Wind, AlertTriangle, 
    CheckCircle, Users, Activity, ArrowRight,
    TrendingUp, Calendar
} from 'lucide-react';
import { UserProfile, TableStatus } from '../types';

interface Props {
    user: UserProfile;
    onNavigate: (page: 'projects' | 'team' | 'data') => void;
}

const Dashboard: React.FC<Props> = ({ user, onNavigate }) => {
    // Mock Weather Data (In real app, fetch from OpenWeatherMap API)
    const [weather] = useState({ temp: 22, condition: 'Slunečno', wind: 12 });

    // Live Queries for Real-time Monitoring
    const projects = useLiveQuery(() => db.projects.toArray());
    // Fixed: Compare isActive with boolean true, not string 'true'
    const team = useLiveQuery(() => db.team.where('isActive').equals(true).toArray());
    const issues = useLiveQuery(() => db.projectTables.where('status').equals(TableStatus.Issue).toArray());
    const attendanceToday = useLiveQuery(() => {
        const today = new Date().toISOString().split('T')[0];
        return db.attendance.where('date').equals(today).toArray();
    });

    const activeIssuesCount = issues?.length || 0;
    const activeProjectsCount = projects?.length || 0;
    const activeTeamCount = attendanceToday?.filter(a => a.type === 'Work' && !a.checkOut).length || 0;

    return (
        <div className="space-y-4 pb-24 animate-fade-in">
            {/* Header / Welcome */}
            <div className="flex justify-between items-center px-2 pt-2">
                <div>
                    <h2 className="text-2xl font-black text-white tracking-tight">Přehled</h2>
                    <p className="text-slate-400 text-xs font-bold uppercase tracking-wider">
                        Vítej zpět, {user.name.split(' ')[0]}
                    </p>
                </div>
                <div className="w-10 h-10 rounded-full bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400 shadow-[0_0_15px_rgba(59,130,246,0.2)]">
                    <Activity size={20} />
                </div>
            </div>

            {/* 1. WEATHER WIDGET (MUST HAVE) */}
            <div className="glass-panel p-5 relative overflow-hidden group">
                {/* Background Decor */}
                <div className="absolute -right-4 -top-4 w-24 h-24 bg-yellow-500/10 rounded-full blur-2xl group-hover:bg-yellow-500/20 transition-all"></div>
                
                <div className="flex justify-between items-start relative z-10">
                    <div>
                        <div className="flex items-center gap-2 mb-1">
                            <Sun className="text-yellow-400" size={24} />
                            <span className="text-lg font-bold text-white">Praha, staveniště</span>
                        </div>
                        <div className="text-4xl font-black text-white tracking-tighter">
                            {weather.temp}°C
                        </div>
                        <p className="text-slate-400 text-sm font-medium">{weather.condition}</p>
                    </div>
                    
                    <div className="text-right space-y-1">
                        <div className="flex items-center justify-end gap-1 text-slate-400 text-xs font-bold">
                            <Wind size={12} /> {weather.wind} km/h
                        </div>
                        <div className="flex items-center justify-end gap-1 text-slate-400 text-xs font-bold">
                            <CloudRain size={12} /> 0%
                        </div>
                    </div>
                </div>
            </div>

            {/* 2. REAL-TIME STATS (Dashboard Cards) */}
            <div className="grid grid-cols-2 gap-3">
                {/* Active Issues Alert */}
                <div 
                    onClick={() => onNavigate('projects')}
                    className={`glass-panel p-4 border-l-4 ${activeIssuesCount > 0 ? 'border-l-rose-500 bg-rose-900/10' : 'border-l-emerald-500'} cursor-pointer active:scale-95 transition-all`}
                >
                    <div className="flex justify-between items-start mb-2">
                        <div className={`p-2 rounded-lg ${activeIssuesCount > 0 ? 'bg-rose-500/20 text-rose-400' : 'bg-emerald-500/20 text-emerald-400'}`}>
                            {activeIssuesCount > 0 ? <AlertTriangle size={18} /> : <CheckCircle size={18} />}
                        </div>
                        <ArrowRight size={14} className="text-slate-500" />
                    </div>
                    <div className="text-2xl font-black text-white">{activeIssuesCount}</div>
                    <div className="text-[10px] uppercase font-bold text-slate-400">Problémů</div>
                </div>

                {/* Active Team */}
                <div 
                    onClick={() => onNavigate('team')}
                    className="glass-panel p-4 border-l-4 border-l-blue-500 cursor-pointer active:scale-95 transition-all"
                >
                    <div className="flex justify-between items-start mb-2">
                        <div className="p-2 rounded-lg bg-blue-500/20 text-blue-400">
                            <Users size={18} />
                        </div>
                        <ArrowRight size={14} className="text-slate-500" />
                    </div>
                    <div className="text-2xl font-black text-white">
                        {activeTeamCount}<span className="text-slate-500 text-sm font-medium">/{team?.length || 0}</span>
                    </div>
                    <div className="text-[10px] uppercase font-bold text-slate-400">Pracuje</div>
                </div>
            </div>

            {/* 3. PROJECT STATUS ROW */}
            <div className="glass-panel p-4">
                <div className="flex justify-between items-center mb-3">
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                        <TrendingUp size={16} className="text-emerald-400"/> Status Projektů
                    </h3>
                    <span className="text-xs font-bold text-slate-500">{activeProjectsCount} Aktivní</span>
                </div>
                
                {projects?.slice(0, 3).map(p => (
                    <div key={p.id} onClick={() => onNavigate('projects')} className="flex items-center justify-between py-3 border-b border-white/5 last:border-0 hover:bg-white/5 transition-colors -mx-4 px-4 cursor-pointer">
                        <div className="flex flex-col">
                            <span className="text-sm font-bold text-slate-200">{p.name}</span>
                            <span className="text-[10px] text-slate-500">{p.location}</span>
                        </div>
                        <div className="flex items-center gap-2">
                            {/* Simple Progress Circle placeholder or Status Pill */}
                            <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_5px_#10B981]"></div>
                        </div>
                    </div>
                ))}
                
                <button onClick={() => onNavigate('projects')} className="w-full mt-2 py-2 text-xs font-bold text-blue-400 text-center hover:text-white transition-colors">
                    Zobrazit všechny
                </button>
            </div>

            {/* 4. QUICK ATTENDANCE CTA */}
            <div className="glass-panel p-4 bg-gradient-to-r from-blue-900/40 to-indigo-900/40 border-blue-500/30">
                <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-blue-500 rounded-xl shadow-lg shadow-blue-500/40 text-white">
                        <Calendar size={20} />
                    </div>
                    <div className="flex-1">
                        <h4 className="font-bold text-white text-sm">Docházka</h4>
                        <p className="text-[10px] text-blue-200">Zkontrolujte příchody týmu</p>
                    </div>
                    <button onClick={() => onNavigate('team')} className="px-3 py-1.5 bg-white/10 hover:bg-white/20 rounded-lg text-xs font-bold text-white transition-colors border border-white/10">
                        Otevřít
                    </button>
                </div>
            </div>

        </div>
    );
};

export default Dashboard;