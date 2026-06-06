import { Handle, Position } from '@xyflow/react'
import type { NodeProps } from '@xyflow/react'

export default function TriggerNode({ data, selected }: NodeProps) {
  const d = data as { matchType?: string; keyword?: string; pattern?: string }
  return (
    <div style={{
      background: selected ? '#1e3a5f' : '#1e293b',
      border: `2px solid ${selected ? '#60a5fa' : '#3b82f6'}`,
      borderRadius: 8, padding: '8px 12px', minWidth: 160,
    }}>
      <div style={{ color: '#60a5fa', fontWeight: 'bold', fontSize: 12, marginBottom: 4 }}>⚡ Trigger</div>
      <div style={{ color: '#94a3b8', fontSize: 11 }}>
        {d.matchType ?? 'belum dikonfigurasi'}
        {d.keyword && `: "${d.keyword}"`}
        {d.pattern && `: /${d.pattern}/`}
      </div>
      <Handle type="source" position={Position.Right} style={{ background: '#3b82f6' }} />
    </div>
  )
}
