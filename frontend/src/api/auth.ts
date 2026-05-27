import client from './client'

export const authApi = {
  login: (email: string, password: string) =>
    client.post('/auth/login', { email, password }).then(r => r.data),
  register: (name: string, email: string, password: string) =>
    client.post('/auth/register', { name, email, password }).then(r => r.data),
  logout: () => client.post('/auth/logout'),
}
