import { Outlet, useLocation } from 'react-router-dom'
import Sidebar from './Sidebar'
import Topbar from './Topbar'

const titles: Record<string, string> = {
  '/': 'Dashboard', '/inbox': 'Inbox', '/sessions': 'WA Sessions', '/api-tester': 'API Tester',
  '/templates': 'Templates', '/auto-reply': 'Auto-Reply', '/webhooks': 'Webhooks (n8n)',
  '/queue': 'Message Queue', '/groups': 'WA Groups', '/api-docs': 'API Docs',
  '/audit-logs': 'Audit Logs', '/user-approvals': 'User Approvals',
}

export default function Layout() {
  const { pathname } = useLocation()
  const title = titles[pathname] ?? 'WA Gateway'

  return (
    <div className="flex">
      <Sidebar />
      <div className="flex-1 ml-60">
        <Topbar title={title} />
        <main className="pt-14 min-h-screen bg-gray-50">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
