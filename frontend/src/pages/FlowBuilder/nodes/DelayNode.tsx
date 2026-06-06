import { Handle, Position } from '@xyflow/react'
import type { NodeProps } from '@xyflow/react'

export default function DelayNode({ data, selected }: NodeProps) {
  const d = data as { seconds?: number }
  return (
    <div style={{
      background: selected ? '#2e1a4a' : '#1e293b',
      border: `2px solid ${selected ? '#a78bfa' : '#8b5cf6'}`,
      borderRadius: 8, padding: '8px 12px', minWidth: 140,
    }}>
      <Handle type="target" position={Position.Left} style={{ background: '#8b5cf6' }} />
      <div style={{ color: '#a78bfa', fontWeight: 'bold', fontSize: 12, marginBottom: 4 }}>⏱ Delay</div>
      <div style={{ color: '#94a3b8', fontSize: 11 }}>{d.seconds ?? 0} detik</div>
      <Handle type="source" position={Position.Right} style={{ background: '#8b5cf6' }} />
    </div>
  )
}
