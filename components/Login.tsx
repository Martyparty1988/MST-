import React, { useState } from 'react';
import { UserProfile, UserRole } from '../types';
import { db } from '../db';
import { Shield, User, Sun, Zap } from 'lucide-react';

interface LoginProps {
    onLogin: (user: UserProfile) => void;
}

const Login: React.FC<LoginProps> = ({ onLogin }) => {
    const [loading, setLoading] = useState(false);
    
    // In a real app, this would use Google OAuth API
    const handleGoogleLogin = async (role: UserRole) => {
        setLoading(true);
        
        // Simulating network delay
        setTimeout(async () => {
            const mockUser: UserProfile = {
                id: role === 'admin' ? 'admin_001' : 'emp_001',
                email: role === 'admin' ? 'admin@solar.cz' : 'pepa@solar.cz',
                name: role === 'admin' ? 'Admin Martin' : 'Pepa Montér',
                role: role,
                photoUrl: role === 'admin' ? 'https://ui-avatars.com/api/?name=Admin&background=random' : 'https://ui-avatars.com/api/?name=Pepa&background=random'
            };

            // Ensure the user exists in our local team DB if they are an employee
            if (role === 'employee') {
                const existing = await db.team.where('email').equals(mockUser.email).first();
                if (!existing) {
                    await db.team.add({
                        id: mockUser.id,
                        name: mockUser.name,
                        email: mockUser.email,
                        role: 'Installer',
                        hourlyRate: 250,
                        isActive: true
                    });
                }
            }

            // Save to Users table
            await db.users.put(mockUser);
            
            setLoading(false);
            onLogin(mockUser);
        }, 800);
    };

    return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#020617] relative overflow-hidden">
            {/* Background Effects */}
            <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none">
                <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-blue-600/10 blur-[100px] rounded-full"></div>
                <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-indigo-600/10 blur-[100px] rounded-full"></div>
            </div>

            <div className="glass-panel w-full max-w-sm p-8 flex flex-col items-center text-center animate-fade-in relative z-10 border border-white/10 shadow-2xl">
                
                <div className="relative mb-8 group">
                    <div className="absolute inset-0 bg-blue-500 blur-xl opacity-20 group-hover:opacity-40 transition-opacity duration-500 rounded-full"></div>
                    <div className="w-24 h-24 rounded-2xl bg-gradient-to-br from-slate-800 to-slate-900 border border-white/10 flex items-center justify-center shadow-2xl relative z-10">
                        <Zap size={48} className="text-blue-400 drop-shadow-[0_0_10px_rgba(59,130,246,0.5)]" />
                    </div>
                </div>
                
                <h1 className="text-4xl font-black text-white mb-2 tracking-tight">MST</h1>
                <p className="text-slate-400 text-sm font-medium tracking-widest uppercase mb-10 border-b border-white/5 pb-4 w-full">Solar Construction OS</p>

                <div className="w-full space-y-4">
                    <button 
                        onClick={() => handleGoogleLogin('admin')}
                        disabled={loading}
                        className="glass-button w-full py-4 px-6 flex items-center gap-4 bg-slate-800/50 hover:bg-slate-800 hover:border-blue-500/50 transition-all group active:scale-[0.98]"
                    >
                        <div className="p-2 bg-blue-900/30 rounded-lg text-blue-400 group-hover:text-blue-300 group-hover:shadow-[0_0_10px_rgba(59,130,246,0.3)] transition-all">
                            <Shield size={20} />
                        </div>
                        <div className="text-left flex-1">
                            <div className="text-sm font-bold text-white group-hover:text-blue-100">Management</div>
                            <div className="text-[10px] text-slate-500 font-medium">Plný přístup k systému</div>
                        </div>
                        <div className="text-slate-600 group-hover:text-blue-400 transition-colors">→</div>
                    </button>

                    <button 
                        onClick={() => handleGoogleLogin('employee')}
                        disabled={loading}
                        className="glass-button w-full py-4 px-6 flex items-center gap-4 bg-slate-800/50 hover:bg-slate-800 hover:border-emerald-500/50 transition-all group active:scale-[0.98]"
                    >
                        <div className="p-2 bg-emerald-900/30 rounded-lg text-emerald-400 group-hover:text-emerald-300 group-hover:shadow-[0_0_10px_rgba(16,185,129,0.3)] transition-all">
                            <User size={20} />
                        </div>
                        <div className="text-left flex-1">
                            <div className="text-sm font-bold text-white group-hover:text-emerald-100">Field Worker</div>
                            <div className="text-[10px] text-slate-500 font-medium">Instalace a docházka</div>
                        </div>
                        <div className="text-slate-600 group-hover:text-emerald-400 transition-colors">→</div>
                    </button>
                </div>

                <div className="mt-10 text-center">
                     <p className="text-[10px] text-slate-600 font-mono">
                        System Status: <span className="text-emerald-500">ONLINE</span>
                     </p>
                </div>
            </div>
        </div>
    );
};

export default Login;