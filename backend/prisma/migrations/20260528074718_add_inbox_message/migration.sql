-- CreateEnum
CREATE TYPE "MsgDirection" AS ENUM ('IN', 'OUT');

-- CreateEnum
CREATE TYPE "InboxMsgType" AS ENUM ('TEXT', 'IMAGE', 'DOCUMENT', 'AUDIO', 'VIDEO', 'OTHER');

-- CreateTable
CREATE TABLE "InboxMessage" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "jid" TEXT NOT NULL,
    "waMessageId" TEXT NOT NULL,
    "direction" "MsgDirection" NOT NULL,
    "type" "InboxMsgType" NOT NULL,
    "text" TEXT,
    "mediaPath" TEXT,
    "mediaName" TEXT,
    "mimeType" TEXT,
    "senderName" TEXT,
    "timestamp" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InboxMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "InboxMessage_sessionId_jid_timestamp_idx" ON "InboxMessage"("sessionId", "jid", "timestamp");

-- CreateIndex
CREATE INDEX "InboxMessage_sessionId_timestamp_idx" ON "InboxMessage"("sessionId", "timestamp");

-- CreateIndex
CREATE UNIQUE INDEX "InboxMessage_sessionId_waMessageId_key" ON "InboxMessage"("sessionId", "waMessageId");

-- AddForeignKey
ALTER TABLE "InboxMessage" ADD CONSTRAINT "InboxMessage_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;
