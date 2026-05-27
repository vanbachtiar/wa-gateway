import { useEffect, useState } from 'react'
import { auditLogsApi } from '../api/audit-logs'
import { format } from 'date-fns'

export default function AuditLogs() {
  const [logs, setLogs] = useState<any[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [filter, setFilter] = useState({ action: '', from: '', to: '' })

  async function load() {
    const params: Record<string, string> = { page: String(page), limit: '50' }
    if (filter.action) params.action = filter.action
    if (filter.from) params.from = filter.from
    if (filter.to) params.to = filter.to
    const data = await auditLogsApi.list(params)
    setLogs(data.logs ?? [])
    setTotal(data.total ?? 0)
  }

  useEffect(() => { load() }, [page, filter])

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-semibold">Audit Logs <span className="text-sm font-normal text-gray-500">({total})</span></h2>
      </div>
      <div className="flex gap-3 mb-4 flex-wrap">
        <input placeholder="Cari action..." value={filter.action} onChange={e => setFilter(f => ({ ...f, action: e.target.value }))}
          className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none" />
        <input type="date" value={filter.from} onChange={e => setFilter(f => ({ ...f, from: e.target.value }))} className="px-3 py-2 border border-gray-200 rounded-lg text-sm" />
        <input type="date" value={filter.to} onChange={e => setFilter(f => ({ ...f, to: e.target.value }))} className="px-3 py-2 border border-gray-200 rounded-lg text-sm" />
      </div>
      <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50"><tr>{['Waktu','User','Action','IP'].map(h => <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-gray-50">
            {logs.map((log: any) => (
              <tr key={log.id} className="hover:bg-gray-50/50">
                <td className="px-4 py-3 text-xs text-gray-500">{format(new Date(log.createdAt), 'dd/MM/yy HH:mm:ss')}</td>
                <td className="px-4 py-3 text-xs">{log.user?.name ?? 'System'}</td>
                <td className="px-4 py-3 font-mono text-xs text-gray-700">{log.action}</td>
                <td className="px-4 py-3 text-xs text-gray-400">{log.ip ?? '-'}</td>
              </tr>
            ))}
            {logs.length === 0 && <tr><td colSpan={4} className="text-center py-12 text-gray-400">Belum ada log</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="flex justify-center gap-2 mt-4">
        {page > 1 && <button onClick={() => setPage(p => p - 1)} className="px-4 py-2 border border-gray-200 rounded-lg text-sm hover:bg-gray-50">← Prev</button>}
        <span className="px-4 py-2 text-sm text-gray-500">Halaman {page}</span>
        {logs.length === 50 && <button onClick={() => setPage(p => p + 1)} className="px-4 py-2 border border-gray-200 rounded-lg text-sm hover:bg-gray-50">Next →</button>}
      </div>
    </div>
  )
}
