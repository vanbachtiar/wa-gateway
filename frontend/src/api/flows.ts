import client from './client'
import type { Flow, FlowConfig, FlowDefinition } from '../types/flow'

export const flowsApi = {
  list: (sessionId: string) =>
    client.get<Flow[]>('/flows', { params: { sessionId } }).then((r) => r.data),

  get: (id: string) =>
    client.get<Flow>(`/flows/${id}`).then((r) => r.data),

  create: (sessionId: string, name: string) =>
    client.post<Flow>('/flows', { sessionId, name }).then((r) => r.data),

  update: (id: string, data: Partial<Pick<Flow, 'name' | 'isActive' | 'priority'> & { definition: FlowDefinition }>) =>
    client.put<Flow>(`/flows/${id}`, data).then((r) => r.data),

  delete: (id: string) =>
    client.delete(`/flows/${id}`),

  copy: (id: string, targetSessionId: string) =>
    client.post<Flow>(`/flows/${id}/copy`, { targetSessionId }).then((r) => r.data),

  getConfig: (sessionId: string) =>
    client.get<FlowConfig | null>(`/flows/config/${sessionId}`).then((r) => r.data),

  updateConfig: (sessionId: string, data: Partial<Pick<FlowConfig, 'stateTimeoutMinutes' | 'fallbackMessage'>>) =>
    client.put<FlowConfig>(`/flows/config/${sessionId}`, data).then((r) => r.data),
}
