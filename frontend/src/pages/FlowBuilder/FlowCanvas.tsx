import { useCallback, useRef, useEffect } from 'react'
import {
  ReactFlow, Background, Controls, MiniMap,
  addEdge, useNodesState, useEdgesState,
  Connection, Edge, Node, NodeTypes, ReactFlowInstance,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'

import TriggerNode from './nodes/TriggerNode'
import SendMessageNode from './nodes/SendMessageNode'
import ConditionNode from './nodes/ConditionNode'
import DelayNode from './nodes/DelayNode'
import WaitReplyNode from './nodes/WaitReplyNode'
import ApiCallNode from './nodes/ApiCallNode'
import SetVariableNode from './nodes/SetVariableNode'
import JumpFlowNode from './nodes/JumpFlowNode'
import EndNode from './nodes/EndNode'
import { flowsApi } from '../../api/flows'
import { FlowDefinition, FlowNodeType } from '../../types/flow'

const nodeTypes: NodeTypes = {
  trigger: TriggerNode,
  sendMessage: SendMessageNode,
  condition: ConditionNode,
  delay: DelayNode,
  waitReply: WaitReplyNode,
  apiCall: ApiCallNode,
  setVariable: SetVariableNode,
  jumpFlow: JumpFlowNode,
  end: EndNode,
}

const NODE_DEFAULTS: Record<string, Record<string, unknown>> = {
  trigger: { matchType: 'exact', keyword: '' },
  sendMessage: { messageType: 'text', text: '' },
  condition: { expression: "{{reply}} == 'ya'" },
  delay: { seconds: 3 },
  waitReply: { saveAs: 'reply' },
  apiCall: { method: 'GET', url: '', saveAs: 'response' },
  setVariable: { name: 'myVar', value: '' },
  jumpFlow: { targetFlowId: '' },
  end: {},
}

const NODE_TYPE_LIST = Object.keys(NODE_DEFAULTS)

const VALID_NODE_TYPES = new Set<string>(NODE_TYPE_LIST)

interface FlowCanvasProps {
  nodes: Node[]
  edges: Edge[]
  onNodesChange: (nodes: Node[]) => void
  onEdgesChange: (edges: Edge[]) => void
  onNodeSelect: (node: Node | null) => void
  onSave: () => Promise<void>
  flowId: string
}

export default function FlowCanvas({
  nodes: initialNodes,
  edges: initialEdges,
  onNodeSelect,
  flowId,
}: FlowCanvasProps) {
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>(initialNodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initialEdges)
  const rfInstance = useRef<ReactFlowInstance<Node, Edge> | null>(null)
  const idCounter = useRef(Date.now())

  // Sync when parent provides new initial nodes/edges (flow selection change)
  useEffect(() => {
    setNodes(initialNodes)
  }, [initialNodes, setNodes])

  useEffect(() => {
    setEdges(initialEdges)
  }, [initialEdges, setEdges])

  const onConnect = useCallback(
    (connection: Connection) =>
      setEdges((eds) => addEdge({ ...connection, id: `e-${Date.now()}` }, eds)),
    [setEdges]
  )

  const onNodeClick = useCallback((_: React.MouseEvent, node: Node) => {
    onNodeSelect(node)
  }, [onNodeSelect])

  const onPaneClick = useCallback(() => {
    onNodeSelect(null)
  }, [onNodeSelect])

  const handleContextMenu = useCallback((event: React.MouseEvent) => {
    event.preventDefault()
    const nodeType = window.prompt(
      'Tambah node (pilih tipe):\n' + NODE_TYPE_LIST.join(', ')
    )
    if (!nodeType || !VALID_NODE_TYPES.has(nodeType)) return

    const position = rfInstance.current?.screenToFlowPosition({
      x: event.clientX,
      y: event.clientY,
    }) ?? { x: 100, y: 100 }

    const newNode: Node = {
      id: `n-${++idCounter.current}`,
      type: nodeType,
      position,
      data: { ...NODE_DEFAULTS[nodeType] },
    }
    setNodes((nds) => [...nds, newNode])
  }, [setNodes])

  const handleSave = useCallback(async () => {
    const definition: FlowDefinition = {
      nodes: nodes.map((n) => ({
        id: n.id,
        type: (VALID_NODE_TYPES.has(n.type ?? '') ? n.type : 'end') as FlowNodeType,
        data: n.data,
        position: n.position,
      })),
      edges: edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        label: typeof e.label === 'string' ? e.label : undefined,
        sourceHandle: e.sourceHandle ?? undefined,
        targetHandle: e.targetHandle ?? undefined,
      })),
    }
    try {
      await flowsApi.update(flowId, { definition })
      alert('Flow disimpan!')
    } catch {
      alert('Gagal menyimpan flow.')
    }
  }, [nodes, edges, flowId])

  return (
    <div style={{ width: '100%', height: '100%', background: '#0f172a', position: 'relative' }}>
      <div style={{ position: 'absolute', top: 12, right: 12, zIndex: 10 }}>
        <button
          onClick={handleSave}
          style={{
            background: '#3b82f6', color: 'white', border: 'none',
            borderRadius: 6, padding: '6px 16px', cursor: 'pointer', fontSize: 13,
          }}
        >
          Simpan
        </button>
      </div>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeClick={onNodeClick}
        onPaneClick={onPaneClick}
        onContextMenu={handleContextMenu}
        nodeTypes={nodeTypes}
        onInit={(instance) => { rfInstance.current = instance }}
        fitView
        deleteKeyCode="Delete"
      >
        <Background color="#1e293b" gap={20} />
        <Controls />
        <MiniMap nodeColor="#3b82f6" style={{ background: '#1e293b' }} />
      </ReactFlow>
    </div>
  )
}
