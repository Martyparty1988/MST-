import React, { useState, useEffect } from 'react';
import { db } from '../db';
import { useLiveQuery } from 'dexie-react-hooks';
import {
    UserPlus, Clock, LogIn, LogOut, Search,
    Briefcase, Calendar, Trophy, Zap, Award,
    MoreHorizontal, Pencil, Trash2, Phone, X, Check,
    AlertCircle, Palmtree, Mail, Banknote, Signal, SignalZero,
    Medal, Star, Crown, MessageSquare, TrendingUp
} from 'lucide-react';
import { TeamMember, UserProfile, TableType } from '../types';

const generateId = () => {
    return Math.random().toString(36).substring(2) + Date.now().toString(36);
};

interface Props {
    user: UserProfile;
    initialTab?: 'members' | 'attendance' | 'performance';
}

// Badge Component - Neon Industrial Style
const RankBadge = ({ rate }: { rate: number }) => {
    let badge = { icon: <Star size={12} />, label: 'Nováček', color: 'bg-slate-800 text-slate-400 border-slate-700' };

    if (rate > 200000) badge = { icon: <Crown size={12} />, label: 'Mistr', color: 'bg-amber-900/30 text-amber-400 border-amber-500/50 shadow-[0_0_10px_rgba(245,158,11,0.2)]' };
    else if (rate > 75000) badge = { icon: <Award size={12} />, label: 'Profík', color: 'bg-purple-900/30 text-purple-400 border-purple-500/50 shadow-[0_0_10px_rgba(168,85,247,0.2)]' };
    else if (rate > 25000) badge = { icon: <Zap size={12} />, label: 'Zkušený', color: 'bg-blue-900/30 text-blue-400 border-blue-500/50 shadow-[0_0_10px_rgba(59,130,246,0.2)]' };
    else badge = { icon: <Star size={12} />, label: 'Nováček', color: 'bg-slate-800 text-slate-400 border-slate-700' };

    return (
        <span className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded border font-bold uppercase tracking-wider ${badge.color}`}>
            {badge.icon} {badge.label}
        </span>
    );
};

const TeamManagement: React.FC<Props> = ({ user, initialTab }) => {
    const [tab, setTab] = useState<'members' | 'attendance' | 'performance'>(initialTab || 'members');

    // State for Members
    const [searchQuery, setSearchQuery] = useState('');
    const [isEditingMember, setIsEditingMember] = useState<TeamMember | null>(null);
    const [showAddModal, setShowAddModal] = useState(false);
    const [form, setForm] = useState({ name: '', email: '', rate: 0, role: 'Installer', phone: '', currentProjectId: '' });

    // State for Attendance Notes
    const [attendanceNotes, setAttendanceNotes] = useState<{ [key: string]: string }>({});

    // Sync tab with prop (for deep linking)
    useEffect(() => {
        if (initialTab) {
            setTab(initialTab);
        }
    }, [initialTab]);

    const isAdmin = user.role === 'admin';

    // Queries
    const allTeam = useLiveQuery(() => db.team.toArray());
    const projects = useLiveQuery(() => db.projects.toArray());
    const tables = useLiveQuery(() => db.projectTables.toArray());
    const attendanceAll = useLiveQuery(() => db.attendance.toArray());

    const today = new Date().toISOString().split('T')[0];
    const attendanceToday = useLiveQuery(() => db.attendance.where('date').equals(today).toArray());

    const team = isAdmin
        ? allTeam
        : allTeam?.filter(m => m.email === user.email || m.id === user.id);

    const requestNotificationPermission = () => {
        if ('Notification' in window && Notification.permission === 'default') {
            Notification.requestPermission();
        }
    };

    const sendNotification = (title: string, body: string) => {
        if ('Notification' in window && Notification.permission === 'granted') {
            new Notification(title, { body, icon: '/favicon.ico' });
        }
    };

    useEffect(() => {
        requestNotificationPermission();
    }, []);

    const handleSaveMember = async () => {
        if (!form.name) return;

        if (isEditingMember) {
            await db.team.update(isEditingMember.id, {
                name: form.name,
                email: form.email,
                hourlyRate: form.rate,
                role: form.role,
                phone: form.phone,
                currentProjectId: form.currentProjectId
            });
        } else {
            await db.team.add({
                id: generateId(),
                name: form.name,
                email: form.email,
                role: form.role,
                hourlyRate: form.rate,
                phone: form.phone,
                currentProjectId: form.currentProjectId,
                isActive: true
            });
        }
        closeModal();
    };

    const handleDeleteMember = async (id: string) => {
        if (window.confirm('Smazat pracovníka? Historie docházky zůstane zachována.')) {
            await db.team.delete(id);
        }
    };

    const openEdit = (m: TeamMember) => {
        setIsEditingMember(m);
        setForm({
            name: m.name,
            email: m.email || '',
            rate: m.hourlyRate,
            role: m.role,
            phone: m.phone || '',
            currentProjectId: m.currentProjectId || ''
        });
        setShowAddModal(true);
    };

    const closeModal = () => {
        setShowAddModal(false);
        setIsEditingMember(null);
        setForm({ name: '', email: '', rate: 0, role: 'Installer', phone: '', currentProjectId: '' });
    };

    const handleAttendanceAction = async (memberId: string, type: 'Work' | 'Sick' | 'Vacation') => {
        const existing = attendanceToday?.find(a => a.memberId === memberId);
        const note = attendanceNotes[memberId] || '';

        if (!existing) {
            await db.attendance.add({
                id: generateId(),
                memberId,
                date: today,
                checkIn: Date.now(),
                type: type,
                note: note,
                synced: false
            });
            const member = team?.find(m => m.id === memberId);
            sendNotification("Docházka", `${member?.name}: ${type === 'Work' ? 'Check-in' : type}`);
        }
        else if (existing.type === 'Work' && !existing.checkOut) {
            const updatedNote = note ? (existing.note ? `${existing.note} | ${note}` : note) : existing.note;
            await db.attendance.update(existing.id, {
                checkOut: Date.now(),
                note: updatedNote,
                synced: false
            });
            sendNotification("Docházka", `Check-out potvrzen.`);
        }

        setAttendanceNotes(prev => ({ ...prev, [memberId]: '' }));
    };

    const filteredTeam = team?.filter(m =>
        m.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.role.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const getMemberStats = (memberId: string) => {
        if (!attendanceAll || !tables || !projects || !allTeam) return { hours: 0, earnings: 0, tables: 0, effectiveRate: 0 };

        const member = allTeam.find(m => m.id === memberId);
        const records = attendanceAll.filter(a => a.memberId === memberId && a.type === 'Work' && a.checkOut);
        const totalMs = records.reduce((acc, r) => acc + ((r.checkOut || 0) - r.checkIn), 0);
        const hours = Math.round((totalMs / 3600000) * 10) / 10;

        const hourlyPay = hours * (member?.hourlyRate || 0);

        const memberTables = tables.filter(t => t.completedBy === memberId);
        let pieceworkEarnings = 0;

        memberTables.forEach(t => {
            const proj = projects.find(p => p.id === t.projectId);
            if (proj && proj.tablePrices) {
                if (t.type === TableType.Small) pieceworkEarnings += (proj.tablePrices.small || 0);
                else if (t.type === TableType.Medium) pieceworkEarnings += (proj.tablePrices.medium || 0);
                else if (t.type === TableType.Large) pieceworkEarnings += (proj.tablePrices.large || 0);
            }
        });

        const totalEarnings = hourlyPay + pieceworkEarnings;
        const effectiveRate = hours > 0 ? Math.round(totalEarnings / hours) : 0;

        return {
            hours,
            earnings: totalEarnings,
            tables: memberTables.length,
            effectiveRate
        };
    };

    return (
        <div className="space-y-4">

            {/* Tab Navigation */}
            <div className="glass-panel p-1.5 flex justify-between items-center shadow-lg bg-slate-900/50 backdrop-blur-2xl sticky top-20 z-30 border border-white/5">
                <button
                    onClick={() => setTab('attendance')}
                    className={`flex-1 flex items-center justify-center py-2 rounded-lg transition-all duration-300 gap-1.5 ${tab === 'attendance' ? 'bg-slate-800 shadow-lg text-blue-400 border border-white/5' : 'text-slate-500 hover:text-white'}`}>
                    <Calendar size={16} strokeWidth={2.5} />
                    <span className="text-[10px] font-bold uppercase tracking-wide">Docházka</span>
                </button>
                <button
                    onClick={() => setTab('members')}
                    className={`flex-1 flex items-center justify-center py-2 rounded-lg transition-all duration-300 gap-1.5 ${tab === 'members' ? 'bg-slate-800 shadow-lg text-blue-400 border border-white/5' : 'text-slate-500 hover:text-white'}`}>
                    <Briefcase size={16} strokeWidth={2.5} />
                    <span className="text-[10px] font-bold uppercase tracking-wide">Profily</span>
                </button>
                <button
                    onClick={() => setTab('performance')}
                    className={`flex-1 flex items-center justify-center py-2 rounded-lg transition-all duration-300 gap-1.5 ${tab === 'performance' ? 'bg-slate-800 shadow-lg text-blue-400 border border-white/5' : 'text-slate-500 hover:text-white'}`}>
                    <Trophy size={16} strokeWidth={2.5} />
                    <span className="text-[10px] font-bold uppercase tracking-wide">Statistiky</span>
                </button>
            </div>

            {/* --- MEMBERS TAB --- */}
            {tab === 'members' && (
                <div className="space-y-4 animate-fade-in pb-20">
                    <div className="flex gap-2">
                        <div className="glass-panel flex-1 px-3 py-2 flex items-center gap-2 bg-slate-900/50">
                            <Search size={16} className="text-slate-500" />
                            <input
                                className="bg-transparent border-none outline-none w-full text-sm text-white placeholder-slate-600"
                                placeholder="Hledat..."
                                value={searchQuery}
                                onChange={e => setSearchQuery(e.target.value)}
                            />
                        </div>
                        {isAdmin && (
                            <button
                                onClick={() => setShowAddModal(true)}
                                className="glass-button-primary w-12 flex items-center justify-center rounded-xl shadow-lg">
                                <UserPlus size={20} />
                            </button>
                        )}
                    </div>

                    <div className="grid gap-3">
                        {filteredTeam?.map(member => {
                            const currentProject = projects?.find(p => p.id === member.currentProjectId);
                            const attendanceRecord = attendanceToday?.find(a => a.memberId === member.id);
                            const isOnline = attendanceRecord && !attendanceRecord.checkOut && attendanceRecord.type === 'Work';
                            const stats = getMemberStats(member.id);

                            return (
                                <div key={member.id} className="glass-panel p-0 relative group overflow-hidden transition-all hover:bg-slate-800/40 border border-white/5">
                                    {/* Upper Card Area */}
                                    <div className="p-4 flex gap-4 items-start">
                                        {/* Avatar */}
                                        <div className="relative">
                                            <div className="w-14 h-14 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-400 font-black text-xl">
                                                {member.name.charAt(0)}
                                            </div>
                                            <div className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-slate-900 shadow-sm ${isOnline ? 'bg-emerald-500 shadow-[0_0_8px_#10B981]' : 'bg-slate-600'}`}></div>
                                        </div>

                                        {/* Info */}
                                        <div className="flex-1 min-w-0">
                                            <div className="flex justify-between items-start">
                                                <div>
                                                    <h3 className="font-bold text-white text-lg leading-tight truncate">{member.name}</h3>
                                                    <div className="flex items-center gap-2 mt-1">
                                                        <p className="text-xs text-slate-500 font-medium">{member.role}</p>
                                                        <RankBadge rate={stats.earnings} />
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-1 opacity-70">
                                                    {isOnline ? <Signal size={14} className="text-emerald-500" /> : <SignalZero size={14} className="text-slate-600" />}
                                                </div>
                                            </div>

                                            {/* Tags Row */}
                                            <div className="flex flex-wrap gap-2 mt-3">
                                                {currentProject ? (
                                                    <span className="inline-flex items-center gap-1 text-[10px] bg-blue-900/20 text-blue-400 px-2 py-1 rounded border border-blue-500/20 font-semibold">
                                                        <Briefcase size={10} />
                                                        {currentProject.name}
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 text-[10px] bg-slate-800 text-slate-500 px-2 py-1 rounded border border-slate-700 font-semibold">
                                                        <Briefcase size={10} /> Volno
                                                    </span>
                                                )}

                                                {member.phone && (
                                                    <a href={`tel:${member.phone}`} className="inline-flex items-center gap-1 text-[10px] bg-emerald-900/20 text-emerald-400 px-2 py-1 rounded border border-emerald-500/20 font-semibold hover:bg-emerald-900/40">
                                                        <Phone size={10} /> {member.phone}
                                                    </a>
                                                )}

                                                <span className="inline-flex items-center gap-1 text-[10px] bg-amber-900/20 text-amber-400 px-2 py-1 rounded border border-amber-500/20 font-semibold">
                                                    <Zap size={10} /> {stats.effectiveRate} Kč/h
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Admin Action Bar (Footer) */}
                                    {isAdmin && (
                                        <div className="bg-slate-900/30 border-t border-white/5 flex divide-x divide-white/5">
                                            <button
                                                onClick={() => openEdit(member)}
                                                className="flex-1 py-3 text-xs font-bold text-slate-400 hover:text-white hover:bg-white/5 flex items-center justify-center gap-2 transition-colors">
                                                <Pencil size={14} /> Upravit
                                            </button>
                                            <button
                                                onClick={() => handleDeleteMember(member.id)}
                                                className="flex-1 py-3 text-xs font-bold text-red-500 hover:text-red-400 hover:bg-red-500/10 flex items-center justify-center gap-2 transition-colors">
                                                <Trash2 size={14} /> Smazat
                                            </button>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                        {(!filteredTeam || filteredTeam.length === 0) && (
                            <div className="glass-panel p-8 text-center text-slate-500">
                                <p>Žádní pracovníci nenalezeni.</p>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* --- ATTENDANCE TAB --- */}
            {tab === 'attendance' && (
                <div className="space-y-4 animate-fade-in pb-20">
                    <div className="flex justify-between items-center px-2">
                        <h3 className="font-bold text-white text-xl text-glow">Dnešní přehled</h3>
                        <span className="text-blue-200 text-xs font-mono font-medium bg-blue-500/20 border border-blue-500/30 px-3 py-1 rounded-full backdrop-blur-sm">
                            {new Date().toLocaleDateString('cs-CZ')}
                        </span>
                    </div>

                    <div className="grid gap-3">
                        {team?.map(member => {
                            const record = attendanceToday?.find(a => a.memberId === member.id);
                            const isCheckedIn = !!record;
                            const isCheckedOut = record?.checkOut;

                            return (
                                <div key={member.id} className="glass-panel p-4 flex flex-col gap-3">
                                    <div className="flex justify-between items-center">
                                        <div className="font-bold text-white">{member.name}</div>
                                        {isCheckedIn && (
                                            <div className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded border tracking-wider ${record.type === 'Work' ? 'bg-emerald-900/30 text-emerald-400 border-emerald-500/30' :
                                                record.type === 'Sick' ? 'bg-red-900/30 text-red-400 border-red-500/30' :
                                                    'bg-amber-900/30 text-amber-400 border-amber-500/30'
                                                }`}>
                                                {record.type === 'Work' ? (isCheckedOut ? 'Odpracováno' : 'Pracuje') : record.type}
                                            </div>
                                        )}
                                    </div>

                                    {/* Existing Note Display */}
                                    {record?.note && (
                                        <div className="text-[10px] text-slate-400 bg-slate-900/50 p-2 rounded-lg italic border border-white/5">
                                            "{record.note}"
                                        </div>
                                    )}

                                    {/* Note Input */}
                                    {!isCheckedOut && (
                                        <div className="flex items-center gap-2 bg-slate-900/50 p-2 rounded-xl border border-white/5">
                                            <MessageSquare size={14} className="text-slate-500" />
                                            <input
                                                className="bg-transparent border-none outline-none w-full text-xs text-white placeholder-slate-600"
                                                placeholder={isCheckedIn ? "Přidat poznámku k odchodu..." : "Přidat poznámku..."}
                                                value={attendanceNotes[member.id] || ''}
                                                onChange={(e) => setAttendanceNotes({ ...attendanceNotes, [member.id]: e.target.value })}
                                            />
                                        </div>
                                    )}

                                    {!isCheckedIn ? (
                                        <div className="flex gap-2">
                                            <button
                                                onClick={() => handleAttendanceAction(member.id, 'Work')}
                                                className="flex-1 bg-gradient-to-r from-emerald-600 to-emerald-500 hover:brightness-110 text-white py-3 rounded-xl text-xs font-bold shadow-[0_0_15px_rgba(16,185,129,0.3)] active:scale-95 transition-all flex items-center justify-center gap-1 border border-white/10">
                                                <LogIn size={14} /> Check-In
                                            </button>
                                            <button
                                                onClick={() => handleAttendanceAction(member.id, 'Sick')}
                                                className="w-12 bg-red-900/30 hover:bg-red-900/50 text-red-500 border border-red-500/30 rounded-xl flex items-center justify-center active:scale-95 transition-all">
                                                <AlertCircle size={16} />
                                            </button>
                                            <button
                                                onClick={() => handleAttendanceAction(member.id, 'Vacation')}
                                                className="w-12 bg-amber-900/30 hover:bg-amber-900/50 text-amber-500 border border-amber-500/30 rounded-xl flex items-center justify-center active:scale-95 transition-all">
                                                <Palmtree size={16} />
                                            </button>
                                        </div>
                                    ) : (
                                        record.type === 'Work' && !isCheckedOut ? (
                                            <div className="flex items-center gap-2">
                                                <div className="flex-1 bg-slate-900/80 border border-white/10 rounded-xl px-3 py-2 text-emerald-400 text-xs font-mono flex items-center gap-2 shadow-inner">
                                                    <Clock size={12} />
                                                    Start: {new Date(record.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                </div>
                                                <button
                                                    onClick={() => handleAttendanceAction(member.id, 'Work')}
                                                    className="bg-red-600 hover:bg-red-500 text-white px-5 py-3 rounded-xl text-xs font-bold shadow-[0_0_10px_rgba(239,68,68,0.4)] active:scale-95 transition-all flex items-center gap-1 border border-white/10">
                                                    <LogOut size={14} /> Out
                                                </button>
                                            </div>
                                        ) : (
                                            <div className="text-xs text-slate-500 text-center py-1">
                                                {record.type === 'Work'
                                                    ? `Celkem: ${((record.checkOut! - record.checkIn) / 3600000).toFixed(2)}h`
                                                    : 'Nepřítomen (Celý den)'}
                                            </div>
                                        )
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* --- PERFORMANCE TAB --- */}
            {tab === 'performance' && (
                <div className="space-y-4 animate-fade-in pb-20">
                    <div className="grid grid-cols-2 gap-3">
                        <div className="glass-panel p-4 bg-gradient-to-br from-blue-900/20 to-indigo-900/20 border-blue-500/30">
                            <div className="text-blue-400 font-bold text-3xl text-glow">{team?.length || 0}</div>
                            <div className="text-xs text-blue-300 font-bold uppercase tracking-wider">Aktivní tým</div>
                        </div>
                        <div className="glass-panel p-4 bg-gradient-to-br from-slate-800 to-slate-900 border-white/10">
                            <div className="text-white font-bold text-3xl">
                                {team?.reduce((acc, m) => acc + getMemberStats(m.id).hours, 0).toFixed(0)}h
                            </div>
                            <div className="text-xs text-slate-400 font-bold uppercase tracking-wider">Celkem hodin</div>
                        </div>
                    </div>

                    {/* 7-DAY PERFORMANCE CHART */}
                    <div className="glass-panel p-4">
                        <h4 className="font-bold text-emerald-400 mb-4 flex items-center gap-2 uppercase tracking-wide text-xs">
                            <TrendingUp size={16} /> Výkon za 7 dní (kWp vs h)
                        </h4>

                        <div className="h-40 flex items-end justify-between gap-1 px-1 mb-6">
                            {(() => {
                                const weekly = [];
                                for (let i = 6; i >= 0; i--) {
                                    const d = new Date();
                                    d.setDate(d.getDate() - i);
                                    const dayStr = d.toISOString().split('T')[0];
                                    const dayName = d.toLocaleDateString('cs-CZ', { weekday: 'short' });

                                    const dayAttendance = (attendanceAll || []).filter(a => a.date === dayStr && a.type === 'Work');
                                    const dayHours = dayAttendance.reduce((acc, r) => acc + ((r.checkOut || Date.now()) - r.checkIn), 0) / 3600000;

                                    const dayTables = (tables || []).filter(t => {
                                        if (!t.completedAt) return false;
                                        const tDate = new Date(t.completedAt).toISOString().split('T')[0];
                                        return tDate === dayStr;
                                    });

                                    let dayKWp = 0;
                                    dayTables.forEach(t => {
                                        if (t.type === TableType.Small) dayKWp += 6;
                                        else if (t.type === TableType.Medium) dayKWp += 10;
                                        else if (t.type === TableType.Large) dayKWp += 15;
                                    });
                                    weekly.push({ dayName, hours: dayHours, kWp: dayKWp });
                                }

                                const maxKWp = Math.max(...weekly.map(d => d.kWp), 10);
                                const maxHours = Math.max(...weekly.map(d => d.hours), 8);

                                return weekly.map((d, i) => (
                                    <div key={i} className="flex-1 flex flex-col items-center gap-1 group relative">
                                        <div className="w-full flex justify-center items-end h-32 gap-0.5">
                                            <div
                                                className="w-1.5 bg-emerald-500 rounded-t-sm shadow-[0_0_8px_rgba(16,185,129,0.4)] transition-all duration-700"
                                                style={{ height: `${(d.kWp / maxKWp) * 100}%` }}
                                            />
                                            <div
                                                className="w-1.5 bg-blue-500 rounded-t-sm shadow-[0_0_8px_rgba(59,130,246,0.4)] transition-all duration-700"
                                                style={{ height: `${(d.hours / maxHours) * 100}%` }}
                                            />
                                        </div>
                                        <span className="text-[8px] font-bold text-slate-500 mt-1 uppercase">{d.dayName}</span>
                                    </div>
                                ));
                            })()}
                        </div>
                        <div className="flex justify-center gap-4 text-[9px] font-bold uppercase tracking-widest pt-2 border-t border-white/5">
                            <div className="flex items-center gap-1"><div className="w-2 h-2 bg-emerald-500 rounded-full"></div> kWp</div>
                            <div className="flex items-center gap-1"><div className="w-2 h-2 bg-blue-500 rounded-full"></div> Hodiny</div>
                        </div>
                    </div>

                    {/* LEADERBOARD */}
                    <div className="glass-panel p-4">
                        <h4 className="font-bold text-amber-400 mb-4 flex items-center gap-2 uppercase tracking-wide text-xs">
                            <Crown size={16} /> Síň slávy (Celkové výdělky)
                        </h4>
                        <div className="space-y-3">
                            {team && [...team]
                                .map(m => ({ member: m, stats: getMemberStats(m.id) }))
                                .sort((a, b) => b.stats.earnings - a.stats.earnings)
                                .slice(0, 5) // Top 5
                                .map((item, index) => {
                                    const isTop3 = index < 3;
                                    const color = index === 0 ? 'text-amber-400' : index === 1 ? 'text-slate-300' : index === 2 ? 'text-orange-400' : 'text-slate-500';
                                    const icon = index === 0 ? <Crown size={16} /> : index === 1 ? <Medal size={16} /> : index === 2 ? <Medal size={16} /> : <span className="font-mono w-4 text-center">{index + 1}</span>;

                                    return (
                                        <div key={item.member.id} className={`flex items-center justify-between p-3 rounded-xl ${isTop3 ? 'bg-slate-800/50 shadow-sm border border-white/10' : 'border-b border-white/5'}`}>
                                            <div className="flex items-center gap-3">
                                                <div className={`font-bold ${color}`}>{icon}</div>
                                                <div className="flex flex-col">
                                                    <span className="text-xs font-bold text-white">{item.member.name}</span>
                                                    <RankBadge rate={item.stats.earnings} />
                                                </div>
                                            </div>
                                            <div className="text-right">
                                                <div className="text-sm font-black text-white">{item.stats.earnings.toLocaleString()} Kč</div>
                                                <div className="text-[10px] text-slate-500 uppercase font-bold">celkem</div>
                                            </div>
                                        </div>
                                    )
                                })
                            }
                        </div>
                    </div>

                    {/* Detailed Stats */}
                    <div className="glass-panel p-4">
                        <h4 className="font-bold text-blue-400 mb-4 flex items-center gap-2 uppercase tracking-wide text-xs">
                            <Zap size={16} /> Detailní Výkon
                        </h4>

                        <div className="space-y-4">
                            {team?.map(m => {
                                const stats = getMemberStats(m.id);
                                return (
                                    <div key={m.id} className="space-y-1">
                                        <div className="flex justify-between text-xs font-bold text-slate-400">
                                            <span>{m.name}</span>
                                            <span className="text-blue-400">{stats.effectiveRate} Kč/h efektivně</span>
                                        </div>
                                        <div className="w-full bg-slate-900 rounded-full h-2 overflow-hidden border border-white/5">
                                            <div className="bg-gradient-to-r from-blue-600 to-cyan-400 h-2 rounded-full shadow-[0_0_8px_rgba(59,130,246,0.6)]" style={{ width: `${Math.min((stats.effectiveRate / 600) * 100, 100)}%` }}></div>
                                        </div>
                                        <div className="flex justify-between text-[10px] text-slate-600">
                                            <span>{stats.tables} kusů hotovo</span>
                                            <span>{stats.hours} odpracovaných hodin</span>
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                    </div>
                </div>
            )}

            {/* --- MODAL FOR EDIT/ADD --- */}
            {showAddModal && isAdmin && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
                    <div className="glass-panel w-full max-w-sm p-6 bg-slate-900 border-slate-700 relative shadow-2xl">
                        <button onClick={closeModal} className="absolute top-4 right-4 text-slate-500 hover:text-white"><X size={20} /></button>
                        <h3 className="text-xl font-bold text-white mb-6 border-b border-white/10 pb-2">{isEditingMember ? 'Upravit profil' : 'Nový pracovník'}</h3>

                        <div className="space-y-4">
                            <div>
                                <label className="text-xs font-bold text-slate-400 ml-1">Jméno</label>
                                <input className="glass-input w-full mt-1" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Jan Novák" />
                            </div>
                            <div>
                                <label className="text-xs font-bold text-slate-400 ml-1">Email</label>
                                <div className="relative">
                                    <Mail className="absolute left-3 top-3.5 text-slate-500" size={16} />
                                    <input className="glass-input w-full mt-1 pl-10" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="jan@example.com" />
                                </div>
                            </div>
                            <div className="flex gap-3">
                                <div className="flex-1">
                                    <label className="text-xs font-bold text-slate-400 ml-1">Sazba</label>
                                    <input type="number" className="glass-input w-full mt-1" value={form.rate} onChange={e => setForm({ ...form, rate: Number(e.target.value) })} />
                                </div>
                                <div className="flex-1">
                                    <label className="text-xs font-bold text-slate-400 ml-1">Role</label>
                                    <select className="glass-input w-full mt-1 py-3 bg-slate-900" value={form.role} onChange={e => setForm({ ...form, role: e.target.value })}>
                                        <option value="Installer">Montér</option>
                                        <option value="Electrician">Elektrikář</option>
                                        <option value="Lead">Vedoucí</option>
                                    </select>
                                </div>
                            </div>
                            <div>
                                <label className="text-xs font-bold text-slate-400 ml-1">Telefon</label>
                                <div className="relative">
                                    <Phone className="absolute left-3 top-3.5 text-slate-500" size={16} />
                                    <input className="glass-input w-full mt-1 pl-10" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="+420..." />
                                </div>
                            </div>
                            <div>
                                <label className="text-xs font-bold text-slate-400 ml-1">Přiřadit k projektu</label>
                                <select className="glass-input w-full mt-1 bg-slate-900" value={form.currentProjectId} onChange={e => setForm({ ...form, currentProjectId: e.target.value })}>
                                    <option value="">-- Nepřiřazeno --</option>
                                    {projects?.map(p => (
                                        <option key={p.id} value={p.id}>{p.name}</option>
                                    ))}
                                </select>
                            </div>

                            <button onClick={handleSaveMember} className="glass-button-primary w-full py-4 mt-4 flex justify-center items-center gap-2">
                                <Check size={18} /> Uložit
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default TeamManagement;