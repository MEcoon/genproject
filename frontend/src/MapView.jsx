import { useEffect, useMemo, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { categoryColor } from './options'

const ALMATY = [43.238, 76.945]
const safe = (value) => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))

export default function MapView({ reports = [], selectedCategory = 'all', onSelect, selectedId, markerScale = 1 }) {
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const markersRef = useRef(null)

  useEffect(() => {
    const map = L.map(containerRef.current, { scrollWheelZoom: false, zoomControl: false }).setView(ALMATY, 12)
    L.control.zoom({ position: 'bottomright' }).addTo(map)
    
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '&copy; OpenStreetMap contributors',
  maxZoom: 19,
}).addTo(map)

    markersRef.current = L.layerGroup().addTo(map)
    mapRef.current = map
    const resize = () => map.invalidateSize()
    window.addEventListener('resize', resize)
    return () => { window.removeEventListener('resize', resize); map.remove(); mapRef.current = null }
  }, [])

  const visible = useMemo(() => selectedCategory === 'all' ? reports : reports.filter(r => r.category === selectedCategory), [reports, selectedCategory])

  useEffect(() => {
    const layer = markersRef.current
    if (!layer) return
    layer.clearLayers()
    visible.forEach(r => {
      if (!Number.isFinite(Number(r.lat)) || !Number.isFinite(Number(r.lng))) return
      const color = categoryColor[r.category] || categoryColor.other
      const isSelected = r.id === selectedId
      const marker = L.circleMarker([Number(r.lat), Number(r.lng)], {
        radius: (isSelected ? 13 : 9) * markerScale,
        color: isSelected ? '#39283c' : '#ffffff',
        weight: isSelected ? 4 : 3,
        fillColor: color,
        fillOpacity: 1,
        opacity: 1,
        className: isSelected ? 'safety-marker safety-marker-selected' : 'safety-marker',
      })
      const popup = `<div class="map-popup"><b>${safe(r.category?.replaceAll('_',' '))}</b><span>${safe(r.incident_date || '')}</span></div>`
      marker.bindPopup(popup)
      marker.on('click', () => onSelect?.(r))
      marker.addTo(layer)
      if (isSelected) marker.bringToFront()
    })
  }, [visible, onSelect, selectedId, markerScale])

  return <div className="map-frame"><div ref={containerRef} className="map-canvas" aria-label="Interactive map of approved safety reports in Almaty" /></div>
}
