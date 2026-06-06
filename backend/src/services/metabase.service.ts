import axios from 'axios'

export function extractCardUuid(publicUrl: string): string {
  const match = publicUrl.match(/\/public\/question\/([a-f0-9-]{36})/)
  if (!match) throw new Error('Invalid Metabase public question URL. Expected: https://metabase.example.com/public/question/<uuid>')
  return match[1]
}

function assertSafeHost(parsed: URL): void {
  const allowedHosts = (process.env.METABASE_ALLOWED_HOSTS ?? '')
    .split(',').map(h => h.trim()).filter(Boolean)
  if (allowedHosts.length === 0) return
  if (!allowedHosts.includes(parsed.host) && !allowedHosts.includes(parsed.hostname)) {
    throw new Error(`Metabase host "${parsed.host}" not in METABASE_ALLOWED_HOSTS allowlist`)
  }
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

// Character-by-character parser that correctly handles quoted fields containing newlines.
function parseAllRows(csv: string): string[][] {
  const rows: string[][] = []
  let currentRow: string[] = []
  let current = ''
  let inQuotes = false

  for (let i = 0; i < csv.length; i++) {
    const char = csv[i]

    if (inQuotes) {
      if (char === '"') {
        if (i + 1 < csv.length && csv[i + 1] === '"') {
          current += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        current += char
      }
    } else {
      if (char === '"') {
        inQuotes = true
      } else if (char === ',') {
        currentRow.push(current.trim())
        current = ''
      } else if (char === '\r' && i + 1 < csv.length && csv[i + 1] === '\n') {
        currentRow.push(current.trim())
        rows.push(currentRow)
        currentRow = []
        current = ''
        i++
      } else if (char === '\n') {
        currentRow.push(current.trim())
        rows.push(currentRow)
        currentRow = []
        current = ''
      } else {
        current += char
      }
    }
  }

  if (current !== '' || currentRow.length > 0) {
    currentRow.push(current.trim())
    if (currentRow.some(v => v !== '')) rows.push(currentRow)
  }

  return rows
}

export function parseCsv(csv: string): Record<string, string>[] {
  const rows = parseAllRows(csv.trim())
  if (rows.length < 2) return []
  const headers = rows[0]
  return rows.slice(1)
    .filter(row => row.some(v => v !== ''))
    .map(values => {
      const row: Record<string, string> = {}
      headers.forEach((h, i) => { row[h] = values[i] ?? '' })
      return row
    })
}

export async function fetchCsv(publicUrl: string): Promise<string> {
  const uuid = extractCardUuid(publicUrl)
  const parsed = new URL(publicUrl)
  assertSafeHost(parsed)
  const csvUrl = `${parsed.protocol}//${parsed.host}/api/public/card/${uuid}/query/csv`
  const response = await axios.get<string>(csvUrl, { responseType: 'text', timeout: 30000 })
  return response.data
}

export async function previewData(publicUrl: string): Promise<{ columns: string[]; rows: Record<string, string>[] }> {
  const csv = await fetchCsv(publicUrl)
  const allRows = parseAllRows(csv.trim())
  const columns = allRows.length > 0 ? allRows[0] : []
  const rows = parseCsv(csv).slice(0, 5)
  return { columns, rows }
}
