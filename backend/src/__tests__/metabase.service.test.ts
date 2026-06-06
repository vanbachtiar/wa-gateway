jest.mock('axios')
import axios from 'axios'
import { extractCardUuid, parseCsv, previewData, fetchCsv } from '../services/metabase.service'

const mockAxios = axios as jest.Mocked<typeof axios>

describe('extractCardUuid', () => {
  test('extracts UUID from valid public question URL', () => {
    const url = 'https://metabase.example.com/public/question/abc12345-1234-1234-1234-abcdef012345'
    expect(extractCardUuid(url)).toBe('abc12345-1234-1234-1234-abcdef012345')
  })

  test('throws on dashboard URL', () => {
    expect(() => extractCardUuid('https://metabase.example.com/dashboard/1')).toThrow('Invalid Metabase public question URL')
  })

  test('throws on empty string', () => {
    expect(() => extractCardUuid('')).toThrow('Invalid Metabase public question URL')
  })
})

describe('parseCsv', () => {
  test('parses simple CSV into array of objects', () => {
    const csv = 'name,phone\nBudi,628111111111\nAni,628222222222'
    const result = parseCsv(csv)
    expect(result).toHaveLength(2)
    expect(result[0]).toEqual({ name: 'Budi', phone: '628111111111' })
    expect(result[1]).toEqual({ name: 'Ani', phone: '628222222222' })
  })

  test('handles quoted values containing commas', () => {
    const csv = 'name,address\nBudi,"Jl. Sudirman, No. 1"'
    const result = parseCsv(csv)
    expect(result[0].address).toBe('Jl. Sudirman, No. 1')
  })

  test('returns empty array when CSV has only header row', () => {
    expect(parseCsv('name,phone\n')).toHaveLength(0)
  })

  test('returns empty array for empty string', () => {
    expect(parseCsv('')).toHaveLength(0)
  })

  test('handles CRLF line endings (Metabase actual output)', () => {
    const csv = 'name,phone\r\nBudi,628111111111\r\nAni,628222222222'
    const result = parseCsv(csv)
    expect(result).toHaveLength(2)
    expect(result[0]).toEqual({ name: 'Budi', phone: '628111111111' })
    expect(result[1]).toEqual({ name: 'Ani', phone: '628222222222' })
  })

  test('handles multiline quoted fields (group blast use-case)', () => {
    const message = 'ICARE : .\nKlik ICARE 2026-05-01 : 1\nKlik ICARE 2026-05-02 : 3'
    const csv = `group_name,message\n"nitip nitip group","${message}"`
    const result = parseCsv(csv)
    expect(result).toHaveLength(1)
    expect(result[0].group_name).toBe('nitip nitip group')
    expect(result[0].message).toBe(message)
  })

  test('handles multiline quoted fields with CRLF', () => {
    const csv = 'group_name,message\r\n"test group","line1\r\nline2\r\nline3"'
    const result = parseCsv(csv)
    expect(result).toHaveLength(1)
    expect(result[0].message).toBe('line1\r\nline2\r\nline3')
  })
})

describe('fetchCsv', () => {
  test('builds correct Metabase CSV API URL and returns response data', async () => {
    mockAxios.get = jest.fn().mockResolvedValue({ data: 'name,phone\nBudi,628111111111' })
    const result = await fetchCsv('https://metabase.example.com/public/question/abc12345-1234-1234-1234-abcdef012345')
    expect(mockAxios.get).toHaveBeenCalledWith(
      'https://metabase.example.com/api/public/card/abc12345-1234-1234-1234-abcdef012345/query/csv',
      expect.objectContaining({ responseType: 'text', timeout: 30000 })
    )
    expect(result).toBe('name,phone\nBudi,628111111111')
  })
})

describe('previewData', () => {
  test('returns columns and first 5 rows only', async () => {
    const rows = Array.from({ length: 10 }, (_, i) => `User${i},6281111111${i}`).join('\n')
    const csvData = `name,phone\n${rows}`
    mockAxios.get = jest.fn().mockResolvedValue({ data: csvData })

    const result = await previewData('https://metabase.example.com/public/question/abc12345-1234-1234-1234-abcdef012345')
    expect(result.columns).toEqual(['name', 'phone'])
    expect(result.rows).toHaveLength(5)
    expect(result.rows[0]).toHaveProperty('name')
    expect(result.rows[0]).toHaveProperty('phone')
  })

  test('propagates fetch error', async () => {
    mockAxios.get = jest.fn().mockRejectedValue(new Error('Network error'))
    await expect(previewData('https://metabase.example.com/public/question/abc12345-1234-1234-1234-abcdef012345'))
      .rejects.toThrow('Network error')
  })
})
