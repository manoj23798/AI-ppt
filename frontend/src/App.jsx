import { useState, useEffect } from 'react'
import Presenter from './components/Presenter'
import Uploader from './components/Uploader'
import Auth from './components/Auth'
import { LogOut, User } from 'lucide-react'

function App() {
  const [user, setUser] = useState(null)
  const [view, setView] = useState('uploader')
  const [slides, setSlides] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const session = localStorage.getItem('presenter_session')
    if (session) {
      setUser(JSON.parse(session))
    }
    setLoading(false)
  }, [])

  const handleLogout = () => {
    localStorage.removeItem('presenter_session')
    setUser(null)
    setView('uploader')
  }

  const handleUploadComplete = (newSlides) => {
    setSlides(newSlides)
    setView('presenter')
  }

  if (loading) return null

  if (!user) {
    return (
      <div className="w-full h-screen bg-slate-950 text-white flex items-center justify-center font-sans p-6">
        <Auth onLogin={setUser} />
      </div>
    )
  }

  return (
    <div className="w-full h-screen bg-slate-950 text-white flex flex-col items-center justify-center font-sans tracking-tight">
      {/* HEADER CONTROLS - REFINED COMPACT GLASSY */}
      <div className="absolute top-4 right-6 flex items-center z-[100]">
        <div className="flex items-center gap-3 bg-white/5 backdrop-blur-3xl border border-white/10 px-4 py-2 rounded-xl shadow-2xl">
          <div className="flex items-center gap-2 pr-3 border-r border-white/10">
            <div className="w-6 h-6 bg-blue-600 rounded flex items-center justify-center shadow-lg">
              <User className="w-3.5 h-3.5 text-white" />
            </div>
            <span className="text-xs font-bold tracking-tight opacity-80">{user.username}</span>
          </div>
          <button 
            onClick={handleLogout}
            className="flex items-center justify-center w-8 h-8 rounded-lg text-white/20 hover:text-red-500 hover:bg-red-500/10 transition-all group"
            title="Sign Out"
          >
            <LogOut className="w-4 h-4 group-hover:translate-x-0.5 transition-all" />
          </button>
        </div>
      </div>

      {view === 'uploader' && (
        <Uploader onUploadComplete={handleUploadComplete} />
      )}

      {view === 'presenter' && (
        <Presenter slides={slides} onBack={() => setView('uploader')} />
      )}
      
      <div className="absolute bottom-4 text-[9px] font-black text-white/10 tracking-[1em] uppercase pointer-events-none">
        Standalone Architecture • Secure Local Auth
      </div>
    </div>
  )
}

export default App
