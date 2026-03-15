import { useState } from 'react'
import { User, Lock, Mail, ArrowRight, CheckCircle, AlertCircle } from 'lucide-react'

export default function Auth({ onLogin }) {
    const [isLogin, setIsLogin] = useState(true)
    const [username, setUsername] = useState('')
    const [password, setPassword] = useState('')
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')

    const handleAction = (e) => {
        e.preventDefault()
        setError('')
        setSuccess('')

        if (!username || !password) {
            setError('Please fill in all fields')
            return
        }

        const users = JSON.parse(localStorage.getItem('presenter_users') || '[]')

        if (isLogin) {
            const user = users.find(u => u.username === username && u.password === password)
            if (user) {
                localStorage.setItem('presenter_session', JSON.stringify(user))
                onLogin(user)
            } else {
                setError('Invalid username or password')
            }
        } else {
            if (users.find(u => u.username === username)) {
                setError('Username already exists')
            } else {
                const newUser = { username, password }
                users.push(newUser)
                localStorage.setItem('presenter_users', JSON.stringify(users))
                setSuccess('Account created! You can now login.')
                setTimeout(() => {
                    setIsLogin(true)
                    setSuccess('')
                }, 2000)
            }
        }
    }

    return (
        <div className="w-full max-w-md p-8 bg-white/5 backdrop-blur-3xl border border-white/10 rounded-[3rem] shadow-[0_0_100px_rgba(0,0,0,0.5)]">
            <div className="flex flex-col items-center mb-10">
                <div className="w-20 h-20 bg-gradient-to-tr from-blue-600 to-purple-600 rounded-3xl flex items-center justify-center shadow-2xl mb-6">
                    <User className="w-10 h-10 text-white" />
                </div>
                <h2 className="text-3xl font-black tracking-tight text-white mb-2">
                    {isLogin ? 'Welcome Back' : 'Create Account'}
                </h2>
                <p className="text-white/40 text-sm tracking-widest uppercase font-bold">
                    AI Presenter Studio
                </p>
            </div>

            <form onSubmit={handleAction} className="flex flex-col gap-5">
                <div className="relative group">
                    <User className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-white/20 group-focus-within:text-blue-500 transition-colors" />
                    <input 
                        type="text" 
                        placeholder="Username" 
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 pl-14 pr-6 text-white outline-none focus:border-blue-500 focus:bg-white/10 transition-all font-medium"
                    />
                </div>

                <div className="relative group">
                    <Lock className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-white/20 group-focus-within:text-purple-500 transition-colors" />
                    <input 
                        type="password" 
                        placeholder="Password" 
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 pl-14 pr-6 text-white outline-none focus:border-purple-500 focus:bg-white/10 transition-all font-medium"
                    />
                </div>

                {error && (
                    <div className="flex items-center gap-3 text-red-400 bg-red-400/10 p-4 rounded-xl text-sm border border-red-400/20 animate-in fade-in duration-300">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{error}</span>
                    </div>
                )}

                {success && (
                    <div className="flex items-center gap-3 text-emerald-400 bg-emerald-400/10 p-4 rounded-xl text-sm border border-emerald-400/20 animate-in fade-in duration-300">
                        <CheckCircle className="w-4 h-4 shrink-0" />
                        <span>{success}</span>
                    </div>
                )}

                <button 
                    type="submit"
                    className="w-full mt-4 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white font-black py-4 rounded-2xl shadow-xl shadow-blue-900/20 flex items-center justify-center gap-3 transition-all active:scale-95"
                >
                    {isLogin ? 'Login Now' : 'Join Studio'}
                    <ArrowRight className="w-5 h-5" />
                </button>
            </form>

            <div className="mt-8 pt-8 border-t border-white/5 text-center">
                <button 
                    onClick={() => { setIsLogin(!isLogin); setError(''); setSuccess('') }}
                    className="text-white/40 hover:text-white transition-colors text-sm font-bold uppercase tracking-widest"
                >
                    {isLogin ? "Don't have an account? Sign Up" : 'Already have an account? Login'}
                </button>
            </div>
        </div>
    )
}
