import { useEffect, useState } from 'react'
import { Plus, Trash2, Edit2 } from 'lucide-react'
import { autoRepliesApi } from '../api/auto-replies'
import { sessionsApi } from '../api/sessions'

export default function AutoReply() {
  const [sessions, setSessions] = useState<any[]>([])
  const [sessionId, setSessionId] = useState('')
  const [rules, setRules] = useState<any[]>([])
  const [modal, setModal] = useState<{ open: boolean; item?: any }>({ open: false })

  useEffect(() => { sessionsApi.list().then((s: any[]) => { setSessions(s); if (s[0]) setSessionId(s[0].id) }) }, [])
  useEffect(() => { if (sessionId) autoRepliesApi.list(sessionId).then(setRules) }, [sessionId])

  const matchLabels: Record<string, string> = { EXACT: 'Tepat', CONTAINS: 'Mengandung', REGEX: 'Regex' }

  function reload() { autoRepliesApi.list(sessionId).then(setRules) }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <h2 className="text-xl font-semibold">Auto-Reply</h2>
          <select value={sessionId} onChange={e => setSessionId(e.target.value)} className="px-3 py-2 border border-gray-200 rounded-lg text-sm">
            {sessions.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <button onClick={() => setModal({ open: true })} disabled={!sessionId}
          className="flex items-center gap-2 bg-emerald-500 text-white px-4 py-2 rounded-lg text-sm hover:bg-emerald-600 disabled:opacity-50">
          <Plus size={16} /> Tambah Rule
        </button>
      </div>
      <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50"><tr>{['Keyword','Tipe','Response','Aktif','Aksi'].map(h => <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-gray-50">
            {rules.length === 0 && <tr><td colSpan={5} className="text-center py-12 text-gray-400">Belum ada rule</td></tr>}
            {rules.map((r: any) => (
              <tr key={r.id} className="hover:bg-gray-50/50">
                <td className="px-4 py-3 font-mono text-xs">{r.triggerKeyword}</td>
                <td className="px-4 py-3"><span className="text-xs bg-purple-50 text-purple-600 px-2 py-0.5 rounded">{matchLabels[r.matchType]}</span></td>
                <td className="px-4 py-3 text-gray-600 truncate max-w-xs">{r.responseContent}</td>
                <td className="px-4 py-3">
                  <button onClick={() => autoRepliesApi.update(sessionId, r.id, { isActive: !r.isActive }).then(reload)}
                    className={`w-10 h-5 rounded-full transition-colors relative ${r.isActive ? 'bg-emerald-500' : 'bg-gray-200'}`}>
                    <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-all ${r.isActive ? 'left-5' : 'left-0.5'}`} />
                  </button>
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-1">
                    <button onClick={() => setModal({ open: true, item: r })} className="p-1.5 hover:bg-gray-100 rounded"><Edit2 size={14} /></button>
                    <button onClick={() => autoRepliesApi.delete(sessionId, r.id).then(reload)} className="p-1.5 hover:bg-red-50 text-red-500 rounded"><Trash2 size={14} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {modal.open && <AutoReplyModal sessionId={sessionId} item={modal.item} onClose={() => { setModal({ open: false }); reload() }} />}
    </div>
  )
}

function AutoReplyModal({ sessionId, item, onClose }: { sessionId: string; item?: any; onClose: () => void }) {
  const [keyword, setKeyword] = useState(item?.triggerKeyword ?? '')
  const [matchType, setMatchType] = useState(item?.matchType ?? 'CONTAINS')
  const [response, setResponse] = useState(item?.responseContent ?? '')
  const [saving, setSaving] = useState(false)

  async function handleSave() {
    setSaving(true)
    const data = { triggerKeyword: keyword, matchType, responseContent: response }
    if (item) await autoRepliesApi.update(sessionId, item.id, data)
    else await autoRepliesApi.create(sessionId, data)
    setSaving(false)
    onClose()
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl">
        <h3 className="text-lg font-semibold mb-4">{item ? 'Edit' : 'Tambah'} Auto-Reply Rule</h3>
        <div className="space-y-4">
          <div><label className="text-sm font-medium text-gray-700 block mb-1">Keyword Trigger</label><input value={keyword} onChange={e => setKeyword(e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
          <div><label className="text-sm font-medium text-gray-700 block mb-1">Tipe Match</label>
            <select value={matchType} onChange={e => setMatchType(e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm">
              <option value="CONTAINS">Mengandung (contains)</option><option value="EXACT">Tepat (exact)</option><option value="REGEX">Regex</option>
            </select>
          </div>
          <div><label className="text-sm font-medium text-gray-700 block mb-1">Response</label><textarea value={response} onChange={e => setResponse(e.target.value)} rows={3} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm resize-none" /></div>
        </div>
        <div className="flex gap-3 mt-6">
          <button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-lg text-sm hover:bg-gray-50">Batal</button>
          <button onClick={handleSave} disabled={saving || !keyword || !response} className="flex-1 py-2 bg-emerald-500 text-white rounded-lg text-sm hover:bg-emerald-600 disabled:opacity-50">{saving ? 'Menyimpan...' : 'Simpan'}</button>
        </div>
      </div>
    </div>
  )
}
