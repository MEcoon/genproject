import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

const ALMATY = [43.238, 76.945]
export default function PickerMap({ onChange, position }) {
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const markerRef = useRef(null)
  const callbackRef = useRef(onChange)
  callbackRef.current = onChange

  useEffect(() => {
    const map = L.map(containerRef.current, { scrollWheelZoom: false }).setView(ALMATY, 12)
    
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '&copy; OpenStreetMap contributors',
  maxZoom: 19,
}).addTo(map)

    const icon = L.divIcon({ className: 'besafe-pin', html: '<span></span>', iconSize: [28, 36], iconAnchor: [14, 34] })
    const place = (latlng) => {
      if (!markerRef.current) {
        markerRef.current = L.marker(latlng, { icon, draggable: true }).addTo(map)
        markerRef.current.on('dragend', () => {
          const p = markerRef.current.getLatLng()
          callbackRef.current({ lat: p.lat, lng: p.lng })
        })
      } else markerRef.current.setLatLng(latlng)
      callbackRef.current({ lat: latlng.lat, lng: latlng.lng })
    }
    map.on('click', e => place(e.latlng))
    mapRef.current = map
    return () => { map.remove(); mapRef.current = null; markerRef.current = null }
  }, [])

  useEffect(() => {
    if (position && mapRef.current) {
      const p = L.latLng(position.lat, position.lng)
      if (!markerRef.current) {
        const icon = L.divIcon({ className: 'besafe-pin', html: '<span></span>', iconSize: [28, 36], iconAnchor: [14, 34] })
        markerRef.current = L.marker(p, { icon, draggable: true }).addTo(mapRef.current)
        markerRef.current.on('dragend', () => {
          const v = markerRef.current.getLatLng()
          callbackRef.current({ lat: v.lat, lng: v.lng })
        })
      } else markerRef.current.setLatLng(p)
    }
  }, [position])

  return <div ref={containerRef} className="map-canvas picker-canvas" aria-label="Choose a location on the map" />
}
