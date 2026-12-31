# SafeLink

SafeLink is a responsive emergency-coordination MVP for citizens, community responders, and organization administrators. The repository currently combines a browser-based demonstration app with Firebase/Vercel integration scaffolding.

> **Demonstration only.** SafeLink is not an emergency service. It does not contact police, ambulance services, trusted contacts, or real responders. For an actual emergency, contact the appropriate professional emergency service immediately.

## What works in the current demo

- Role-select sign-in for the citizen, responder, and organization administrator demo views.
- Citizen profile registration using a name and email (stored in the current browser tab only).
- SOS activation by press-and-hold or the accessible “Activate without holding” button.
- Browser location permission request with a Dhaka campus demonstration location as fallback.
- Incident status and event history shared across tabs in the same browser.
- Live acknowledgement countdowns, pausable escalation windows, and relative activity timestamps.
- Responder availability, request acceptance/decline, response status updates, and incident resolution.
- Citizen trusted-contact management and emergency history.
- Administrator incident/responder views, summary counts, activity feed, notifications panel, and incident map.
- Leaflet maps with OpenStreetMap tiles, safe-zone markers, and map focus controls.
- Action feedback toasts that clearly identify simulated outcomes.
- Responsive layouts, keyboard focus styles, and reduced-motion-aware interaction animations.

The demo uses browser `localStorage` and `BroadcastChannel` for shared demonstration data. The selected role and citizen profile use per-tab `sessionStorage`. For the three-role walkthrough, open the app in three tabs in the same browser profile and select a different demo role in each tab. Separate browsers/devices do not share this demo data.

## Demo flow

1. Install dependencies and start the Vite server as described below.
2. Open `http://localhost:5173/login` and select **Citizen**, or use **Get started** to enter a demo name and email.
3. Activate an SOS by holding the SOS button, or use its accessible alternative.
4. In another tab, select the **Responder** demo role. Accept the request, then set the response to **On the way**, **Arrived**, and **Resolve**.
5. In a third tab, select **Organization admin** to view incidents, responders, activity, and the map.

The browser demo uses an accelerated 12-second escalation interval by default. The citizen profile can change it to 60 seconds or pause escalation; pausing preserves the remaining acknowledgement time. Demo escalation events are simulated in the browser; the current responder view only represents the seeded responder account, so this is not a full multi-responder notification/acceptance service.

## Requirements and local development

Install a current Node.js release supported by the installed Vite version, then run:

```bash
npm install
npm run dev
```

Useful scripts:

```bash
npm run build   # Type-check and create the production frontend bundle
npm run lint    # Run Oxlint
npm run preview # Preview the built frontend locally
```

There is currently no automated test script in `package.json`.

## Routes

| Route | Purpose |
| --- | --- |
| `/` | Public landing page |
| `/login` | Demo role selector; not credential authentication |
| `/register` | Create a per-tab citizen demo profile |
| `/citizen` | SOS dashboard and incident tracking |
| `/citizen/map` | Demonstration safe-zone map |
| `/citizen/contacts` | Manage trusted contacts in browser demo data |
| `/citizen/history` | Emergency history and event timeline |
| `/citizen/profile` | Demo profile and escalation settings |
| `/responder` | Responder availability, request, and response status |
| `/admin` | Organization overview, incidents, responders, map, and activity |

## Project layout

```text
api/
  incidents.ts          Firebase Admin SOS-creation endpoint
  escalate.ts           Firebase Admin escalation-check endpoint
public/                 Favicons, app icons, and web manifest
src/
  App.tsx               Routes and demo role workflows
  store.ts              Browser demo data, seeded accounts, and tab sync
  types.ts              Shared data types
  index.css             Responsive styles and interaction states
firestore.rules         Firestore rules starter
firestore.indexes.json  Firestore composite indexes
vercel.json             SPA routing for Vercel
.env.example            Firebase configuration variable names
```

## Firebase and Vercel scaffolding

The current frontend does **not** initialize Firebase Authentication or Firestore. Its interactive SOS, responder, and administrator screens use browser demo storage. The files below are integration scaffolding and are not connected to those screens yet:

- `api/incidents.ts` accepts an authenticated Firebase ID token, checks the role claim and duplicate active incident, then writes incident metadata, restricted location data, and initial event records.
- `api/escalate.ts` is an admin-authenticated server-side escalation check using Firestore timestamps and a transaction. It is not scheduled automatically, and it does not currently deliver a real notification.
- `firestore.rules` and `firestore.indexes.json` are starter Firebase configuration files. Review and test the rules against the intended authorization model before using real accounts or data.
- `vercel.json` supplies SPA rewrites; it does not configure Firebase or an escalation scheduler.

To prepare for Firebase integration:

1. Create a Firebase project and enable Authentication and Firestore.
2. Copy `.env.example` to `.env.local` for local development, and configure the corresponding variables in Vercel for deployment.
3. Set backend service-account variables (`FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY`) only in a trusted server environment. Never expose a service-account private key through a `VITE_*` variable or commit real secrets.
4. Assign `role` custom claims (`citizen`, `responder`, or `admin`) only from a trusted Admin SDK process.
5. Deploy and test Firestore rules and indexes, then implement and test the frontend Firebase Auth/Firestore integration before treating the API endpoints as the app's data path.

The `VITE_FIREBASE_*` variables in `.env.example` are reserved for future client configuration; the current client does not consume them. No Cron job is configured. Reliable unattended escalation would require a scheduler plus a secure authorization mechanism and end-to-end tests.

## Maps, notifications, and privacy limitations

- Maps use OpenStreetMap tiles and attribution; tile loading requires internet access.
- The fallback map position and listed safe zones are demonstration data, not verified real-world services.
- Contact notifications and emergency-call UI are simulated; no SMS or phone call is placed.
- Demo user names, incidents, availability, and location are stored in browser storage and are not appropriate for sensitive/real emergency information.
- The demo role selector and frontend route guards are not authentication or authorization controls.
- Do not present demo responders as officially verified, and do not encourage responders to confront suspected attackers.
- Do not claim offline SMS, background location, real-time Firebase sync, or unattended background escalation in this version.

## Deployment

The project is structured for a single Vercel deployment:

1. Import the repository into Vercel with the default Vite build settings (`npm run build`, output directory `dist`).
2. Add Firebase server environment variables only if configuring the API scaffolding.
3. Deploy Firestore rules and indexes separately through Firebase tooling or the Firebase console.
4. Before a public demonstration, verify that only non-sensitive sample data is used and that the limitations above are visible to users.

The demo frontend can be deployed without Firebase credentials. Deploying the backend endpoints does not by itself connect Firebase to the frontend or enable scheduled escalation.
