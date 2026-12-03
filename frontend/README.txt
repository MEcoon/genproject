BeSafe Analytics Map Upgrade

Replace:
- frontend/src/Admin.jsx
- frontend/src/admin-dashboard.css

What changed:
- Adaptive 5x6 aggregation grid based on the actual coordinate footprint.
- Aggregated cells require at least 2 reports; raw individual coordinates are never drawn.
- Map display toggle: Density / Clusters.
- Map automatically fits the report coordinate bounds.
- Geographic map occupies a full-width row.
- Overview category breakdown shows all categories instead of only the first five.

No new dependencies. Leaflet is already present in package.json.
