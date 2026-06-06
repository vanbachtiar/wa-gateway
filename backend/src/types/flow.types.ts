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

export interface FlowNode {
  id: string
  type: FlowNodeType
  data: Record<string, unknown>
  position: { x: number; y: number }
}

export interface FlowEdge {
  id: string
  source: string
  target: string
  label?: string
}

export interface FlowDefinition {
  nodes: FlowNode[]
  edges: FlowEdge[]
}

export interface TriggerData {
  matchType: TriggerMatchType
  keyword?: string
  pattern?: string
}

export interface SendMessageData {
  messageType: 'text' | 'image' | 'document' | 'button' | 'list'
  text?: string
  url?: string
  caption?: string
  filename?: string
  buttons?: { id: string; text: string }[]
  listSections?: { title: string; rows: { id: string; title: string }[] }[]
}

export interface ConditionData {
  expression: string
}

export interface DelayData {
  seconds: number
}

export interface WaitReplyData {
  saveAs?: string
}

export interface ApiCallData {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE'
  url: string
  headers?: Record<string, string>
  body?: string
  saveAs?: string
}

export interface SetVariableData {
  name: string
  value: string
}

export interface JumpFlowData {
  targetFlowId: string
}

export type ExecuteResult =
  | { type: 'continue'; nextNodeId: string | null }
  | { type: 'waitReply'; currentNodeId: string }
  | { type: 'end' }
  | { type: 'jumpFlow'; targetFlowId: string }

export interface ConversationStateData {
  jid: string
  sessionId: string
  flowId: string
  currentNodeId: string
  variables: Record<string, string>
  expiresAt: Date
}
