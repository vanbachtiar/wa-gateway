import { Flow } from '../../types/flow'

interface FlowSidebarProps {
  sessionId: string
  selectedFlow: Flow | null
  onSelectFlow: (flow: Flow) => void
}

export default function FlowSidebar(_props: FlowSidebarProps) {
  return <div>FlowSidebar (stub)</div>
}
