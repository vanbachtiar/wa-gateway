import { Handle, Position } from '@xyflow/react'
import type { NodeProps } from '@xyflow/react'

export default function SendMessageNode({ data, selected }: NodeProps) {
  const d = data as { messageType?: string; text?: string }
  const preview = d.text ? (d.text.length > 30 ? d.text.slice(0, 30) + '…' : d.text) : 'belum dikonfigurasi'
  return (
    <div style={{
      background: selected ? '#14432a' : '#1e293b',
      border: `2px solid ${selected ? '#34d399' : '#10b981'}`,
      borderRadius: 8, padding: '8px 12px', minWidth: 160,
    }}>
      <Handle type="target" position={Position.Left} style={{ background: '#10b981' }} />
      <div style={{ color: '#34d399', fontWeight: 'bold', fontSize: 12, marginBottom: 4 }}>💬 Kirim Pesan</div>
      <div style={{ color: '#94a3b8', fontSize: 11 }}>{d.messageType ?? 'text'}</div>
      <div style={{ color: '#64748b', fontSize: 10 }}>{preview}</div>
      <Handle type="source" position={Position.Right} style={{ background: '#10b981' }} />
    </div>
  )
}
