import { useEffect, useState } from 'react'
import { Plus, Trash2, Edit2, Send } from 'lucide-react'
import { webhooksApi } from '../api/webhooks'
import { sessionsApi } from '../api/sessions'

export default function Webhooks() {
  const [sessions, setSessions] = useState<any[]>([])
  const [sessionId, setSessionId] = useState('')
  const [hooks, setHooks] = useState<any[]>([])
  const [modal, setModal] = useState<{ open: boolean; item?: any }>({ open: false })

  useEffect(() => { sessionsApi.list().then((s: any[]) => { setSessions(s); if (s[0]) setSessionId(s[0].id) }) }, [])
  useEffect(() => { if (sessionId) webhooksApi.list(sessionId).then(setHooks) }, [sessionId])

  function reload() { webhooksApi.list(sessionId).then(setHooks) }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <h2 className="text-xl font-semibold">Webhooks</h2>
          <select value={sessionId} onChange={e => setSessionId(e.target.value)} className="px-3 py-2 border border-gray-200 rounded-lg text-sm">
            {sessions.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
        <button onClick={() => setModal({ open: true })} className="flex items-center gap-2 bg-emerald-500 text-white px-4 py-2 rounded-lg text-sm hover:bg-emerald-600"><Plus size={16} /> Tambah</button>
      </div>
      <div className="grid gap-4">
        {hooks.map((h: any) => (
          <div key={h.id} className="bg-white rounded-xl border border-gray-100 p-4 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-900 truncate max-w-md">{h.url}</p>
              <div className="flex gap-1 mt-1">
                {(h.events as string[]).map(e => <span key={e} className="text-xs bg-blue-50 text-blue-600 px-2 py-0.5 rounded">{e}</span>)}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className={`text-xs px-2 py-0.5 rounded ${h.isActive ? 'bg-emerald-50 text-emerald-600' : 'bg-gray-100 text-gray-500'}`}>{h.isActive ? 'Aktif' : 'Nonaktif'}</span>
              <button onClick={() => webhooksApi.test(sessionId, h.id)} className="p-1.5 hover:bg-blue-50 text-blue-500 rounded" title="Test"><Send size={14} /></button>
              <button onClick={() => setModal({ open: true, item: h })} className="p-1.5 hover:bg-gray-100 rounded"><Edit2 size={14} /></button>
              <button onClick={() => webhooksApi.delete(sessionId, h.id).then(reload)} className="p-1.5 hover:bg-red-50 text-red-500 rounded"><Trash2 size={14} /></button>
            </div>
          </div>
        ))}
        {hooks.length === 0 && <div className="text-center py-12 text-gray-400 bg-white rounded-xl border border-gray-100">Belum ada webhook</div>}
      </div>
      {modal.open && <WebhookModal sessionId={sessionId} item={modal.item} onClose={() => { setModal({ open: false }); reload() }} />}
    </div>
  )
}

function WebhookModal({ sessionId, item, onClose }: { sessionId: string; item?: any; onClose: () => void }) {
  const [url, setUrl] = useState(item?.url ?? '')
  const [secret, setSecret] = useState(item?.secret ?? '')
  const [events, setEvents] = useState<string[]>(item?.events ?? ['message'])
  const [saving, setSaving] = useState(false)

  function toggleEvent(e: string) { setEvents(ev => ev.includes(e) ? ev.filter(x => x !== e) : [...ev, e]) }

  async function handleSave() {
    setSaving(true)
    const data = { url, events, secret: secret || undefined }
    if (item) await webhooksApi.update(sessionId, item.id, data)
    else await webhooksApi.create(sessionId, data)
    setSaving(false)
    onClose()
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl">
        <h3 className="text-lg font-semibold mb-4">{item ? 'Edit' : 'Tambah'} Webhook</h3>
        <div className="space-y-4">
          <div><label className="text-sm font-medium text-gray-700 block mb-1">URL</label><input value={url} onChange={e => setUrl(e.target.value)} placeholder="https://n8n.example.com/webhook/..." className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
          <div><label className="text-sm font-medium text-gray-700 block mb-1">Events</label>
            <div className="flex gap-2">{['message','connected','disconnected'].map(e => (
              <label key={e} className={`flex items-center gap-1.5 px-3 py-1.5 border rounded-lg cursor-pointer text-sm ${events.includes(e) ? 'border-emerald-500 bg-emerald-50 text-emerald-700' : 'border-gray-200 text-gray-600'}`}>
                <input type="checkbox" checked={events.includes(e)} onChange={() => toggleEvent(e)} className="sr-only" />{e}
              </label>
            ))}</div>
          </div>
          <div><label className="text-sm font-medium text-gray-700 block mb-1">HMAC Secret (opsional)</label><input value={secret} onChange={e => setSecret(e.target.value)} type="password" className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" /></div>
        </div>
        <div className="flex gap-3 mt-6">
          <button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-lg text-sm hover:bg-gray-50">Batal</button>
          <button onClick={handleSave} disabled={saving || !url || events.length === 0} className="flex-1 py-2 bg-emerald-500 text-white rounded-lg text-sm hover:bg-emerald-600 disabled:opacity-50">{saving ? 'Menyimpan...' : 'Simpan'}</button>
        </div>
      </div>
    </div>
  )
}
