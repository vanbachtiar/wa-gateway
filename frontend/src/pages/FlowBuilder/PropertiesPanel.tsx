import React from 'react'
import type { Node } from '@xyflow/react'

interface PropertiesPanelProps {
  node: Node
  onChange: (updated: Node) => void
  onClose: () => void
}

export default function PropertiesPanel({ node, onChange, onClose }: PropertiesPanelProps) {
  const updateData = (key: string, value: unknown) => {
    onChange({ ...node, data: { ...node.data, [key]: value } })
  }

  const inputStyle: React.CSSProperties = {
    width: '100%',
    background: '#1e293b',
    border: '1px solid #334155',
    borderRadius: 4,
    color: '#f1f5f9',
    padding: '4px 8px',
    fontSize: 12,
    boxSizing: 'border-box',
    marginBottom: 8,
  }

  const labelStyle: React.CSSProperties = {
    color: '#94a3b8',
    fontSize: 11,
    display: 'block',
    marginBottom: 2,
  }

  return (
    <div style={{
      width: 220,
      background: '#0f172a',
      borderLeft: '1px solid #1e293b',
      padding: 12,
      overflow: 'auto',
      flexShrink: 0,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <span style={{ color: '#f1f5f9', fontWeight: 'bold', fontSize: 13 }}>Properties</span>
        <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', fontSize: 16 }}>×</button>
      </div>

      <div style={{ color: '#64748b', fontSize: 10, marginBottom: 8 }}>Tipe: {node.type}</div>

      {node.type === 'trigger' && (
        <>
          <label style={labelStyle}>Match Type</label>
          <select
            value={(node.data.matchType as string) ?? 'exact'}
            onChange={(e) => updateData('matchType', e.target.value)}
            style={inputStyle}
          >
            <option value="exact">Exact</option>
            <option value="contains">Contains</option>
            <option value="regex">Regex</option>
            <option value="catchAll">Catch All</option>
          </select>
          {(node.data.matchType === 'exact' || node.data.matchType === 'contains' || !node.data.matchType) && (
            <>
              <label style={labelStyle}>Keyword</label>
              <input
                value={(node.data.keyword as string) ?? ''}
                onChange={(e) => updateData('keyword', e.target.value)}
                style={inputStyle}
              />
            </>
          )}
          {node.data.matchType === 'regex' && (
            <>
              <label style={labelStyle}>Pattern (regex)</label>
              <input
                value={(node.data.pattern as string) ?? ''}
                onChange={(e) => updateData('pattern', e.target.value)}
                style={inputStyle}
              />
            </>
          )}
        </>
      )}

      {node.type === 'sendMessage' && (
        <>
          <label style={labelStyle}>Tipe Pesan</label>
          <select
            value={(node.data.messageType as string) ?? 'text'}
            onChange={(e) => updateData('messageType', e.target.value)}
            style={inputStyle}
          >
            <option value="text">Text</option>
            <option value="image">Image</option>
            <option value="document">Document</option>
          </select>
          <label style={labelStyle}>Teks / Caption</label>
          <textarea
            value={(node.data.text as string) ?? ''}
            onChange={(e) => updateData('text', e.target.value)}
            rows={4}
            style={{ ...inputStyle, resize: 'vertical' }}
          />
          {(node.data.messageType === 'image' || node.data.messageType === 'document') && (
            <>
              <label style={labelStyle}>URL Media</label>
              <input
                value={(node.data.url as string) ?? ''}
                onChange={(e) => updateData('url', e.target.value)}
                style={inputStyle}
              />
            </>
          )}
        </>
      )}

      {node.type === 'condition' && (
        <>
          <label style={labelStyle}>Expression</label>
          <input
            value={(node.data.expression as string) ?? ''}
            onChange={(e) => updateData('expression', e.target.value)}
            placeholder="contoh: {{reply}} == 'ya'"
            style={inputStyle}
          />
          <div style={{ color: '#64748b', fontSize: 10 }}>
            Hubungkan edge dengan handle "true" atau "false"
          </div>
        </>
      )}

      {node.type === 'delay' && (
        <>
          <label style={labelStyle}>Delay (detik)</label>
          <input
            type="number"
            min={1}
            max={300}
            value={(node.data.seconds as number) ?? 3}
            onChange={(e) => updateData('seconds', parseInt(e.target.value, 10))}
            style={inputStyle}
          />
        </>
      )}

      {node.type === 'waitReply' && (
        <>
          <label style={labelStyle}>Simpan balasan ke variabel</label>
          <input
            value={(node.data.saveAs as string) ?? ''}
            onChange={(e) => updateData('saveAs', e.target.value)}
            placeholder="contoh: reply"
            style={inputStyle}
          />
          <div style={{ color: '#64748b', fontSize: 10 }}>
            Tersedia sebagai {`{{${(node.data.saveAs as string) || 'reply'}}}`} di node berikutnya
          </div>
        </>
      )}

      {node.type === 'apiCall' && (
        <>
          <label style={labelStyle}>Method</label>
          <select
            value={(node.data.method as string) ?? 'GET'}
            onChange={(e) => updateData('method', e.target.value)}
            style={inputStyle}
          >
            <option value="GET">GET</option>
            <option value="POST">POST</option>
            <option value="PUT">PUT</option>
            <option value="DELETE">DELETE</option>
          </select>
          <label style={labelStyle}>URL</label>
          <input
            value={(node.data.url as string) ?? ''}
            onChange={(e) => updateData('url', e.target.value)}
            placeholder="https://api.example.com/data"
            style={inputStyle}
          />
          <label style={labelStyle}>Simpan response ke</label>
          <input
            value={(node.data.saveAs as string) ?? ''}
            onChange={(e) => updateData('saveAs', e.target.value)}
            placeholder="response"
            style={inputStyle}
          />
        </>
      )}

      {node.type === 'setVariable' && (
        <>
          <label style={labelStyle}>Nama Variabel</label>
          <input
            value={(node.data.name as string) ?? ''}
            onChange={(e) => updateData('name', e.target.value)}
            style={inputStyle}
          />
          <label style={labelStyle}>Nilai</label>
          <input
            value={(node.data.value as string) ?? ''}
            onChange={(e) => updateData('value', e.target.value)}
            style={inputStyle}
          />
        </>
      )}

      {node.type === 'jumpFlow' && (
        <>
          <label style={labelStyle}>Target Flow ID</label>
          <input
            value={(node.data.targetFlowId as string) ?? ''}
            onChange={(e) => updateData('targetFlowId', e.target.value)}
            style={inputStyle}
          />
          <div style={{ color: '#64748b', fontSize: 10 }}>Flow yang akan dijalankan selanjutnya</div>
        </>
      )}

      {node.type === 'end' && (
        <div style={{ color: '#64748b', fontSize: 11 }}>
          Node akhir — tidak ada konfigurasi.
        </div>
      )}
    </div>
  )
}
