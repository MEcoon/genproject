import { useMemo, useState } from 'react'
import PickerMap from './PickerMap'
import { supabase } from './supabaseClient'
import { CATEGORIES, WHO, CONTEXTS, MOTIVATIONS, TIMES } from './options'
import { t } from './i18n'

const today = () => new Date().toISOString().slice(0, 10)
const initial = () => ({ category:'', who:'', context:'', motivation:'', time_of_day:'', incident_date:today(), description:'' })

function OptionSelect({ value, onChange, options, lang, placeholder }) {
  return <select value={value} onChange={onChange}>
    <option value="">{placeholder}</option>
    {options.map(v => <option key={v} value={v}>{t(lang, `values.${v}`)}</option>)}
  </select>
}

export default function ReportForm({ lang, onClose, onSent }) {
  const [step, setStep] = useState(0)
  const [position, setPosition] = useState(null)
  const [values, setValues] = useState(initial)
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState('')
  const set = key => e => setValues(v => ({...v, [key]:e.target.value}))
  const canContinue = step === 0 ? Boolean(values.category) : step === 1 ? Boolean(position) : true
  const title = useMemo(() => [t(lang,'categoryTitle'), t(lang,'placeTitle'), t(lang,'detailsTitle')][step], [lang, step])

  async function submit() {
    if(status==='sending') return
    if (!values.category || !position || !supabase) {
      setError(!position ? t(lang,'locationRequired') : t(lang,'sendError'))
      return
    }
    setStatus('sending'); setError('')
    const payload = {
      lat: position.lat, lng: position.lng, category: values.category,
      who: values.who || null, context: values.context || null,
      motivation: values.motivation || null, time_of_day: values.time_of_day || null,
      incident_date: values.incident_date, description: values.description.trim() || null, lang,
    }
    const { error: sendError } = await supabase.from('reports').insert(payload)
    if (sendError) { setError(t(lang,'sendError')); setStatus('error') }
    else { setStatus('sent'); onSent?.() }
  }

  if (status === 'sent') return <div className="success-panel">
    <div className="success-mark">✓</div><h2>{t(lang,'success')}</h2><p>{t(lang,'successText')}</p>
    <button className="button button-primary" onClick={onClose}>{t(lang,'close') || 'Close'}</button>
  </div>

  return <form className="report-flow" onSubmit={e=>e.preventDefault()}>
    <div className="flow-top"><span className="eyebrow">{t(lang,'step')} {step+1} / 3</span><button type="button" className="icon-button" onClick={onClose} aria-label="Close report">×</button></div>
    <div className="progress-track"><span style={{width:`${(step+1)*33.333}%`}} /></div>
    <h2>{title}</h2>
    {step === 0 && <div className="category-grid">
      {CATEGORIES.map((cat,i)=><button type="button" key={cat} className={`category-choice ${values.category===cat?'chosen':''}`} onClick={()=>setValues(v=>({...v,category:cat}))}>
        <span className={`category-dot dot-${i}`} /><span>{t(lang,`categoryNames.${cat}`)}</span><span className="choice-check">{values.category===cat?'✓':''}</span>
      </button>)}
    </div>}
    {step === 1 && <div className="form-section">
      <p className="muted">{t(lang,'placeHint')}</p><div className="picker-wrap"><PickerMap position={position} onChange={setPosition}/></div>
      {position && <p className="location-confirm">✓ {t(lang,'location')} selected</p>}
    </div>}
    {step === 2 && <div className="form-section details-grid">
      <label>{t(lang,'dateLabel')}<input type="date" value={values.incident_date} max={today()} onChange={set('incident_date')} required /></label>
      <label>{t(lang,'who')} <small>{t(lang,'optional')}</small><OptionSelect value={values.who} onChange={set('who')} options={WHO} lang={lang} placeholder={t(lang,'choose')}/></label>
      <label>{t(lang,'context')} <small>{t(lang,'optional')}</small><OptionSelect value={values.context} onChange={set('context')} options={CONTEXTS} lang={lang} placeholder={t(lang,'choose')}/></label>
      <label>{t(lang,'motivation')} <small>{t(lang,'optional')}</small><OptionSelect value={values.motivation} onChange={set('motivation')} options={MOTIVATIONS} lang={lang} placeholder={t(lang,'choose')}/></label>
      <label>{t(lang,'timeOfDay')} <small>{t(lang,'optional')}</small><OptionSelect value={values.time_of_day} onChange={set('time_of_day')} options={TIMES} lang={lang} placeholder={t(lang,'choose')}/></label>
      <label className="full-field">{t(lang,'description')} <small>{t(lang,'optional')}</small><textarea rows="3" maxLength="700" value={values.description} onChange={set('description')} placeholder={t(lang,'descriptionHint')}/></label>
    </div>}
    <aside className="privacy-note"><span className="privacy-icon">✳</span><div><b>{t(lang,'privacyTitle')}</b><p>{t(lang,'privacyText')}</p></div></aside>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="flow-actions">
      {step>0 && <button type="button" className="button button-quiet" onClick={()=>setStep(s=>s-1)}>{t(lang,'back')}</button>}
      {step<2 ? <button type="button" className="button button-primary" disabled={!canContinue} onClick={()=>setStep(s=>s+1)}>{t(lang,'next')} <span>→</span></button>
        : <button type="button" className="button button-primary" disabled={status==='sending'} onClick={submit}>{status==='sending'?t(lang,'sending'):t(lang,'send')}</button>}
    </div>
  </form>
}
