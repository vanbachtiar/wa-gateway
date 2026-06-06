import { Node, Edge } from '@xyflow/react'

interface FlowCanvasProps {
  nodes: Node[]
  edges: Edge[]
  onNodesChange: (nodes: Node[]) => void
  onEdgesChange: (edges: Edge[]) => void
  onNodeSelect: (node: Node | null) => void
  onSave: () => Promise<void>
  flowId: string
}

export default function FlowCanvas(_props: FlowCanvasProps) {
  return <div>FlowCanvas (stub)</div>
}
