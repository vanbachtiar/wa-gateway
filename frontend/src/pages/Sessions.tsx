import { useEffect, useState } from 'react'
import { Plus, WifiOff, Settings, Trash2, QrCode } from 'lucide-react'
import { sessionsApi } from '../api/sessions'
import StatusBadge from '../components/shared/StatusBadge'
import QRModal from '../components/shared/QRModal'
import ConfirmDialog from '../components/shared/ConfirmDialog'

export default function Sessions() {
  const [sessions, setSessions] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [qrSession, setQrSession] = useState<string | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [settingsSession, setSettingsSession] = useState<any | null>(null)
  const [newName, setNewName] = useState('')
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState('')

  async function load() {
    setLoading(true)
    setSessions(await sessionsApi.list())
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  async function handleConnect(id: string) {
    await sessionsApi.connect(id)
    setQrSession(id)
  }

  async function handleDisconnect(id: string) {
    await sessionsApi.disconnect(id)
    await load()
  }

  async function handleDelete() {
    if (!deleteId) return
    await sessionsApi.delete(deleteId)
    setDeleteId(null)
    await load()
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    if (!newName.trim()) return
    setCreating(true)
    setCreateError('')
    try {
      await sessionsApi.create(newName)
      setNewName('')
      await load()
    } catch (err: any) {
      setCreateError(err.response?.data?.error ?? 'Gagal membuat session')
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-semibold text-gray-900">WA Sessions</h2>
        <div className="flex flex-col items-end gap-1">
          <form onSubmit={handleCreate} className="flex gap-2">
            <input
              type="text" placeholder="Nama session..." value={newName}
              onChange={e => setNewName(e.target.value)}
              className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <button type="submit" disabled={creating || !newName.trim()}
              className="flex items-center gap-2 bg-emerald-500 text-white px-4 py-2 rounded-lg text-sm hover:bg-emerald-600 disabled:opacity-50">
              <Plus size={16} /> {creating ? 'Membuat...' : 'Tambah'}
            </button>
          </form>
          {createError && <p className="text-xs text-red-500">{createError}</p>}
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><div className="animate-spin w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full" /></div>
      ) : sessions.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <p className="text-lg mb-1">Belum ada session</p>
          <p className="text-sm">Buat session baru untuk mulai menghubungkan WhatsApp</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {sessions.map((session: any) => (
            <div key={session.id} className="bg-white rounded-xl border border-gray-100 p-5">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h3 className="font-semibold text-gray-900">{session.name}</h3>
                  {session.phoneNumber && <p className="text-sm text-gray-500">{session.phoneNumber}</p>}
                </div>
                <StatusBadge status={session.status} />
              </div>

              {session.settings?.warmupEnabled && (
                <div className="text-xs text-amber-600 bg-amber-50 px-2 py-1 rounded mb-3">
                  🌱 Warm-up hari ke-{session.settings.warmupCurrentDay}
                </div>
              )}

              <div className="flex gap-2 flex-wrap">
                {session.status === 'DISCONNECTED' ? (
                  <button onClick={() => handleConnect(session.id)}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500 text-white rounded-lg text-xs hover:bg-emerald-600">
                    <QrCode size={13} /> Connect
                  </button>
                ) : (
                  <button onClick={() => handleDisconnect(session.id)}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 text-gray-700 rounded-lg text-xs hover:bg-gray-200">
                    <WifiOff size={13} /> Disconnect
                  </button>
                )}
                <button onClick={() => setSettingsSession(session)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 text-gray-700 rounded-lg text-xs hover:bg-gray-200">
                  <Settings size={13} /> Settings
                </button>
                <button onClick={() => setDeleteId(session.id)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-red-50 text-red-600 rounded-lg text-xs hover:bg-red-100">
                  <Trash2 size={13} /> Hapus
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {qrSession && (
        <QRModal sessionId={qrSession} onClose={() => { setQrSession(null); load() }} onConnected={() => { setQrSession(null); load() }} />
      )}

      {deleteId && (
        <ConfirmDialog
          title="Hapus Session" message="Session dan semua data terkait akan dihapus permanen." danger
          onConfirm={handleDelete} onCancel={() => setDeleteId(null)} confirmLabel="Hapus"
        />
      )}

      {settingsSession && (
        <SessionSettingsModal session={settingsSession} onClose={() => { setSettingsSession(null); load() }} />
      )}
    </div>
  )
}

function SessionSettingsModal({ session, onClose }: { session: any; onClose: () => void }) {
  const [settings, setSettings] = useState({ ...session.settings })
  const [saving, setSaving] = useState(false)

  async function handleSave() {
    setSaving(true)
    await sessionsApi.updateSettings(session.id, settings)
    setSaving(false)
    onClose()
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl max-h-[90vh] overflow-y-auto">
        <h3 className="text-lg font-semibold mb-4">Settings: {session.name}</h3>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-gray-600">Max/Jam</label>
              <input type="number" value={settings.rateLimitPerHour}
                onChange={e => setSettings((s: any) => ({ ...s, rateLimitPerHour: Number(e.target.value) }))}
                className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" />
            </div>
            <div>
              <label className="text-xs font-medium text-gray-600">Max/Hari</label>
              <input type="number" value={settings.rateLimitPerDay}
                onChange={e => setSettings((s: any) => ({ ...s, rateLimitPerDay: Number(e.target.value) }))}
                className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" />
            </div>
            <div>
              <label className="text-xs font-medium text-gray-600">Delay Min (ms)</label>
              <input type="number" value={settings.delayMinMs}
                onChange={e => setSettings((s: any) => ({ ...s, delayMinMs: Number(e.target.value) }))}
                className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" />
            </div>
            <div>
              <label className="text-xs font-medium text-gray-600">Delay Max (ms)</label>
              <input type="number" value={settings.delayMaxMs}
                onChange={e => setSettings((s: any) => ({ ...s, delayMaxMs: Number(e.target.value) }))}
                className="w-full mt-1 px-3 py-2 border border-gray-200 rounded-lg text-sm" />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <input type="checkbox" id="warmup" checked={settings.warmupEnabled}
              onChange={e => setSettings((s: any) => ({ ...s, warmupEnabled: e.target.checked }))}
              className="w-4 h-4 accent-emerald-500" />
            <label htmlFor="warmup" className="text-sm text-gray-700">Aktifkan Warm-up Mode (nomor baru)</label>
          </div>
        </div>

        <div className="flex gap-3 mt-6">
          <button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-lg text-sm hover:bg-gray-50">Batal</button>
          <button onClick={handleSave} disabled={saving}
            className="flex-1 py-2 bg-emerald-500 text-white rounded-lg text-sm hover:bg-emerald-600 disabled:opacity-50">
            {saving ? 'Menyimpan...' : 'Simpan'}
          </button>
        </div>
      </div>
    </div>
  )
}
