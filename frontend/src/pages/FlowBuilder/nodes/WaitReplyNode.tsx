import { Handle, Position } from '@xyflow/react'
import type { NodeProps } from '@xyflow/react'

export default function WaitReplyNode({ data, selected }: NodeProps) {
  const d = data as { saveAs?: string }
  return (
    <div style={{
      background: selected ? '#0a2a2a' : '#1e293b',
      border: `2px solid ${selected ? '#22d3ee' : '#06b6d4'}`,
      borderRadius: 8, padding: '8px 12px', minWidth: 160,
    }}>
      <Handle type="target" position={Position.Left} style={{ background: '#06b6d4' }} />
      <div style={{ color: '#22d3ee', fontWeight: 'bold', fontSize: 12, marginBottom: 4 }}>⏳ Tunggu Balasan</div>
      {d.saveAs && <div style={{ color: '#64748b', fontSize: 10 }}>Simpan ke: {`{{${d.saveAs}}}`}</div>}
      <Handle type="source" position={Position.Right} style={{ background: '#06b6d4' }} />
    </div>
  )
}
