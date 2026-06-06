import { Handle, Position } from '@xyflow/react'
import type { NodeProps } from '@xyflow/react'

export default function EndNode({ selected }: NodeProps) {
  return (
    <div style={{
      background: selected ? '#1a1a1a' : '#1e293b',
      border: `2px solid ${selected ? '#9ca3af' : '#6b7280'}`,
      borderRadius: 8, padding: '8px 12px', minWidth: 100,
      textAlign: 'center',
    }}>
      <Handle type="target" position={Position.Left} style={{ background: '#6b7280' }} />
      <div style={{ color: '#9ca3af', fontWeight: 'bold', fontSize: 12 }}>🔚 End</div>
    </div>
  )
}
