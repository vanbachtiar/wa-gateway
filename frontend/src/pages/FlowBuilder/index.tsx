import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useNodesState, useEdgesState } from '@xyflow/react'
import type { Node, Edge } from '@xyflow/react'
import FlowSidebar from './FlowSidebar'
import FlowCanvas from './FlowCanvas'
import PropertiesPanel from './PropertiesPanel'
import type { Flow } from '../../types/flow'

export default function FlowBuilder() {
  const [searchParams] = useSearchParams()
  const sessionId = searchParams.get('session') ?? ''
  const [selectedFlow, setSelectedFlow] = useState<Flow | null>(null)
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([])
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([])
  const [selectedNode, setSelectedNode] = useState<Node | null>(null)

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      <FlowSidebar
        sessionId={sessionId}
        selectedFlow={selectedFlow}
        onSelectFlow={(flow) => {
          setSelectedFlow(flow)
          setNodes(flow.definition.nodes as unknown as Node[])
          setEdges(flow.definition.edges as unknown as Edge[])
          setSelectedNode(null)
        }}
      />
      <div style={{ flex: 1, position: 'relative' }}>
        {selectedFlow ? (
          <FlowCanvas
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeSelect={setSelectedNode}
            flowId={selectedFlow.id}
          />
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#64748b' }}>
            Pilih atau buat flow di sidebar kiri
          </div>
        )}
      </div>
      {selectedNode && (
        <PropertiesPanel
          node={selectedNode}
          onChange={(updated) => {
            setNodes((ns) => ns.map((n) => n.id === updated.id ? updated : n))
            setSelectedNode(updated)
          }}
          onClose={() => setSelectedNode(null)}
        />
      )}
    </div>
  )
}
