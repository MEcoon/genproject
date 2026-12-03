import { useCallback, useEffect, useMemo, useState } from 'react'
import MapView from './MapView'
import ReportForm from './ReportForm'
import Admin from './Admin'
import { supabase, isSupabaseConfigured } from './supabaseClient'
import { CATEGORIES, categoryColor } from './options'
import { t } from './i18n'

const initialLang = () => {
  const saved = localStorage.getItem('besafe-locale')
  return ['en','ru','kk'].includes(saved) ? saved : 'en'
}
export default function App() {
  const [view,setView]=useState(() => window.location.pathname === '/moderator' ? 'moderator' : 'home')
  const [lang,setLang]=useState(initialLang)
  const [reports,setReports]=useState([])
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState('')
  const [category,setCategory]=useState('all')
  const [selected,setSelected]=useState(null)
  const [contrast,setContrast]=useState(localStorage.getItem('besafe-contrast')==='true')
  const [textScale,setTextScale]=useState(Number(localStorage.getItem('besafe-text-scale') || 100))
  const [dyslexia,setDyslexia]=useState(localStorage.getItem('besafe-dyslexia')==='true')
  const [lineSpace,setLineSpace]=useState(localStorage.getItem('besafe-line-space')==='true')
  const [reduceMotion,setReduceMotion]=useState(localStorage.getItem('besafe-reduce-motion')==='true')
  const [accessOpen,setAccessOpen]=useState(false)
  const [search,setSearch]=useState('')

  const loadReports=useCallback(async()=>{
    if(!supabase){setReports([]);setLoading(false);return}
    const {data,error:queryError}=await supabase.from('reports')
      .select('id,lat,lng,category,who,context,time_of_day,incident_date,description')
      .eq('status','approved').order('incident_date',{ascending:false})
    if(queryError)setError(queryError.message);else setReports(data||[])
    setLoading(false)
  },[])
  useEffect(()=>{loadReports()},[loadReports])
  useEffect(()=>{localStorage.setItem('besafe-locale',lang);document.documentElement.lang=lang},[lang])
  useEffect(()=>{localStorage.setItem('besafe-contrast',String(contrast));document.body.classList.toggle('high-contrast',contrast)},[contrast])
  useEffect(()=>{localStorage.setItem('besafe-text-scale',String(textScale));document.documentElement.style.setProperty('--user-text-scale',String(textScale/100))},[textScale])
  useEffect(()=>{localStorage.setItem('besafe-dyslexia',String(dyslexia));document.body.classList.toggle('dyslexia-friendly',dyslexia)},[dyslexia])
  useEffect(()=>{localStorage.setItem('besafe-line-space',String(lineSpace));document.body.classList.toggle('more-line-space',lineSpace)},[lineSpace])
  useEffect(()=>{localStorage.setItem('besafe-reduce-motion',String(reduceMotion));document.body.classList.toggle('user-reduce-motion',reduceMotion)},[reduceMotion])
  useEffect(()=>{const onPop=()=>setView(window.location.pathname==='/moderator'?'moderator':'home');window.addEventListener('popstate',onPop);return()=>window.removeEventListener('popstate',onPop)},[])
  useEffect(()=>{document.body.classList.toggle('moderator-route',view==='moderator')},[view])

  const filtered=useMemo(()=>reports.filter(r=>(category==='all'||r.category===category)&&(!search||t(lang,`categoryNames.${r.category}`).toLowerCase().includes(search.toLowerCase()))),[reports,category,search,lang])
  const go=next=>{const path=next==='moderator'?'/moderator':'/';if(window.location.pathname!==path)window.history.pushState({},'',path);setView(next);setSelected(null);window.scrollTo({top:0,behavior:'smooth'})}
  const refresh=()=>{setLoading(true);loadReports()}
  const nav=[['home',t(lang,'map')],['report',t(lang,'report')],['insights',t(lang,'insights')],['help',t(lang,'help')]]

  if(view==='moderator') return <div className="moderator-route-shell"><div className="moderator-route-top"><button className="brand" onClick={()=>go('home')}><span className="brand-mark">b</span><span>be<span>safe</span></span></button><span>PRIVATE MODERATOR AREA</span></div><main className="moderator-route-main"><Admin lang={lang}/></main></div>

  return <div className="app-shell">
    <a className="skip-link" href="#main">{t(lang,'skip')}</a>
    <header className="site-header">
      <button className="brand" onClick={()=>go('home')} aria-label="BeSafe home"><span className="brand-mark">b</span><span>be<span>safe</span></span></button>
      <nav className="main-nav" aria-label="Main navigation">{nav.map(([id,label])=><button key={id} className={view===id?'nav-active':''} onClick={()=>go(id)}>{label}</button>)}</nav>
      <div className="header-tools">
        <label className="language-select"><span className="sr-only">{t(lang,'language')}</span><select value={lang} onChange={e=>setLang(e.target.value)}><option value="en">EN</option><option value="ru">RU</option><option value="kk">ҚАЗ</option></select></label>
        <button className="access-trigger" onClick={()=>setAccessOpen(v=>!v)} aria-expanded={accessOpen} aria-label={t(lang,'accessibility')}>◉</button>
        <button className="button button-primary header-report" onClick={()=>go('report')}>{t(lang,'reportNow')} <span>↗</span></button>
      </div>
    </header>
    {accessOpen&&<div className="access-panel"><b>{t(lang,'accessibility')}</b><label className="scale-control">{t(lang,'textSize')} <select value={textScale} onChange={e=>setTextScale(Number(e.target.value))}><option value={100}>100%</option><option value={115}>115%</option><option value={130}>130%</option><option value={150}>150%</option></select></label><label><input type="checkbox" checked={contrast} onChange={e=>setContrast(e.target.checked)}/>{t(lang,'contrast')}</label><label><input type="checkbox" checked={dyslexia} onChange={e=>setDyslexia(e.target.checked)}/>{t(lang,'dyslexia')}</label><label><input type="checkbox" checked={lineSpace} onChange={e=>setLineSpace(e.target.checked)}/>{t(lang,'lineSpace')}</label><label><input type="checkbox" checked={reduceMotion} onChange={e=>setReduceMotion(e.target.checked)}/>{t(lang,'reduceMotion')}</label><button className="text-link" onClick={()=>{setTextScale(100);setContrast(false);setDyslexia(false);setLineSpace(false);setReduceMotion(false)}}>{t(lang,'resetAccess')}</button></div>}
    <main id="main">
      {view==='home'&&<>
        <section className="hero-section">
          <div className="hero-copy"><span className="eyebrow"><i/> ALMATY · COMMUNITY SAFETY</span><h1>{t(lang,'title')}</h1><p>{t(lang,'subtitle')}</p>
            <div className="hero-actions"><button className="button button-primary" onClick={()=>go('report')}>{t(lang,'reportNow')} <span>↗</span></button><button className="button button-outline" onClick={()=>document.getElementById('map-section')?.scrollIntoView({behavior:'smooth'})}>{t(lang,'explore')} ↓</button></div>
            <div className="trust-line"><span className="trust-icon">✳</span>{t(lang,'trust')}</div>
          </div>
          <div className="hero-art" aria-hidden="true"><div className="sun-disc"/><div className="art-orbit orbit-one"/><div className="art-orbit orbit-two"/><div className="art-card"><span className="art-pin">●</span><b>Safer, together.</b><small>Almaty community map</small></div><div className="art-spark spark-one">✳</div><div className="art-spark spark-two">✦</div></div>
        </section>
        <section className="value-strip"><div><b>01</b><span>Anonymous by design</span></div><div><b>02</b><span>Reviewed before publishing</span></div><div><b>03</b><span>Built for our community</span></div></section>
        <section className="map-section" id="map-section">
          <div className="section-heading"><div><span className="eyebrow">SEE THE BIGGER PICTURE</span><h2>{t(lang,'mapTitle')}</h2><p>{t(lang,'mapSubtitle')}</p></div><button className="text-link" onClick={()=>go('home')}>{t(lang,'mapOpen')} ↗</button></div>
          <MapExplorer lang={lang} reports={reports} loading={loading} error={error} category={category} setCategory={setCategory} search={search} setSearch={setSearch} filtered={filtered} selected={selected} setSelected={setSelected}/>
        </section>
      </>}
      {view==='report'&&<section className="page-section narrow-section"><div className="section-heading"><div><span className="eyebrow">YOUR VOICE MATTERS</span><h1>{t(lang,'reportNow')}</h1><p>{t(lang,'subtitle')}</p></div></div><ReportForm lang={lang} onClose={()=>go('home')} onSent={refresh}/></section>}
      {view==='insights'&&<section className="page-section"><div className="section-heading"><div><span className="eyebrow">COMMUNITY OVERVIEW</span><h1>{t(lang,'insights')}</h1><p>{t(lang,'publicOnly')}</p></div></div><Insights lang={lang} reports={reports}/></section>}
      {view==='help'&&<section className="page-section help-section"><span className="eyebrow">SUPPORT / ALMATY, KAZAKHSTAN</span><h1>{t(lang,'helpTitle')}</h1><p>{t(lang,'helpText')}</p><div className="emergency-grid"><a className="emergency-card emergency-primary" href="tel:112"><span>24/7 · ALL EMERGENCIES</span><strong>112</strong><b>{t(lang,'emergency')}</b><small>{t(lang,'emergencyHint')}</small></a><a className="emergency-card" href="tel:102"><span>POLICE</span><strong>102</strong><b>{t(lang,'police')}</b><small>{t(lang,'callNow')}</small></a><a className="emergency-card" href="tel:103"><span>AMBULANCE</span><strong>103</strong><b>{t(lang,'ambulance')}</b><small>{t(lang,'callNow')}</small></a><a className="emergency-card" href="tel:101"><span>FIRE & RESCUE</span><strong>101</strong><b>{t(lang,'fire')}</b><small>{t(lang,'callNow')}</small></a></div><p className="emergency-disclaimer">{t(lang,'emergencyDisclaimer')}</p><div className="help-card"><b>{t(lang,'privacyTitle')}</b><p>{t(lang,'privacyText')}</p></div></section>}
      
    </main>
    <footer className="site-footer"><div className="brand footer-brand"><span className="brand-mark">b</span><span>be<span>safe</span></span></div><p>Almaty · A safer community, together.</p><span>© BeSafe</span></footer>
  </div>
}

function Insights({lang,reports}) {
  const counts = CATEGORIES.map(category => ({category,count:reports.filter(r=>r.category===category).length})).filter(x=>x.count>0).sort((a,b)=>b.count-a.count)
  const times = ['morning','afternoon','evening','night'].map(key=>({key,count:reports.filter(r=>r.time_of_day===key).length})).filter(x=>x.count>0)
  const max = Math.max(1,...counts.map(x=>x.count),...times.map(x=>x.count))
  return <div className="insights-content">
    <div className="insights-intro"><strong>{reports.length}</strong><div><b>{t(lang,'publishedReports')}</b><p>{t(lang,'insightsIntro')}</p></div></div>
    <div className="insights-grid">
      <article className="insight-breakdown"><h2>{t(lang,'categoryBreakdown')}</h2>{counts.length===0?<p className="muted">{t(lang,'noData')}</p>:counts.map(row=><div className="bar-row" key={row.category}><span>{t(lang,`categoryNames.${row.category}`)}</span><div className="bar-track"><i style={{width:`${row.count/max*100}%`}}/></div><b>{row.count}</b></div>)}</article>
      <article className="insight-breakdown"><h2>{t(lang,'timePatterns')}</h2>{times.length===0?<p className="muted">{t(lang,'noTimeData')}</p>:times.map(row=><div className="bar-row" key={row.key}><span>{t(lang,`values.${row.key}`)}</span><div className="bar-track"><i style={{width:`${row.count/max*100}%`}}/></div><b>{row.count}</b></div>)}</article>
    </div>
    <aside className="insights-safety-note"><b>{t(lang,'insightsSafetyTitle')}</b><p>{t(lang,'insightsSafetyText')}</p></aside>
  </div>
}

function MapExplorer({lang,reports,loading,error,category,setCategory,search,setSearch,filtered,selected,setSelected}){
  const [listOpen,setListOpen]=useState(()=>window.matchMedia('(min-width: 761px)').matches)
  const count=reports.length
  return <div className="map-explorer">
    <div className="map-toolbar">
      <div className="map-count"><strong>{count}</strong><span>{t(lang,'reports')}</span><small>{t(lang,'publicOnly')}</small></div>
      <div className="map-filters"><label className="search-box"><span>⌕</span><input value={search} onChange={e=>setSearch(e.target.value)} placeholder={t(lang,'search')}/></label>
        <select aria-label={t(lang,'filters')} value={category} onChange={e=>setCategory(e.target.value)}><option value="all">{t(lang,'all')}</option>{CATEGORIES.map(c=><option key={c} value={c}>{t(lang,`categoryNames.${c}`)}</option>)}</select>
        <button className="filter-clear" onClick={()=>{setCategory('all');setSearch('')}}>{t(lang,'clear')}</button>
      </div>
    </div>
    <div className="map-layout">
      <div className="map-main"><MapView reports={filtered} selectedId={selected?.id} onSelect={setSelected}/>
        {selected&&<div className="selected-report"><button className="icon-button" onClick={()=>setSelected(null)} aria-label="Close">×</button><b>{t(lang,`categoryNames.${selected.category}`)}</b><span>{selected.incident_date} · {selected.time_of_day||'—'}</span></div>}
      </div>
      <aside className={`report-sidebar ${listOpen?'':'collapsed'}`}>
        <button className="sidebar-heading" onClick={()=>setListOpen(v=>!v)}><span>{t(lang,'reportList')} <b>{filtered.length}</b></span><span>{listOpen?'−':'+'}</span></button>
        {listOpen&&<div className="report-items">{loading?<p className="muted">{t(lang,'loading')}</p>:error?<p className="form-error">{error}</p>:filtered.length===0?<p className="muted">{t(lang,'noReports')}</p>:filtered.slice(0,30).map(r=><button className={`report-item ${selected?.id===r.id?'selected':''}`} key={r.id} onClick={()=>setSelected(r)}><span className="item-dot" style={{background:categoryColor[r.category]||categoryColor.other}}/><span><b>{t(lang,`categoryNames.${r.category}`)}</b><small>{r.incident_date} · {r.context||'—'}</small></span><span className="item-arrow">↗</span></button>)}</div>}
      </aside>
    </div>
  </div>
}
