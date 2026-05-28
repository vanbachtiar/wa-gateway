import axios from 'axios'

export function extractCardUuid(publicUrl: string): string {
  const match = publicUrl.match(/\/public\/question\/([a-f0-9-]{36})/)
  if (!match) throw new Error('Invalid Metabase public question URL. Expected: https://metabase.example.com/public/question/<uuid>')
  return match[1]
}

export function parseRow(line: string): string[] {
  const result: string[] = []
  let current = ''
  let inQuotes = false
  for (const char of line) {
    if (char === '"') {
      inQuotes = !inQuotes
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim())
      current = ''
    } else {
      current += char
    }
  }
  result.push(current.trim())
  return result
}

export function parseCsv(csv: string): Record<string, string>[] {
  const lines = csv.trim().split('\n').filter(Boolean)
  if (lines.length < 2) return []
  const headers = parseRow(lines[0])
  return lines.slice(1).map(line => {
    const values = parseRow(line)
    const row: Record<string, string> = {}
    headers.forEach((h, i) => { row[h] = values[i] ?? '' })
    return row
  })
}

export async function fetchCsv(publicUrl: string): Promise<string> {
  const uuid = extractCardUuid(publicUrl)
  const parsed = new URL(publicUrl)
  const csvUrl = `${parsed.protocol}//${parsed.host}/api/public/card/${uuid}/query/csv`
  const response = await axios.get<string>(csvUrl, { responseType: 'text', timeout: 30000 })
  return response.data
}

export async function previewData(publicUrl: string): Promise<{ columns: string[]; rows: Record<string, string>[] }> {
  const csv = await fetchCsv(publicUrl)
  const lines = csv.trim().split('\n').filter(Boolean)
  const columns = lines.length > 0 ? parseRow(lines[0]) : []
  const rows = parseCsv(csv).slice(0, 5)
  return { columns, rows }
}
