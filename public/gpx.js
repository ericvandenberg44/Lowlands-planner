// Leest een GPX-bestand van een wandeling: de tijd tussen het eerste en laatste
// punt, en de afstand over de punten. Puur en zonder DOM, zodat het te testen is
// zonder browser (test/gpx.test.js).
//
// We bewaren alleen die twee getallen, niet het spoor: een GPX van een festival-
// dag zegt meer over waar je was dan nodig is voor een looptijd.

const EARTH_RADIUS_METERS = 6371000

const toRadians = (degrees) => (degrees * Math.PI) / 180

export function haversineMeters(a, b) {
  if (!a || !b) return 0
  const dLat = toRadians(b.lat - a.lat)
  const dLon = toRadians(b.lon - a.lon)
  const lat1 = toRadians(a.lat)
  const lat2 = toRadians(b.lat)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(h))
}

const number = (value) => {
  const parsed = Number(String(value).replace(',', '.'))
  return Number.isFinite(parsed) ? parsed : null
}

// Punten uit <trkpt> (en <rtept>, voor routebestanden): lat/lon en de tijd.
export function gpxPoints(xml) {
  if (typeof xml !== 'string') return []
  const points = []
  const blocks = xml.match(/<(trkpt|rtept|wpt)\b[^>]*>[\s\S]*?<\/\1>/gi) || []
  for (const block of blocks) {
    const open = block.slice(0, block.indexOf('>') + 1)
    const lat = number((open.match(/\blat\s*=\s*"([^"]+)"/i) || [])[1])
    const lon = number((open.match(/\blon\s*=\s*"([^"]+)"/i) || [])[1])
    if (lat == null || lon == null) continue
    if (Math.abs(lat) > 90 || Math.abs(lon) > 180) continue
    const time = (block.match(/<time>\s*([^<]+?)\s*<\/time>/i) || [])[1]
    const at = time ? Date.parse(time) : NaN
    points.push({ lat, lon, at: Number.isFinite(at) ? at : null })
  }
  return points
}

// Het resultaat: afstand in meters en de verstreken tijd in seconden. Zonder
// twee punten of zonder tijdsstempels is het geen meting (null).
export function parseGpx(xml) {
  const points = gpxPoints(xml)
  if (points.length < 2) return null

  let meters = 0
  for (let i = 1; i < points.length; i += 1) {
    const step = haversineMeters(points[i - 1], points[i])
    // Een sprong van meer dan een kilometer is geen wandeling maar een gat in
    // de gps; die telt niet mee in de afstand.
    if (step <= 1000) meters += step
  }

  const timed = points.filter((point) => point.at != null)
  const startedAt = timed.length ? timed[0].at : null
  const endedAt = timed.length ? timed[timed.length - 1].at : null
  const seconds = startedAt != null && endedAt != null ? Math.round((endedAt - startedAt) / 1000) : null

  return {
    points: points.length,
    meters: Math.round(meters),
    seconds: seconds != null && seconds >= 0 ? seconds : null,
    startedAt: startedAt != null ? new Date(startedAt).toISOString() : null,
    endedAt: endedAt != null ? new Date(endedAt).toISOString() : null,
  }
}
