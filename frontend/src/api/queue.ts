import client from './client'

export const queueApi = {
  list: (params?: Record<string, string>) => client.get('/queue', { params }).then(r => r.data),
  get: (id: string) => client.get(`/queue/${id}`).then(r => r.data),
  createScheduled: (data: object) => client.post('/queue/scheduled', data).then(r => r.data),
  createBlast: (formData: FormData) => client.post('/queue/blast', formData, { headers: { 'Content-Type': 'multipart/form-data' } }).then(r => r.data),
  createRecurring: (data: object) => client.post('/queue/recurring', data).then(r => r.data),
  pause: (id: string) => client.post(`/queue/${id}/pause`).then(r => r.data),
  delete: (id: string) => client.delete(`/queue/${id}`).then(r => r.data),
}
