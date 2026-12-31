import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { BrowserRouter, NavLink, Navigate, Outlet, Route, Routes, useNavigate } from 'react-router-dom'
import { MapContainer, Marker, Popup, TileLayer, Circle, useMap } from 'react-leaflet'
import { Icon } from 'leaflet'
import markerIconUrl from 'leaflet/dist/images/marker-icon.png'
import markerIconRetinaUrl from 'leaflet/dist/images/marker-icon-2x.png'
import markerShadowUrl from 'leaflet/dist/images/marker-shadow.png'
import {
  AlertTriangle, Bell, ChevronLeft, Clock3, ContactRound, History, Home,
  MapPin, Menu, Phone, ShieldCheck, UserRound, Users, X, Check,
  Building2, Activity, Radio, LogOut, LocateFixed, Navigation, ChevronDown,
} from 'lucide-react'
import { demoUsers, makeIncident, setEscalationsPaused, useDemoStore } from './store'
import type { Incident, Position, Role, TrustedContact } from './types'

const Docs = lazy(() => import('./Docs'))

const mapMarkerIcon = new Icon({
  iconUrl: markerIconUrl,
  iconRetinaUrl: markerIconRetinaUrl,
  shadowUrl: markerShadowUrl,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
})

const demoSafeZones = [
  { name: 'Central Library', lat: 23.7288, lng: 90.3928, radius: 180 },
  { name: 'Medical Centre', lat: 23.7304, lng: 90.3961, radius: 150 },
]

const roleLabels: Record<Role, string> = {
  citizen: 'Citizen',
  responder: 'Responder',
  admin: 'Organization admin',
}

type ToastTone = 'success' | 'info'
interface ToastNotice {
  id: string
  message: string
  tone: ToastTone
}

function showToast(message: string, tone: ToastTone = 'success') {
  window.dispatchEvent(new CustomEvent<ToastNotice>('safelink-toast', {
    detail: { id: crypto.randomUUID(), message, tone },
  }))
}

function ToastViewport() {
  const [toast, setToast] = useState<ToastNotice | null>(null)
  const timeout = useRef<number | null>(null)

  useEffect(() => {
    const receiveToast = (event: Event) => {
      const notice = (event as CustomEvent<ToastNotice>).detail
      if (!notice) return
      if (timeout.current !== null) window.clearTimeout(timeout.current)
      setToast(notice)
      timeout.current = window.setTimeout(() => {
        setToast(current => current?.id === notice.id ? null : current)
      }, 3800)
    }
    window.addEventListener('safelink-toast', receiveToast)
    return () => {
      window.removeEventListener('safelink-toast', receiveToast)
      if (timeout.current !== null) window.clearTimeout(timeout.current)
    }
  }, [])

  if (!toast) return null
  return (
    <div className={`demo-toast ${toast.tone}`} role="status" aria-live="polite">
      {toast.tone === 'success' ? <Check size={18} /> : <Bell size={18} />}
      <span>{toast.message}</span>
      <button onClick={() => setToast(null)} aria-label="Dismiss notification"><X size={17} /></button>
    </div>
  )
}

function RelativeTime({ value, className }: { value: string; className?: string }) {
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    const initial = window.setTimeout(() => setNow(Date.now()), 0)
    const interval = window.setInterval(() => setNow(Date.now()), 15000)
    return () => {
      window.clearTimeout(initial)
      window.clearInterval(interval)
    }
  }, [])

  const timestamp = new Date(value)
  const elapsedSeconds = now === null ? 0 : Math.max(0, Math.floor((now - timestamp.getTime()) / 1000))
  const label = elapsedSeconds < 10 ? 'just now'
    : elapsedSeconds < 60 ? `${elapsedSeconds}s ago`
      : elapsedSeconds < 3600 ? `${Math.floor(elapsedSeconds / 60)}m ago`
        : elapsedSeconds < 86400 ? `${Math.floor(elapsedSeconds / 3600)}h ago`
          : `${Math.floor(elapsedSeconds / 86400)}d ago`
  return <time className={className} dateTime={value} title={timestamp.toLocaleString()} aria-label={timestamp.toLocaleString()}>{label}</time>
}

function formatCountdown(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

function AcknowledgementCountdown({ incident, paused }: { incident: Incident; paused: boolean }) {
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    if (paused) return
    const initial = window.setTimeout(() => setNow(Date.now()), 0)
    const interval = window.setInterval(() => setNow(Date.now()), 1000)
    return () => {
      window.clearTimeout(initial)
      window.clearInterval(interval)
    }
  }, [paused])

  const windowMs = (incident.acknowledgementWindowSeconds ?? 60) * 1000
  const remainingMs = paused
    ? incident.pausedAcknowledgementRemainingMs ?? windowMs
    : incident.awaitingAcknowledgementUntil
      ? now === null
        ? windowMs
        : Math.max(0, new Date(incident.awaitingAcknowledgementUntil).getTime() - now)
      : null
  if (remainingMs === null) return null

  const remainingSeconds = Math.ceil(remainingMs / 1000)
  const progress = Math.min(100, Math.max(0, ((windowMs - remainingMs) / windowMs) * 100))
  return (
    <div className="ack-countdown">
      <div><span><Clock3 size={15} /> {paused ? 'Demo escalation paused' : 'Next demo escalation'}</span><strong>{paused ? 'Paused' : formatCountdown(remainingSeconds)}</strong></div>
      <div className="ack-progress" role="progressbar" aria-label="Acknowledgement window elapsed" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}><span style={{ width: `${progress}%` }} /></div>
      <small>Simulated responder acknowledgement window</small>
    </div>
  )
}

const CITIZEN_PROFILE_KEY = 'safelink-demo-citizen-profile'

interface CitizenProfileData {
  name: string
  email: string
}

function readCitizenProfile(): CitizenProfileData {
  try {
    const saved = sessionStorage.getItem(CITIZEN_PROFILE_KEY)
    if (saved) {
      const profile = JSON.parse(saved) as Partial<CitizenProfileData>
      if (typeof profile.name === 'string' && profile.name.trim() && typeof profile.email === 'string') {
        return { name: profile.name, email: profile.email }
      }
    }
  } catch {
    // Fall back to the seeded citizen profile if session data is invalid.
  }
  return { name: demoUsers.citizen.name, email: demoUsers.citizen.email }
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <NavLink to="/" className="brand brand-link" aria-label="SafeLink home">
      <div className="brand-mark"><ShieldCheck size={compact ? 20 : 23} /></div>
      {!compact && <div><strong>SafeLink</strong><span>Emergency network</span></div>}
    </NavLink>
  )
}

function App() {
  const { update } = useDemoStore()
  const [role, setRole] = useState<Role>(() => {
    const savedRole = sessionStorage.getItem('safelink-demo-role')
    return savedRole === 'responder' || savedRole === 'admin' ? savedRole : 'citizen'
  })
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const changeRole = (nextRole: Role) => {
    sessionStorage.setItem('safelink-demo-role', nextRole)
    setRole(nextRole)
    setNotificationsOpen(false)
  }

  useEffect(() => {
    const timer = window.setInterval(() => {
      update(draft => {
        if (draft.escalationsPaused) return
        const now = Date.now()
        for (const incident of draft.incidents) {
          if (incident.status !== 'searching' || !incident.awaitingAcknowledgementUntil) continue
          if (new Date(incident.awaitingAcknowledgementUntil).getTime() > now) continue

          const eligible = draft.responders.filter(r => r.availability === 'available')
          const nextIndex = incident.escalationIndex + 1
          const responder = eligible[nextIndex]
          incident.escalationIndex = nextIndex

          if (responder) {
            const acknowledgementWindowSeconds = draft.acceleratedEscalation ? 12 : 60
            incident.acknowledgementWindowSeconds = acknowledgementWindowSeconds
            incident.awaitingAcknowledgementUntil = new Date(
              now + acknowledgementWindowSeconds * 1000,
            ).toISOString()
            delete incident.pausedAcknowledgementRemainingMs
            delete incident.declinedResponderId
            incident.updatedAt = new Date().toISOString()
            incident.events.push({
              id: crypto.randomUUID(),
              type: 'escalation',
              message: `Escalated to ${responder.name}`,
              timestamp: new Date().toISOString(),
            })
          } else {
            incident.status = 'unanswered'
            incident.awaitingAcknowledgementUntil = undefined
            incident.updatedAt = new Date().toISOString()
            incident.events.push({
              id: crypto.randomUUID(),
              type: 'unanswered',
              message: 'No eligible responder accepted; organization dashboard notified',
              timestamp: new Date().toISOString(),
            })
          }

        }
      })
    }, 2000)
    return () => window.clearInterval(timer)
  }, [update])

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/docs" element={<Suspense fallback={<p>Loading documentation…</p>}><Docs /></Suspense>} />
        <Route path="/login" element={<Login onSelectRole={changeRole} />} />
        <Route path="/register" element={<Register onSelectRole={changeRole} />} />
        <Route element={<Shell role={role} onRoleChange={changeRole} notificationsOpen={notificationsOpen} setNotificationsOpen={setNotificationsOpen} />}>
          <Route path="/citizen" element={role === 'citizen' ? <CitizenHome /> : <Navigate to={rolePath(role)} />} />
          <Route path="/citizen/map" element={role === 'citizen' ? <CitizenMap /> : <Navigate to={rolePath(role)} />} />
          <Route path="/citizen/contacts" element={role === 'citizen' ? <Contacts /> : <Navigate to={rolePath(role)} />} />
          <Route path="/citizen/history" element={role === 'citizen' ? <HistoryPage /> : <Navigate to={rolePath(role)} />} />
          <Route path="/citizen/profile" element={role === 'citizen' ? <CitizenProfile /> : <Navigate to={rolePath(role)} />} />
          <Route path="/responder" element={role === 'responder' ? <ResponderDashboard /> : <Navigate to={rolePath(role)} />} />
          <Route path="/admin" element={role === 'admin' ? <AdminDashboard notificationsOpen={notificationsOpen} onToggleNotifications={() => setNotificationsOpen(open => !open)} /> : <Navigate to={rolePath(role)} />} />
        </Route>
      </Routes>
      <ToastViewport />
    </BrowserRouter>
  )
}

function rolePath(role: Role) {
  return role === 'citizen' ? '/citizen' : role === 'responder' ? '/responder' : '/admin'
}

function Landing() {
  return (
    <main className="landing">
      <nav className="landing-nav"><Brand /><div className="landing-actions"><NavLink to="/docs" className="docs-link">Docs</NavLink><NavLink to="/login" className="btn btn-ghost">Sign in</NavLink><NavLink to="/register" className="btn btn-primary">Get started</NavLink></div></nav>
      <section className="hero-section">
        <div className="hero-copy">
          <span className="eyebrow"><Activity size={15} /> Collaborative emergency response</span>
          <h1>Help reaches faster when a network responds together.</h1>
          <p>SafeLink coordinates trusted contacts, authorized responders, and partner organizations around a single emergency incident.</p>
          <div className="hero-actions"><NavLink to="/register" className="btn btn-primary btn-large">Create demo profile</NavLink><NavLink to="/login" className="btn btn-outline btn-large">View demo roles</NavLink></div>
          <div className="trust-row"><span><Check size={16} /> Sample location</span><span><Check size={16} /> Demo roles</span><span><Check size={16} /> Live status</span></div>
        </div>
        <div className="hero-status-card">
          <div className="status-card-head"><span>Emergency status</span><span className="live-pill"><i /> Demo live</span></div>
          <div className="status-route">
            <div className="route-node active"><Bell size={18} /><span>Responders notified</span></div>
            <div className="route-line" />
            <div className="route-node"><Navigation size={18} /><span>Responder assigned</span></div>
          </div>
          <div className="mini-map"><MapPin size={30} /><span>DU Campus · Dhaka</span></div>
        </div>
      </section>
      <footer className="demo-disclaimer">
        <span>Demo only. SafeLink does not contact emergency services.</span>
        <NavLink to="/docs" className="docs-link">Docs</NavLink>
      </footer>
    </main>
  )
}

function Login({ onSelectRole }: { onSelectRole: (role: Role) => void }) {
  const navigate = useNavigate()
  const selectRole = (role: Role) => {
    onSelectRole(role)
    navigate(rolePath(role))
  }
  return (
    <AuthPage title="Sign in to SafeLink" subtitle="Select a label to simulate sign-in. No credentials required.">
      {(Object.keys(demoUsers) as Role[]).map(role => (
        <button key={role} className="demo-account" onClick={() => selectRole(role)}>
          <span className="account-icon">{role === 'citizen' ? <UserRound /> : role === 'responder' ? <Radio /> : <Building2 />}</span>
          <span><strong>{roleLabels[role]}</strong><small>{demoUsers[role].email}</small></span>
          <ChevronLeft className="account-arrow" size={18} />
        </button>
      ))}
      <p className="auth-note">Demo role selection only; no password or real account is checked. To try a fictional name, <NavLink to="/register">create a citizen profile</NavLink>.</p>
    </AuthPage>
  )
}

function Register({ onSelectRole }: { onSelectRole: (role: Role) => void }) {
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  return (
    <AuthPage title="Create a demo profile" subtitle="Use a fictional name and dummy email only. Do not enter personal data.">
      <form onSubmit={e => {
        e.preventDefault()
        const profile = { name: name.trim(), email: email.trim() }
        if (!profile.name || !profile.email) return
        sessionStorage.setItem(CITIZEN_PROFILE_KEY, JSON.stringify(profile))
        onSelectRole('citizen')
        navigate('/citizen')
      }} className="auth-form">
        <label>Full name<input value={name} onChange={e => setName(e.target.value)} placeholder="Test Student" required /></label>
        <label>Email address<input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="student@example.invalid" required /></label>
        <label>Account role<select defaultValue="citizen"><option value="citizen">Citizen</option></select></label>
        <button className="btn btn-primary btn-large" type="submit">Create citizen account</button>
      </form>
    </AuthPage>
  )
}

function AuthPage({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <main className="auth-page">
      <div className="auth-aside"><Brand /><div><span className="eyebrow light">Trusted emergency coordination</span><h2>Stay connected to the people and teams who can help.</h2></div></div>
      <div className="auth-panel"><div className="auth-box"><NavLink to="/" className="back-link"><ChevronLeft size={17} /> Back to home</NavLink><h1>{title}</h1><p>{subtitle}</p>{children}</div></div>
    </main>
  )
}

function Shell({ role, onRoleChange, notificationsOpen, setNotificationsOpen }: { role: Role; onRoleChange: (role: Role) => void; notificationsOpen: boolean; setNotificationsOpen: React.Dispatch<React.SetStateAction<boolean>> }) {
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [activeAdminSection, setActiveAdminSection] = useState('overview')
  const [accountMenuOpen, setAccountMenuOpen] = useState(false)
  const accountMenuRef = useRef<HTMLDivElement>(null)
  const accountTriggerRef = useRef<HTMLButtonElement>(null)
  const { store } = useDemoStore()
  const signOut = () => {
    setAccountMenuOpen(false)
    setMobileOpen(false)
    sessionStorage.removeItem('safelink-demo-role')
    navigate('/login', { replace: true })
  }
  const switchRole = (next: Role) => { onRoleChange(next); navigate(rolePath(next)); setMobileOpen(false) }
  useEffect(() => {
    if (!accountMenuOpen) return
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (event.target instanceof Node && !accountMenuRef.current?.contains(event.target)) {
        setAccountMenuOpen(false)
      }
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setAccountMenuOpen(false)
        accountTriggerRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [accountMenuOpen])
  const navigateToAdminSection = (section: string) => {
    setActiveAdminSection(section)
    setMobileOpen(false)
    setNotificationsOpen(false)
    window.history.replaceState(null, '', section === 'overview' ? '/admin' : `/admin#${section}`)
    document.getElementById(section)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const recentNotifications = store.incidents
    .flatMap(incident => incident.events.map(event => ({ ...event, incidentId: incident.id })))
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, 5)
  return (
    <div className={`app-shell ${role === 'admin' ? 'admin-shell' : ''}`}>
      {role === 'admin' && (
        <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
          <Brand />
          <nav>
            <button className={activeAdminSection === 'overview' ? 'active' : ''} onClick={() => navigateToAdminSection('overview')}><Activity size={18} /> Overview</button>
            <button className={activeAdminSection === 'incidents' ? 'active' : ''} onClick={() => navigateToAdminSection('incidents')}><AlertTriangle size={18} /> Incidents</button>
            <button className={activeAdminSection === 'responders' ? 'active' : ''} onClick={() => navigateToAdminSection('responders')}><Users size={18} /> Responders</button>
            <button className={activeAdminSection === 'activity' ? 'active' : ''} onClick={() => navigateToAdminSection('activity')}><History size={18} /> Activity</button>
          </nav>
          <div className="sidebar-account-wrap" ref={accountMenuRef}>
            {accountMenuOpen && (
              <div className="sidebar-account-menu" id="admin-account-menu" role="menu" aria-label="Account menu">
                <div className="account-menu-top"><span>Signed in as</span><strong>Demo Admin</strong><small>{demoUsers.admin.email}</small></div>
                <button className="logout-action" role="menuitem" onClick={signOut}><LogOut size={17} /><span>Sign out</span></button>
              </div>
            )}
            <button
              ref={accountTriggerRef}
              type="button"
              className={`sidebar-account ${accountMenuOpen ? 'open' : ''}`}
              onClick={() => setAccountMenuOpen(open => !open)}
              aria-label="Account menu for Demo Admin"
              aria-haspopup="menu"
              aria-expanded={accountMenuOpen}
              aria-controls="admin-account-menu"
            >
              <span className="sidebar-avatar avatar">DA<i /></span>
              <span className="sidebar-account-identity"><strong>Demo Admin</strong><small>Organization admin</small></span>
              <ChevronDown className="account-chevron" size={17} />
            </button>
          </div>
        </aside>
      )}
      <div className="main-area">
        {role !== 'admin' && (
          <header className="topbar">
            <Brand />
            {role === 'citizen' && <nav className="desktop-nav"><NavLink to="/citizen" end>Home</NavLink><NavLink to="/citizen/map">Map</NavLink><NavLink to="/citizen/history">History</NavLink></nav>}
            <div className="topbar-actions">
              <div className="role-switch"><label>Demo role</label><select value={role} onChange={e => switchRole(e.target.value as Role)}>{(Object.keys(roleLabels) as Role[]).map(r => <option value={r} key={r}>{roleLabels[r]}</option>)}</select></div>
              {role === 'citizen' && <button className="icon-btn" aria-label="Notifications"><Bell size={19} /></button>}
              <button className="icon-btn" onClick={signOut} aria-label="Sign out"><LogOut size={18} /></button>
            </div>
          </header>
        )}
        <main className="page-content"><RoutesContent /></main>
        {role === 'citizen' && <CitizenBottomNav />}
      </div>
      {role === 'admin' && mobileOpen && <button className="sidebar-backdrop" onClick={() => setMobileOpen(false)} aria-label="Close menu" />}
      {role === 'admin' && <button className="mobile-menu" onClick={() => { setNotificationsOpen(false); setMobileOpen(true) }} aria-label="Open menu"><Menu /></button>}
      {role === 'admin' && notificationsOpen && (
        <section className="notification-panel" id="admin-notifications" aria-label="Recent notifications">
          <div className="notification-panel-head"><div><strong>Notifications</strong><small>Recent emergency activity</small></div><button onClick={() => setNotificationsOpen(false)} aria-label="Close notifications"><X size={18} /></button></div>
          {recentNotifications.length ? recentNotifications.map(notification => (
            <button className="notification-item" key={notification.id} onClick={() => navigateToAdminSection('activity')}>
              <span className="feed-dot" /><span><strong>{notification.message}</strong><small>{notification.incidentId} · <RelativeTime value={notification.timestamp} /></small></span>
            </button>
          )) : <p className="notification-empty">No notifications yet. New incident activity will appear here.</p>}
          <button className="notification-all" onClick={() => navigateToAdminSection('activity')}>View activity feed</button>
        </section>
      )}
    </div>
  )
}

function RoutesContent() {
  return <Outlet />
}

function CitizenBottomNav() {
  return (
    <nav className="bottom-nav" aria-label="Citizen navigation">
      <NavLink to="/citizen" end><Home size={20} /><span>Home</span></NavLink>
      <NavLink to="/citizen/map"><MapPin size={20} /><span>Map</span></NavLink>
      <NavLink to="/citizen/history"><History size={20} /><span>History</span></NavLink>
      <NavLink to="/citizen/profile"><UserRound size={20} /><span>Profile</span></NavLink>
    </nav>
  )
}

function CitizenHome() {
  const { store, update } = useDemoStore()
  const [citizenProfile] = useState(readCitizenProfile)
  const [holding, setHolding] = useState(false)
  const holdTimer = useRef<number | null>(null)
  const [location, setLocation] = useState<Position | null>({ lat: 23.7274, lng: 90.3958, accuracy: 25 })
  const [locationStatus, setLocationStatus] = useState('Sample campus location')
  const active = store.incidents.find(i => i.status !== 'resolved' && i.status !== 'cancelled')

  const detectLocation = () => {
    if (!window.confirm('Only use a simulated browser location. Coordinates are saved in this browser and shared with demo tabs. Continue with test GPS?')) return
    if (!navigator.geolocation) {
      setLocationStatus('GPS unavailable · simulation mode')
      return
    }
    setLocationStatus('Requesting location permission…')
    navigator.geolocation.getCurrentPosition(
      pos => { setLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy }); setLocationStatus('Current location detected') },
      () => { setLocationStatus('Permission unavailable · demonstration position used') },
      { enableHighAccuracy: true, timeout: 8000 },
    )
  }

  const startHold = () => {
    setHolding(true)
    holdTimer.current = window.setTimeout(() => activateSOS(), 1200)
  }
  const stopHold = () => {
    setHolding(false)
    if (holdTimer.current) window.clearTimeout(holdTimer.current)
  }
  const activateSOS = () => {
    stopHold()
    if (active) return
    update(draft => {
      const incident = makeIncident(location ?? { lat: 23.7274, lng: 90.3958 })
      incident.citizenName = citizenProfile.name
      draft.incidents.unshift(incident)
    })
    showToast('Demo SOS activated. No real emergency service was contacted.')
  }
  const cancelIncident = () => {
    if (!active) return
    update(draft => {
      const incident = draft.incidents.find(i => i.id === active.id)
      if (!incident) return
      incident.status = 'cancelled'
      incident.updatedAt = new Date().toISOString()
      incident.cancelledReason = 'Cancelled by citizen'
      incident.events.push({ id: crypto.randomUUID(), type: 'cancelled', message: 'Emergency cancelled by citizen', timestamp: incident.updatedAt })
    })
    showToast('Demo emergency cancelled.')
  }

  return (
    <div className="citizen-page">
      <section className="welcome-row"><div><span className="section-kicker">Good morning</span><h1>Are you safe, {citizenProfile.name.trim().split(/\s+/)[0]}?</h1></div><span className="network-state"><i /> Network ready</span></section>
      {active ? (
        <EmergencyTracking incident={active} paused={store.escalationsPaused} onCancel={cancelIncident} />
      ) : (
        <div className="sos-panel">
          <div className="location-line"><LocateFixed size={16} /><span>{locationStatus}</span>
            <button type="button" onClick={detectLocation}>Use test GPS</button></div>
          <div className={`hold-copy ${holding ? 'holding' : ''}`}><strong>{holding ? 'Keep holding…' : 'Hold for 1 second'}</strong><span>{holding ? 'Emergency activation in progress' : 'Accessible emergency activation'}</span></div>
          <button
            className={`sos-button ${holding ? 'holding' : ''}`}
            onMouseDown={startHold}
            onMouseUp={stopHold}
            onMouseLeave={stopHold}
            onTouchStart={startHold}
            onTouchEnd={stopHold}
            aria-label="Hold to activate emergency SOS"
          >
            <AlertTriangle size={34} />
            <strong>SOS</strong>
          </button>
          <button className="activate-link" onClick={activateSOS}>Activate without holding</button>
        </div>
      )}
      <div className="quick-grid">
        <NavLink to="/citizen/contacts" className="quick-card"><span className="quick-icon blue"><ContactRound /></span><span><strong>Trusted contacts</strong><small>{store.contacts.length} people added</small></span></NavLink>
        <NavLink to="/citizen/map" className="quick-card"><span className="quick-icon green"><MapPin /></span><span><strong>Safe zones</strong><small>View nearby locations</small></span></NavLink>
        <button className="quick-card" onClick={() => showToast('For a real emergency, call your local emergency service. No call is placed in this demo.', 'info')}><span className="quick-icon amber"><Phone /></span><span><strong>Emergency call</strong><small>View local helpline</small></span></button>
      </div>
      {store.incidents.length > 0 && <RecentActivity incidents={store.incidents} />}
    </div>
  )
}

function EmergencyTracking({ incident, paused, onCancel }: { incident: Incident; paused: boolean; onCancel: () => void }) {
  const statusText: Record<string, string> = {
    searching: 'Searching for responder',
    assigned: 'Responder assigned',
    on_way: 'Responder is on the way',
    arrived: 'Responder has arrived',
    unanswered: 'No responder available',
  }
  const steps = ['Activated', 'Searching', 'Assigned', 'On the way', 'Arrived']
  const stepIndex = incident.status === 'searching' ? 1 : incident.status === 'assigned' ? 2 : incident.status === 'on_way' ? 3 : incident.status === 'arrived' ? 4 : 1
  return (
    <section className="tracking-card">
      <div className="tracking-head"><div><span className="incident-id">{incident.id}</span><h2>{statusText[incident.status] ?? 'Emergency active'}</h2></div><span className="status-badge"><i /> Active</span></div>
      <div className="progress-track">{steps.map((step, index) => <div key={step} className={index <= stepIndex ? 'complete' : ''}><span>{index < stepIndex ? <Check size={12} /> : index + 1}</span><small>{step}</small></div>)}</div>
      {incident.status === 'searching' && <AcknowledgementCountdown incident={incident} paused={paused} />}
      {incident.responderName && <div className="assigned-person"><span className="avatar blue-avatar">{incident.responderName.split(' ').map(n => n[0]).join('')}</span><div><small>Assigned responder</small><strong>{incident.responderName}</strong></div><span className="verified"><ShieldCheck size={15} /> Demo assignment</span></div>}
      <div className="tracking-actions"><button className="btn btn-outline" onClick={onCancel}><X size={16} /> Cancel emergency</button><button className="btn btn-ghost" onClick={() => showToast('Trusted-contact SMS is simulated; no message was sent.', 'info')}><Bell size={16} /> View notifications</button></div>
    </section>
  )
}

function RecentActivity({ incidents }: { incidents: Incident[] }) {
  return (
      <section className="activity-section"><div className="section-heading"><h2>Recent activity</h2><NavLink to="/citizen/history">View all</NavLink></div><div className="activity-list">{incidents.slice(0, 3).map(i => <div className="activity-row" key={i.id}><span className={`activity-icon ${i.status}`}><AlertTriangle size={17} /></span><div><strong>{i.id}</strong><small>{i.events[i.events.length - 1]?.message}</small></div><RelativeTime value={i.createdAt} /></div>)}</div></section>
  )
}

function CitizenMap() {
  const position = { lat: 23.7274, lng: 90.3958 }
  const [focusPosition, setFocusPosition] = useState<Position | undefined>()
  const focusZone = (zone: Position) => {
    setFocusPosition(zone)
    document.querySelector('.leaflet-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
  return (
    <div className="page-with-title"><div className="page-heading"><div><span className="section-kicker">Live map</span><h1>Safe zones near you</h1></div></div>
      <div className="map-layout"><div className="leaflet-card"><MapView position={position} focusPosition={focusPosition} safeZones={demoSafeZones} /></div><aside className="map-side"><h2>Nearby safe zones</h2>{demoSafeZones.map(zone => <div className="zone-row" key={zone.name}><span><ShieldCheck /></span><div><strong>{zone.name}</strong><small>Staffed demonstration zone</small></div><button className="zone-focus-button" onClick={() => focusZone(zone)}><Navigation size={13} /> View</button></div>)}</aside></div>
    </div>
  )
}

function MapFocus({ position }: { position: Position }) {
  const map = useMap()
  useEffect(() => {
    map.flyTo([position.lat, position.lng], 16, { duration: 0.8 })
  }, [map, position.lat, position.lng])
  return null
}

function MapView({ position, focusPosition, safeZones = [] }: { position: Position; focusPosition?: Position; safeZones?: typeof demoSafeZones }) {
  return (
    <MapContainer center={[position.lat, position.lng]} zoom={15} scrollWheelZoom className="map">
      {focusPosition && <MapFocus position={focusPosition} />}
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <Marker position={[position.lat, position.lng]} icon={mapMarkerIcon}><Popup>Your approximate location</Popup></Marker>
      {safeZones.flatMap((zone, index) => [
        <Circle key={`zone-area-${zone.name}`} center={[zone.lat, zone.lng]} radius={zone.radius} pathOptions={{ color: index === 0 ? '#059669' : '#2563EB', fillOpacity: 0.08 }} />,
        <Marker key={`zone-marker-${zone.name}`} position={[zone.lat, zone.lng]} icon={mapMarkerIcon}><Popup><strong>{zone.name}</strong><br />Staffed demonstration zone</Popup></Marker>,
      ])}
    </MapContainer>
  )
}

function Contacts() {
  const { store, update } = useDemoStore()
  const [editing, setEditing] = useState<TrustedContact | null>(null)
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ name: '', phone: '', relationship: '' })
  const beginAdd = () => { setEditing(null); setForm({ name: '', phone: '', relationship: '' }); setOpen(true) }
  const beginEdit = (contact: TrustedContact) => { setEditing(contact); setForm({ name: contact.name, phone: contact.phone, relationship: contact.relationship }); setOpen(true) }
  const save = (e: React.FormEvent) => {
    e.preventDefault()
    update(draft => {
      if (editing) Object.assign(draft.contacts.find(c => c.id === editing.id)!, form)
      else draft.contacts.push({ id: crypto.randomUUID(), ...form })
    })
    setOpen(false)
    showToast(editing ? 'Trusted contact updated.' : 'Trusted contact added.')
  }
  const remove = (id: string) => {
    update(draft => { draft.contacts = draft.contacts.filter(c => c.id !== id) })
    showToast('Trusted contact removed.', 'info')
  }
  return (
    <div className="page-with-title"><div className="page-heading"><div><span className="section-kicker">Safety network</span><h1>Trusted contacts</h1></div><button className="btn btn-primary" onClick={beginAdd}>Add contact</button></div>
      <div className="contact-grid">{store.contacts.map(contact => <article className="contact-card" key={contact.id}><div className="contact-avatar">{contact.name.split(' ').map(n => n[0]).join('')}</div><div><h3>{contact.name}</h3><p>{contact.relationship}</p><small>{contact.phone}</small></div><div className="contact-actions"><button onClick={() => beginEdit(contact)}>Edit</button><button onClick={() => remove(contact.id)}>Remove</button></div></article>)}</div>
      {open && <div className="modal-backdrop"><form className="modal" onSubmit={save}><div className="modal-head"><h2>{editing ? 'Edit contact' : 'Add trusted contact'}</h2><button type="button" onClick={() => setOpen(false)}><X /></button></div><label>Fictional name<input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required /></label><label>Dummy phone label<input placeholder="DEMO-C" pattern="DEMO-[A-Za-z]+" title="Use DEMO- followed by letters, such as DEMO-C" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} required /></label><label>Relationship<input value={form.relationship} onChange={e => setForm({ ...form, relationship: e.target.value })} required /></label><button className="btn btn-primary" type="submit">Save contact</button></form></div>}
    </div>
  )
}

function HistoryPage() {
  const { store } = useDemoStore()
  return (
    <div className="page-with-title"><div className="page-heading"><div><span className="section-kicker">Accountability</span><h1>Emergency history</h1></div></div>
      {store.incidents.length === 0 ? <div className="empty-state"><ShieldCheck size={40} /><h2>No emergencies recorded</h2><p>Your SOS and response history will appear here.</p></div> : <div className="history-list">{store.incidents.map(i => <article className="history-card" key={i.id}><div className="history-status"><span className={`status-dot ${i.status}`} /><div><strong>{i.id}</strong><small>{statusLabel(i.status)}</small></div></div><RelativeTime value={i.createdAt} /><div className="timeline">{i.events.map(e => <div key={e.id}><i /><span>{e.message}</span><RelativeTime value={e.timestamp} /></div>)}</div></article>)}</div>}
    </div>
  )
}

function CitizenProfile() {
  const { store, update } = useDemoStore()
  const [citizenProfile] = useState(readCitizenProfile)
  const initials = citizenProfile.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()
  return (
    <div className="page-with-title"><div className="page-heading"><div><span className="section-kicker">Profile</span><h1>Settings</h1></div></div><section className="settings-card"><div className="profile-row"><span className="profile-avatar">{initials}</span><div><strong>{citizenProfile.name}</strong><small>{citizenProfile.email}</small></div></div><label className="toggle-row"><div><strong>Accelerated demo escalation</strong><small>Use 12-second windows instead of 60 seconds</small></div><input type="checkbox" checked={store.acceleratedEscalation} onChange={e => update(d => { d.acceleratedEscalation = e.target.checked })} /></label><label className="toggle-row"><div><strong>Pause escalation</strong><small>Pause automatic responder escalation</small></div><input type="checkbox" checked={store.escalationsPaused} onChange={e => update(d => setEscalationsPaused(d, e.target.checked))} /></label></section></div>
  )
}

function ResponderDashboard() {
  const { store, update } = useDemoStore()
  const self = store.responders.find(r => r.id === 'responder-1')!
  const incident = store.incidents.find(i => i.status === 'searching')
  const active = store.incidents.find(i => i.responderId === self.id && i.status !== 'resolved' && i.status !== 'cancelled')
  const eligible = store.responders.filter(r => r.availability === 'available')
  const acceptingThis = Boolean(incident && eligible[incident.escalationIndex]?.id === self.id && incident.declinedResponderId !== self.id)

  const toggleAvailability = () => {
    update(draft => {
      const responder = draft.responders.find(r => r.id === self.id)!
      responder.availability = responder.availability === 'available' ? 'unavailable' : 'available'
    })
    showToast(self.availability === 'available' ? 'You are now unavailable for demo requests.' : 'You are available for demo requests.')
  }
  const accept = () => {
    if (!incident) return
    update(draft => {
      const current = draft.incidents.find(i => i.id === incident.id)!
      if (current.status !== 'searching') return
      const responder = draft.responders.find(r => r.id === self.id)!
      responder.availability = 'assigned'
      responder.status = 'Assigned'
      current.status = 'assigned'
      current.responderId = responder.id
      current.responderName = responder.name
      current.awaitingAcknowledgementUntil = undefined
      delete current.pausedAcknowledgementRemainingMs
      current.updatedAt = new Date().toISOString()
      current.events.push({ id: crypto.randomUUID(), type: 'assigned', message: `${responder.name} accepted and was assigned`, timestamp: current.updatedAt })
    })
    showToast('Demo request accepted.')
  }
  const decline = () => {
    update(draft => {
      const current = draft.incidents.find(i => i.id === incident?.id)
      if (!current || current.status !== 'searching') return
      current.declinedResponderId = self.id
      const acknowledgementWindowSeconds = draft.acceleratedEscalation ? 12 : 60
      current.acknowledgementWindowSeconds = acknowledgementWindowSeconds
      current.awaitingAcknowledgementUntil = new Date(Date.now() + acknowledgementWindowSeconds * 1000).toISOString()
      current.updatedAt = new Date().toISOString()
      current.events.push({ id: crypto.randomUUID(), type: 'declined', actor: self.id, message: `${self.name} declined; demo escalation will continue`, timestamp: current.updatedAt })
    })
    showToast('Request declined. Demo escalation will continue.', 'info')
  }
  const updateStatus = (status: 'on_way' | 'arrived' | 'resolved') => {
    update(draft => {
      if (!active) return
      const current = draft.incidents.find(i => i.id === active.id)!
      current.status = status === 'resolved' ? 'resolved' : status
      current.updatedAt = new Date().toISOString()
      const responder = draft.responders.find(r => r.id === self.id)!
      if (status === 'resolved') {
        responder.availability = 'available'
        responder.status = 'Available'
      } else responder.status = status === 'on_way' ? 'On the way' : 'Arrived'
      current.events.push({ id: crypto.randomUUID(), type: status, message: status === 'resolved' ? 'Demo incident resolved. Location remains in browser storage.' : status === 'on_way' ? 'Responder is on the way' : 'Responder has arrived', timestamp: current.updatedAt })
    })
    showToast(status === 'resolved' ? 'Demo incident resolved.' : status === 'on_way' ? 'Responder marked as on the way.' : 'Responder marked as arrived.')
  }

  return (
    <div className="responder-page">
      <div className="page-heading"><div><span className="section-kicker">Responder workspace</span><h1>Demo Responder</h1></div><label className="availability-toggle"><span>Availability</span><input type="checkbox" checked={self.availability === 'available'} onChange={toggleAvailability} /><i /></label></div>
      <div className="responder-grid">
        <section className="incoming-section"><div className="section-heading"><h2>{active ? 'Active response' : 'Incoming emergency'}</h2><span className="count-pill">{active ? 1 : incident && acceptingThis ? 1 : 0}</span></div>
          {active ? (
            <article className="incoming-card assigned-card"><div className="incoming-head"><span className="severity"><Activity size={16} /> Assigned</span><RelativeTime value={active.createdAt} /></div><h3>{active.citizenName}</h3><p><MapPin size={15} /> Demo incident location</p><div className="response-map"><MapView position={active.position} /></div><div className="status-actions"><button className="btn btn-primary" onClick={() => updateStatus('on_way')} disabled={active.status === 'on_way' || active.status === 'arrived'}><Navigation size={16} /> On the way</button><button className="btn btn-outline" onClick={() => updateStatus('arrived')} disabled={active.status === 'arrived'}><LocateFixed size={16} /> Arrived</button><button className="btn btn-success" onClick={() => updateStatus('resolved')}><Check size={16} /> Resolve</button></div></article>
          ) : incident && acceptingThis ? (
            <article className="incoming-card"><div className="incoming-head"><span className="severity"><AlertTriangle size={16} /> Urgent request</span><RelativeTime value={incident.createdAt} /></div><h3>Emergency near DU campus</h3><p><MapPin size={15} /> Approximate location · assignment required for precision</p><div className="brief-location"><MapPin size={25} /><div><strong>Central Campus area</strong><small>Within 800 m of your position</small></div></div><AcknowledgementCountdown incident={incident} paused={store.escalationsPaused} /><div className="ack-actions"><button className="btn btn-primary" onClick={accept}>Accept request</button><button className="btn btn-outline" onClick={decline}>Decline</button></div></article>
          ) : <div className="empty-state compact"><Radio size={34} /><h2>No incoming requests</h2><p>{self.availability === 'available' ? 'You are visible to the matching engine.' : 'Enable availability to receive requests.'}</p></div>}
        </section>
        <aside className="response-summary"><h2>Today's summary</h2><div className="summary-number"><strong>{store.incidents.filter(i => i.responderId === self.id).length}</strong><span>Assigned incidents</span></div><div className="summary-row"><span>Average response</span><strong>3m 12s</strong></div><div className="summary-row"><span>Qualification</span><strong>{self.qualification}</strong></div><h3>Response history</h3>{store.incidents.filter(i => i.responderId === self.id).slice(0, 4).map(i => <div className="history-mini" key={i.id}><span className="status-dot resolved" /><div><strong>{i.id}</strong><small>{statusLabel(i.status)}</small></div></div>)}</aside>
      </div>
    </div>
  )
}

function AdminDashboard({ notificationsOpen, onToggleNotifications }: { notificationsOpen: boolean; onToggleNotifications: () => void }) {
  const { store, update } = useDemoStore()
  const navigate = useNavigate()
  const [accountMenuOpen, setAccountMenuOpen] = useState(false)
  const accountMenuRef = useRef<HTMLDivElement>(null)
  const accountTriggerRef = useRef<HTMLButtonElement>(null)
  const active = store.incidents.filter(i => !['resolved', 'cancelled'].includes(i.status))
  const resolved = store.incidents.filter(i => i.status === 'resolved')
  const available = store.responders.filter(r => r.availability === 'available').length
  const assigned = store.responders.filter(r => r.availability === 'assigned').length
  const avg = store.incidents.length ? '—' : '—'
  useEffect(() => {
    if (!accountMenuOpen) return
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (event.target instanceof Node && !accountMenuRef.current?.contains(event.target)) {
        setAccountMenuOpen(false)
      }
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setAccountMenuOpen(false)
        accountTriggerRef.current?.focus()
      }
    }
    document.addEventListener('mousedown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [accountMenuOpen])
  const signOut = () => {
    sessionStorage.removeItem('safelink-demo-role')
    navigate('/login', { replace: true })
  }

  const toggleResponder = (id: string) => {
    const responder = store.responders.find(r => r.id === id)
    if (!responder || responder.availability === 'assigned') return
    update(draft => {
      const current = draft.responders.find(r => r.id === id)!
      current.availability = current.availability === 'available' ? 'unavailable' : 'available'
    })
    showToast(`${responder.name} is now ${responder.availability === 'available' ? 'unavailable' : 'available'}.`)
  }
  const resolveIncident = (id: string) => {
    update(draft => {
      const incident = draft.incidents.find(i => i.id === id)!
      incident.status = 'resolved'
      incident.updatedAt = new Date().toISOString()
      incident.events.push({ id: crypto.randomUUID(), type: 'resolved', message: 'Resolved by organization administrator', timestamp: incident.updatedAt })
      if (incident.responderId) {
        const responder = draft.responders.find(r => r.id === incident.responderId)!
        if (responder) { responder.availability = 'available'; responder.status = 'Available' }
      }
    })
    showToast('Incident resolved in the demo.')
  }

  return (
    <div className="admin-page">
      <header className="admin-header" id="overview">
        <div><span className="section-kicker">Campus Safety, DU</span><h1>Operations overview</h1></div>
        <div className="admin-actions">
          <span className="role-chip"><ShieldCheck size={15} /> Authorized admin</span>
          <button className={`icon-btn notification-trigger ${notificationsOpen ? 'selected' : ''}`} onClick={onToggleNotifications} aria-label="Notifications" aria-expanded={notificationsOpen} aria-controls="admin-notifications">
            <Bell size={18} />
            {store.incidents.filter(i => !['resolved', 'cancelled'].includes(i.status)).length > 0 && <span className="notification-count">{store.incidents.filter(i => !['resolved', 'cancelled'].includes(i.status)).length}</span>}
          </button>
          <div className="admin-header-account-wrap" ref={accountMenuRef}>
            <button
              ref={accountTriggerRef}
              className={`admin-header-account ${accountMenuOpen ? 'open' : ''}`}
              onClick={() => setAccountMenuOpen(open => !open)}
              aria-label="Account menu for Demo Admin"
              aria-haspopup="menu"
              aria-expanded={accountMenuOpen}
              aria-controls="admin-header-account-menu"
            >
              <span className="avatar admin-header-avatar">DA<i /></span>
              <span className="admin-header-identity"><strong>Demo Admin</strong><small>Admin account</small></span>
              <ChevronDown className="admin-header-chevron" size={16} />
            </button>
            {accountMenuOpen && (
              <div className="admin-header-menu" id="admin-header-account-menu" role="menu" aria-label="Admin account menu">
                <div className="account-menu-top"><span>Signed in as</span><strong>Demo Admin</strong><small>{demoUsers.admin.email}</small></div>
                <button className="logout-action" role="menuitem" onClick={signOut}><LogOut size={17} /><span>Sign out</span></button>
              </div>
            )}
          </div>
        </div>
      </header>
      <div className="stats-grid">
        <StatCard label="Active emergencies" value={active.length} icon={<AlertTriangle />} tone="red" />
        <StatCard label="Pending requests" value={store.incidents.filter(i => i.status === 'searching').length} icon={<Clock3 />} tone="amber" />
        <StatCard label="Assigned responders" value={assigned} icon={<Navigation />} tone="blue" />
        <StatCard label="Available responders" value={available} icon={<Radio />} tone="green" />
        <StatCard label="Resolved emergencies" value={resolved.length} icon={<Check />} tone="navy" />
        <StatCard label="Average acknowledgment" value={avg} icon={<Activity />} tone="purple" />
      </div>
      <div className="admin-content-grid">
        <section className="admin-map-card"><div className="section-heading"><h2>Incident map</h2><span className="live-pill"><i /> Live</span></div><AdminMap /></section>
        <section className="recent-activity-card" id="activity"><div className="section-heading"><h2>Recent activity</h2></div><div className="admin-feed">{store.incidents.length === 0 ? <p className="muted">No incident activity yet.</p> : store.incidents.slice(0, 5).flatMap(i => i.events.slice(-3).map(e => <div className="feed-row" key={e.id}><span className="feed-dot" /><div><strong>{e.message}</strong><small>{i.id} · <RelativeTime value={e.timestamp} /></small></div></div>))}</div></section>
      </div>
      <section className="table-card" id="incidents"><div className="section-heading"><h2>Emergency incidents</h2><span>{active.length} active</span></div><div className="table-scroll"><table><thead><tr><th>Incident</th><th>Citizen</th><th>Status</th><th>Responder</th><th>Created</th><th>Action</th></tr></thead><tbody>{store.incidents.length === 0 ? <tr><td colSpan={6} className="empty-table">No incidents have been activated.</td></tr> : store.incidents.map(i => <tr key={i.id}><td><strong>{i.id}</strong></td><td>{i.citizenName}</td><td><span className={`table-status ${i.status}`}>{statusLabel(i.status)}</span></td><td>{i.responderName ?? 'Searching…'}</td><td><RelativeTime value={i.createdAt} /></td><td>{i.status !== 'resolved' && i.status !== 'cancelled' ? <button className="table-action" onClick={() => resolveIncident(i.id)}>Resolve</button> : <span className="closed-label">Closed</span>}</td></tr>)}</tbody></table></div></section>
      <section className="responder-card" id="responders"><div className="section-heading"><h2>Responder management</h2><span>{store.responders.length} personnel</span></div><div className="responder-table">{store.responders.map(r => <div className="responder-row" key={r.id}><span className="avatar blue-avatar">{r.name.split(' ').map(n => n[0]).join('')}</span><div><strong>{r.name}</strong><small>{r.qualification}</small></div><span className={`availability-text ${r.availability}`}>{r.status}</span><label className="mini-toggle"><input type="checkbox" checked={r.availability === 'available'} disabled={r.availability === 'assigned'} onChange={() => toggleResponder(r.id)} /><i /></label></div>)}</div></section>
    </div>
  )
}

function StatCard({ label, value, icon, tone }: { label: string; value: number | string; icon: React.ReactNode; tone: string }) {
  return <article className="stat-card"><span className={`stat-icon ${tone}`}>{icon}</span><div><strong>{value}</strong><span>{label}</span></div></article>
}

function AdminMap() {
  const { store } = useDemoStore()
  const center: Position = store.incidents[0]?.position ?? { lat: 23.7274, lng: 90.3958 }
  return (
    <MapContainer center={[center.lat, center.lng]} zoom={14} scrollWheelZoom className="admin-map">
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      {store.incidents.filter(i => i.status !== 'cancelled').map(i => <Marker key={i.id} position={[i.position.lat, i.position.lng]} icon={mapMarkerIcon}><Popup><strong>{i.id}</strong><br />{statusLabel(i.status)}</Popup></Marker>)}
      {store.responders.filter(r => r.availability === 'available').map(r => <Marker key={r.id} position={[r.position.lat, r.position.lng]} icon={mapMarkerIcon}><Popup>{r.name}<br />Available responder</Popup></Marker>)}
    </MapContainer>
  )
}

function statusLabel(status: string) {
  const labels: Record<string, string> = {
    searching: 'Searching',
    assigned: 'Assigned',
    on_way: 'On the way',
    arrived: 'Arrived',
    resolved: 'Resolved',
    cancelled: 'Cancelled',
    unanswered: 'No responder',
  }
  return labels[status] ?? status
}

export default App
