import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from './supabaseClient'
import { t } from './i18n'
import { CATEGORIES } from './options'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import './admin-dashboard.css'

const RANGE_OPTIONS = [
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: 'all', label: 'All time' },
]
const CATEGORY_COLORS = ['#e86f5b', '#e9a36f', '#8d9c83', '#8b83ad', '#d5b65e', '#6e9da0', '#bd8290', '#8a99ad', '#b6a08a']
const dateKey = (value) => {
  if (!value) return ''
  const d = new Date(`${String(value).slice(0, 10)}T12:00:00`)
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10)
}
const formatDate = (value) => value ? new Date(`${String(value).slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : 'Date not provided'
const nice = (value) => String(value || 'Unknown').replaceAll('_', ' ').replace(/\b\w/g, c => c.toUpperCase())
const percent = (n, total) => total ? `${Math.round(n / total * 100)}%` : '—'

function MetricCard({ label, value, hint, tone = 'neutral', icon }) {
  return <article className={`adm-metric adm-metric-${tone}`}>
    <div className="adm-metric-top"><span>{label}</span><span className="adm-metric-icon" aria-hidden="true">{icon}</span></div>
    <strong>{value}</strong>
    <small>{hint}</small>
  </article>
}

function BarList({ title, rows, empty = 'No data available yet' }) {
  const max = Math.max(1, ...rows.map(x => x.count))
  return <section className="adm-panel">
    <div className="adm-panel-heading"><div><span className="adm-eyebrow">BREAKDOWN</span><h3>{title}</h3></div></div>
    {rows.length === 0 ? <p className="adm-empty-inline">{empty}</p> : <div className="adm-bars">
      {rows.map((row, i) => <div className="adm-bar-row" key={row.label}>
        <div className="adm-bar-label"><span>{row.label}</span><b>{row.count}</b></div>
        <div className="adm-bar-track"><i style={{ width: `${row.count / max * 100}%`, background: CATEGORY_COLORS[i % CATEGORY_COLORS.length] }} /></div>
      </div>)}
    </div>}
  </section>
}

function TrendChart({ reports }) {
  const points = useMemo(() => {
    const days = []
    const now = new Date()
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now)
      d.setDate(now.getDate() - i)
      const key = d.toISOString().slice(0, 10)
      days.push({ key, label: d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), count: 0 })
    }
    const index = new Map(days.map((d, i) => [d.key, i]))
    reports.forEach(r => {
      const key = dateKey(r.created_at || r.incident_date)
      if (index.has(key)) days[index.get(key)].count += 1
    })
    return days
  }, [reports])
  const max = Math.max(1, ...points.map(p => p.count))
  const width = 640, height = 190, pad = 24
  const coords = points.map((p, i) => ({
    x: pad + i * (width - pad * 2) / (points.length - 1),
    y: height - pad - (p.count / max) * (height - pad * 2),
  }))
  const line = coords.map((p, i) => `${i ? 'L' : 'M'} ${p.x} ${p.y}`).join(' ')
  const area = `${line} L ${coords.at(-1).x} ${height - pad} L ${coords[0].x} ${height - pad} Z`
  return <section className="adm-panel adm-trend-panel">
    <div className="adm-panel-heading"><div><span className="adm-eyebrow">REPORT ACTIVITY</span><h3>Reports over the last 14 days</h3></div><span className="adm-chart-note">Based on submitted dates</span></div>
    {reports.length === 0 ? <p className="adm-empty-inline">Your trend chart will appear when reports arrive.</p> : <>
      <svg className="adm-trend-svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Report submissions over the last 14 days">
        {[0, 1, 2, 3].map(n => <line key={n} x1={pad} x2={width-pad} y1={pad+n*(height-pad*2)/3} y2={pad+n*(height-pad*2)/3} className="adm-grid-line" />)}
        <path d={area} className="adm-chart-area" />
        <path d={line} className="adm-chart-line" />
        {coords.map((p, i) => <circle key={points[i].key} cx={p.x} cy={p.y} r="3.5" className="adm-chart-dot"><title>{points[i].label}: {points[i].count}</title></circle>)}
      </svg>
      <div className="adm-chart-xlabels"><span>{points[0].label}</span><span>{points[6].label}</span><span>{points[13].label}</span></div>
    </>}
  </section>
}

function LocationPlot({ reports }) {
  const mapElement = useRef(null)
  const mapInstance = useRef(null)
  const aggregateLayer = useRef(null)
  const [mapMode, setMapMode] = useState('density')

  const located = useMemo(() => reports.filter(r =>
    r.lat != null && r.lng != null &&
    Number.isFinite(Number(r.lat)) && Number.isFinite(Number(r.lng)) &&
    Number(r.lat) >= 42.8 && Number(r.lat) <= 43.8 &&
    Number(r.lng) >= 76.3 && Number(r.lng) <= 77.5
  ), [reports])

  // Adaptive spatial aggregation: divide the actual report footprint into broad cells.
  // This avoids hiding every point when reports are spread across the city.
  // A cell is displayed only when it contains at least 2 reports.
  const aggregates = useMemo(() => {
    if (!located.length) return []
    const rows = 5
    const cols = 6
    const lats = located.map(r => Number(r.lat))
    const lngs = located.map(r => Number(r.lng))
    const minLat = Math.min(...lats), maxLat = Math.max(...lats)
    const minLng = Math.min(...lngs), maxLng = Math.max(...lngs)
    const latSpan = Math.max(maxLat - minLat, 0.0001)
    const lngSpan = Math.max(maxLng - minLng, 0.0001)
    const buckets = new Map()

    located.forEach(report => {
      const x = Math.min(cols - 1, Math.floor((Number(report.lng) - minLng) / lngSpan * cols))
      const y = Math.min(rows - 1, Math.floor((maxLat - Number(report.lat)) / latSpan * rows))
      const key = `${x}:${y}`
      const item = buckets.get(key) || { x, y, count: 0, latTotal: 0, lngTotal: 0 }
      item.count += 1
      item.latTotal += Number(report.lat)
      item.lngTotal += Number(report.lng)
      buckets.set(key, item)
    })

    return [...buckets.values()]
      .filter(cell => cell.count >= 2)
      .map(cell => ({
        lat: cell.latTotal / cell.count,
        lng: cell.lngTotal / cell.count,
        count: cell.count,
      }))
  }, [located])

  const maxCount = Math.max(1, ...aggregates.map(cell => cell.count))

  useEffect(() => {
    if (!mapElement.current || mapInstance.current || located.length === 0) return

    const map = L.map(mapElement.current, {
      scrollWheelZoom: false,
      zoomControl: true,
      attributionControl: true,
    }).setView([43.238, 76.945], 11)

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map)

    aggregateLayer.current = L.layerGroup().addTo(map)
    mapInstance.current = map

    const bounds = L.latLngBounds(located.map(r => [Number(r.lat), Number(r.lng)]))
    if (bounds.isValid()) map.fitBounds(bounds.pad(0.18), { maxZoom: 12 })

    const resize = () => map.invalidateSize()
    window.addEventListener('resize', resize)
    const timer = window.setTimeout(resize, 150)

    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('resize', resize)
      map.remove()
      mapInstance.current = null
      aggregateLayer.current = null
    }
  }, [located.length > 0])

  useEffect(() => {
    const layer = aggregateLayer.current
    if (!layer) return

    layer.clearLayers()
    aggregates.forEach(cell => {
      const ratio = cell.count / maxCount
      if (mapMode === 'density') {
        // Soft overlapping circles create a density-style view without exposing raw points.
        L.circle([cell.lat, cell.lng], {
          radius: 240 + ratio * 430,
          color: '#e96f5d',
          weight: 0,
          fillColor: '#e96f5d',
          fillOpacity: 0.12 + ratio * 0.28,
          interactive: true,
        })
          .bindTooltip(`${cell.count} reports in this aggregated area`, {
            direction: 'top',
            className: 'adm-map-tooltip',
          })
          .addTo(layer)
      } else {
        L.circleMarker([cell.lat, cell.lng], {
          radius: 8 + ratio * 13,
          color: '#fffdfa',
          weight: 2,
          fillColor: '#e96f5d',
          fillOpacity: 0.55 + ratio * 0.35,
          opacity: 0.98,
        })
          .bindTooltip(`${cell.count} reports in this aggregated area`, {
            direction: 'top',
            className: 'adm-map-tooltip',
          })
          .addTo(layer)
      }
    })
  }, [aggregates, mapMode, maxCount])

  const hiddenCount = located.length - aggregates.reduce((sum, cell) => sum + cell.count, 0)

  return <section className="adm-panel adm-geo-panel adm-geo-full">
    <div className="adm-panel-heading">
      <div><span className="adm-eyebrow">GEOGRAPHIC OVERVIEW</span><h3>Report concentration in Almaty</h3></div>
      <span className="adm-chart-note">{located.length} reports with coordinates</span>
    </div>
    {located.length === 0 ? <p className="adm-empty-inline">Location insights will appear when reports with map coordinates are available.</p> : <>
      <div className="adm-map-toolbar">
        <span>Aggregated location view</span>
        <div className="adm-map-toggle" role="group" aria-label="Map display mode">
          <button type="button" className={mapMode === 'density' ? 'active' : ''} onClick={() => setMapMode('density')}>Density</button>
          <button type="button" className={mapMode === 'clusters' ? 'active' : ''} onClick={() => setMapMode('clusters')}>Clusters</button>
        </div>
      </div>
      <div className="adm-map-wrap">
        <div ref={mapElement} className="adm-leaflet-map" aria-label="Map of aggregated report concentration in Almaty" />
        {aggregates.length === 0 && <div className="adm-map-empty">There are not enough reports grouped in the same broad area to display. Individual report locations remain hidden.</div>}
      </div>
      <div className="adm-map-legend">
        <span><i className="adm-legend-dot adm-legend-low" /> Lower concentration</span>
        <span><i className="adm-legend-dot adm-legend-high" /> Higher concentration</span>
        <span className="adm-map-hidden-count">{hiddenCount} reports hidden in sparse cells</span>
      </div>
    </>}
    <p className="adm-footnote">Approximate aggregated areas only. Cells with fewer than 2 reports are hidden; individual report coordinates are never displayed.</p>
  </section>
}

export default function Admin({ lang }) {
  const [session, setSession] = useState(null)
  const [authorized, setAuthorized] = useState(false)
  const [checking, setChecking] = useState(true)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [reports, setReports] = useState([])
  const [logs, setLogs] = useState([])
  const [activeView, setActiveView] = useState('overview')
  const [status, setStatus] = useState('pending')
  const [range, setRange] = useState('30')
  const [note, setNote] = useState({})
  const [busy, setBusy] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [logNotice, setLogNotice] = useState('')

  const verify = useCallback(async (user) => {
    if (!user || !supabase) {
      setAuthorized(false)
      setChecking(false)
      return
    }
    const { data, error: roleError } = await supabase.from('moderator_roles').select('role').eq('user_id', user.id).maybeSingle()
    setAuthorized(!roleError && ['moderator', 'admin'].includes(data?.role))
    setChecking(false)
  }, [])

  useEffect(() => {
    if (!supabase) { setChecking(false); return }
    let alive = true
    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return
      setSession(data.session)
      verify(data.session?.user)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, s) => {
      if (!alive) return
      setSession(s)
      verify(s?.user)
    })
    return () => { alive = false; subscription.unsubscribe() }
  }, [verify])

  const loadDashboard = useCallback(async () => {
    if (!supabase || !authorized) return
    setLoading(true)
    setError('')
    const { data, error: reportsError } = await supabase
      .from('reports')
      .select('*')
      .order('created_at', { ascending: false })
    if (reportsError) {
      setError(`Could not load dashboard reports: ${reportsError.message}`)
      setLoading(false)
      return
    }
    setReports(data || [])
    // Activity history is an enhancement; dashboard remains usable if its SELECT policy is not enabled.
    const { data: logData, error: logsError } = await supabase
      .from('moderation_log')
      .select('report_id, moderator_id, action, note, created_at')
      .order('created_at', { ascending: false })
      .limit(8)
    if (logsError) {
      setLogs([])
      setLogNotice('Activity history is not available yet. Enable moderator SELECT access on moderation_log to show it.')
    } else {
      setLogs(logData || [])
      setLogNotice('')
    }
    setLoading(false)
  }, [authorized])

  useEffect(() => { loadDashboard() }, [loadDashboard])

  const filteredReports = useMemo(() => {
    if (range === 'all') return reports
    const cutoff = new Date()
    cutoff.setDate(cutoff.getDate() - Number(range))
    return reports.filter(r => {
      const d = new Date(`${String(r.created_at || r.incident_date || '').slice(0, 10)}T12:00:00`)
      return !Number.isNaN(d.getTime()) && d >= cutoff
    })
  }, [reports, range])

  const counts = useMemo(() => ({
    total: reports.length,
    pending: reports.filter(r => r.status === 'pending').length,
    approved: reports.filter(r => r.status === 'approved').length,
    rejected: reports.filter(r => r.status === 'rejected').length,
    recent: filteredReports.length,
  }), [reports, filteredReports])

  const categoryRows = useMemo(() => CATEGORIES
    .map(category => ({ label: nice(category), count: filteredReports.filter(r => r.category === category).length }))
    .filter(x => x.count > 0).sort((a, b) => b.count - a.count), [filteredReports])

  const timeRows = useMemo(() => ['morning', 'afternoon', 'evening', 'night']
    .map(key => ({ label: nice(key), count: filteredReports.filter(r => r.time_of_day === key).length }))
    .filter(x => x.count > 0), [filteredReports])

  const approvalRate = counts.approved + counts.rejected
    ? Math.round(counts.approved / (counts.approved + counts.rejected) * 100)
    : null

  async function signIn(e) {
    e.preventDefault()
    setError('')
    const { data, error: authError } = await supabase.auth.signInWithPassword({ email, password })
    if (authError) { setError(authError.message); return }
    setSession(data.session)
    await verify(data.user)
  }

  async function moderate(item, nextStatus) {
    setBusy(item.id)
    setError('')
    const { error: updateError } = await supabase.from('reports')
      .update({ status: nextStatus, moderator_note: note[item.id] || null })
      .eq('id', item.id)
    if (updateError) {
      setError(updateError.message)
      setBusy('')
      return
    }
    const { error: logError } = await supabase.from('moderation_log').insert({
      report_id: String(item.id),
      moderator_id: session.user.id,
      action: nextStatus,
      note: note[item.id] || null,
    })
    if (logError) setLogNotice(`Report updated, but activity log could not be saved: ${logError.message}`)
    await loadDashboard()
    setBusy('')
  }

  if (!supabase) return <section className="admin-shell"><h2>{t(lang, 'adminTitle')}</h2><p className="muted">Configure Supabase in .env.local to use moderation.</p></section>
  if (checking) return <div className="admin-shell">{t(lang, 'loading')}</div>
  if (!session) return <section className="admin-shell auth-card"><span className="eyebrow">BESAFE / STAFF</span><h2>{t(lang, 'adminTitle')}</h2>
    <form onSubmit={signIn}>
      <label>{t(lang, 'email')}<input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="username" /></label>
      <label>{t(lang, 'password')}<input type="password" value={password} onChange={e => setPassword(e.target.value)} required autoComplete="current-password" /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button button-primary">{t(lang, 'signIn')}</button>
    </form>
  </section>
  if (!authorized) return <section className="admin-shell"><p className="form-error">{t(lang, 'unauthorized')}</p><button className="button button-quiet" onClick={() => supabase.auth.signOut()}>{t(lang, 'signOut')}</button></section>

  return <section className="admin-shell adm-dashboard">
    <div className="adm-welcome">
      <div><span className="adm-eyebrow">BESAFE / OPERATIONS</span><h1>Good to see you, moderator.</h1><p>Here is the latest picture of community reports in Almaty.</p></div>
      <div className="adm-welcome-actions"><span className="adm-live"><i /> LIVE DATA</span><button className="adm-button adm-button-soft" onClick={loadDashboard} disabled={loading}>↻ Refresh</button><button className="adm-button adm-button-quiet" onClick={() => supabase.auth.signOut()}>{t(lang, 'signOut')}</button></div>
    </div>

    <nav className="adm-nav" aria-label="Moderator dashboard sections">
      {[['overview', 'Overview'], ['analytics', 'Analytics'], ['review', 'Review queue']].map(([key, label]) =>
        <button key={key} className={activeView === key ? 'active' : ''} onClick={() => setActiveView(key)}>{label}{key === 'review' && counts.pending > 0 && <b>{counts.pending}</b>}</button>)}
    </nav>

    {error && <p className="form-error" role="alert">{error}</p>}
    {logNotice && <p className="adm-notice">{logNotice}</p>}

    {activeView === 'overview' && <>
      <div className="adm-section-title"><div><span className="adm-eyebrow">AT A GLANCE</span><h2>Dashboard overview</h2></div><span className="adm-updated">{loading ? 'Updating…' : 'Synced with Supabase'}</span></div>
      <div className="adm-metrics-grid">
        <MetricCard label="All reports" value={counts.total} hint="All submitted reports" icon="◎" />
        <MetricCard label="Awaiting review" value={counts.pending} hint="Needs moderator attention" tone="warm" icon="◷" />
        <MetricCard label="Approved" value={counts.approved} hint="Visible on the public map" tone="green" icon="✓" />
        <MetricCard label="Rejected" value={counts.rejected} hint="Not published" tone="rose" icon="×" />
      </div>
      <div className="adm-overview-grid">
        <TrendChart reports={reports} />
        <section className="adm-panel adm-queue-panel">
          <div className="adm-panel-heading"><div><span className="adm-eyebrow">YOUR NEXT ACTION</span><h3>Review workload</h3></div><span className="adm-queue-count">{counts.pending}</span></div>
          <p>{counts.pending ? 'There are reports waiting for review.' : 'You are all caught up. Great work.'}</p>
          <div className="adm-progress"><i style={{ width: `${counts.total ? counts.approved / counts.total * 100 : 0}%` }} /></div>
          <div className="adm-progress-labels"><span>{counts.approved} approved</span><span>{percent(counts.approved, counts.total)} of all reports</span></div>
          <button className="adm-button adm-button-primary" onClick={() => { setStatus('pending'); setActiveView('review') }}>Open review queue →</button>
        </section>
      </div>
      <div className="adm-overview-grid adm-overview-lower adm-single-column">
        <BarList title="Report categories" rows={categoryRows} />
      </div>
      <LocationPlot reports={reports} />
    </>}

    {activeView === 'analytics' && <>
      <div className="adm-section-title"><div><span className="adm-eyebrow">COMMUNITY PATTERNS</span><h2>Analytics</h2><p>Understand when and what people are reporting. These figures include all report statuses.</p></div>
        <select className="adm-range" value={range} onChange={e => setRange(e.target.value)} aria-label="Analytics date range">{RANGE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
      </div>
      <div className="adm-metrics-grid adm-metrics-compact">
        <MetricCard label="Reports in period" value={counts.recent} hint={RANGE_OPTIONS.find(o => o.value === range)?.label || 'Selected period'} icon="▤" />
        <MetricCard label="Approval rate" value={approvalRate === null ? '—' : `${approvalRate}%`} hint="Of reviewed reports" tone="green" icon="↗" />
        <MetricCard label="Most reported category" value={categoryRows[0]?.label || '—'} hint={categoryRows[0] ? `${categoryRows[0].count} reports` : 'No category data yet'} tone="warm" icon="◇" />
        <MetricCard label="Reports with location" value={filteredReports.filter(r => r.lat != null && r.lng != null).length} hint="Have map coordinates" icon="⌖" />
      </div>
      <div className="adm-overview-grid">
        <BarList title="Categories" rows={categoryRows} />
        <BarList title="Reported time of day" rows={timeRows} />
      </div>
      <div className="adm-overview-grid">
        <TrendChart reports={filteredReports} />
      </div>
      <LocationPlot reports={filteredReports} />
      <p className="adm-footnote">Analytics are descriptive, not a measure of actual prevalence. Reports may be incomplete, duplicated, or unverified.</p>
    </>}

    {activeView === 'review' && <>
      <div className="adm-section-title"><div><span className="adm-eyebrow">MODERATION WORKSPACE</span><h2>Review queue</h2><p>Check each submission carefully before making it public.</p></div></div>
      <div className="adm-tabs">{['pending', 'approved', 'rejected'].map(s => <button key={s} className={status === s ? 'active' : ''} onClick={() => setStatus(s)}>{t(lang, s)} <span>{reports.filter(r => r.status === s).length}</span></button>)}</div>
      {loading ? <div className="adm-empty">Loading reports…</div> :
        reports.filter(item => item.status === status).length === 0 ? <div className="adm-empty"><strong>Nothing here right now</strong><span>{status === 'pending' ? 'New submissions will appear here.' : `No ${status} reports yet.`}</span></div> :
        <div className="adm-review-grid">{reports.filter(item => item.status === status).map(item => <article className="adm-review-card" key={item.id}>
          <div className="adm-review-top"><span className="adm-report-id">#{String(item.id).slice(0, 8)}</span><span className={`status-pill ${item.status}`}>{nice(item.status)}</span></div>
          <h3>{nice(item.category)}</h3>
          <p className="adm-review-meta">{formatDate(item.incident_date)} · {nice(item.time_of_day)} · {nice(item.context)}</p>
          {item.description && <p className="adm-description">{item.description}</p>}
          <label className="adm-note-label">Internal moderation note<textarea rows="2" value={note[item.id] ?? item.moderator_note ?? ''} onChange={e => setNote(v => ({ ...v, [item.id]: e.target.value }))} placeholder="Add a private note for the moderation team…" /></label>
          {status === 'pending' ? <div className="adm-review-actions">
            <button className="adm-button adm-button-primary" disabled={busy === item.id} onClick={() => moderate(item, 'approved')}>{busy === item.id ? 'Saving…' : '✓ Approve'}</button>
            <button className="adm-button adm-button-danger" disabled={busy === item.id} onClick={() => moderate(item, 'rejected')}>{busy === item.id ? 'Saving…' : 'Reject'}</button>
          </div> : <button className="adm-button adm-button-soft" disabled={busy === item.id} onClick={() => moderate(item, 'pending')}>↶ Move back to pending</button>}
        </article>)}</div>}
    </>}

    <footer className="adm-footer"><span>BeSafe · Moderator workspace</span><span>Private operational data · Handle reports with care</span></footer>
  </section>
}
