# Inbox — Design Spec

Date: 2026-05-28

## Overview

New "Inbox" menu that displays all WhatsApp chats from a selected connected session, with real-time updates via SSE and the ability to reply to messages. Supports text, image, document, audio, and video message types inline.

## Approach

New `InboxMessage` Prisma model (separate from existing `Message` which is queue-job-only). Baileys `handleIncomingMessage` extended to persist incoming messages and emit SSE events. Five new API endpoints. React page with split-panel layout (chat list left, conversation right).

---

## 1. Database

### Prisma schema additions

```prisma
model InboxMessage {
  id          String       @id @default(cuid())
  sessionId   String
  jid         String
  waMessageId String
  direction   MsgDirection
  type        InboxMsgType
  text        String?
  mediaPath   String?
  mediaName   String?
  mimeType    String?
  senderName  String?
  timestamp   DateTime
  createdAt   DateTime     @default(now())

  session Session @relation(fields: [sessionId], references: [id], onDelete: Cascade)

  @@unique([sessionId, waMessageId])
  @@index([sessionId, jid, timestamp])
  @@index([sessionId, timestamp])
}

enum MsgDirection {
  IN
  OUT
}

enum InboxMsgType {
  TEXT
  IMAGE
  DOCUMENT
  AUDIO
  VIDEO
  OTHER
}
```

| Field | Description |
|---|---|
| `jid` | WhatsApp JID — `628xxx@s.whatsapp.net` for individuals, `xxx@g.us` for groups |
| `waMessageId` | WA's own message ID — used for deduplication (unique per session) |
| `direction` | `IN` = received from WA, `OUT` = sent as reply via Inbox |
| `type` | Detected from Baileys message content |
| `mediaPath` | Relative path under `./uploads/inbox/<sessionId>/` |
| `mediaName` | Original filename shown to user (documents) |
| `senderName` | `pushName` from WA — display name of sender |
| `timestamp` | WA message timestamp (not server createdAt) |

**Chat list** is derived by querying the latest `InboxMessage` per unique `jid` for a session — no separate `Conversation` table needed.

**Session relation** added to `Session` model:
```prisma
inboxMessages InboxMessage[]
```

---

## 2. Backend

### New files

#### `backend/src/utils/inbox-events.ts`

In-process EventEmitter for SSE bridge:

```ts
import { EventEmitter } from 'events'
export const inboxEvents = new EventEmitter()
inboxEvents.setMaxListeners(100)
// Usage:
// emit:  inboxEvents.emit(sessionId, message)
// listen: inboxEvents.on(sessionId, handler)
// unlisten: inboxEvents.off(sessionId, handler)
```

#### `backend/src/api/routes/inbox.routes.ts`

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/v1/inbox/chats` | Chat list — latest message per JID for a session. Query: `?sessionId=` |
| `GET` | `/api/v1/inbox/chats/:jid/messages` | Paginated message history for one JID. Query: `?sessionId=&page=&limit=50` |
| `POST` | `/api/v1/inbox/chats/:jid/reply` | Send reply, persist as OUT, emit SSE. Body: `{ sessionId, text }` |
| `GET` | `/api/v1/inbox/events` | SSE stream. Query: `?sessionId=&token=`. Pushes new InboxMessage JSON on each incoming message. Auth via query param (EventSource cannot set headers). |
| `GET` | `/api/v1/inbox/media/:sessionId/:filename` | Serve media files from `./uploads/inbox/`. Streams file with correct Content-Type. |

**Chat list response shape:**
```json
{
  "chats": [
    {
      "jid": "628111@s.whatsapp.net",
      "senderName": "Budi",
      "lastMessage": { "text": "Halo", "type": "TEXT", "direction": "IN", "timestamp": "..." },
      "unreadCount": 2
    }
  ]
}
```
`unreadCount` = count of `IN` messages after the last `OUT` message for that JID.

**SSE event format:**
```
data: {"id":"...","sessionId":"...","jid":"...","direction":"IN","type":"TEXT","text":"Halo","timestamp":"...","senderName":"Budi"}
```

**Reply flow:**
1. Validate `sessionId` ownership
2. Call `baileysManager.sendText(sessionId, jid, text)`
3. Save `InboxMessage` with `direction: OUT`
4. `inboxEvents.emit(sessionId, savedMessage)` so the SSE stream reflects the sent reply

### Modified files

#### `backend/src/worker/wa/baileys-manager.ts`

Extend `handleIncomingMessage`:

1. Detect message type from `msg.message` content:
   - `conversation` / `extendedTextMessage` → TEXT
   - `imageMessage` → IMAGE
   - `documentMessage` → DOCUMENT
   - `audioMessage` → AUDIO
   - `videoMessage` → VIDEO
   - anything else → OTHER

2. If type has media (IMAGE, DOCUMENT, AUDIO, VIDEO):
   - `const buffer = await downloadMediaMessage(msg, 'buffer', {})`
   - Determine extension from `mimeType`
   - Save to `./uploads/inbox/<sessionId>/<waMessageId>.<ext>`
   - Store relative path as `mediaPath`

3. Save to `InboxMessage`:
   ```ts
   await prisma.inboxMessage.create({
     data: {
       sessionId, jid: from, waMessageId: msg.key.id!,
       direction: 'IN', type, text, mediaPath, mediaName, mimeType,
       senderName: msg.pushName ?? null,
       timestamp: new Date(Number(msg.messageTimestamp) * 1000),
     }
   })
   ```
   Wrap in try/catch with `upsert` pattern on `@@unique([sessionId, waMessageId])` to handle duplicate delivery.

4. `inboxEvents.emit(sessionId, savedMessage)`

#### `backend/src/api/server.ts`

```ts
import inboxRoutes from './routes/inbox.routes'
app.use('/api/v1/inbox', inboxRoutes)
```

Also ensure `./uploads/inbox` directory exists on startup.

---

## 3. Frontend

### New files

#### `frontend/src/api/inbox.ts`

```ts
export const inboxApi = {
  chats: (sessionId: string) =>
    client.get('/inbox/chats', { params: { sessionId } }).then(r => r.data),
  messages: (sessionId: string, jid: string, page = 1) =>
    client.get(`/inbox/chats/${encodeURIComponent(jid)}/messages`, { params: { sessionId, page } }).then(r => r.data),
  reply: (sessionId: string, jid: string, text: string) =>
    client.post(`/inbox/chats/${encodeURIComponent(jid)}/reply`, { sessionId, text }).then(r => r.data),
}
```

SSE is handled directly via `new EventSource(...)` in the component (not via axios).

#### `frontend/src/pages/Inbox.tsx`

**Layout:** fixed-height split panel (full viewport height minus sidebar/header).

```
┌─────────────────────────────────────────────────────────┐
│  [Dropdown: Pilih Session ▼]                            │
├──────────────────┬──────────────────────────────────────┤
│  Chat List       │  Conversation Panel                  │
│  scroll          │  scroll (bubbles)                    │
│                  │                                      │
│  [avatar] Budi   │    [bubble IN]  Halo          10:23  │
│  Halo...  10:23  │    [bubble OUT] Tentu!         10:25  │
│                  │    [bubble IN]  📷 Foto         10:26  │
│  [avatar] Grup   │    [img inline]                      │
│  Order...  09:45 │                                      │
│                  ├──────────────────────────────────────┤
│                  │  [textarea]              [Kirim]     │
└──────────────────┴──────────────────────────────────────┘
```

**ChatList item** shows:
- Avatar circle (initial of senderName or phone number)
- Display name (senderName if available, else formatted JID)
- Last message preview (truncated 40 chars; "📷 Foto", "📄 Dokumen", "🎵 Audio" for media)
- Timestamp (relative: "10:23", "Kemarin", "28/05")
- Unread count badge (if > 0)
- Active state highlight when selected

**Bubble rendering by type:**
- `TEXT`: plain text, whitespace preserved
- `IMAGE`: `<img src="/api/v1/inbox/media/...">` with max-width, click opens full-size in new tab
- `DOCUMENT`: 📄 icon + `mediaName` + download link
- `AUDIO`: `<audio controls src="/api/v1/inbox/media/...">` inline player
- `VIDEO`: `<video controls src="/api/v1/inbox/media/...">` inline player, max-width
- `OTHER`: "Pesan tidak didukung" label

**Real-time:**
```ts
useEffect(() => {
  if (!sessionId) return
  const token = localStorage.getItem('accessToken') ?? ''
  const es = new EventSource(`/api/v1/inbox/events?sessionId=${sessionId}&token=${token}`)
  es.onmessage = (e) => {
    const msg = JSON.parse(e.data)
    // if msg.jid === activeJid → append to messages
    // always update chat list last message
  }
  return () => es.close()
}, [sessionId])
```

**ReplyBox**: textarea (Enter to send, Shift+Enter for newline) + Kirim button. Disabled if selected session status !== CONNECTED.

**Auto-scroll**: conversation panel scrolls to bottom on new message (if already near bottom).

### Modified files

#### `frontend/src/components/layout/Sidebar.tsx`

Add `Inbox` icon (use `MessageSquare` from lucide-react) to MAIN group after Dashboard:
```ts
{ label: 'Inbox', path: '/inbox', icon: MessageSquare },
```

#### `frontend/src/App.tsx`

```tsx
import Inbox from './pages/Inbox'
<Route path="inbox" element={<Inbox />} />
```

---

## 4. Data Flow

### Incoming message
```
WA → Baileys messages.upsert → handleIncomingMessage
  → detect type → download media (if any) → save InboxMessage (IN)
  → inboxEvents.emit(sessionId, msg)
  → SSE /inbox/events → EventSource onmessage → append bubble + update chat list
```

### Reply
```
User types → POST /inbox/chats/:jid/reply
  → baileysManager.sendText → WA
  → save InboxMessage (OUT) → inboxEvents.emit
  → SSE → append bubble in sender's own view
```

### Page load
```
User selects session → GET /inbox/chats?sessionId → render chat list
User clicks chat → GET /inbox/chats/:jid/messages → render bubbles → scroll to bottom
EventSource already open → subsequent messages append live
```

---

## 5. Error Handling

| Scenario | Handling |
|---|---|
| Media download fails (Baileys) | Save message with `type: OTHER`, skip mediaPath, log error |
| Reply to disconnected session | 400 from `/reply`, shown inline below ReplyBox |
| SSE connection drops | `EventSource` auto-reconnects (browser built-in) |
| Duplicate WA message delivery | `upsert` on `@@unique([sessionId, waMessageId])` — no duplicate stored |
| JID not URL-safe in path | `encodeURIComponent` on frontend, `decodeURIComponent` on backend |

---

## 6. Out of Scope

- Sending image/document/audio as reply (text-only reply for now)
- Read receipts (marking messages as read)
- Search across messages
- Message deletion
- Push notifications (browser)
- Pagination load-more in chat list (all chats loaded at once, per session)
