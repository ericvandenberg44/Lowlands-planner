// Plekken op de plattegrond: wc's, ehbo, eten, kramen en een vaste
// afspreekplaats. Ze staan — net als de podia — in kaartpixels, zodat de afstand
// met dezelfde schaal en dezelfde 3 km/u rekent als de overstappen.
//
// Puur en zonder DOM, zodat het te testen is (test/spots.test.js) en de Worker
// dezelfde soorten en grenzen gebruikt als de app.

export const MAP_WIDTH = 2560
export const MAP_HEIGHT = 2560

// Eén echte meting zette de kaart op 0,4181 meter per pixel (Heineken ↔ Alpha =
// 602 m). De herijking van de schaal (settings.map_scale) komt daar bovenop.
export const METERS_PER_PIXEL = 0.4181

export const SPOT_KINDS = [
  { id: 'wc', label: 'WC', icon: '🚻' },
  { id: 'ehbo', label: 'EHBO', icon: '➕' },
  { id: 'eten', label: 'Eten', icon: '🍟' },
  { id: 'kraam', label: 'Kraam', icon: '🛍️' },
  { id: 'afspraak', label: 'Afspreekplek', icon: '📍' },
]

export function spotKind(id) {
  return SPOT_KINDS.find((kind) => kind.id === id) || null
}

// Wat er op de kaart en in de lijst komt te staan: de eigen naam als er een is,
// anders het soort. Nooit een verzonnen naam.
export function spotLabel(spot) {
  const kind = spotKind(spot && spot.kind)
  const name = String((spot && spot.name) || '').trim()
  if (name) return name
  return kind ? kind.label : 'Plek'
}

export function spotIcon(spot) {
  const kind = spotKind(spot && spot.kind)
  return kind ? kind.icon : '📍'
}

// Afstand in kaartpixels tussen twee punten ({x, y}).
export function pixelDistance(a, b) {
  if (!a || !b) return null
  const px = Number(a.x)
  const py = Number(a.y)
  const qx = Number(b.x)
  const qy = Number(b.y)
  if (![px, py, qx, qy].every((value) => Number.isFinite(value))) return null
  return Math.hypot(px - qx, py - qy)
}

// Meters over de kaart, afgerond op 10 m zoals de afstanden tussen de podia.
export function metersOnMap(a, b, metersPerPixel = METERS_PER_PIXEL) {
  const px = pixelDistance(a, b)
  const scale = Number(metersPerPixel)
  if (px == null || !Number.isFinite(scale) || scale <= 0) return null
  return Math.max(10, Math.round((px * scale) / 10) * 10)
}

// Dezelfde snelheid als de rest van de app: 3 km/u, dus 50 meter per minuut.
export function walkMinutesFor(meters) {
  const value = Number(meters)
  if (!Number.isFinite(value) || value <= 0) return null
  return Math.max(1, Math.round(value / 50))
}

// Ligt een tik binnen de kaart? Buiten de afbeelding bewaren we niets.
export function insideMap(x, y) {
  const px = Number(x)
  const py = Number(y)
  return (
    Number.isFinite(px) &&
    Number.isFinite(py) &&
    px >= 0 &&
    py >= 0 &&
    px <= MAP_WIDTH &&
    py <= MAP_HEIGHT
  )
}
