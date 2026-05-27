import client from './client'
export const usersApi = {
  me: () => client.get('/users/me').then(r => r.data),
  list: () => client.get('/users').then(r => r.data),
  updateStatus: (id: string, status: string) => client.put(`/users/${id}/status`, { status }).then(r => r.data),
  updateMe: (data: object) => client.put('/users/me', data).then(r => r.data),
}
