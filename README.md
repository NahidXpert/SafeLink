# SafeLink

SafeLink is a responsive hackathon MVP for coordinating emergency SOS requests across citizens, authorized responders, and organization administrators.

## Demonstration mode

The app runs without credentials using local browser storage and BroadcastChannel synchronization, allowing a single-machine three-tab demonstration. Each tab keeps its selected demo role and registered citizen profile separately, while incidents and responder availability stay shared across tabs. Sign-in role buttons are demo selectors, not real credential authentication. SMS delivery and organization/responders are explicitly simulated.

1. Start with `npm install && npm run dev`.
2. Open `/login`.
3. Choose the citizen account.
4. Use “Activate without holding” or hold the red SOS button.
5. Switch to the responder account in a second tab.
6. Accept or decline the incoming request.
7. Open the organization admin account in a third tab.
8. As responder, advance status and resolve the incident.

The demo uses a 12-second escalation window by default. The citizen profile can switch to 60 seconds or pause escalation.

## Firebase and Vercel

Copy `.env.example` to `.env.local` for browser Firebase configuration. Backend endpoints use Firebase Admin credentials in Vercel environment variables. Never expose service-account private keys through `VITE_*` variables.

- `api/incidents.ts`: authenticated SOS creation with duplicate prevention and protected location storage.
- `api/escalate.ts`: protected server-time escalation check. It requires an admin custom claim.
- `firestore.rules`: role and ownership protection.
- `firestore.indexes.json`: required incident indexes.

Reliable unattended escalation requires a production scheduler or Vercel Cron calling `/api/escalate` with a protected credential.

## Firebase custom claims

Set `role` on Firebase users to `citizen`, `responder`, or `admin` using a trusted Admin SDK process. Clients must never assign their own role.

## Security notes

- Precise location is stored separately from incident metadata.
- Responder location access is granted only after assignment.
- Firestore rules prevent public incident and location access.
- The demo does not place calls or send real SMS messages.
- Community responders must not confront suspected threats.
- For a real emergency, use the appropriate professional emergency service immediately.
