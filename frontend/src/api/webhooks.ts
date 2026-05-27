import client from './client'
export const webhooksApi = {
  list: (sessionId: string) => client.get(`/sessions/${sessionId}/webhooks`).then(r => r.data),
  create: (sessionId: string, data: object) => client.post(`/sessions/${sessionId}/webhooks`, data).then(r => r.data),
  update: (sessionId: string, wid: string, data: object) => client.put(`/sessions/${sessionId}/webhooks/${wid}`, data).then(r => r.data),
  delete: (sessionId: string, wid: string) => client.delete(`/sessions/${sessionId}/webhooks/${wid}`).then(r => r.data),
  test: (sessionId: string, wid: string) => client.post(`/sessions/${sessionId}/webhooks/${wid}/test`).then(r => r.data),
}
