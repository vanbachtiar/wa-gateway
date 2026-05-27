import { Search, LogOut } from 'lucide-react'
import { useLogout } from '../../hooks/useLogout'

interface Props { title: string }

export default function Topbar({ title }: Props) {
  const handleLogout = useLogout()

  return (
    <header className="h-14 bg-white border-b border-gray-100 flex items-center justify-between px-6 fixed top-0 right-0 left-60 z-10">
      <h1 className="text-lg font-semibold text-gray-900">{title}</h1>
      <div className="flex items-center gap-2">
        <button className="p-2 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-100 transition-colors">
          <Search size={18} />
        </button>
        <button onClick={handleLogout} className="flex items-center gap-2 text-sm text-gray-600 hover:text-red-600 px-3 py-1.5 rounded-lg hover:bg-red-50 transition-colors">
          <LogOut size={16} /> Logout
        </button>
      </div>
    </header>
  )
}
