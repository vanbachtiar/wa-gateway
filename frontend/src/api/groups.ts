import client from './client'
export const groupsApi = {
  list: (sessionId: string) => client.get(`/sessions/${sessionId}/groups`).then(r => r.data),
  sync: (sessionId: string) => client.post(`/sessions/${sessionId}/groups/sync`).then(r => r.data),
}
