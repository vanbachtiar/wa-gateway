import client from './client'
export const autoRepliesApi = {
  list: (sessionId: string) => client.get(`/sessions/${sessionId}/auto-replies`).then(r => r.data),
  create: (sessionId: string, data: object) => client.post(`/sessions/${sessionId}/auto-replies`, data).then(r => r.data),
  update: (sessionId: string, ruleId: string, data: object) => client.put(`/sessions/${sessionId}/auto-replies/${ruleId}`, data).then(r => r.data),
  delete: (sessionId: string, ruleId: string) => client.delete(`/sessions/${sessionId}/auto-replies/${ruleId}`).then(r => r.data),
}
