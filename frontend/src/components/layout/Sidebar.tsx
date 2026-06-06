import { NavLink } from 'react-router-dom'
import { LayoutDashboard, MessageSquare, Smartphone, TestTube, FileText, Reply, Webhook, ListOrdered, Users2, BookOpen, ClipboardList, UserCheck, LogOut, Database, Workflow } from 'lucide-react'
import { useAuthStore } from '../../store/auth.store'
import { useLogout } from '../../hooks/useLogout'
import clsx from 'clsx'

const navItems = [
  { group: 'MAIN', items: [
    { label: 'Dashboard', path: '/', icon: LayoutDashboard },
    { label: 'Inbox', path: '/inbox', icon: MessageSquare },
    { label: 'WA Sessions', path: '/sessions', icon: Smartphone },
    { label: 'API Tester', path: '/api-tester', icon: TestTube },
  ]},
  { group: 'AUTOMATION', items: [
    { label: 'Templates', path: '/templates', icon: FileText },
    { label: 'Auto-Reply', path: '/auto-reply', icon: Reply },
    { label: 'Webhooks (n8n)', path: '/webhooks', icon: Webhook },
    { label: 'Message Queue', path: '/queue', icon: ListOrdered },
    { label: 'WA Groups', path: '/groups', icon: Users2 },
    { label: 'Metabase Blast', path: '/metabase-blast', icon: Database },
    { label: 'Flow Builder', path: '/flow-builder', icon: Workflow },
  ]},
  { group: 'SYSTEM', items: [
    { label: 'API Docs', path: '/api-docs', icon: BookOpen },
    { label: 'Audit Logs', path: '/audit-logs', icon: ClipboardList },
    { label: 'User Approvals', path: '/user-approvals', icon: UserCheck },
  ]},
]

export default function Sidebar() {
  const { user } = useAuthStore()
  const handleLogout = useLogout()

  return (
    <aside className="w-60 min-h-screen bg-white border-r border-gray-100 flex flex-col fixed left-0 top-0 bottom-0 z-10">
      <div className="p-4 border-b border-gray-100">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-emerald-500 rounded-lg flex items-center justify-center text-white font-bold text-sm">WA</div>
          <div>
            <div className="font-semibold text-gray-900 text-sm">WA Gateway</div>
            <div className="text-xs text-gray-400">v2.0</div>
          </div>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto py-4 px-3">
        {navItems.map(group => (
          <div key={group.group} className="mb-4">
            <div className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2 px-2">{group.group}</div>
            {group.items.map(item => {
              if (item.path === '/user-approvals' && user?.role !== 'ADMIN') return null
              if (item.path === '/audit-logs' && user?.role !== 'ADMIN') return null
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.path === '/'}
                  className={({ isActive }) => clsx(
                    'flex items-center gap-3 px-3 py-2 rounded-lg text-sm mb-0.5 transition-colors',
                    isActive ? 'bg-emerald-50 text-emerald-700 font-medium' : 'text-gray-600 hover:bg-gray-50'
                  )}
                >
                  <item.icon size={16} />
                  {item.label}
                </NavLink>
              )
            })}
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-gray-100">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-emerald-100 rounded-full flex items-center justify-center text-emerald-700 font-semibold text-sm">
              {user?.name?.[0]?.toUpperCase()}
            </div>
            <div>
              <div className="text-sm font-medium text-gray-900">{user?.name}</div>
              <div className="text-xs text-gray-400">{user?.role?.toLowerCase()}</div>
            </div>
          </div>
          <button onClick={handleLogout} className="p-1.5 text-gray-400 hover:text-red-500 rounded-lg hover:bg-red-50 transition-colors">
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </aside>
  )
}
