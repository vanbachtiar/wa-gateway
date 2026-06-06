import { Node } from '@xyflow/react'

interface PropertiesPanelProps {
  node: Node
  onChange: (updated: Node) => void
  onClose: () => void
}

export default function PropertiesPanel(_props: PropertiesPanelProps) {
  return <div>PropertiesPanel (stub)</div>
}
