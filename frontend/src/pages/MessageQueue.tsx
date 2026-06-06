import { useEffect, useState } from 'react'
import { Plus, Pause, Trash2, ChevronRight } from 'lucide-react'
import { queueApi } from '../api/queue'
import { sessionsApi } from '../api/sessions'
import StatusBadge from '../components/shared/StatusBadge'
import { format } from 'date-fns'

export default function MessageQueue() {
  const [jobs, setJobs] = useState<any[]>([])
  const [total, setTotal] = useState(0)
  const [sessions, setSessions] = useState<any[]>([])
  const [showCreate, setShowCreate] = useState(false)
  const [filter, setFilter] = useState({ sessionId: '', status: '' })

  async function load() {
    const params: Record<string, string> = {}
    if (filter.sessionId) params.sessionId = filter.sessionId
    if (filter.status) params.status = filter.status
    const result = await queueApi.list(params)
    setJobs(result.jobs)
    setTotal(result.total)
  }

  useEffect(() => { load(); sessionsApi.list().then(setSessions) }, [filter])

  const typeLabels: Record<string, string> = { SCHEDULED: 'Terjadwal', BLAST: 'Blast', RECURRING: 'Berulang', API: 'API' }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-semibold">Message Queue <span className="text-sm font-normal text-gray-500">({total} total)</span></h2>
        <button onClick={() => setShowCreate(true)}
          className="flex items-center gap-2 bg-emerald-500 text-white px-4 py-2 rounded-lg text-sm hover:bg-emerald-600">
          <Plus size={16} /> Buat Job
        </button>
      </div>

      <div className="flex gap-3 mb-4">
        <select value={filter.sessionId} onChange={e => setFilter(f => ({ ...f, sessionId: e.target.value }))}
          className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none">
          <option value="">Semua Session</option>
          {sessions.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select value={filter.status} onChange={e => setFilter(f => ({ ...f, status: e.target.value }))}
          className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none">
          <option value="">Semua Status</option>
          {['PENDING','RUNNING','DONE','FAILED','PAUSED'].map(s => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>{['Nama','Tipe','Status','Progress','Waktu','Aksi'].map(h => (
              <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500">{h}</th>
            ))}</tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {jobs.length === 0 && <tr><td colSpan={6} className="text-center py-12 text-gray-400">Belum ada job queue</td></tr>}
            {jobs.map((job: any) => (
              <tr key={job.id} className="hover:bg-gray-50/50">
                <td className="px-4 py-3 font-medium text-gray-900">{job.name}</td>
                <td className="px-4 py-3"><span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded">{typeLabels[job.type]}</span></td>
                <td className="px-4 py-3"><StatusBadge status={job.status} /></td>
                <td className="px-4 py-3">
                  {job.total > 0 && (
                    <div>
                      <div className="w-32 bg-gray-100 rounded-full h-1.5 mb-1">
                        <div className="bg-emerald-500 h-1.5 rounded-full" style={{ width: `${(job.progress / job.total) * 100}%` }} />
                      </div>
                      <span className="text-xs text-gray-500">{job.progress}/{job.total}</span>
                    </div>
                  )}
                </td>
                <td className="px-4 py-3 text-xs text-gray-500">
                  {job.scheduledAt ? format(new Date(job.scheduledAt), 'dd/MM/yy HH:mm') : job.cronExpr ?? '-'}
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-1">
                    {job.status === 'RUNNING' && (
                      <button onClick={() => queueApi.pause(job.id).then(load)} className="p-1.5 hover:bg-orange-50 text-orange-600 rounded"><Pause size={14} /></button>
                    )}
                    <button onClick={() => queueApi.delete(job.id).then(load)} className="p-1.5 hover:bg-red-50 text-red-500 rounded"><Trash2 size={14} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showCreate && <CreateJobModal sessions={sessions} onClose={() => { setShowCreate(false); load() }} />}
    </div>
  )
}

function CreateJobModal({ sessions, onClose }: { sessions: any[]; onClose: () => void }) {
  const [step, setStep] = useState(1)
  const [type, setType] = useState('BLAST')
  const [sessionId, setSessionId] = useState('')
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const [scheduledAt, setScheduledAt] = useState('')
  const [cronExpr, setCronExpr] = useState('0 9 * * *')
  const [csvFile, setCsvFile] = useState<File | null>(null)
  const [manualPhones, setManualPhones] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  async function handleSave() {
    setSaveError('')
    if (type === 'BLAST' && !csvFile) {
      setSaveError('Upload file CSV terlebih dahulu.')
      return
    }
    if (type === 'SCHEDULED' && !scheduledAt) {
      setSaveError('Pilih waktu kirim terlebih dahulu.')
      return
    }
    setSaving(true)
    try {
      if (type === 'BLAST') {
        const fd = new FormData()
        fd.append('sessionId', sessionId)
        fd.append('name', name)
        fd.append('message', message)
        fd.append('csv', csvFile!)
        await queueApi.createBlast(fd)
      } else if (type === 'SCHEDULED') {
        const phones = manualPhones.split('\n').map(p => p.trim()).filter(Boolean)
        await queueApi.createScheduled({ sessionId, name, scheduledAt: new Date(scheduledAt).toISOString(), recipients: phones.map(p => ({ phone: p, variables: {} })), content: { message } })
      } else if (type === 'RECURRING') {
        const phones = manualPhones.split('\n').map(p => p.trim()).filter(Boolean)
        await queueApi.createRecurring({ sessionId, name, cronExpr, recipients: phones.map(p => ({ phone: p, variables: {} })), content: { message } })
      }
      onClose()
    } catch (err: any) {
      setSaveError(err.response?.data?.error ?? 'Gagal menyimpan job')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl p-6 max-w-lg w-full shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center gap-2 mb-6">
          {[1,2,3].map(s => (
            <div key={s} className={`flex items-center gap-2 ${s < 3 ? 'flex-1' : ''}`}>
              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${step >= s ? 'bg-emerald-500 text-white' : 'bg-gray-100 text-gray-400'}`}>{s}</div>
              {s < 3 && <div className={`flex-1 h-0.5 ${step > s ? 'bg-emerald-500' : 'bg-gray-100'}`} />}
            </div>
          ))}
        </div>

        {step === 1 && (
          <div className="space-y-4">
            <h3 className="font-semibold">Pilih Tipe Job</h3>
            {[
              { value: 'BLAST', label: 'Blast', desc: 'Kirim ke banyak nomor (upload CSV)' },
              { value: 'SCHEDULED', label: 'Terjadwal', desc: 'Kirim pada tanggal & waktu tertentu' },
              { value: 'RECURRING', label: 'Berulang', desc: 'Kirim berulang sesuai jadwal cron' },
            ].map(opt => (
              <label key={opt.value} className={`flex items-start gap-3 p-3 border-2 rounded-xl cursor-pointer ${type === opt.value ? 'border-emerald-500 bg-emerald-50' : 'border-gray-100 hover:border-gray-200'}`}>
                <input type="radio" value={opt.value} checked={type === opt.value} onChange={e => setType(e.target.value)} className="mt-0.5" />
                <div>
                  <div className="font-medium text-sm">{opt.label}</div>
                  <div className="text-xs text-gray-500">{opt.desc}</div>
                </div>
              </label>
            ))}
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h3 className="font-semibold">Penerima & Konten</h3>
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1">Session</label>
              <select value={sessionId} onChange={e => setSessionId(e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm">
                <option value="">Pilih session...</option>
                {sessions.map((s: any) => <option key={s.id} value={s.id}>{s.name}{s.status !== 'CONNECTED' ? ` (${s.status})` : ''}</option>)}
              </select>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1">Nama Job</label>
              <input value={name} onChange={e => setName(e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
            </div>
            {type === 'BLAST' ? (
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1">Upload CSV (kolom: phone)</label>
                <input type="file" accept=".csv" onChange={e => setCsvFile(e.target.files?.[0] ?? null)} className="w-full text-sm text-gray-600" />
              </div>
            ) : (
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1">Nomor (satu per baris)</label>
                <textarea value={manualPhones} onChange={e => setManualPhones(e.target.value)} rows={4} placeholder="628123456789&#10;628234567890"
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm resize-none" />
              </div>
            )}
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1">Pesan</label>
              <textarea value={message} onChange={e => setMessage(e.target.value)} rows={3} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm resize-none" />
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <h3 className="font-semibold">Jadwal</h3>
            {type === 'SCHEDULED' && (
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1">Waktu Kirim</label>
                <input type="datetime-local" value={scheduledAt} onChange={e => setScheduledAt(e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
              </div>
            )}
            {type === 'RECURRING' && (
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1">Cron Expression</label>
                <input value={cronExpr} onChange={e => setCronExpr(e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-mono" />
                <p className="text-xs text-gray-400 mt-1">Contoh: <code>0 9 * * *</code> = setiap hari jam 9 pagi</p>
              </div>
            )}
            {type === 'BLAST' && <p className="text-sm text-gray-500">Job blast akan langsung dimulai setelah disimpan.</p>}
          </div>
        )}

        {saveError && <p className="mt-3 text-xs text-red-500">{saveError}</p>}
        <div className="flex gap-3 mt-3">
          <button onClick={onClose} className="px-4 py-2 border border-gray-200 rounded-lg text-sm hover:bg-gray-50">Batal</button>
          {step > 1 && <button onClick={() => setStep(s => s - 1)} className="px-4 py-2 border border-gray-200 rounded-lg text-sm hover:bg-gray-50">Kembali</button>}
          {step < 3 ? (
            <button onClick={() => setStep(s => s + 1)} disabled={step === 2 && (!sessionId || !name || !message)}
              className="flex-1 flex items-center justify-center gap-2 bg-emerald-500 text-white py-2 rounded-lg text-sm hover:bg-emerald-600 disabled:opacity-50">
              Lanjut <ChevronRight size={16} />
            </button>
          ) : (
            <button onClick={handleSave} disabled={saving}
              className="flex-1 bg-emerald-500 text-white py-2 rounded-lg text-sm hover:bg-emerald-600 disabled:opacity-50">
              {saving ? 'Menyimpan...' : 'Simpan Job'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
