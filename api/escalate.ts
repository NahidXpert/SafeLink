import type { VercelRequest, VercelResponse } from '@vercel/node'
import { getApps, initializeApp, applicationDefault, cert } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore, Timestamp } from 'firebase-admin/firestore'

function db() {
  if (!getApps().length) {
    const projectId = process.env.FIREBASE_PROJECT_ID
    const clientEmail = process.env.FIREBASE_CLIENT_EMAIL
    const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n')
    initializeApp(projectId && clientEmail && privateKey
      ? { credential: cert({ projectId, clientEmail, privateKey }) }
      : { credential: applicationDefault(), projectId })
  }
  return getFirestore()
}

async function admin(req: VercelRequest) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) throw new Error('Authentication required')
  const decoded = await getAuth().verifyIdToken(header.slice(7))
  if (decoded.role !== 'admin') throw new Error('Organization admin authorization required')
  return decoded
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  try {
    await admin(req)
    const firestore = db()
    const now = Timestamp.now()
    const incidents = await firestore.collection('emergencyIncidents').where('status', '==', 'searching').get()
    let escalated = 0

    for (const incidentDoc of incidents.docs) {
      await firestore.runTransaction(async transaction => {
        const snap = await transaction.get(incidentDoc.ref)
        if (!snap.exists) return
        const incident = snap.data()!
        if (incident.status !== 'searching') return
        const deadline = incident.awaitingAcknowledgementUntil?.toMillis?.()
        if (!deadline || deadline > now.toMillis()) return

        const responders = await firestore.collection('responders')
          .where('availability', '==', 'available')
          .where('organizationId', '==', incident.organizationId)
          .limit(20)
          .get()
        const nextIndex = (incident.escalationIndex ?? 0) + 1
        const responder = responders.docs[nextIndex]

        if (responder) {
          const deadlineNext = Timestamp.fromMillis(now.toMillis() + 60000)
          transaction.update(incidentDoc.ref, {
            escalationIndex: nextIndex,
            awaitingAcknowledgementUntil: deadlineNext,
            updatedAt: now,
          })
          transaction.create(firestore.collection('emergencyIncidents').doc(incidentDoc.id).collection('events').doc(), {
            type: 'escalation',
            message: `Escalated to ${responder.data().name}`,
            actorId: 'system',
            timestamp: now,
          })
        } else {
          transaction.update(incidentDoc.ref, {
            status: 'unanswered',
            awaitingAcknowledgementUntil: null,
            updatedAt: now,
          })
        }
        escalated++
      })
    }
    return res.status(200).json({ checkedAt: now.toDate().toISOString(), escalated })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Request failed'
    return res.status(message.includes('authorization') ? 403 : 401).json({ error: message })
  }
}
