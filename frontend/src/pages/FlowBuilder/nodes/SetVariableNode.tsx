import { Handle, Position } from '@xyflow/react'
import type { NodeProps } from '@xyflow/react'

export default function SetVariableNode({ data, selected }: NodeProps) {
  const d = data as { name?: string; value?: string }
  return (
    <div style={{
      background: selected ? '#2a1a0a' : '#1e293b',
      border: `2px solid ${selected ? '#fb923c' : '#f97316'}`,
      borderRadius: 8, padding: '8px 12px', minWidth: 160,
    }}>
      <Handle type="target" position={Position.Left} style={{ background: '#f97316' }} />
      <div style={{ color: '#fb923c', fontWeight: 'bold', fontSize: 12, marginBottom: 4 }}>📦 Set Variabel</div>
      {d.name && <div style={{ color: '#94a3b8', fontSize: 11 }}>{`{{${d.name}}}`} = {d.value ?? '…'}</div>}
      <Handle type="source" position={Position.Right} style={{ background: '#f97316' }} />
    </div>
  )
}
