import client from './client'

export const sessionsApi = {
  list: () => client.get('/sessions').then(r => r.data),
  create: (name: string) => client.post('/sessions', { name }).then(r => r.data),
  get: (id: string) => client.get(`/sessions/${id}`).then(r => r.data),
  getQr: (id: string) => client.get(`/sessions/${id}/qr`).then(r => r.data),
  connect: (id: string) => client.post(`/sessions/${id}/connect`).then(r => r.data),
  disconnect: (id: string) => client.post(`/sessions/${id}/disconnect`).then(r => r.data),
  updateSettings: (id: string, settings: object) => client.put(`/sessions/${id}/settings`, settings).then(r => r.data),
  delete: (id: string) => client.delete(`/sessions/${id}`).then(r => r.data),
}
