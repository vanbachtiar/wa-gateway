import clsx from 'clsx'

const styles: Record<string, string> = {
  CONNECTED: 'bg-emerald-100 text-emerald-700',
  CONNECTING: 'bg-yellow-100 text-yellow-700',
  DISCONNECTED: 'bg-gray-100 text-gray-600',
  RUNNING: 'bg-blue-100 text-blue-700',
  DONE: 'bg-emerald-100 text-emerald-700',
  FAILED: 'bg-red-100 text-red-700',
  PENDING: 'bg-gray-100 text-gray-600',
  PAUSED: 'bg-orange-100 text-orange-700',
  SENT: 'bg-emerald-100 text-emerald-700',
  QUEUED: 'bg-gray-100 text-gray-600',
  SENDING: 'bg-blue-100 text-blue-700',
  ACTIVE: 'bg-emerald-100 text-emerald-700',
  BANNED: 'bg-red-100 text-red-700',
}

const labels: Record<string, string> = {
  CONNECTED: 'Terhubung', CONNECTING: 'Menghubungkan', DISCONNECTED: 'Terputus',
  RUNNING: 'Berjalan', DONE: 'Selesai', FAILED: 'Gagal', PENDING: 'Antri',
  PAUSED: 'Dijeda', SENT: 'Terkirim', QUEUED: 'Antri', SENDING: 'Mengirim',
  ACTIVE: 'Aktif', BANNED: 'Diblokir',
}

export default function StatusBadge({ status }: { status: string }) {
  return (
    <span className={clsx('inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium', styles[status] ?? 'bg-gray-100 text-gray-600')}>
      {labels[status] ?? status}
    </span>
  )
}
