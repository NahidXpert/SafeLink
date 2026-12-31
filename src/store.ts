import { useEffect, useRef, useState } from 'react'
import type { Incident, Responder, Role, TrustedContact, UserProfile } from './types'

const STORE_KEY = 'safelink-demo-store-v1'

export const demoUsers: Record<Role, UserProfile> = {
  citizen: { uid: 'citizen-1', name: 'Nusrat Jahan', email: 'citizen@safelink.demo', role: 'citizen' },
  responder: { uid: 'responder-1', name: 'Rahim Hasan', email: 'responder@safelink.demo', role: 'responder' },
  admin: { uid: 'admin-1', name: 'Aisha Rahman', email: 'admin@safelink.demo', role: 'admin' },
}

export interface DemoStore {
  currentRole: Role
  contacts: TrustedContact[]
  responders: Responder[]
  incidents: Incident[]
  escalationsPaused: boolean
  acceleratedEscalation: boolean
}

const now = () => new Date().toISOString()

const seed: DemoStore = {
  currentRole: 'citizen',
  escalationsPaused: false,
  acceleratedEscalation: true,
  contacts: [
    { id: 'contact-1', name: 'Farhan Ahmed', phone: '+880 1711-123456', relationship: 'Brother' },
    { id: 'contact-2', name: 'Mehjabin Khan', phone: '+880 1811-654321', relationship: 'Roommate' },
  ],
  responders: [
    { id: 'responder-1', name: 'Rahim Hasan', qualification: 'Community First Aid', availability: 'available', position: { lat: 23.7269, lng: 90.3928 }, organizationId: 'org-1', organizationName: 'Campus Safety, DU', status: 'Available' },
    { id: 'responder-2', name: 'Tahmina Akter', qualification: 'Trained Safety Volunteer', availability: 'available', position: { lat: 23.7327, lng: 90.3934 }, organizationId: 'org-1', organizationName: 'Campus Safety, DU', status: 'Available' },
    { id: 'responder-3', name: 'Arif Chowdhury', qualification: 'Community Emergency Support', availability: 'unavailable', position: { lat: 23.7208, lng: 90.3971 }, organizationId: 'org-2', organizationName: 'Safe Campus NGO', status: 'Unavailable' },
  ],
  incidents: [],
}

function readStore(): DemoStore {
  try {
    const saved = localStorage.getItem(STORE_KEY)
    return saved ? JSON.parse(saved) : seed
  } catch {
    return seed
  }
}

let broadcast: BroadcastChannel | null = null
if ('BroadcastChannel' in window) broadcast = new BroadcastChannel('safelink-store')

export function useDemoStore() {
  const [store, setStore] = useState<DemoStore>(readStore)
  const storeRef = useRef(store)

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === STORE_KEY) {
        const nextStore = readStore()
        storeRef.current = nextStore
        setStore(nextStore)
      }
    }
    const syncSameTab = (event: Event) => {
      const nextStore = (event as CustomEvent<DemoStore>).detail
      if (nextStore) {
        storeRef.current = nextStore
        setStore(nextStore)
      }
    }
    window.addEventListener('storage', sync)
    window.addEventListener('safelink-store-update', syncSameTab)
    const channelHandler = (event: MessageEvent<DemoStore>) => {
      storeRef.current = event.data
      setStore(event.data)
    }
    broadcast?.addEventListener('message', channelHandler)
    return () => {
      window.removeEventListener('storage', sync)
      window.removeEventListener('safelink-store-update', syncSameTab)
      broadcast?.removeEventListener('message', channelHandler)
    }
  }, [])

  const update = (updater: (draft: DemoStore) => void) => {
    const draft = structuredClone(storeRef.current)
    updater(draft)
    storeRef.current = draft
    setStore(draft)
    localStorage.setItem(STORE_KEY, JSON.stringify(draft))
    window.dispatchEvent(new CustomEvent('safelink-store-update', { detail: draft }))
    broadcast?.postMessage(draft)
  }

  return { store, update }
}

export function setEscalationsPaused(draft: DemoStore, paused: boolean) {
  if (draft.escalationsPaused === paused) return

  const now = Date.now()
  for (const incident of draft.incidents) {
    if (incident.status !== 'searching') continue

    if (paused) {
      incident.pausedAcknowledgementRemainingMs = incident.awaitingAcknowledgementUntil
        ? Math.max(0, new Date(incident.awaitingAcknowledgementUntil).getTime() - now)
        : (incident.acknowledgementWindowSeconds ?? 60) * 1000
      incident.awaitingAcknowledgementUntil = undefined
    } else if (incident.pausedAcknowledgementRemainingMs !== undefined) {
      incident.awaitingAcknowledgementUntil = new Date(
        now + incident.pausedAcknowledgementRemainingMs,
      ).toISOString()
      delete incident.pausedAcknowledgementRemainingMs
    }
  }

  draft.escalationsPaused = paused
}

export function makeIncident(position: { lat: number; lng: number }): Incident {
  const createdAt = now()
  const store = readStore()
  const acknowledgementWindowSeconds = store.acceleratedEscalation ? 12 : 60
  return {
    id: `SOS-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
    citizenId: demoUsers.citizen.uid,
    citizenName: demoUsers.citizen.name,
    status: 'searching',
    position,
    createdAt,
    updatedAt: createdAt,
    organizationId: 'org-1',
    organizationName: 'Campus Safety, DU',
    escalationIndex: 0,
    acknowledgementWindowSeconds,
    awaitingAcknowledgementUntil: store.escalationsPaused
      ? undefined
      : new Date(Date.now() + acknowledgementWindowSeconds * 1000).toISOString(),
    pausedAcknowledgementRemainingMs: store.escalationsPaused
      ? acknowledgementWindowSeconds * 1000
      : undefined,
    events: [
      { id: crypto.randomUUID(), type: 'sos', message: 'SOS activated', timestamp: createdAt },
      { id: crypto.randomUUID(), type: 'search', message: 'Searching for an available responder', timestamp: createdAt },
    ],
  }
}
