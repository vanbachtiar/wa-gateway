import { useEffect, useState, useRef } from 'react'
import { Plus, Pause, Trash2, ChevronRight, Database } from 'lucide-react'
import { format } from 'date-fns'
import { metabaseBlastApi } from '../api/metabase-blast'
import { sessionsApi } from '../api/sessions'
import { queueApi } from '../api/queue'
import StatusBadge from '../components/shared/StatusBadge'

function scheduleLabel(job: any) {
  if (job.cronExpr) return 'Berulang'
  if (job.scheduledAt) return 'Terjadwal'
  return 'Segera'
}

export default function MetabaseBlast() {
  const [jobs, setJobs] = useState<any[]>([])
  const [total, setTotal] = useState(0)
  const [showCreate, setShowCreate] = useState(false)

  async function load() {
    const result = await metabaseBlastApi.list()
    setJobs(result.jobs)
    setTotal(result.total)
  }

  useEffect(() => { load() }, [])

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-semibold">
          Metabase Blast <span className="text-sm font-normal text-gray-500">({total} total)</span>
        </h2>
        <button onClick={() => setShowCreate(true)}
          className="flex items-center gap-2 bg-emerald-500 text-white px-4 py-2 rounded-lg text-sm hover:bg-emerald-600">
          <Plus size={16} /> Buat Job
        </button>
      </div>

      <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>{['Nama', 'Session', 'Jadwal', 'Status', 'Progress', 'Waktu', 'Aksi'].map(h => (
              <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500">{h}</th>
            ))}</tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {jobs.length === 0 && (
              <tr>
                <td colSpan={7} className="text-center py-16 text-gray-400">
                  <Database className="mx-auto mb-2 text-gray-300" size={32} />
                  <p>Belum ada job Metabase Blast</p>
                </td>
              </tr>
            )}
            {jobs.map(job => (
              <tr key={job.id} className="hover:bg-gray-50/50">
                <td className="px-4 py-3 font-medium text-gray-900">{job.name}</td>
                <td className="px-4 py-3 text-xs text-gray-500">{job.session?.name}</td>
                <td className="px-4 py-3">
                  <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded">{scheduleLabel(job)}</span>
                </td>
                <td className="px-4 py-3"><StatusBadge status={job.status} /></td>
                <td className="px-4 py-3">
                  {job.total > 0 && (
                    <div>
                      <div className="w-32 bg-gray-100 rounded-full h-1.5 mb-1">
                        <div className="bg-emerald-500 h-1.5 rounded-full"
                          style={{ width: `${(job.progress / job.total) * 100}%` }} />
                      </div>
                      <span className="text-xs text-gray-500">{job.progress}/{job.total}</span>
                    </div>
                  )}
                </td>
                <td className="px-4 py-3 text-xs text-gray-500">
                  {job.scheduledAt
                    ? format(new Date(job.scheduledAt), 'dd/MM/yy HH:mm')
                    : job.cronExpr ?? 'Segera'}
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-1">
                    {job.status === 'RUNNING' && (
                      <button onClick={() => queueApi.pause(job.id).then(load)}
                        className="p-1.5 hover:bg-orange-50 text-orange-600 rounded">
                        <Pause size={14} />
                      </button>
                    )}
                    <button onClick={() => queueApi.delete(job.id).then(load)}
                      className="p-1.5 hover:bg-red-50 text-red-500 rounded">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showCreate && (
        <CreateMetabaseJobModal onClose={() => { setShowCreate(false); load() }} />
      )}
    </div>
  )
}

function CreateMetabaseJobModal({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState(1)
  const [sessions, setSessions] = useState<any[]>([])

  // Step 1
  const [url, setUrl] = useState('')
  const [fetchingPreview, setFetchingPreview] = useState(false)
  const [previewError, setPreviewError] = useState('')
  const [preview, setPreview] = useState<{ columns: string[]; rows: Record<string, string>[] } | null>(null)

  // Step 2
  const [sessionId, setSessionId] = useState('')
  const [name, setName] = useState('')
  const [recipientType, setRecipientType] = useState<'PHONE' | 'GROUP'>('PHONE')
  const [recipientColumn, setRecipientColumn] = useState('')
  const [useTemplate, setUseTemplate] = useState(false)
  const [messageTemplate, setMessageTemplate] = useState('')
  const [message, setMessage] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Step 3
  const [scheduleType, setScheduleType] = useState<'IMMEDIATE' | 'SCHEDULED' | 'RECURRING'>('IMMEDIATE')
  const [scheduledAt, setScheduledAt] = useState('')
  const [cronExpr, setCronExpr] = useState('0 9 * * *')

  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  useEffect(() => { sessionsApi.list().then(setSessions) }, [])

  async function handleFetchPreview() {
    setFetchingPreview(true)
    setPreviewError('')
    setPreview(null)
    try {
      const data = await metabaseBlastApi.preview(url)
      setPreview(data)
      if (data.columns.length > 0) setRecipientColumn(data.columns[0])
    } catch (err: any) {
      setPreviewError(err.response?.data?.error ?? 'Gagal mengambil data dari Metabase')
    } finally {
      setFetchingPreview(false)
    }
  }

  function insertColumn(col: string) {
    const ta = textareaRef.current
    if (!ta) return
    const start = ta.selectionStart
    const end = ta.selectionEnd
    const inserted = `{{${col}}}`
    const newText = messageTemplate.slice(0, start) + inserted + messageTemplate.slice(end)
    setMessageTemplate(newText)
    setTimeout(() => {
      ta.selectionStart = ta.selectionEnd = start + inserted.length
      ta.focus()
    }, 0)
  }

  const step1Valid = preview !== null
  const step2Valid = !!(sessionId && name && recipientColumn && (useTemplate ? messageTemplate : message))

  async function handleSave() {
    if (scheduleType === 'SCHEDULED' && !scheduledAt) {
      setSaveError('Pilih waktu kirim terlebih dahulu.')
      return
    }
    setSaving(true)
    setSaveError('')
    try {
      await metabaseBlastApi.create({
        sessionId,
        name,
        scheduleType,
        scheduledAt: scheduleType === 'SCHEDULED' ? new Date(scheduledAt).toISOString() : undefined,
        cronExpr: scheduleType === 'RECURRING' ? cronExpr : undefined,
        content: {
          metabaseUrl: url,
          recipientType,
          recipientColumn,
          useTemplate,
          messageTemplate: useTemplate ? messageTemplate : '',
          message: useTemplate ? '' : message,
        },
      })
      onClose()
    } catch (err: any) {
      setSaveError(err.response?.data?.error ?? 'Gagal menyimpan job')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl p-6 max-w-2xl w-full shadow-2xl max-h-[90vh] overflow-y-auto">

        {/* Step indicator */}
        <div className="flex items-center gap-2 mb-6">
          {[1, 2, 3].map(s => (
            <div key={s} className={`flex items-center gap-2 ${s < 3 ? 'flex-1' : ''}`}>
              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold
                ${step >= s ? 'bg-emerald-500 text-white' : 'bg-gray-100 text-gray-400'}`}>{s}</div>
              {s < 3 && <div className={`flex-1 h-0.5 ${step > s ? 'bg-emerald-500' : 'bg-gray-100'}`} />}
            </div>
          ))}
        </div>

        {/* Step 1: Sumber Data */}
        {step === 1 && (
          <div className="space-y-4">
            <h3 className="font-semibold">Sumber Data Metabase</h3>
            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1">URL Public Question Metabase</label>
              <div className="flex gap-2">
                <input
                  value={url} onChange={e => setUrl(e.target.value)}
                  placeholder="https://metabase.example.com/public/question/abc-uuid"
                  className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <button onClick={handleFetchPreview} disabled={!url || fetchingPreview}
                  className="px-4 py-2 bg-emerald-500 text-white rounded-lg text-sm hover:bg-emerald-600 disabled:opacity-50">
                  {fetchingPreview ? 'Fetching...' : 'Preview'}
                </button>
              </div>
              {previewError && <p className="text-xs text-red-500 mt-1">{previewError}</p>}
            </div>

            {preview && (
              <div>
                <p className="text-xs text-gray-500 mb-2">
                  {preview.rows.length} baris pertama ({preview.columns.length} kolom):
                </p>
                <div className="overflow-x-auto border border-gray-100 rounded-lg">
                  <table className="text-xs w-full">
                    <thead className="bg-gray-50">
                      <tr>
                        {preview.columns.map(col => (
                          <th key={col} className="px-3 py-2 text-left font-medium text-gray-600 whitespace-nowrap">{col}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {preview.rows.map((row, i) => (
                        <tr key={i}>
                          {preview.columns.map(col => (
                            <td key={col} className="px-3 py-2 text-gray-700 whitespace-nowrap">{row[col]}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Step 2: Mapping & Pesan */}
        {step === 2 && (
          <div className="space-y-4">
            <h3 className="font-semibold">Mapping & Pesan</h3>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1">Session</label>
                <select value={sessionId} onChange={e => setSessionId(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm">
                  <option value="">Pilih session...</option>
                  {sessions.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name}{s.status !== 'CONNECTED' ? ` (${s.status})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1">Nama Job</label>
                <input value={name} onChange={e => setName(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
              </div>
            </div>

            <div>
              <label className="text-sm font-medium text-gray-700 block mb-2">Tipe Penerima</label>
              <div className="flex gap-3">
                {(['PHONE', 'GROUP'] as const).map(t => (
                  <label key={t} className={`flex items-center gap-2 px-4 py-2 border-2 rounded-xl cursor-pointer text-sm
                    ${recipientType === t ? 'border-emerald-500 bg-emerald-50 text-emerald-700' : 'border-gray-100 text-gray-600 hover:border-gray-200'}`}>
                    <input type="radio" checked={recipientType === t} onChange={() => setRecipientType(t)} className="sr-only" />
                    {t === 'PHONE' ? 'Nomor Individual' : 'WA Group'}
                  </label>
                ))}
              </div>
              {recipientType === 'GROUP' && (
                <p className="text-xs text-amber-600 bg-amber-50 px-3 py-2 rounded-lg mt-2">
                  Nilai kolom akan dicocokkan dengan nama Group WA yang sudah di-sync pada session yang dipilih.
                </p>
              )}
            </div>

            <div>
              <label className="text-sm font-medium text-gray-700 block mb-1">Kolom Penerima</label>
              <select value={recipientColumn} onChange={e => setRecipientColumn(e.target.value)}
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm">
                {preview?.columns.map(col => <option key={col} value={col}>{col}</option>)}
              </select>
              <p className="text-xs text-gray-400 mt-1">
                {recipientType === 'PHONE' ? 'Kolom yang berisi nomor HP (contoh: 628123456789)' : 'Kolom yang berisi nama Group WA'}
              </p>
            </div>

            <div>
              <div className="flex items-center gap-3 mb-2">
                <label className="text-sm font-medium text-gray-700">Format Pesan</label>
                <div className="flex border border-gray-200 rounded-lg overflow-hidden text-xs">
                  <button onClick={() => setUseTemplate(false)}
                    className={`px-3 py-1 ${!useTemplate ? 'bg-emerald-500 text-white' : 'text-gray-600 hover:bg-gray-50'}`}>
                    Statis
                  </button>
                  <button onClick={() => setUseTemplate(true)}
                    className={`px-3 py-1 ${useTemplate ? 'bg-emerald-500 text-white' : 'text-gray-600 hover:bg-gray-50'}`}>
                    Template variabel
                  </button>
                </div>
              </div>

              {useTemplate ? (
                <div>
                  <div className="flex flex-wrap gap-1 mb-2">
                    {preview?.columns.filter(c => c !== recipientColumn).map(col => (
                      <button key={col} onClick={() => insertColumn(col)}
                        className="text-xs px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded hover:bg-emerald-100">
                        {`{{${col}}}`}
                      </button>
                    ))}
                  </div>
                  <textarea
                    ref={textareaRef}
                    value={messageTemplate}
                    onChange={e => setMessageTemplate(e.target.value)}
                    rows={4}
                    placeholder="Halo {{nama}}, tagihan Rp{{jumlah}} jatuh tempo {{tanggal}}."
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm resize-none"
                  />
                </div>
              ) : (
                <textarea value={message} onChange={e => setMessage(e.target.value)}
                  rows={4} placeholder="Tulis pesan di sini..."
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm resize-none" />
              )}
            </div>
          </div>
        )}

        {/* Step 3: Jadwal */}
        {step === 3 && (
          <div className="space-y-4">
            <h3 className="font-semibold">Jadwal Pengiriman</h3>
            <div className="space-y-2">
              {([
                { value: 'IMMEDIATE', label: 'Sekarang', desc: 'Job langsung dieksekusi' },
                { value: 'SCHEDULED', label: 'Terjadwal', desc: 'Kirim pada tanggal & waktu tertentu' },
                { value: 'RECURRING', label: 'Berulang (Cron)', desc: 'Fetch & kirim berulang — data selalu fresh dari Metabase' },
              ] as const).map(opt => (
                <label key={opt.value} className={`flex items-start gap-3 p-3 border-2 rounded-xl cursor-pointer
                  ${scheduleType === opt.value ? 'border-emerald-500 bg-emerald-50' : 'border-gray-100 hover:border-gray-200'}`}>
                  <input type="radio" value={opt.value} checked={scheduleType === opt.value}
                    onChange={() => setScheduleType(opt.value)} className="mt-0.5" />
                  <div>
                    <div className="font-medium text-sm">{opt.label}</div>
                    <div className="text-xs text-gray-500">{opt.desc}</div>
                  </div>
                </label>
              ))}
            </div>

            {scheduleType === 'SCHEDULED' && (
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1">Waktu Kirim</label>
                <input type="datetime-local" value={scheduledAt} onChange={e => setScheduledAt(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
              </div>
            )}
            {scheduleType === 'RECURRING' && (
              <div>
                <label className="text-sm font-medium text-gray-700 block mb-1">Cron Expression</label>
                <input value={cronExpr} onChange={e => setCronExpr(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-mono" />
                <p className="text-xs text-gray-400 mt-1">Contoh: <code>0 9 * * *</code> = setiap hari jam 9 pagi</p>
              </div>
            )}
          </div>
        )}

        {saveError && <p className="mt-3 text-xs text-red-500">{saveError}</p>}
        <div className="flex gap-3 mt-3">
          <button onClick={onClose} className="px-4 py-2 border border-gray-200 rounded-lg text-sm hover:bg-gray-50">
            Batal
          </button>
          {step > 1 && (
            <button onClick={() => setStep(s => s - 1)} className="px-4 py-2 border border-gray-200 rounded-lg text-sm hover:bg-gray-50">
              Kembali
            </button>
          )}
          {step < 3 ? (
            <button
              onClick={() => setStep(s => s + 1)}
              disabled={(step === 1 && !step1Valid) || (step === 2 && !step2Valid)}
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
