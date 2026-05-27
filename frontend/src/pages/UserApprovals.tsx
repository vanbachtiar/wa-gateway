import { useEffect, useState } from 'react'
import { usersApi } from '../api/users'
import { CheckCircle, XCircle } from 'lucide-react'
import { format } from 'date-fns'

export default function UserApprovals() {
  const [users, setUsers] = useState<any[]>([])
  const [tab, setTab] = useState<'PENDING' | 'ACTIVE' | 'BANNED'>('PENDING')

  async function load() { setUsers(await usersApi.list()) }
  useEffect(() => { load() }, [])

  const filtered = users.filter((u: any) => u.status === tab)

  return (
    <div className="p-6">
      <h2 className="text-xl font-semibold mb-6">User Approvals</h2>
      <div className="flex gap-1 mb-6 bg-gray-100 rounded-xl p-1 w-fit">
        {(['PENDING','ACTIVE','BANNED'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${tab === t ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}>
            {t} ({users.filter((u: any) => u.status === t).length})
          </button>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((u: any) => (
          <div key={u.id} className="bg-white rounded-xl border border-gray-100 p-5">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center font-semibold text-gray-700">{u.name[0].toUpperCase()}</div>
              <div>
                <p className="font-medium text-gray-900 text-sm">{u.name}</p>
                <p className="text-xs text-gray-500">{u.email}</p>
                <p className="text-xs text-gray-400">Daftar: {format(new Date(u.createdAt), 'dd/MM/yyyy')}</p>
              </div>
            </div>
            <div className="flex gap-2">
              {u.status !== 'ACTIVE' && (
                <button onClick={() => usersApi.updateStatus(u.id, 'ACTIVE').then(load)}
                  className="flex items-center gap-1.5 flex-1 justify-center py-1.5 bg-emerald-50 text-emerald-600 rounded-lg text-xs hover:bg-emerald-100">
                  <CheckCircle size={13} /> Approve
                </button>
              )}
              {u.status !== 'BANNED' && (
                <button onClick={() => usersApi.updateStatus(u.id, 'BANNED').then(load)}
                  className="flex items-center gap-1.5 flex-1 justify-center py-1.5 bg-red-50 text-red-600 rounded-lg text-xs hover:bg-red-100">
                  <XCircle size={13} /> Ban
                </button>
              )}
            </div>
          </div>
        ))}
        {filtered.length === 0 && <div className="col-span-3 text-center py-12 text-gray-400">Tidak ada user dengan status {tab}</div>}
      </div>
    </div>
  )
}
