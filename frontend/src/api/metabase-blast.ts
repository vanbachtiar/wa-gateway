import client from './client'

export const metabaseBlastApi = {
  preview: (url: string) =>
    client.post('/metabase-blast/preview', { url }).then(r => r.data) as Promise<{ columns: string[]; rows: Record<string, string>[] }>,
  list: (params?: Record<string, string>) =>
    client.get('/metabase-blast', { params }).then(r => r.data),
  create: (data: object) =>
    client.post('/metabase-blast', data).then(r => r.data),
}
