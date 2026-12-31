export type Role = 'citizen' | 'responder' | 'admin'
export type IncidentStatus =
  | 'searching'
  | 'assigned'
  | 'on_way'
  | 'arrived'
  | 'resolved'
  | 'cancelled'
  | 'unanswered'

export interface Position {
  lat: number
  lng: number
  accuracy?: number
}

export interface UserProfile {
  uid: string
  name: string
  email: string
  role: Role
}

export interface TrustedContact {
  id: string
  name: string
  phone: string
  relationship: string
}

export interface Responder {
  id: string
  name: string
  qualification: string
  availability: 'available' | 'assigned' | 'unavailable'
  position: Position
  organizationId: string
  organizationName: string
  status: string
}

export interface IncidentEvent {
  id: string
  type: string
  message: string
  timestamp: string
  actor?: string
}

export interface Incident {
  id: string
  citizenId: string
  citizenName: string
  status: IncidentStatus
  position: Position
  createdAt: string
  updatedAt: string
  responderId?: string
  responderName?: string
  organizationId: string
  organizationName: string
  escalationIndex: number
  acknowledgementWindowSeconds?: number
  pausedAcknowledgementRemainingMs?: number
  declinedResponderId?: string
  awaitingAcknowledgementUntil?: string
  events: IncidentEvent[]
  cancelledReason?: string
}
