import { useState } from 'react'
import { X } from 'lucide-react'
import { sessionsApi } from '../../api/sessions'
import { usePolling } from '../../hooks/usePolling'

interface Props {
  sessionId: string
  onClose: () => void
  onConnected: () => void
}

export default function QRModal({ sessionId, onClose, onConnected }: Props) {
  const [qrCode, setQrCode] = useState<string | null>(null)
  const [status, setStatus] = useState('CONNECTING')

  usePolling(async () => {
    try {
      const data = await sessionsApi.getQr(sessionId)
      setQrCode(data.qrCode)
      setStatus(data.status)
      if (data.status === 'CONNECTED') {
        onConnected()
        onClose()
      }
    } catch {}
  }, 2000, status !== 'CONNECTED')

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-2xl p-6 max-w-sm w-full mx-4 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold">Scan QR Code</h3>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100"><X size={20} /></button>
        </div>
        <p className="text-sm text-gray-500 mb-4">Buka WhatsApp &rarr; Perangkat Tertaut &rarr; Tautkan Perangkat</p>
        <div className="flex items-center justify-center min-h-48 border-2 border-dashed border-gray-200 rounded-xl">
          {qrCode ? (
            <img src={qrCode} alt="QR Code" className="w-48 h-48" />
          ) : (
            <div className="text-center text-gray-400">
              <div className="animate-spin w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full mx-auto mb-2" />
              <p className="text-sm">Menunggu QR...</p>
            </div>
          )}
        </div>
        <p className="text-xs text-gray-400 text-center mt-3">Status: {status}</p>
      </div>
    </div>
  )
}
