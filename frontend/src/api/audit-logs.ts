import client from './client'
export const auditLogsApi = {
  list: (params?: Record<string, string>) => client.get('/audit-logs', { params }).then(r => r.data),
}
