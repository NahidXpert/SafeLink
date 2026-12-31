import { useEffect, useState } from 'react'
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

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === STORE_KEY) setStore(readStore())
    }
    window.addEventListener('storage', sync)
    const channelHandler = (event: MessageEvent<DemoStore>) => setStore(event.data)
    broadcast?.addEventListener('message', channelHandler)
    return () => {
      window.removeEventListener('storage', sync)
      broadcast?.removeEventListener('message', channelHandler)
    }
  }, [])

  const update = (updater: (draft: DemoStore) => void) => {
    setStore(current => {
      const draft = structuredClone(current)
      updater(draft)
      localStorage.setItem(STORE_KEY, JSON.stringify(draft))
      broadcast?.postMessage(draft)
      return draft
    })
  }

  return { store, update }
}

export function makeIncident(position: { lat: number; lng: number }): Incident {
  const createdAt = now()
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
    awaitingAcknowledgementUntil: new Date(Date.now() + (readStore().acceleratedEscalation ? 12 : 60) * 1000).toISOString(),
    events: [
      { id: crypto.randomUUID(), type: 'sos', message: 'SOS activated', timestamp: createdAt },
      { id: crypto.randomUUID(), type: 'search', message: 'Searching for an available responder', timestamp: createdAt },
    ],
  }
}
