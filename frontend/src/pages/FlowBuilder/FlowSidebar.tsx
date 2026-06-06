import React, { useEffect, useState } from 'react'
import { flowsApi } from '../../api/flows'
import type { Flow, FlowConfig } from '../../types/flow'

interface FlowSidebarProps {
  sessionId: string
  selectedFlow: Flow | null
  onSelectFlow: (flow: Flow) => void
}

export default function FlowSidebar({ sessionId, selectedFlow, onSelectFlow }: FlowSidebarProps) {
  const [flows, setFlows] = useState<Flow[]>([])
  const [config, setConfig] = useState<FlowConfig | null>(null)
  const [showConfig, setShowConfig] = useState(false)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!sessionId) return
    setLoading(true)
    Promise.all([
      flowsApi.list(sessionId),
      flowsApi.getConfig(sessionId),
    ]).then(([flowList, cfg]) => {
      setFlows(flowList)
      setConfig(cfg)
    }).finally(() => setLoading(false))
  }, [sessionId])

  const createFlow = async () => {
    const name = window.prompt('Nama flow baru:')
    if (!name) return
    const flow = await flowsApi.create(sessionId, name)
    setFlows((f) => [...f, flow])
    onSelectFlow(flow)
  }

  const toggleActive = async (flow: Flow, e: React.MouseEvent) => {
    e.stopPropagation()
    const updated = await flowsApi.update(flow.id, { isActive: !flow.isActive })
    setFlows((fs) => fs.map((f) => f.id === updated.id ? updated : f))
  }

  const deleteFlow = async (flow: Flow, e: React.MouseEvent) => {
    e.stopPropagation()
    if (!window.confirm(`Hapus flow "${flow.name}"?`)) return
    await flowsApi.delete(flow.id)
    setFlows((fs) => fs.filter((f) => f.id !== flow.id))
  }

  const saveConfig = async () => {
    if (!sessionId) return
    const updated = await flowsApi.updateConfig(sessionId, {
      stateTimeoutMinutes: config?.stateTimeoutMinutes ?? 30,
      fallbackMessage: config?.fallbackMessage ?? null,
    })
    setConfig(updated)
    setShowConfig(false)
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

  return (
    <div style={{
      width: 220,
      background: '#0f172a',
      borderRight: '1px solid #1e293b',
      display: 'flex',
      flexDirection: 'column',
      flexShrink: 0,
    }}>
      {/* Header */}
      <div style={{ padding: '12px 12px 8px', borderBottom: '1px solid #1e293b' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ color: '#f1f5f9', fontWeight: 'bold', fontSize: 13 }}>Flow Builder</span>
          <button
            onClick={() => setShowConfig(!showConfig)}
            style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', fontSize: 16 }}
            title="Konfigurasi"
          >
            ⚙️
          </button>
        </div>
        <div style={{ color: '#64748b', fontSize: 10, marginTop: 2 }}>
          {sessionId ? `Session: ${sessionId.slice(0, 16)}…` : 'Tidak ada session'}
        </div>
      </div>

      {/* FlowConfig panel */}
      {showConfig && (
        <div style={{ padding: 12, borderBottom: '1px solid #1e293b', background: '#0a1628' }}>
          <div style={{ color: '#f59e0b', fontSize: 12, fontWeight: 'bold', marginBottom: 8 }}>⚙️ Konfigurasi</div>
          <label style={{ color: '#94a3b8', fontSize: 11, display: 'block', marginBottom: 2 }}>Timeout (menit)</label>
          <input
            type="number"
            min={1}
            value={config?.stateTimeoutMinutes ?? 30}
            onChange={(e) => setConfig((c) => ({
              ...(c ?? { id: '', sessionId, stateTimeoutMinutes: 30, fallbackMessage: null }),
              stateTimeoutMinutes: parseInt(e.target.value, 10),
            }))}
            style={inputStyle}
          />
          <label style={{ color: '#94a3b8', fontSize: 11, display: 'block', marginBottom: 2 }}>Pesan Fallback</label>
          <input
            value={config?.fallbackMessage ?? ''}
            onChange={(e) => setConfig((c) => ({
              ...(c ?? { id: '', sessionId, stateTimeoutMinutes: 30, fallbackMessage: null }),
              fallbackMessage: e.target.value || null,
            }))}
            placeholder="Pesan jika tidak ada flow yang cocok"
            style={inputStyle}
          />
          <button
            onClick={saveConfig}
            style={{
              width: '100%',
              background: '#3b82f6',
              color: 'white',
              border: 'none',
              borderRadius: 4,
              padding: '5px 0',
              cursor: 'pointer',
              fontSize: 12,
            }}
          >
            Simpan Config
          </button>
        </div>
      )}

      {/* New flow button */}
      <div style={{ padding: '8px 12px' }}>
        <button
          onClick={createFlow}
          disabled={!sessionId}
          style={{
            width: '100%',
            background: sessionId ? '#1e3a5f' : '#1e293b',
            color: sessionId ? '#60a5fa' : '#475569',
            border: `1px solid ${sessionId ? '#3b82f6' : '#334155'}`,
            borderRadius: 6,
            padding: '6px 0',
            cursor: sessionId ? 'pointer' : 'not-allowed',
            fontSize: 12,
          }}
        >
          + Buat Flow Baru
        </button>
      </div>

      {/* Flow list */}
      <div style={{ flex: 1, overflow: 'auto', padding: '0 8px 8px' }}>
        {loading && (
          <div style={{ color: '#64748b', fontSize: 12, padding: 8, textAlign: 'center' }}>
            Loading…
          </div>
        )}
        {!loading && flows.length === 0 && (
          <div style={{ color: '#64748b', fontSize: 12, padding: 8, textAlign: 'center' }}>
            Belum ada flow
          </div>
        )}
        {flows.map((flow) => (
          <div
            key={flow.id}
            onClick={() => onSelectFlow(flow)}
            style={{
              padding: '8px 10px',
              borderRadius: 6,
              marginBottom: 4,
              cursor: 'pointer',
              background: selectedFlow?.id === flow.id ? '#1e3a5f' : '#1e293b',
              border: `1px solid ${selectedFlow?.id === flow.id ? '#3b82f6' : '#334155'}`,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <span style={{ flex: 1, color: '#f1f5f9', fontSize: 12, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {flow.name}
            </span>
            <button
              onClick={(e) => toggleActive(flow, e)}
              title={flow.isActive ? 'Nonaktifkan' : 'Aktifkan'}
              style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 14, color: flow.isActive ? '#22c55e' : '#64748b', padding: 0 }}
            >
              {flow.isActive ? '●' : '○'}
            </button>
            <button
              onClick={(e) => deleteFlow(flow, e)}
              title="Hapus"
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444', fontSize: 14, padding: 0 }}
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
