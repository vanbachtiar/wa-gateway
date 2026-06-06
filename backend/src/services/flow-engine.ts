import prisma from '../prisma'
import { FlowNode, FlowDefinition, TriggerData, ConversationStateData } from '../types/flow.types'

// Lazy import so that flow-executors (Task 6) doesn't break compilation until it exists
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let _executeNode: ((...args: any[]) => Promise<any>) | null = null
function getExecuteNode() {
  if (!_executeNode) {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    _executeNode = require('./flow-executors').executeNode
  }
  return _executeNode!
}

// WASocket type — will be properly typed when integrated with baileys
type WASocket = any

export function matchTrigger(node: FlowNode, text: string): boolean {
  const data = node.data as unknown as TriggerData
  const normalized = text.toLowerCase().trim()
  switch (data.matchType) {
    case 'exact':
      return normalized === (data.keyword ?? '').toLowerCase().trim()
    case 'contains':
      return normalized.includes((data.keyword ?? '').toLowerCase().trim())
    case 'regex':
      try { return new RegExp(data.pattern ?? '', 'i').test(text) }
      catch { return false }
    case 'catchAll':
      return true
    default:
      return false
  }
}

async function getActiveState(
  jid: string,
  sessionId: string
): Promise<ConversationStateData | null> {
  const state = await prisma.conversationState.findUnique({
    where: { jid_sessionId: { jid, sessionId } },
  })
  if (!state) return null
  if (state.expiresAt < new Date()) {
    await prisma.conversationState.delete({ where: { jid_sessionId: { jid, sessionId } } })
    return null
  }
  return {
    jid: state.jid,
    sessionId: state.sessionId,
    flowId: state.flowId,
    currentNodeId: state.currentNodeId,
    variables: state.variables as Record<string, string>,
    expiresAt: state.expiresAt,
  }
}

async function getTimeoutMinutes(sessionId: string): Promise<number> {
  const config = await prisma.flowConfig.findUnique({ where: { sessionId } })
  return config?.stateTimeoutMinutes ?? 30
}

async function findMatchingFlow(
  sessionId: string,
  text: string
): Promise<{ flow: { id: string; definition: unknown }; startNodeId: string } | null> {
  const flows = await prisma.flow.findMany({
    where: { sessionId, isActive: true },
    orderBy: { priority: 'desc' },
  })

  // First pass: non-catchAll triggers
  for (const flow of flows) {
    const def = flow.definition as unknown as FlowDefinition
    const triggerNode = def.nodes.find((n) => n.type === 'trigger')
    if (!triggerNode) continue
    const data = triggerNode.data as unknown as TriggerData
    if (data.matchType === 'catchAll') continue
    if (matchTrigger(triggerNode, text)) {
      const edge = def.edges.find((e) => e.source === triggerNode.id)
      if (!edge) continue
      return { flow, startNodeId: edge.target }
    }
  }

  // Second pass: catchAll only if nothing else matched
  for (const flow of flows) {
    const def = flow.definition as unknown as FlowDefinition
    const triggerNode = def.nodes.find((n) => n.type === 'trigger')
    if (!triggerNode) continue
    const data = triggerNode.data as unknown as TriggerData
    if (data.matchType !== 'catchAll') continue
    const edge = def.edges.find((e) => e.source === triggerNode.id)
    if (!edge) continue
    return { flow, startNodeId: edge.target }
  }

  return null
}

function getNextNodeId(nodeId: string, def: FlowDefinition): string | null {
  const edge = def.edges.find((e) => e.source === nodeId)
  return edge?.target ?? null
}

async function runFlow(
  jid: string,
  sessionId: string,
  flowId: string,
  startNodeId: string,
  variables: Record<string, string>,
  def: FlowDefinition,
  incomingText: string,
  sock: WASocket,
  timeoutMinutes: number,
  isResume: boolean = false
): Promise<void> {
  let nodeId: string | null = startNodeId
  let vars = { ...variables }
  let iterations = 0
  const MAX_ITERATIONS = 100

  while (nodeId) {
    if (++iterations > MAX_ITERATIONS) {
      console.warn('[FlowEngine] Max iterations reached, aborting flow')
      await prisma.conversationState.deleteMany({ where: { jid, sessionId } })
      break
    }

    const node = def.nodes.find((n) => n.id === nodeId)
    if (!node) break

    const executeNode = getExecuteNode()
    const result = await executeNode(node, def, vars, incomingText, jid, sock)

    // --- waitReply: handle BEFORE applying result.variables ---
    if (result.type === 'waitReply') {
      if (isResume && nodeId === startNodeId) {
        // Resume path: apply captured variables (reply text), advance to next node
        if ('variables' in result && result.variables) {
          vars = result.variables as Record<string, string>
        }
        nodeId = getNextNodeId(node.id, def)
        isResume = false // only treat the very first node as a resume
        continue
      }
      // First visit: save state with current vars (no captured text yet), pause
      const expiresAt = new Date(Date.now() + timeoutMinutes * 60 * 1000)
      await prisma.conversationState.upsert({
        where: { jid_sessionId: { jid, sessionId } },
        create: { jid, sessionId, flowId, currentNodeId: result.currentNodeId, variables: vars as any, expiresAt },
        update: { currentNodeId: result.currentNodeId, variables: vars as any, expiresAt, flowId },
      })
      return
    }

    // Apply variables for all other result types
    if ('variables' in result && result.variables) {
      vars = result.variables as Record<string, string>
    }

    if (result.type === 'end') {
      await prisma.conversationState.deleteMany({ where: { jid, sessionId } })
      return
    }

    if (result.type === 'jumpFlow') {
      await prisma.conversationState.deleteMany({ where: { jid, sessionId } })
      const targetFlow = await prisma.flow.findUnique({ where: { id: result.targetFlowId } })
      if (!targetFlow) return
      const targetDef = targetFlow.definition as unknown as FlowDefinition
      const triggerNode = targetDef.nodes.find((n) => n.type === 'trigger')
      if (!triggerNode) return
      const edge = targetDef.edges.find((e) => e.source === triggerNode.id)
      if (!edge) return
      await runFlow(jid, sessionId, result.targetFlowId, edge.target, {}, targetDef, incomingText, sock, timeoutMinutes, false)
      return
    }

    if (result.type === 'continue') {
      nodeId = result.nextNodeId
    }
  }

  // Flow ended without an End node — clean up state
  await prisma.conversationState.deleteMany({ where: { jid, sessionId } })
}

function extractText(msg: any): string {
  return (
    msg.message?.conversation ||
    msg.message?.extendedTextMessage?.text ||
    msg.message?.buttonsResponseMessage?.selectedDisplayText ||
    msg.message?.listResponseMessage?.title ||
    ''
  )
}

async function handleFallback(jid: string, sessionId: string, sock: WASocket): Promise<void> {
  const config = await prisma.flowConfig.findUnique({ where: { sessionId } })
  if (config?.fallbackMessage) {
    await sock.sendMessage(jid, { text: config.fallbackMessage })
  }
}

export const FlowEngine = {
  async handle(
    msg: { key: { remoteJid?: string | null; fromMe?: boolean | null }; message?: unknown },
    sessionId: string,
    sock: WASocket
  ): Promise<void> {
    try {
      if (msg.key.fromMe) return

      const jid = msg.key.remoteJid
      if (!jid) return

      const text = extractText(msg)
      if (!text) return

      const state = await getActiveState(jid, sessionId)
      let flowId: string
      let currentNodeId: string
      let variables: Record<string, string>

      if (state) {
        flowId = state.flowId
        currentNodeId = state.currentNodeId
        variables = state.variables
      } else {
        const match = await findMatchingFlow(sessionId, text)
        if (!match) {
          await handleFallback(jid, sessionId, sock)
          return
        }
        flowId = match.flow.id
        currentNodeId = match.startNodeId
        variables = {}
      }

      const flow = await prisma.flow.findUnique({ where: { id: flowId } })
      if (!flow) return

      const def = flow.definition as unknown as FlowDefinition
      const timeoutMinutes = await getTimeoutMinutes(sessionId)

      const isResume = !!state
      await runFlow(jid, sessionId, flowId, currentNodeId, variables, def, text, sock, timeoutMinutes, isResume)
    } catch (err) {
      console.error('[FlowEngine] Error handling message:', err)
    }
  },
}
