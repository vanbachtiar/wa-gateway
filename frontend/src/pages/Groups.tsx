import { useEffect, useState } from 'react'
import { RefreshCw, Users } from 'lucide-react'
import { groupsApi } from '../api/groups'
import { sessionsApi } from '../api/sessions'

export default function Groups() {
  const [sessions, setSessions] = useState<any[]>([])
  const [sessionId, setSessionId] = useState('')
  const [groups, setGroups] = useState<any[]>([])
  const [syncing, setSyncing] = useState(false)

  useEffect(() => { sessionsApi.list().then((s: any[]) => { setSessions(s); if (s[0]) setSessionId(s[0].id) }) }, [])
  useEffect(() => { if (sessionId) groupsApi.list(sessionId).then(setGroups) }, [sessionId])

  async function handleSync() {
    setSyncing(true)
    await groupsApi.sync(sessionId)
    setTimeout(async () => { setGroups(await groupsApi.list(sessionId)); setSyncing(false) }, 3000)
  }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <h2 className="text-xl font-semibold">WA Groups</h2>
          <select value={sessionId} onChange={e => setSessionId(e.target.value)} className="px-3 py-2 border border-gray-200 rounded-lg text-sm">
            {sessions.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <button onClick={handleSync} disabled={syncing || !sessionId}
          className="flex items-center gap-2 bg-gray-100 text-gray-700 px-4 py-2 rounded-lg text-sm hover:bg-gray-200 disabled:opacity-50">
          <RefreshCw size={16} className={syncing ? 'animate-spin' : ''} /> {syncing ? 'Sinkronisasi...' : 'Sync Grup'}
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {groups.map((g: any) => (
          <div key={g.id} className="bg-white rounded-xl border border-gray-100 p-4 flex items-center gap-3">
            <div className="w-10 h-10 bg-emerald-50 rounded-full flex items-center justify-center"><Users size={18} className="text-emerald-600" /></div>
            <div className="flex-1 min-w-0">
              <p className="font-medium text-gray-900 text-sm truncate">{g.name}</p>
              <p className="text-xs text-gray-400">{g.participantCount} anggota</p>
            </div>
          </div>
        ))}
        {groups.length === 0 && <div className="col-span-3 text-center py-12 text-gray-400">Belum ada grup — klik Sync untuk memuat dari WhatsApp</div>}
      </div>
    </div>
  )
}
