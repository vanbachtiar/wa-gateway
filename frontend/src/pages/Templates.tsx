import { useEffect, useState } from 'react'
import { Plus, Edit2, Trash2 } from 'lucide-react'
import { templatesApi } from '../api/templates'
import ConfirmDialog from '../components/shared/ConfirmDialog'

export default function Templates() {
  const [templates, setTemplates] = useState<any[]>([])
  const [modal, setModal] = useState<{ open: boolean; item?: any }>({ open: false })
  const [deleteId, setDeleteId] = useState<string | null>(null)

  async function load() { setTemplates(await templatesApi.list()) }
  useEffect(() => { load() }, [])

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-semibold">Templates</h2>
        <button onClick={() => setModal({ open: true })}
          className="flex items-center gap-2 bg-emerald-500 text-white px-4 py-2 rounded-lg text-sm hover:bg-emerald-600">
          <Plus size={16} /> Tambah Template
        </button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {templates.map((t: any) => (
          <div key={t.id} className="bg-white rounded-xl border border-gray-100 p-5">
            <div className="flex items-start justify-between mb-2">
              <h3 className="font-medium text-gray-900">{t.name}</h3>
              <div className="flex gap-1">
                <button onClick={() => setModal({ open: true, item: t })} className="p-1.5 hover:bg-gray-100 rounded"><Edit2 size={14} /></button>
                <button onClick={() => setDeleteId(t.id)} className="p-1.5 hover:bg-red-50 text-red-500 rounded"><Trash2 size={14} /></button>
              </div>
            </div>
            <p className="text-sm text-gray-600 mb-3 line-clamp-3">{t.content}</p>
            {Array.isArray(t.variables) && t.variables.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {t.variables.map((v: string) => (
                  <span key={v} className="text-xs bg-blue-50 text-blue-600 px-2 py-0.5 rounded">{`{{${v}}}`}</span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      {modal.open && <TemplateModal item={modal.item} onClose={() => { setModal({ open: false }); load() }} />}
      {deleteId && (
        <ConfirmDialog title="Hapus Template" message="Template ini akan dihapus." danger
          onConfirm={async () => { await templatesApi.delete(deleteId!); setDeleteId(null); load() }}
          onCancel={() => setDeleteId(null)} confirmLabel="Hapus" />
      )}
    </div>
  )
}

function TemplateModal({ item, onClose }: { item?: any; onClose: () => void }) {
  const [name, setName] = useState(item?.name ?? '')
  const [content, setContent] = useState(item?.content ?? '')
  const [saving, setSaving] = useState(false)
  const vars = content.match(/\{\{(\w+)\}\}/g)?.map((v: string) => v.slice(2, -2)) ?? []

  async function handleSave() {
    setSaving(true)
    if (item) await templatesApi.update(item.id, { name, content })
    else await templatesApi.create({ name, content })
    setSaving(false)
    onClose()
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl p-6 max-w-lg w-full shadow-2xl">
        <h3 className="text-lg font-semibold mb-4">{item ? 'Edit' : 'Tambah'} Template</h3>
        <div className="space-y-4">
          <div>
            <label className="text-sm font-medium text-gray-700 block mb-1">Nama</label>
            <input value={name} onChange={e => setName(e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm" />
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700 block mb-1">Konten (gunakan {`{{variabel}}`})</label>
            <textarea value={content} onChange={e => setContent(e.target.value)} rows={5}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm resize-none" />
          </div>
          {vars.length > 0 && (
            <div className="flex flex-wrap gap-1">
              <span className="text-xs text-gray-500 mr-1">Variabel:</span>
              {vars.map((v: string) => <span key={v} className="text-xs bg-blue-50 text-blue-600 px-2 py-0.5 rounded">{v}</span>)}
            </div>
          )}
        </div>
        <div className="flex gap-3 mt-6">
          <button onClick={onClose} className="flex-1 py-2 border border-gray-200 rounded-lg text-sm hover:bg-gray-50">Batal</button>
          <button onClick={handleSave} disabled={saving || !name || !content}
            className="flex-1 py-2 bg-emerald-500 text-white rounded-lg text-sm hover:bg-emerald-600 disabled:opacity-50">
            {saving ? 'Menyimpan...' : 'Simpan'}
          </button>
        </div>
      </div>
    </div>
  )
}
