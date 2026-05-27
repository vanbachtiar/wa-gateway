import client from './client'

export const messagesApi = {
  list: (params?: Record<string, string>) => client.get('/messages', { params }).then(r => r.data),
  sendText: (sessionId: string, to: string, message: string) =>
    client.post('/messages/send-text', { sessionId, to, message }).then(r => r.data),
  sendImage: (formData: FormData) =>
    client.post('/messages/send-image', formData, { headers: { 'Content-Type': 'multipart/form-data' } }).then(r => r.data),
  sendDocument: (formData: FormData) =>
    client.post('/messages/send-document', formData, { headers: { 'Content-Type': 'multipart/form-data' } }).then(r => r.data),
  sendButton: (data: object) => client.post('/messages/send-button', data).then(r => r.data),
}
