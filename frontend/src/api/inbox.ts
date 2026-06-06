import client from './client'

export const inboxApi = {
  chats: (sessionId: string) =>
    client.get('/inbox/chats', { params: { sessionId } }).then(r => r.data) as Promise<{
      chats: Array<{
        jid: string
        senderName: string | null
        lastMessage: any
        unreadCount: number
      }>
    }>,
  messages: (sessionId: string, jid: string, page = 1) =>
    client.get(`/inbox/chats/${encodeURIComponent(jid)}/messages`, { params: { sessionId, page } }).then(r => r.data) as Promise<{
      messages: any[]
      total: number
    }>,
  reply: (sessionId: string, jid: string, text: string) =>
    client.post(`/inbox/chats/${encodeURIComponent(jid)}/reply`, { sessionId, text }).then(r => r.data),
  markRead: (sessionId: string, jid: string) =>
    client.post(`/inbox/chats/${encodeURIComponent(jid)}/read`, { sessionId }).then(r => r.data),
}
