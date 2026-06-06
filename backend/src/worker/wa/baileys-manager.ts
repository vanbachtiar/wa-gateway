import makeWASocket, {
  DisconnectReason,
  useMultiFileAuthState,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  proto,
  WASocket,
  downloadMediaMessage,
} from '@whiskeysockets/baileys'
import { Boom } from '@hapi/boom'
import path from 'path'
import fs from 'fs'
import QRCode from 'qrcode'
import prisma from '../../prisma'
import * as sessionService from '../../services/session.service'
import { antiBanEngine } from '../../utils/anti-ban'
import { dispatchWebhook } from '../../utils/webhook-dispatcher'
import Redis from 'ioredis'
import { detectMsgType, mimeToExt } from '../../utils/inbox-helpers'
import { FlowEngine } from '../../services/flow-engine'

const redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379')

const SESSION_DIR = process.env.SESSION_DIR ?? './sessions'

export class BaileysManager {
  private sockets: Map<string, WASocket> = new Map()

  async connect(sessionId: string): Promise<void> {
    if (this.sockets.has(sessionId)) return

    const session = await prisma.session.findUnique({ where: { id: sessionId } })
    if (!session) throw new Error('Session not found')

    const authFolder = path.join(SESSION_DIR, session.authDataPath)
    fs.mkdirSync(authFolder, { recursive: true })

    const { state, saveCreds } = await useMultiFileAuthState(authFolder)
    const { version } = await fetchLatestBaileysVersion()

    const sock = makeWASocket({
      version,
      auth: { creds: state.creds, keys: makeCacheableSignalKeyStore(state.keys, undefined as any) },
      printQRInTerminal: false,
      generateHighQualityLinkPreview: true,
      browser: ['WA Gateway', 'Chrome', '120.0.0'],
    })

    this.sockets.set(sessionId, sock)

    sock.ev.on('creds.update', saveCreds)

    sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
      if (qr) {
        const qrDataUrl = await QRCode.toDataURL(qr)
        await sessionService.setQrCode(sessionId, qrDataUrl)
      }

      if (connection === 'close') {
        const code = (lastDisconnect?.error as Boom)?.output?.statusCode
        const shouldReconnect = code !== DisconnectReason.loggedOut && code !== DisconnectReason.forbidden
        this.sockets.delete(sessionId)
        await sessionService.setSessionDisconnected(sessionId)
        await dispatchWebhook(sessionId, 'disconnected', { code })
        if (shouldReconnect) {
          setTimeout(() => this.connect(sessionId).catch(console.error), 5000)
        }
      }

      if (connection === 'open') {
        const phone = sock.user?.id?.split(':')[0] ?? ''
        await sessionService.setSessionConnected(sessionId, phone)
        await dispatchWebhook(sessionId, 'connected', { phone })
      }
    })

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      if (type !== 'notify') return
      for (const msg of messages) {
        if (msg.key.fromMe) continue
        await this.handleIncomingMessage(sessionId, msg)
      }
    })
  }

  async disconnect(sessionId: string): Promise<void> {
    const sock = this.sockets.get(sessionId)
    if (sock) {
      await sock.logout().catch(() => {})
      this.sockets.delete(sessionId)
    }
    await sessionService.setSessionDisconnected(sessionId)
  }

  async sendText(sessionId: string, to: string, message: string): Promise<void> {
    const sock = this.sockets.get(sessionId)
    if (!sock) throw new Error('Session not connected')
    const jid = to.includes('@') ? to : `${to}@s.whatsapp.net`
    await sock.sendMessage(jid, { text: message })
  }

  async sendImage(sessionId: string, to: string, filePath: string, caption?: string): Promise<void> {
    const sock = this.sockets.get(sessionId)
    if (!sock) throw new Error('Session not connected')
    const jid = to.includes('@') ? to : `${to}@s.whatsapp.net`
    const buffer = fs.readFileSync(filePath)
    await sock.sendMessage(jid, { image: buffer, caption })
  }

  async sendDocument(sessionId: string, to: string, filePath: string, filename: string): Promise<void> {
    const sock = this.sockets.get(sessionId)
    if (!sock) throw new Error('Session not connected')
    const jid = to.includes('@') ? to : `${to}@s.whatsapp.net`
    const buffer = fs.readFileSync(filePath)
    const ext = path.extname(filename).slice(1)
    const mimetype = ext === 'pdf' ? 'application/pdf' : 'application/octet-stream'
    await sock.sendMessage(jid, { document: buffer, mimetype, fileName: filename })
  }

  async sendButton(sessionId: string, to: string, text: string, buttons: { id: string; displayText: string }[]): Promise<void> {
    const sock = this.sockets.get(sessionId)
    if (!sock) throw new Error('Session not connected')
    const jid = to.includes('@') ? to : `${to}@s.whatsapp.net`
    await sock.sendMessage(jid, {
      text,
      buttons: buttons.map(b => ({ buttonId: b.id, buttonText: { displayText: b.displayText }, type: 1 })),
      headerType: 1,
    } as any)
  }

  async syncGroups(sessionId: string): Promise<void> {
    const sock = this.sockets.get(sessionId)
    if (!sock) throw new Error('Session not connected')
    const groups = await sock.groupFetchAllParticipating()
    const records = Object.values(groups).map(g => ({
      sessionId,
      groupJid: g.id,
      name: g.subject,
      participantCount: g.participants.length,
      syncedAt: new Date(),
    }))
    for (const r of records) {
      await prisma.waGroup.upsert({
        where: { sessionId_groupJid: { sessionId: r.sessionId, groupJid: r.groupJid } },
        update: { name: r.name, participantCount: r.participantCount, syncedAt: r.syncedAt },
        create: r,
      })
    }
  }

  isConnected(sessionId: string): boolean {
    return this.sockets.has(sessionId)
  }

  private async handleIncomingMessage(sessionId: string, msg: proto.IWebMessageInfo): Promise<void> {
    const from = msg.key.remoteJid ?? ''

    // Skip non-personal JIDs: groups, broadcasts, newsletters
    if (!from) return
    if (from.endsWith('@g.us')) return
    if (from.endsWith('@broadcast')) return
    if (from.endsWith('@newsletter')) return

    // Skip protocol/stub messages that have no actual content
    if (!msg.message) return

    const phone = from.split('@')[0]
    const { type, text, mimeType, mediaName, hasMedia } = detectMsgType(msg)

    await dispatchWebhook(sessionId, 'message', {
      from: phone,
      message: text,
      messageId: msg.key.id,
      timestamp: msg.messageTimestamp,
    })

    if (antiBanEngine.isStopKeyword(text)) {
      await antiBanEngine.addToBlacklist(sessionId, phone, 'User requested stop')
      return
    }

    if (type === 'TEXT') {
      const rules = await prisma.autoReply.findMany({ where: { sessionId, isActive: true } })
      for (const rule of rules) {
        let matches = false
        if (rule.matchType === 'EXACT') matches = text.toLowerCase() === rule.triggerKeyword.toLowerCase()
        else if (rule.matchType === 'CONTAINS') matches = text.toLowerCase().includes(rule.triggerKeyword.toLowerCase())
        else if (rule.matchType === 'REGEX') {
          try { matches = new RegExp(rule.triggerKeyword, 'i').test(text) } catch { matches = false }
        }
        if (matches) { await this.sendText(sessionId, phone, rule.responseContent); break }
      }
    }

    let mediaPath: string | undefined
    if (hasMedia && mimeType && msg.key.id) {
      try {
        const buffer = await downloadMediaMessage(msg, 'buffer', {}) as Buffer
        const ext = mimeToExt(mimeType)
        const dir = path.join('./uploads/inbox', sessionId)
        fs.mkdirSync(dir, { recursive: true })
        const filename = `${msg.key.id}.${ext}`
        fs.writeFileSync(path.join(dir, filename), buffer)
        mediaPath = `${sessionId}/${filename}`
      } catch (err) {
        console.error('Failed to download inbox media:', err)
      }
    }

    try {
      const saved = await prisma.inboxMessage.upsert({
        where: { sessionId_waMessageId: { sessionId, waMessageId: msg.key.id! } },
        create: {
          sessionId,
          jid: from,
          waMessageId: msg.key.id!,
          direction: 'IN',
          type,
          text: text || null,
          mediaPath: mediaPath ?? null,
          mediaName: mediaName ?? null,
          mimeType: mimeType ?? null,
          senderName: msg.pushName ?? null,
          timestamp: new Date(Number(msg.messageTimestamp) * 1000),
        },
        update: {},
      })
      await redis.publish('wa:inbox-message', JSON.stringify({ sessionId, message: saved }))
    } catch (err) {
      console.error('Failed to save inbox message:', err)
    }

    const sock = this.sockets.get(sessionId)
    if (sock) {
      FlowEngine.handle(msg, sessionId, sock).catch((err) =>
        console.error('[FlowEngine] Unhandled error:', err)
      )
    }
  }
}

export const baileysManager = new BaileysManager()
