import { Handle, Position } from '@xyflow/react'
import type { NodeProps } from '@xyflow/react'

export default function JumpFlowNode({ data, selected }: NodeProps) {
  const d = data as { targetFlowId?: string; targetFlowName?: string }
  return (
    <div style={{
      background: selected ? '#0a2a2a' : '#1e293b',
      border: `2px solid ${selected ? '#2dd4bf' : '#14b8a6'}`,
      borderRadius: 8, padding: '8px 12px', minWidth: 160,
    }}>
      <Handle type="target" position={Position.Left} style={{ background: '#14b8a6' }} />
      <div style={{ color: '#2dd4bf', fontWeight: 'bold', fontSize: 12, marginBottom: 4 }}>↗️ Pindah ke Flow Lain</div>
      <div style={{ color: '#94a3b8', fontSize: 11 }}>{d.targetFlowName ?? d.targetFlowId ?? 'belum dipilih'}</div>
    </div>
  )
}
