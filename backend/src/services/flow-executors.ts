import axios from 'axios'
import type { WASocket } from '@whiskeysockets/baileys'
import {
  FlowNode, FlowDefinition, ExecuteResult,
  SendMessageData, ConditionData, DelayData,
  WaitReplyData, ApiCallData, SetVariableData, JumpFlowData,
} from '../types/flow.types'

export function interpolate(template: string, variables: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => variables[key] ?? '')
}

function getNextNodeId(nodeId: string, def: FlowDefinition, sourceHandle?: string): string | null {
  const edge = def.edges.find(
    (e) => e.source === nodeId && (sourceHandle == null || e.sourceHandle === sourceHandle)
  )
  return edge?.target ?? null
}

export async function executeNode(
  node: FlowNode,
  def: FlowDefinition,
  variables: Record<string, string>,
  incomingText: string,
  jid: string,
  sock: WASocket
): Promise<ExecuteResult & { variables?: Record<string, string> }> {
  switch (node.type) {
    case 'trigger':
      return { type: 'continue', nextNodeId: getNextNodeId(node.id, def) }

    case 'sendMessage':
      await executeSendMessage(node.data, variables, jid, sock)
      return { type: 'continue', nextNodeId: getNextNodeId(node.id, def) }

    case 'condition': {
      const handle = evaluateCondition(node.data, variables, incomingText)
      return { type: 'continue', nextNodeId: getNextNodeId(node.id, def, handle) }
    }

    case 'delay': {
      await new Promise((resolve) => setTimeout(resolve, node.data.seconds * 1000))
      return { type: 'continue', nextNodeId: getNextNodeId(node.id, def) }
    }

    case 'waitReply': {
      const data = node.data as WaitReplyData
      const newVars = { ...variables }
      if (data.saveAs) {
        newVars[data.saveAs] = incomingText
      }
      return { type: 'waitReply', currentNodeId: node.id, variables: newVars }
    }

    case 'apiCall': {
      const data = node.data as ApiCallData
      const newVars = { ...variables }
      try {
        const url = interpolate(data.url, variables)
        const body = data.body ? JSON.parse(interpolate(data.body, variables)) : undefined
        const response = await axios({ method: data.method, url, headers: data.headers, data: body })
        if (data.saveAs) {
          newVars[data.saveAs] = typeof response.data === 'string'
            ? response.data
            : JSON.stringify(response.data)
        }
      } catch (err) {
        console.error('[FlowEngine] API call failed:', err)
      }
      return { type: 'continue', nextNodeId: getNextNodeId(node.id, def), variables: newVars }
    }

    case 'setVariable': {
      const newVars = { ...variables, [node.data.name]: interpolate(node.data.value, variables) }
      return { type: 'continue', nextNodeId: getNextNodeId(node.id, def), variables: newVars }
    }

    case 'jumpFlow': {
      const data = node.data as JumpFlowData
      return { type: 'jumpFlow', targetFlowId: data.targetFlowId }
    }

    case 'end':
      return { type: 'end' }

    default:
      return { type: 'continue', nextNodeId: getNextNodeId((node as FlowNode).id, def) }
  }
}

async function executeSendMessage(
  data: SendMessageData,
  variables: Record<string, string>,
  jid: string,
  sock: WASocket
): Promise<void> {
  switch (data.messageType) {
    case 'text':
      await sock.sendMessage(jid, { text: interpolate(data.text ?? '', variables) })
      break

    case 'image':
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await sock.sendMessage(jid, {
        image: { url: data.url! },
        caption: data.caption ? interpolate(data.caption, variables) : undefined,
      } as any)
      break

    case 'document':
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await sock.sendMessage(jid, {
        document: { url: data.url! },
        fileName: data.filename ?? 'file',
        caption: data.caption ? interpolate(data.caption, variables) : undefined,
      } as any)
      break

    case 'button':
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await sock.sendMessage(jid, {
        text: interpolate(data.text ?? '', variables),
        buttons: (data.buttons ?? []).map((b) => ({
          buttonId: b.id,
          buttonText: { displayText: b.text },
          type: 1,
        })),
      } as any)
      break

    case 'list':
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await sock.sendMessage(jid, {
        text: interpolate(data.text ?? '', variables),
        sections: data.listSections ?? [],
        buttonText: 'Pilih',
        title: '',
        description: '',
        listType: 1,
      } as any)
      break
  }
}

function evaluateCondition(
  data: ConditionData,
  variables: Record<string, string>,
  incomingText: string
): string {
  // Replace {{reply}} with incoming text, other {{vars}} with values
  const expr = interpolate(
    data.expression.replace(/\{\{reply\}\}/g, incomingText),
    variables
  )

  // Evaluate simple expressions: == , !=, contains
  const eqMatch = expr.match(/^(.+?)\s*==\s*['"](.+?)['"]$/)
  if (eqMatch) return eqMatch[1].trim() === eqMatch[2] ? 'true' : 'false'

  const neqMatch = expr.match(/^(.+?)\s*!=\s*['"](.+?)['"]$/)
  if (neqMatch) return neqMatch[1].trim() !== neqMatch[2] ? 'true' : 'false'

  const containsMatch = expr.match(/^(.+?)\s+contains\s+['"](.+?)['"]$/)
  if (containsMatch) return containsMatch[1].trim().includes(containsMatch[2]) ? 'true' : 'false'

  // No pattern matched — unknown expression syntax
  console.warn('[FlowEngine] evaluateCondition: unrecognised expression, defaulting to true:', data.expression)
  return 'true'
}
