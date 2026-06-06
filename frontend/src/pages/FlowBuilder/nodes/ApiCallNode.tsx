import { Handle, Position } from '@xyflow/react'
import type { NodeProps } from '@xyflow/react'

export default function ApiCallNode({ data, selected }: NodeProps) {
  const d = data as { method?: string; url?: string; saveAs?: string }
  const urlPreview = d.url ? (d.url.length > 25 ? d.url.slice(0, 25) + '…' : d.url) : 'belum dikonfigurasi'
  return (
    <div style={{
      background: selected ? '#0a2a1a' : '#1e293b',
      border: `2px solid ${selected ? '#4ade80' : '#22c55e'}`,
      borderRadius: 8, padding: '8px 12px', minWidth: 160,
    }}>
      <Handle type="target" position={Position.Left} style={{ background: '#22c55e' }} />
      <div style={{ color: '#4ade80', fontWeight: 'bold', fontSize: 12, marginBottom: 4 }}>🔗 API Call</div>
      <div style={{ color: '#94a3b8', fontSize: 11 }}>{d.method ?? 'GET'} {urlPreview}</div>
      {d.saveAs && <div style={{ color: '#64748b', fontSize: 10 }}>→ {`{{${d.saveAs}}}`}</div>}
      <Handle type="source" position={Position.Right} style={{ background: '#22c55e' }} />
    </div>
  )
}
