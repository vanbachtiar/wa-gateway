export type TriggerMatchType = 'exact' | 'contains' | 'regex' | 'catchAll'
export type FlowNodeType =
  | 'trigger'
  | 'sendMessage'
  | 'condition'
  | 'delay'
  | 'waitReply'
  | 'apiCall'
  | 'setVariable'
  | 'jumpFlow'
  | 'end'

export interface FlowNodePosition {
  x: number
  y: number
}

export interface FlowNode {
  id: string
  type: FlowNodeType
  data: Record<string, unknown>
  position: FlowNodePosition
}

export interface FlowEdge {
  id: string
  source: string
  target: string
  label?: string
  sourceHandle?: string
  targetHandle?: string
}

export interface FlowDefinition {
  nodes: FlowNode[]
  edges: FlowEdge[]
}

export interface Flow {
  id: string
  sessionId: string
  name: string
  definition: FlowDefinition
  isActive: boolean
  priority: number
  createdAt: string
  updatedAt: string
}

export interface FlowConfig {
  id: string
  sessionId: string
  stateTimeoutMinutes: number
  fallbackMessage?: string | null
}
