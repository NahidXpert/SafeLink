# SafeLink

## Project Overview

**SEU CS Spark 2026 Preliminary Round, Domain C**

**SDG 17 / Target 17.17** — Partnerships for the Goals

SafeLink demonstrates how university students in Bangladesh could request help after evening classes. Campus safety teams, community volunteers and partner organizations can use the prototype to rehearse a shared response. The project explores how public, private and civil society partners could coordinate around one incident.

The **Citizen** opens an SOS. A **Responder** accepts it and reports progress. The **Organization admin** monitors requests and responder availability. The citizen sees each update, and the responder or administrator can close the incident.

**Demo only.** SafeLink does not provide emergency assistance. In a real emergency, contact local emergency services directly.

## Demo Access & Roles

Choose [View demo roles](https://safelink-xi.vercel.app/login) on the homepage. Each address is a label only. Select the role by clicking its button. No password, sign-up, payment or personal data is required.

- **Citizen** — `citizen@safelink.demo`. Send or cancel an SOS, follow progress and review the event history. Explore sample safe zones, dummy contacts and escalation settings.
- **Responder** — `responder@safelink.demo`. Set availability, accept or decline a request, view the assigned incident map and report arrival or resolution.
- **Organization admin** — `admin@safelink.demo`. Review the incident map, request counts, activity and notifications. Manage responder availability and resolve open requests.

The optional profile form is separate from role selection. Skip it for the walkthrough.

## System Setup & Build

**Repository:** [https://github.com/NahidXpert/SafeLink](https://github.com/NahidXpert/SafeLink)

**Final commit SHA:** [Read the full deployed SHA](https://safelink-xi.vercel.app/revision.txt). The [Docs page](https://safelink-xi.vercel.app/docs) displays the 40-character revision from the build. Run `git rev-parse HEAD` to compare your checkout.

### Dependencies

Use Node.js 20.19.x or later in the 20.x line, or Node.js 22.12 or newer, with npm. The following direct versions come from [package-lock.json](https://github.com/NahidXpert/SafeLink/blob/main/package-lock.json), which also lists every transitive package, version and integrity hash.

- **Interface:** react 19.3.1, react-dom 19.3.1, react-router-dom 7.18.8, lucide-react 1.97.0, markdown-to-jsx 9.12.2.
- **Mapping:** leaflet 1.9.4, react-leaflet 5.0.0.
- **Backend preparation:** firebase 13.5.1, firebase-admin 14.7.0.
- **Build and lint:** vite 8.4.6, @vitejs/plugin-react 6.4.0, typescript 7.1.2, oxlint 1.100.0.
- **Server and type definitions:** @vercel/node 44.0.0, @types/node 26.6.12, @types/react 19.3.4, @types/react-dom 19.3.0, @types/leaflet 1.9.23.

### Run and build

```bash
git clone https://github.com/NahidXpert/SafeLink.git
cd SafeLink
npm ci
npm run dev
```

Open the URL Vite prints, normally http://localhost:5173. Use the same address in every tab. No Firebase credentials are needed. Stop the development server with Ctrl+C, then run:

```bash
npm run lint
npm run build
npm run preview
```

The build checks TypeScript and generates `dist/`. Vercel serves that directory and uses `vercel.json` to support direct page loads, including `/docs`. There is no automated test script in package.json.

### Page and file guide

- `/`, `/docs`, `/login` and `/register` open the homepage, project guide, demo role picker and optional profile form.
- `/citizen` opens the SOS dashboard. Its subpages are `/citizen/map`, `/citizen/contacts`, `/citizen/history` and `/citizen/profile`.
- `/responder` and `/admin` open the other two dashboards after role selection.
- `src/App.tsx` defines the routes and workflows. `src/store.ts` manages sample records and tab updates. `src/types.ts` defines the shared data structures. Edit `README.md` to update `src/Docs.tsx` content.

### Test with synthetic data

1. Use a fresh browser profile. Open `/login` in three tabs in that profile. Select Citizen, Responder and Organization admin before sending an SOS.
2. Keep the sample campus position. Skip **Use test GPS**. If testing optional forms, use **Test Student**, `student@example.invalid` and a dummy phone label such as `DEMO-C`.
3. Confirm the responder is available. On the citizen dashboard, hold SOS for about a second or choose **Activate without holding**.
4. Select **Accept request** in the responder tab before the default 12-second window expires. Select **On the way** and **Arrived**. Compare the citizen timeline with the admin activity feed.
5. Choose **Resolve**. Check that the request appears in History and the admin resolved count increases. Close all demo tabs and clear this test profile’s site data when finished.

## Third-Party & AI Disclosures

### Project work

The project team’s application includes the three role views, SOS workflow, acknowledgment countdown, escalation controls, tab synchronization, incident timeline, sample roster, map controls and administrator dashboard. The repository also includes preliminary backend handlers and Firestore configuration.

### Libraries, services, data and assets

- React, React DOM and React Router render and navigate the interface. Lucide supplies icons. Markdown-to-JSX renders this README at `/docs`. The build and type tools are listed above.
- Leaflet and React Leaflet provide maps, controls, marker graphics and styles. Map tiles come from `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the Open Database License. Tiles require internet access.
- The demo uses synthetic records in `src/store.ts` and example Dhaka campus coordinates in `src/App.tsx`. The safe zones and responder positions are illustrative. No live campus roster or emergency incident dataset is connected.
- Google Fonts serves Inter and Manrope. The favicon and app icon set use Leckerli One as recorded in `public/about.txt`. The unused React and Vite logos, hero image and starter styles remain from the Vite template.
- Browser APIs include Web Storage, storage events, BroadcastChannel, CustomEvent, structuredClone, timers, crypto.randomUUID and optional Geolocation. GitHub hosts the source. Vercel hosts the site and demo video.
- The Firebase client package is installed but the demo does not connect to Firebase Authentication or Cloud Firestore. The Vercel handlers in `api/incidents.ts` and `api/escalate.ts` use Firebase Admin for token checks, incident creation and escalation checks. They are unfinished and disconnected from the screens. The Firestore rules and indexes require testing. No scheduled job runs escalation. The server-side configuration names are in `.env.example`. Firebase rules and indexes must be deployed separately from Vercel.

### AI and production tools

OpenAI Codex assisted with this documentation, the Docs route, navigation, build revision display, synthetic-data safeguards and test scripts. Codex also prepared the captions and assembled the walkthrough from screenshots of the running application using Playwright 1.66.1, Chromium and FFmpeg 9.1. The video uses no generated voice or music. A separate Codex-assisted design experiment is outside this release.

Earlier AI use is undocumented in the repository and has not been independently confirmed. No generative AI service processes requests in the running demo.

## Simulations & Known Limitations

Role selection simulates sign-in. It provides no identity verification or secure authorization. Alerts, SMS, calls and dispatch are simulations. There is no real emergency response. Campus partnerships and safe zones are demonstrations. No institution or volunteer is committed to responding.

The browser normally uses a 12-second countdown. In Profile, disable accelerated escalation for a 60-second window or pause escalation. Only the first sample responder has an interactive inbox. Moving to another sample responder does not deliver a message to another person.

**60-second escalation, background delivery, cross-device updates and precise-location access restrictions are unverified. There is no guarantee of delivery, privacy or response time.** Timer behavior depends on the browser. No background delivery service or cross-device sync is connected.

The selected role and optional profile use per-tab sessionStorage. Other demo records use localStorage and synchronize across tabs of the same origin and browser profile. Coordinates can remain in the incident history after resolution. The optional GPS control can request actual device coordinates if permitted. Leave it off unless using mocked browser coordinates.

## Integrity & Safety Notes

The submitted demo fixtures contain no real personally identifiable information (PII), national ID numbers (NIDs) or real phone numbers. Contact labels are non-dialable. Never enter personal information, credentials or real incident details.

Review of the submitted repository files found no API keys or secrets. The environment example contains placeholders only. Keep service account credentials on a trusted server and out of source control and client-side variables.

The submitted code, README.md and `/docs` contain no hidden prompt-injection instructions or manipulative text. The Docs page renders this file with raw HTML disabled and adds the build revision.

## Submission Links

- Live site: [https://safelink-xi.vercel.app/](https://safelink-xi.vercel.app/)
- GitHub: [https://github.com/NahidXpert/SafeLink](https://github.com/NahidXpert/SafeLink)
- Public demo video (1:00, MP4): [https://drive.google.com/file/d/1WK1m4zvABtzavrg9n1jt2tyozXhRaXhf/view?usp=drive_link](https://drive.google.com/file/d/1WK1m4zvABtzavrg9n1jt2tyozXhRaXhf/view?usp=drive_link)
