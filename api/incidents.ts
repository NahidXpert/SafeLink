import type { VercelRequest, VercelResponse } from '@vercel/node'
import { getApps, initializeApp, applicationDefault, cert } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore'

function db() {
  if (!getApps().length) {
    const projectId = process.env.FIREBASE_PROJECT_ID
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL
    const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n')
    initializeApp(
      projectId && clientEmail && privateKey
        ? { credential: cert({ projectId, clientEmail, privateKey }) }
        : { credential: applicationDefault(), projectId },
    )
  }
  return getFirestore()
}

async function authorized(req: VercelRequest) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) throw new Error('Authentication required')
  return getAuth().verifyIdToken(header.slice(7))
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  try {
    const auth = await authorized(req)
    const role = auth.role as string | undefined
    if (role !== 'citizen' && role !== 'admin') return res.status(403).json({ error: 'Citizen role required' })

    const { lat, lng, accuracy, citizenName } = req.body ?? {}
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return res.status(400).json({ error: 'Valid location is required' })
    }

    const firestore = db()
    const duplicate = await firestore.collection('emergencyIncidents')
      .where('citizenId', '==', auth.uid)
      .where('status', 'in', ['searching', 'assigned', 'on_way', 'arrived'])
      .limit(1)
      .get()
    if (!duplicate.empty) return res.status(409).json({ error: 'An active emergency already exists', incidentId: duplicate.docs[0].id })

    const now = Timestamp.now()
    const incidentRef = firestore.collection('emergencyIncidents').doc()
    await incidentRef.set({
      citizenId: auth.uid,
      citizenName: citizenName || 'Citizen',
      status: 'searching',
      organizationId: 'org-1',
      organizationName: 'Campus Safety, DU',
      escalationIndex: 0,
      createdAt: now,
      updatedAt: now,
      awaitingAcknowledgementUntil: Timestamp.fromMillis(now.toMillis() + 60000),
    })
    await firestore.collection('restrictedIncidentLocations').doc(incidentRef.id).set({
      lat,
      lng,
      accuracy: Number.isFinite(accuracy) ? accuracy : null,
      citizenId: auth.uid,
      visibleTo: [auth.uid],
      createdAt: now,
    })
    await incidentRef.collection('events').add({
      type: 'sos',
      message: 'SOS activated',
      actorId: auth.uid,
      timestamp: now,
    })
    await incidentRef.collection('events').add({
      type: 'search',
      message: 'Searching for an available responder',
      actorId: 'system',
      timestamp: now,
    })

    return res.status(201).json({ incidentId: incidentRef.id, status: 'searching', createdAt: now.toDate().toISOString() })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Request failed'
    return res.status(message === 'Authentication required' ? 401 : 500).json({ error: message })
  }
}
