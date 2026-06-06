# Flow Builder — Design Spec

**Date:** 2026-06-06
**Status:** Approved

## Overview

Fitur visual chatbot flow builder untuk WhatsApp yang terintegrasi dengan aplikasi WA Gateway yang sudah ada. User dapat mendesain alur bot dengan drag-and-drop node pada canvas, menghubungkan node dengan garis, dan mengonfigurasi setiap node sesuai kebutuhan. Flow dieksekusi secara otomatis oleh backend saat pesan WA masuk.

---

## Keputusan Desain

| Aspek | Keputusan |
|-------|-----------|
| Layout UI | Sidebar (daftar flow) + Canvas (React Flow) + Panel Properties |
| Scope flow | Per-session — setiap session WA punya koleksi flow sendiri, bisa copy dari session lain |
| Trigger types | Exact, Contains, Regex, Catch-All |
| State timeout | 30 menit (configurable per session via FlowConfig) |
| Pendekatan | React Flow (`@xyflow/react`) + JSON storage di PostgreSQL |

---

## Node Types

Semua 9 tipe node didukung:

| Node | Ikon | Fungsi |
|------|------|--------|
| Trigger | ⚡ | Entry point flow. Dikonfigurasi dengan tipe match dan kata kunci/pola. Wajib ada satu per flow. |
| Kirim Pesan | 💬 | Kirim pesan ke user — teks, gambar, dokumen, atau button/list. Mendukung interpolasi variabel `{{nama}}`. |
| Kondisi | ❓ | Percabangan berdasarkan evaluasi (isi balasan user, nilai variabel). Bisa multi-branch. |
| Delay | ⏱ | Tunggu N detik sebelum lanjut ke node berikutnya. Delay ≤ 10 detik via setTimeout, > 10 detik via Bull job. |
| Tunggu Balasan | ⏳ | Pause flow, simpan state ke DB, resume saat pesan berikutnya dari kontak yang sama datang. |
| API Call | 🔗 | HTTP GET/POST ke URL eksternal (axios). Simpan response ke variabel. |
| Set Variabel | 📦 | Simpan nilai ke variabel sesi yang bisa dipakai node lain via `{{varName}}`. |
| Pindah ke Flow Lain | ↗️ | Lompat ke flow lain. Hapus state saat ini, mulai dari awal flow target. |
| End | 🔚 | Akhiri flow, hapus ConversationState dari DB. |

---

## Architecture

```
Frontend (React)                    Backend (Express + Worker)
─────────────────                   ──────────────────────────
FlowBuilder Page                    flows.routes.ts
  ├─ Sidebar (daftar flow)            ├─ CRUD per session
  ├─ Canvas (@xyflow/react)           ├─ Copy flow antar session
  │    └─ Node Components             └─ Toggle active/inactive
  ├─ Properties Panel
  └─ API Client                     flow-engine.ts (baru)
       └─ GET/POST /api/flows          ├─ handle(message, session)
                                       ├─ Trigger matching
                                       ├─ Node executor per tipe
                                       └─ ConversationState manager

                                    baileys-manager.ts (modifikasi)
                                      └─ messages.upsert
                                           ├─ saveInboxMessage()  ← sudah ada
                                           ├─ emitSSE()           ← sudah ada
                                           └─ FlowEngine.handle() ← BARU (async, fire-and-forget)
```

---

## Database Schema

### Model: Flow

```prisma
model Flow {
  id         String   @id @default(cuid())
  sessionId  String
  name       String
  definition Json     // { nodes: FlowNode[], edges: FlowEdge[] }
  isActive   Boolean  @default(true)
  priority   Int      @default(0)  // urutan matching, higher = checked first
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt

  session            Session             @relation(fields: [sessionId], references: [id], onDelete: Cascade)
  conversationStates ConversationState[]
}
```

**Struktur `definition` JSON:**
```json
{
  "nodes": [
    {
      "id": "n1",
      "type": "trigger",
      "data": { "matchType": "exact", "keyword": "halo" },
      "position": { "x": 100, "y": 100 }
    },
    {
      "id": "n2",
      "type": "sendMessage",
      "data": { "messageType": "text", "text": "Selamat datang, {{nama}}!" },
      "position": { "x": 300, "y": 100 }
    }
  ],
  "edges": [
    { "id": "e1", "source": "n1", "target": "n2" }
  ]
}
```

### Model: ConversationState

```prisma
model ConversationState {
  id            String   @id @default(cuid())
  jid           String   // nomor WA kontak: 6281234@s.whatsapp.net
  sessionId     String
  flowId        String
  currentNodeId String
  variables     Json     @default("{}")
  expiresAt     DateTime
  updatedAt     DateTime @updatedAt

  session Session @relation(fields: [sessionId], references: [id], onDelete: Cascade)
  flow    Flow    @relation(fields: [flowId], references: [id], onDelete: Cascade)

  @@unique([jid, sessionId])
  @@index([sessionId, expiresAt])
}
```

### Model: FlowConfig

```prisma
model FlowConfig {
  id                   String  @id @default(cuid())
  sessionId            String  @unique
  stateTimeoutMinutes  Int     @default(30)
  fallbackMessage      String? // pesan jika tidak ada flow yang cocok

  session Session @relation(fields: [sessionId], references: [id], onDelete: Cascade)
}
```

---

## Flow Execution Engine

### Algoritma `handle(message, session)`

```
1. Abaikan pesan dari bot sendiri (message.fromMe === true)
2. Ambil kontak jid dari message
3. Cek ConversationState aktif:
   - Ada state valid (expiresAt > now()) → lanjut dari currentNodeId
   - Tidak ada / expired → lakukan trigger matching
4. Trigger matching (jika tidak ada state aktif):
   - Ambil semua Flow aktif milik session, urutkan by priority DESC
   - Untuk setiap flow, evaluasi trigger node:
     * exact   → text.toLowerCase() === keyword
     * contains → text.toLowerCase().includes(keyword)
     * regex   → new RegExp(pattern, 'i').test(text)
     * catchAll → selalu true (hanya match jika tidak ada flow lain yang cocok)
   - Flow pertama yang cocok dipilih, mulai eksekusi dari node setelah trigger
5. Eksekusi node secara berurutan mengikuti edges
6. Setelah setiap node:
   - WaitReply → upsert ConversationState, return
   - End       → hapus ConversationState, return
   - Lainnya   → lanjut ke node berikutnya
```

### Perilaku per Node saat Eksekusi

| Node | Perilaku Engine |
|------|-----------------|
| Trigger | Skip — hanya entry point, langsung ke node berikutnya |
| SendMessage | Kirim via Baileys, interpolasi `{{var}}`, lanjut |
| Condition | Evaluasi expression, pilih edge yang label-nya cocok, lanjut |
| Delay | `setTimeout(N * 1000)`, lanjut. Jika > 10 detik → Bull job |
| WaitReply | Upsert state ke DB, update `expiresAt`, return (tunggu pesan berikutnya) |
| API Call | `axios(config)`, simpan response ke variabel, lanjut |
| SetVariable | Update `state.variables`, lanjut |
| JumpFlow | Hapus state saat ini, load flow target, eksekusi dari awal |
| End | Hapus ConversationState, return |

### Error Handling

- Error di `FlowEngine.handle()` di-catch dan di-log, tidak melempar ke caller
- Pesan WA tetap masuk ke Inbox meski flow gagal
- Node API Call: jika HTTP error → engine skip node tersebut dan lanjut ke edge default, atau berhenti jika tidak ada edge

---

## UI Flow Builder

### Layout: Sidebar + Canvas + Properties

```
┌──────────────┬────────────────────────────────────┬──────────────┐
│   SIDEBAR    │              CANVAS                 │  PROPERTIES  │
│  (210px)     │         (@xyflow/react)             │   (210px)    │
│              │                                     │              │
│ Session ▾    │  [toolbar: undo | redo | fit | save]│ Node: Send   │
│              │                                     │ Type: text ▾ │
│ + Buat Baru  │  ·  ·  ·  ·  ·  ·  ·  ·  ·  ·  · │ Content:     │
│              │                                     │ [textarea]   │
│ ● Menu Utama │  [⚡Trigger]──▶[💬Send]──▶[❓Cond] │              │
│ ○ Cek Order  │                      └──▶[💬Send2] │ Delay: 0s    │
│ ○ Komplain   │                                     │              │
│              │  ·  ·  ·  ·  ·  ·  ·  ·  ·  ·  · │ ── Koneksi ──│
│ 📋 Copy dari │                          [minimap]  │ ← Dari: n1  │
│    session   │                                     │ → Ke: n3    │
│    lain      │                                     │              │
│              │                                     │ [Hapus Node] │
└──────────────┴────────────────────────────────────┴──────────────┘
```

### Interaksi Canvas

- **Klik kanan canvas kosong** → menu konteks: tambah node (pilih tipe)
- **Klik node** → tampil properties di panel kanan
- **Drag port (●) ke port lain** → buat edge/koneksi
- **Klik edge** → highlight, Delete/Backspace untuk hapus
- **Scroll** → zoom in/out
- **Drag canvas** → pan
- **Ctrl+Z / Ctrl+Y** → undo/redo (React Flow built-in history)
- **Tombol Simpan** → POST ke `/api/flows/:id` dengan definition JSON terkini

### Tambahan UI

- **Toggle ON/OFF per flow** di sidebar — flow OFF tidak dieksekusi engine
- **Priority slider/number** di properties flow — menentukan urutan trigger matching
- **Copy flow dari session lain** — modal pilih session → pilih flow → clone ke session aktif
- **FlowConfig panel** — setting timeout (menit) dan fallback message, akses via ⚙️ di sidebar

---

## API Routes (Baru)

```
GET    /api/flows?sessionId=:id          Daftar flow milik session
POST   /api/flows                        Buat flow baru
GET    /api/flows/:id                    Detail flow (termasuk definition)
PUT    /api/flows/:id                    Update flow (nama, definition, isActive, priority)
DELETE /api/flows/:id                    Hapus flow
POST   /api/flows/:id/copy               Copy flow ke session lain

GET    /api/flows/config/:sessionId      Ambil FlowConfig
PUT    /api/flows/config/:sessionId      Update FlowConfig (timeout, fallbackMessage)
```

---

## Dependencies Baru

| Package | Kegunaan |
|---------|----------|
| `@xyflow/react` | Canvas drag-and-drop flow builder |
| `axios` | HTTP request di node API Call (sudah ada di backend `^1.7.2`) |

---

## Scope v1

**Termasuk:**
- Semua 9 tipe node
- Semua 4 tipe trigger
- CRUD flow per session
- Copy flow antar session
- Execution engine terintegrasi dengan baileys-manager
- ConversationState dengan configurable timeout
- FlowConfig (timeout + fallback message)

**Tidak termasuk (future):**
- Analytics per node (berapa kali dieksekusi, drop-off rate)
- Flow versioning / history
- Template flow yang bisa di-share ke semua user
- Kondisi berbasis waktu (jam operasional)
- Integrasi AI/LLM sebagai salah satu tipe node
