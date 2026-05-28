import { EventEmitter } from 'events'

export const inboxEvents = new EventEmitter()
inboxEvents.setMaxListeners(100)
