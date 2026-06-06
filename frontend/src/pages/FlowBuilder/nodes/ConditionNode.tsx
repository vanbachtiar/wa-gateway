import { Handle, Position } from '@xyflow/react'
import type { NodeProps } from '@xyflow/react'

export default function ConditionNode({ data, selected }: NodeProps) {
  const d = data as { expression?: string }
  return (
    <div style={{
      background: selected ? '#3b0a0a' : '#1e293b',
      border: `2px solid ${selected ? '#f87171' : '#ef4444'}`,
      borderRadius: 8, padding: '8px 12px', minWidth: 160,
    }}>
      <Handle type="target" position={Position.Left} style={{ background: '#ef4444' }} />
      <div style={{ color: '#f87171', fontWeight: 'bold', fontSize: 12, marginBottom: 4 }}>❓ Kondisi</div>
      <div style={{ color: '#94a3b8', fontSize: 11 }}>{d.expression ?? 'belum dikonfigurasi'}</div>
      <Handle type="source" position={Position.Right} id="true" style={{ background: '#22c55e', top: '35%' }} />
      <Handle type="source" position={Position.Right} id="false" style={{ background: '#ef4444', top: '65%' }} />
    </div>
  )
}
