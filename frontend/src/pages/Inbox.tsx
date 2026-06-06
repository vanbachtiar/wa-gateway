import { useEffect, useRef, useState } from 'react'
import { MessageSquare, Send } from 'lucide-react'
import { format, isToday, isYesterday } from 'date-fns'
import { inboxApi } from '../api/inbox'
import { sessionsApi } from '../api/sessions'

function formatTime(ts: string) {
  const d = new Date(ts)
  if (isToday(d)) return format(d, 'HH:mm')
  if (isYesterday(d)) return 'Kemarin'
  return format(d, 'dd/MM')
}

function displayName(jid: string, senderName?: string | null) {
  if (senderName) return senderName
  const num = jid.split('@')[0]
  return `+${num}`
}

function lastMsgPreview(msg: any): string {
  if (!msg) return ''
  if (msg.type === 'TEXT') return (msg.text ?? '').slice(0, 40)
  if (msg.type === 'IMAGE') return '📷 Foto'
  if (msg.type === 'DOCUMENT') return `📄 ${msg.mediaName ?? 'Dokumen'}`
  if (msg.type === 'AUDIO') return '🎵 Audio'
  if (msg.type === 'VIDEO') return '🎥 Video'
  return 'Pesan'
}

function Avatar({ name }: { name: string }) {
  return (
    <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-700 font-semibold text-sm flex-shrink-0">
      {(name[0] ?? '?').toUpperCase()}
    </div>
  )
}

function Bubble({ msg }: { msg: any }) {
  const isOut = msg.direction === 'OUT'
  const mediaUrl = msg.mediaPath ? `/api/v1/inbox/media/${msg.mediaPath}` : ''

  return (
    <div className={`flex ${isOut ? 'justify-end' : 'justify-start'} mb-2`}>
      <div className={`max-w-xs lg:max-w-md px-3 py-2 rounded-2xl text-sm break-words ${
        isOut ? 'bg-emerald-500 text-white rounded-br-sm' : 'bg-white text-gray-900 rounded-bl-sm shadow-sm'
      }`}>
        {msg.type === 'TEXT' && <p className="whitespace-pre-wrap">{msg.text}</p>}
        {msg.type === 'IMAGE' && (
          <a href={mediaUrl} target="_blank" rel="noreferrer">
            <img src={mediaUrl} alt="foto" className="max-w-full rounded-lg" loading="lazy" />
            {msg.text && <p className="mt-1 text-xs">{msg.text}</p>}
          </a>
        )}
        {msg.type === 'DOCUMENT' && (
          <a href={mediaUrl} download={msg.mediaName} className={`flex items-center gap-2 text-sm underline ${isOut ? 'text-emerald-100' : 'text-emerald-700'}`}>
            📄 {msg.mediaName ?? 'Dokumen'}
          </a>
        )}
        {msg.type === 'AUDIO' && <audio controls src={mediaUrl} className="max-w-xs" />}
        {msg.type === 'VIDEO' && (
          <video controls src={mediaUrl} className="max-w-full rounded-lg" />
        )}
        {msg.type === 'OTHER' && (
          <span className={`text-xs italic ${isOut ? 'text-emerald-100' : 'text-gray-400'}`}>Pesan tidak didukung</span>
        )}
        <p className={`text-xs mt-1 text-right ${isOut ? 'text-emerald-100' : 'text-gray-400'}`}>
          {format(new Date(msg.timestamp), 'HH:mm')}
        </p>
      </div>
    </div>
  )
}

export default function Inbox() {
  const [sessions, setSessions] = useState<any[]>([])
  const [sessionId, setSessionId] = useState('')
  const [sessionStatus, setSessionStatus] = useState('')
  const [chats, setChats] = useState<any[]>([])
  const [activeJid, setActiveJid] = useState<string | null>(null)
  const [messages, setMessages] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [replyText, setReplyText] = useState('')
  const [sending, setSending] = useState(false)
  const [replyError, setReplyError] = useState('')
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const activeJidRef = useRef<string | null>(null)
  const esRef = useRef<EventSource | null>(null)

  useEffect(() => {
    sessionsApi.list().then((s: any) => {
      const arr = Array.isArray(s) ? s : (s.sessions ?? [])
      setSessions(arr)
      const connected = arr.find((x: any) => x.status === 'CONNECTED')
      if (connected) { setSessionId(connected.id); setSessionStatus(connected.status) }
    })
  }, [])

  useEffect(() => {
    if (!sessionId) return
    const s = sessions.find((x: any) => x.id === sessionId)
    setSessionStatus(s?.status ?? '')
    setActiveJid(null)
    activeJidRef.current = null
    setMessages([])
    loadChats()

    if (esRef.current) esRef.current.close()
    const token = encodeURIComponent(localStorage.getItem('accessToken') ?? '')
    const es = new EventSource(`/api/v1/inbox/events?sessionId=${sessionId}&token=${token}`)
    es.onmessage = (e) => {
      const msg = JSON.parse(e.data)
      setChats(prev => {
        const idx = prev.findIndex((c: any) => c.jid === msg.jid)
        const updated = idx >= 0 ? [...prev] : [{ jid: msg.jid, senderName: msg.senderName, lastMessage: msg, unreadCount: 0 }, ...prev]
        if (idx >= 0) {
          updated[idx] = {
            ...updated[idx],
            lastMessage: msg,
            unreadCount: msg.direction === 'IN' && activeJidRef.current !== msg.jid
              ? (updated[idx].unreadCount ?? 0) + 1
              : updated[idx].unreadCount,
          }
        }
        return [...updated].sort((a: any, b: any) => new Date(b.lastMessage.timestamp).getTime() - new Date(a.lastMessage.timestamp).getTime())
      })
      if (activeJidRef.current === msg.jid) {
        setMessages(prev => [...prev, msg])
      }
    }
    esRef.current = es
    return () => { es.close(); esRef.current = null }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  async function loadChats() {
    if (!sessionId) return
    const data = await inboxApi.chats(sessionId)
    setChats(data.chats.sort((a: any, b: any) =>
      new Date(b.lastMessage?.timestamp ?? 0).getTime() - new Date(a.lastMessage?.timestamp ?? 0).getTime()
    ))
  }

  async function openChat(jid: string) {
    setActiveJid(jid)
    activeJidRef.current = jid
    setReplyError('')
    setLoading(true)
    const data = await inboxApi.messages(sessionId, jid)
    setMessages(data.messages)
    setLoading(false)
    setChats(prev => prev.map((c: any) => c.jid === jid ? { ...c, unreadCount: 0 } : c))
    inboxApi.markRead(sessionId, jid).catch(() => {})
  }

  async function handleReply() {
    if (!replyText.trim() || !activeJid || sending) return
    setSending(true)
    setReplyError('')
    try {
      await inboxApi.reply(sessionId, activeJid, replyText.trim())
      setReplyText('')
    } catch (err: any) {
      setReplyError(err.response?.data?.error ?? 'Gagal mengirim pesan')
    } finally {
      setSending(false)
    }
  }

  const activeChat = chats.find((c: any) => c.jid === activeJid)

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] overflow-hidden">
      {/* Session selector */}
      <div className="px-4 py-3 border-b border-gray-100 bg-white flex items-center gap-3 flex-shrink-0">
        <MessageSquare size={16} className="text-emerald-600" />
        <span className="font-medium text-sm text-gray-700">Session:</span>
        <select value={sessionId} onChange={e => setSessionId(e.target.value)}
          className="px-3 py-1.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500">
          <option value="">Pilih session...</option>
          {sessions.map((s: any) => (
            <option key={s.id} value={s.id}>{s.name}{s.status !== 'CONNECTED' ? ` (${s.status})` : ''}</option>
          ))}
        </select>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Chat list */}
        <div className="w-72 flex-shrink-0 border-r border-gray-100 bg-white flex flex-col overflow-y-auto">
          {!sessionId ? (
            <div className="flex-1 flex items-center justify-center p-4 text-center text-sm text-gray-400">
              Pilih session untuk melihat chat
            </div>
          ) : chats.length === 0 ? (
            <div className="flex-1 flex items-center justify-center p-4 text-center text-sm text-gray-400">
              Belum ada pesan masuk
            </div>
          ) : chats.map((chat: any) => (
            <button key={chat.jid} onClick={() => openChat(chat.jid)}
              className={`flex items-center gap-3 px-4 py-3 text-left border-b border-gray-50 hover:bg-gray-50 transition-colors ${activeJid === chat.jid ? 'bg-emerald-50' : ''}`}>
              <Avatar name={displayName(chat.jid, chat.senderName)} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-medium text-sm text-gray-900 truncate">
                    {displayName(chat.jid, chat.senderName)}
                  </span>
                  <span className="text-xs text-gray-400 flex-shrink-0">
                    {chat.lastMessage ? formatTime(chat.lastMessage.timestamp) : ''}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-1 mt-0.5">
                  <span className="text-xs text-gray-500 truncate">{lastMsgPreview(chat.lastMessage)}</span>
                  {chat.unreadCount > 0 && (
                    <span className="flex-shrink-0 bg-emerald-500 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center">
                      {chat.unreadCount > 9 ? '9+' : chat.unreadCount}
                    </span>
                  )}
                </div>
              </div>
            </button>
          ))}
        </div>

        {/* Conversation panel */}
        <div className="flex-1 flex flex-col overflow-hidden bg-gray-50">
          {!activeJid ? (
            <div className="flex-1 flex items-center justify-center text-gray-400">
              <div className="text-center">
                <MessageSquare size={40} className="mx-auto mb-2 text-gray-300" />
                <p className="text-sm">Pilih chat untuk membuka percakapan</p>
              </div>
            </div>
          ) : (
            <>
              {/* Conversation header */}
              <div className="px-4 py-3 border-b border-gray-100 bg-white flex items-center gap-3 flex-shrink-0">
                <Avatar name={displayName(activeJid, activeChat?.senderName)} />
                <div>
                  <p className="font-medium text-sm text-gray-900">{displayName(activeJid, activeChat?.senderName)}</p>
                  <p className="text-xs text-gray-400">{activeJid}</p>
                </div>
              </div>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto px-4 py-3">
                {loading ? (
                  <div className="flex justify-center py-8">
                    <div className="animate-spin w-6 h-6 border-2 border-emerald-500 border-t-transparent rounded-full" />
                  </div>
                ) : messages.length === 0 ? (
                  <p className="text-center text-sm text-gray-400 py-8">Belum ada pesan</p>
                ) : (
                  messages.map((msg: any) => <Bubble key={msg.id} msg={msg} />)
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Reply box */}
              <div className="px-4 py-3 border-t border-gray-100 bg-white flex-shrink-0">
                {replyError && <p className="text-xs text-red-500 mb-2">{replyError}</p>}
                <div className="flex gap-2">
                  <textarea
                    value={replyText}
                    onChange={e => setReplyText(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleReply() } }}
                    rows={2}
                    placeholder={
                      sessionStatus === 'CONNECTED'
                        ? 'Ketik pesan... (Enter kirim, Shift+Enter baris baru)'
                        : 'Session tidak terhubung'
                    }
                    disabled={sessionStatus !== 'CONNECTED' || sending}
                    className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm resize-none focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:bg-gray-50 disabled:text-gray-400"
                  />
                  <button
                    onClick={handleReply}
                    disabled={!replyText.trim() || sending || sessionStatus !== 'CONNECTED'}
                    className="px-4 py-2 bg-emerald-500 text-white rounded-lg text-sm hover:bg-emerald-600 disabled:opacity-50 flex items-center gap-1 self-end"
                  >
                    <Send size={14} /> {sending ? '...' : 'Kirim'}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
