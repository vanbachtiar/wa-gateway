import client from './client'
export const templatesApi = {
  list: () => client.get('/templates').then(r => r.data),
  create: (data: object) => client.post('/templates', data).then(r => r.data),
  update: (id: string, data: object) => client.put(`/templates/${id}`, data).then(r => r.data),
  delete: (id: string) => client.delete(`/templates/${id}`).then(r => r.data),
}
