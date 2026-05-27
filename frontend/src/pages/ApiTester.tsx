import { useEffect, useState } from 'react'
import { Send } from 'lucide-react'
import { sessionsApi } from '../api/sessions'
import { messagesApi } from '../api/messages'

export default function ApiTester() {
  const [sessions, setSessions] = useState<any[]>([])
  const [sessionId, setSessionId] = useState('')
  const [to, setTo] = useState('')
  const [message, setMessage] = useState('')
  const [response, setResponse] = useState<any>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => { sessionsApi.list().then(setSessions) }, [])

  async function handleSend(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      const data = await messagesApi.sendText(sessionId, to, message)
      setResponse({ success: true, data })
    } catch (err: any) {
      setResponse({ success: false, error: err.response?.data ?? err.message })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="p-6 max-w-2xl">
      <h2 className="text-xl font-semibold mb-6">API Tester</h2>
      <div className="bg-white rounded-xl border border-gray-100 p-6 space-y-4">
        <div>
          <label className="text-sm font-medium text-gray-700 block mb-1">Session</label>
          <select value={sessionId} onChange={e => setSessionId(e.target.value)}
            className="w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500">
            <option value="">Pilih session...</option>
            {sessions.filter((s: any) => s.status === 'CONNECTED').map((s: any) => (
              <option key={s.id} value={s.id}>{s.name} ({s.phoneNumber})</option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-sm font-medium text-gray-700 block mb-1">Nomor Tujuan</label>
          <input type="text" value={to} onChange={e => setTo(e.target.value)} placeholder="628123456789"
            className="w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500" />
        </div>
        <div>
          <label className="text-sm font-medium text-gray-700 block mb-1">Pesan</label>
          <textarea value={message} onChange={e => setMessage(e.target.value)} rows={4} placeholder="Tulis pesan..."
            className="w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none" />
        </div>
        <button onClick={handleSend} disabled={loading || !sessionId || !to || !message}
          className="flex items-center gap-2 bg-emerald-500 text-white px-5 py-2.5 rounded-lg text-sm hover:bg-emerald-600 disabled:opacity-50">
          <Send size={16} /> {loading ? 'Mengirim...' : 'Kirim'}
        </button>
      </div>
      {response && (
        <div className={`mt-4 p-4 rounded-xl border ${response.success ? 'border-emerald-200 bg-emerald-50' : 'border-red-200 bg-red-50'}`}>
          <p className="text-xs font-medium mb-2 text-gray-700">Response:</p>
          <pre className="text-xs font-mono text-gray-800 overflow-x-auto">{JSON.stringify(response, null, 2)}</pre>
        </div>
      )}
    </div>
  )
}
