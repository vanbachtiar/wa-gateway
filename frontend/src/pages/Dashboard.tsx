import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Smartphone, TestTube, BookOpen, ClipboardList, Eye, EyeOff, Copy, RefreshCw } from 'lucide-react'
import StatCard from '../components/shared/StatCard'
import { sessionsApi } from '../api/sessions'
import { apiKeysApi } from '../api/api-keys'
import { useAuthStore } from '../store/auth.store'
import client from '../api/client'

export default function Dashboard() {
  const { user } = useAuthStore()
  const [sessions, setSessions] = useState<any[]>([])
  const [stats, setStats] = useState({ today: 0, total: 0 })
  const [apiKey, setApiKey] = useState<{ preview: string } | null>(null)
  const [keyVisible, setKeyVisible] = useState(false)
  const [newKey, setNewKey] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    sessionsApi.list().then(setSessions)
    apiKeysApi.list().then((keys: any[]) => keys.length && setApiKey(keys[0]))
    client.get('/messages?limit=1').then(r => {
      setStats(prev => ({ ...prev, total: r.data.total ?? 0 }))
    }).catch(() => {})
    const today = new Date().toISOString().split('T')[0]
    client.get(`/messages?from=${today}&limit=1`).then(r => {
      setStats(prev => ({ ...prev, today: r.data.total ?? 0 }))
    }).catch(() => {})
  }, [])

  const connected = sessions.filter((s: any) => s.status === 'CONNECTED').length

  async function handleRegenerate() {
    const data = await apiKeysApi.regenerate()
    setNewKey(data.key)
    setApiKey({ preview: data.preview })
    setKeyVisible(true)
  }

  function handleCopy(text: string) {
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const displayKey = newKey && keyVisible ? newKey : (apiKey?.preview ?? 'Belum ada API key')
  const curlExample = `curl -X POST http://localhost:3000/api/v1/messages/send-text \\
  -H "X-API-Key: YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "session_id": "sess_xxx",
    "to": "08123456789",
    "message": "Halo dari API!"
  }'`

  return (
    <div className="p-6 space-y-6">
      <div className="bg-gradient-to-r from-emerald-500 to-teal-600 rounded-2xl p-6 text-white">
        <h2 className="text-2xl font-bold">Halo, {user?.name} 👋</h2>
        <p className="text-emerald-100 mt-1">Kelola WhatsApp API Gateway Anda dari satu dashboard.</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Total Sessions" value={sessions.length} />
        <StatCard label="Connected" value={connected} color="text-emerald-600" />
        <StatCard label="Pesan Hari Ini" value={stats.today} color="text-blue-600" />
        <StatCard label="Total Pesan" value={stats.total} />
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-xl border border-gray-100 p-6">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="font-semibold text-gray-900">🔑 API Key</h3>
              <p className="text-sm text-gray-500">Gunakan ini untuk integrasi backend (header X-API-Key)</p>
            </div>
            <button onClick={handleRegenerate} className="flex items-center gap-2 px-3 py-1.5 text-sm border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors">
              <RefreshCw size={14} /> Regenerate
            </button>
          </div>

          <div className="flex items-center gap-2 bg-gray-50 rounded-lg px-4 py-2.5 mb-2">
            <code className="flex-1 text-sm text-gray-700 truncate font-mono">
              {keyVisible ? displayKey : displayKey.replace(/./g, '*').slice(0, 30) + '...'}
            </code>
            <button onClick={() => setKeyVisible(!keyVisible)} className="text-gray-400 hover:text-gray-700">
              {keyVisible ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
            <button onClick={() => handleCopy(displayKey)} className="text-gray-400 hover:text-gray-700">
              <Copy size={16} />
            </button>
          </div>
          {copied && <p className="text-xs text-emerald-600 mb-2">✓ Disalin!</p>}
          {newKey && <p className="text-xs text-amber-600 mb-3">⚠ Simpan API key ini sekarang — tidak akan ditampilkan lagi.</p>}
          <p className="text-xs text-gray-400 mb-4">API Key disembunyikan demi keamanan. Klik "Regenerate" untuk membuat key baru.</p>

          <div>
            <p className="text-sm font-medium text-gray-700 mb-2">Contoh Penggunaan</p>
            <div className="bg-gray-900 text-green-400 rounded-lg p-4 text-xs font-mono overflow-x-auto">
              <pre>{curlExample}</pre>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-gray-100 p-5">
            <h3 className="font-semibold text-gray-900 mb-3">⚡ Quick Actions</h3>
            <div className="space-y-2">
              {[
                { label: 'Connect WhatsApp', sub: 'Scan QR untuk konek nomor', icon: Smartphone, path: '/sessions' },
                { label: 'API Tester', sub: 'Test kirim pesan langsung', icon: TestTube, path: '/api-tester' },
                { label: 'Lihat Dokumentasi', sub: 'Cara pakai API lengkap', icon: BookOpen, path: '/api-docs' },
                { label: 'Audit Log', sub: 'Riwayat aktivitas akun', icon: ClipboardList, path: '/audit-logs' },
              ].map(action => (
                <Link key={action.path} to={action.path} className="flex items-center gap-3 p-2.5 rounded-lg hover:bg-gray-50 transition-colors">
                  <div className="w-8 h-8 bg-emerald-50 rounded-lg flex items-center justify-center">
                    <action.icon size={16} className="text-emerald-600" />
                  </div>
                  <div>
                    <div className="text-sm font-medium text-gray-900">{action.label}</div>
                    <div className="text-xs text-gray-400">{action.sub}</div>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          <div className="bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl p-5 text-white">
            <h3 className="font-semibold mb-3">💡 Tips Keamanan</h3>
            <ul className="space-y-1.5 text-sm text-blue-100">
              <li>• Jangan share API Key</li>
              <li>• Rotate key setiap 3 bulan</li>
              <li>• Pakai HTTPS di production</li>
              <li>• Monitor audit log berkala</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  )
}
