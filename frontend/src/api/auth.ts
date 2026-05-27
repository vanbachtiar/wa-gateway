import client from './client'
import axios from 'axios'

export const authApi = {
  login: (email: string, password: string) =>
    axios.post('/api/v1/auth/login', { email, password }).then(r => r.data),
  register: (name: string, email: string, password: string) =>
    axios.post('/api/v1/auth/register', { name, email, password }).then(r => r.data),
  logout: () => client.post('/auth/logout'),
  me: () => client.get('/users/me').then(r => r.data),
}
