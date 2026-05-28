import { proto } from '@whiskeysockets/baileys'

export type DetectedMessage = {
  type: 'TEXT' | 'IMAGE' | 'DOCUMENT' | 'AUDIO' | 'VIDEO' | 'OTHER'
  text: string
  mimeType?: string
  mediaName?: string
  hasMedia: boolean
}

export function detectMsgType(msg: proto.IWebMessageInfo): DetectedMessage {
  const m = msg.message
  if (!m) return { type: 'OTHER', text: '', hasMedia: false }
  if (m.conversation || m.extendedTextMessage) {
    return { type: 'TEXT', text: m.conversation ?? m.extendedTextMessage?.text ?? '', hasMedia: false }
  }
  if (m.imageMessage) {
    return { type: 'IMAGE', text: m.imageMessage.caption ?? '', mimeType: m.imageMessage.mimetype ?? 'image/jpeg', hasMedia: true }
  }
  if (m.documentMessage) {
    return { type: 'DOCUMENT', text: m.documentMessage.caption ?? '', mimeType: m.documentMessage.mimetype ?? 'application/octet-stream', mediaName: m.documentMessage.fileName ?? 'document', hasMedia: true }
  }
  if (m.audioMessage) {
    return { type: 'AUDIO', text: '', mimeType: m.audioMessage.mimetype ?? 'audio/ogg', hasMedia: true }
  }
  if (m.videoMessage) {
    return { type: 'VIDEO', text: m.videoMessage.caption ?? '', mimeType: m.videoMessage.mimetype ?? 'video/mp4', hasMedia: true }
  }
  return { type: 'OTHER', text: '', hasMedia: false }
}

export function mimeToExt(mime: string): string {
  const map: Record<string, string> = {
    'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif',
    'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/opus': 'opus',
    'video/mp4': 'mp4', 'video/3gpp': '3gp',
    'application/pdf': 'pdf',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  }
  return map[mime] ?? 'bin'
}
