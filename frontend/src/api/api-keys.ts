import client from './client'
export const apiKeysApi = {
  list: () => client.get('/apikeys').then(r => r.data),
  regenerate: () => client.post('/apikeys/regenerate').then(r => r.data),
}
