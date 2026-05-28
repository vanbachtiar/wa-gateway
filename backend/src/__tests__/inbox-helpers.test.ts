import { detectMsgType, mimeToExt } from '../utils/inbox-helpers'

describe('detectMsgType', () => {
  test('detects TEXT from conversation field', () => {
    const msg = { message: { conversation: 'Hello' }, key: { id: 'abc' }, pushName: 'Budi', messageTimestamp: 1700000000 } as any
    const result = detectMsgType(msg)
    expect(result.type).toBe('TEXT')
    expect(result.text).toBe('Hello')
    expect(result.hasMedia).toBe(false)
  })

  test('detects TEXT from extendedTextMessage', () => {
    const msg = { message: { extendedTextMessage: { text: 'World' } }, key: { id: 'abc' }, pushName: null, messageTimestamp: 0 } as any
    const result = detectMsgType(msg)
    expect(result.type).toBe('TEXT')
    expect(result.text).toBe('World')
  })

  test('detects IMAGE with caption and mimeType', () => {
    const msg = { message: { imageMessage: { mimetype: 'image/jpeg', caption: 'nice photo' } }, key: { id: 'abc' }, pushName: null, messageTimestamp: 0 } as any
    const result = detectMsgType(msg)
    expect(result.type).toBe('IMAGE')
    expect(result.mimeType).toBe('image/jpeg')
    expect(result.text).toBe('nice photo')
    expect(result.hasMedia).toBe(true)
  })

  test('detects DOCUMENT with fileName', () => {
    const msg = { message: { documentMessage: { mimetype: 'application/pdf', fileName: 'report.pdf' } }, key: { id: 'abc' }, pushName: null, messageTimestamp: 0 } as any
    const result = detectMsgType(msg)
    expect(result.type).toBe('DOCUMENT')
    expect(result.mediaName).toBe('report.pdf')
    expect(result.mimeType).toBe('application/pdf')
    expect(result.hasMedia).toBe(true)
  })

  test('detects AUDIO', () => {
    const msg = { message: { audioMessage: { mimetype: 'audio/ogg' } }, key: { id: 'abc' }, pushName: null, messageTimestamp: 0 } as any
    const result = detectMsgType(msg)
    expect(result.type).toBe('AUDIO')
    expect(result.hasMedia).toBe(true)
  })

  test('detects VIDEO', () => {
    const msg = { message: { videoMessage: { mimetype: 'video/mp4', caption: '' } }, key: { id: 'abc' }, pushName: null, messageTimestamp: 0 } as any
    const result = detectMsgType(msg)
    expect(result.type).toBe('VIDEO')
    expect(result.hasMedia).toBe(true)
  })

  test('returns OTHER for null message', () => {
    const msg = { message: null, key: { id: 'abc' }, pushName: null, messageTimestamp: 0 } as any
    expect(detectMsgType(msg).type).toBe('OTHER')
    expect(detectMsgType(msg).hasMedia).toBe(false)
  })

  test('returns OTHER for unrecognised message type', () => {
    const msg = { message: { stickerMessage: {} }, key: { id: 'abc' }, pushName: null, messageTimestamp: 0 } as any
    expect(detectMsgType(msg).type).toBe('OTHER')
  })
})

describe('mimeToExt', () => {
  test('maps image/jpeg to jpg', () => { expect(mimeToExt('image/jpeg')).toBe('jpg') })
  test('maps image/png to png', () => { expect(mimeToExt('image/png')).toBe('png') })
  test('maps audio/ogg to ogg', () => { expect(mimeToExt('audio/ogg')).toBe('ogg') })
  test('maps audio/mpeg to mp3', () => { expect(mimeToExt('audio/mpeg')).toBe('mp3') })
  test('maps video/mp4 to mp4', () => { expect(mimeToExt('video/mp4')).toBe('mp4') })
  test('maps application/pdf to pdf', () => { expect(mimeToExt('application/pdf')).toBe('pdf') })
  test('returns bin for unknown mime', () => { expect(mimeToExt('application/x-unknown')).toBe('bin') })
})
