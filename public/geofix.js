// Check-ins met de telefoon-gps: één meting per keer in plaats van de hele
// wandeling opnemen. Dat kost bijna geen accu en werkt op het moment dat je je
// telefoon toch pakt. De tijd van de loopklok is en blijft de meting; de gps
// geeft alleen de plek.
//
// Puur en zonder DOM, zodat de verwerking los te testen is (test/geofix.test.js).

// Waar de opslag van de punten staat (per toestel; delen komt later).
export const GEO_POINTS_KEY = 'll27:points'

// Onder de 30 m is een fix goed genoeg om een plek van te maken; boven de 60 m
// is het natte vingerwerk en zeg je dat liever eerlijk.
export const GOOD_ACCURACY = 30
export const OK_ACCURACY = 60

// Slechter dan dit is geen plek maar een gok; zo'n meting gooien we weg.
export const MAX_FIX_ACCURACY = 200

// Eén gps-meting uit de browser omzetten naar iets bruikbaars. Onbruikbare
// waarden (geen coördinaten, verkeerde breedtegraad, veel te onnauwkeurig)
// geven null: dan is er niets gemeten en dus ook niets om te bewaren.
export function readFix(position) {
  if (!position || !position.coords) return null
  const lat = Number(position.coords.latitude)
  const lon = Number(position.coords.longitude)
  const rawAccuracy = Number(position.coords.accuracy)
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) return null
  if (!Number.isFinite(lon) || lon < -180 || lon > 180) return null
  if (!Number.isFinite(rawAccuracy) || rawAccuracy <= 0 || rawAccuracy > MAX_FIX_ACCURACY) return null
  const timestamp = Number(position.timestamp)
  return {
    lat,
    lon,
    // Naar boven afronden: 24,4 m is geen 24 m.
    accuracy: Math.max(Math.ceil(rawAccuracy), 1),
    at: Number.isFinite(timestamp) && timestamp > 0 ? timestamp : null,
  }
}

// Hoeveel vertrouwen geeft deze meting? Gewone taal, want dat is wat je op het
// terrein wilt lezen.
export function fixQuality(accuracy) {
  if (!Number.isFinite(accuracy) || accuracy <= 0) return 'onbekend'
  if (accuracy <= GOOD_ACCURACY) return 'goed'
  if (accuracy <= OK_ACCURACY) return 'redelijk'
  return 'zwak'
}

export function accuracyText(accuracy) {
  if (!Number.isFinite(accuracy) || accuracy <= 0) return 'onbekende nauwkeurigheid'
  const meters = Math.max(Math.ceil(accuracy), 1)
  const quality = fixQuality(meters)
  if (quality === 'zwak') return `± ${meters} m — zwak`
  return `± ${meters} m — ${quality}`
}

// Hemelsbrede afstand tussen twee punten, in meter. Let op de naam: dit is
// NIET de gelopen route. Op een terrein met hekken en paden is de echte weg
// langer, dus deze waarde mag nooit als wandelafstand in de app staan.
export function straightLineMeters(a, b) {
  if (!a || !b) return null
  const lat1 = Number(a.lat)
  const lon1 = Number(a.lon)
  const lat2 = Number(b.lat)
  const lon2 = Number(b.lon)
  if (![lat1, lon1, lat2, lon2].every((value) => Number.isFinite(value))) return null
  const R = 6371000
  const toRad = (deg) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2)
  return Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(h))))
}

// De tent terugvinden: binnen deze straal sta je er volgens de app.
export const TENT_RADIUS = 5

// Hoe ver is de tent, en mag je zeggen dat je er bent? De afstand is
// hemelsbreed en de gps liegt er een paar meter naast, dus bij een magere
// meting zeggen we niet harder "je bent er" dan we weten.
export function tentState({ tent, fix, previousMeters = null, radius = TENT_RADIUS }) {
  if (!tent) return { kind: 'no-tent' }
  if (!fix) return { kind: 'no-fix' }
  const meters = straightLineMeters(tent, fix)
  if (meters == null) return { kind: 'no-fix' }
  const accuracy = Math.max(Number(fix.accuracy) || 0, Number(tent.accuracy) || 0)
  // Binnen een meter of één verandering van richting is geen beweging.
  const trend =
    previousMeters == null
      ? null
      : meters < Number(previousMeters) - 1
        ? 'closer'
        : meters > Number(previousMeters) + 1
          ? 'farther'
          : 'same'
  const certain = accuracy <= radius * 2
  return { kind: meters <= radius ? 'here' : 'near', meters, accuracy, certain, trend, radius }
}

// Een nieuwe meting weegt mee naar hoe nauwkeurig hij is; een meting van 8 m
// telt dus veel zwaarder dan een van 80 m. De onzekerheid van het gemiddelde
// wordt nooit beter dan 60% van de beste losse meting: herhaalde metingen op
// dezelfde plek delen immers dezelfde afwijking (staal, gebouwen, publiek).
const weight = (accuracy) => 1 / Math.pow(Math.max(Number(accuracy) || 0, 5), 2)

const validPoint = (point) =>
  point && Number.isFinite(Number(point.lat)) && Number.isFinite(Number(point.lon)) && Number(point.accuracy) > 0
    ? point
    : null

const validFix = (fix) =>
  fix && Number.isFinite(Number(fix.lat)) && Number.isFinite(Number(fix.lon)) && Number(fix.accuracy) > 0
    ? fix
    : null

// Eén plek bijwerken met een nieuwe meting. Geeft altijd een nieuwe punt terug
// (of het oude, als de meting niets toevoegt) plus de reden, zodat de app kan
// uitleggen wat er gebeurde.
export function mergeFix(point, fix) {
  const clean = validFix(fix)
  const current = validPoint(point)
  if (!clean) return { point: current, applied: false, reason: 'ongeldig' }

  if (!current) {
    return {
      point: {
        lat: Number(clean.lat),
        lon: Number(clean.lon),
        accuracy: Math.max(Math.ceil(Number(clean.accuracy)), 1),
        best: Math.max(Math.ceil(Number(clean.accuracy)), 1),
        fixes: 1,
        updatedAt: clean.at || null,
      },
      applied: true,
      reason: 'eerste',
    }
  }

  const accuracy = Number(current.accuracy)
  const known = Math.max(Number(current.fixes) || 1, 1)

  // Een meting ver van een plek die al vaker is gemeten, is bijna altijd een
  // slechte fix (tussen gebouwen, of je stond nog te ver weg). Bij één of twee
  // eerdere metingen weten we nog niet beter en nemen we hem gewoon mee.
  if (known >= 3 && straightLineMeters(current, clean) > Math.max(150, 4 * accuracy)) {
    return { point: current, applied: false, reason: 'te-ver' }
  }

  const w0 = weight(accuracy)
  const w1 = weight(clean.accuracy)
  const combined = 1 / Math.sqrt(w0 + w1)
  const best = Math.min(Number(current.best) || accuracy, Number(clean.accuracy) || accuracy)
  const honest = Math.max(combined, best * 0.6)

  return {
    point: {
      lat: (Number(current.lat) * w0 + Number(clean.lat) * w1) / (w0 + w1),
      lon: (Number(current.lon) * w0 + Number(clean.lon) * w1) / (w0 + w1),
      accuracy: Math.max(Math.ceil(honest), 1),
      best: Math.max(Math.ceil(best), 1),
      fixes: known + 1,
      updatedAt: clean.at || current.updatedAt || null,
    },
    applied: true,
    reason: 'bijgewerkt',
  }
}

// Hetzelfde, maar dan voor de hele opgeslagen verzameling punten per podium of
// plek. Ongewijzigde gevallen geven dezelfde opslag terug, zodat de app niet
// onnodig schrijft.
export function mergePointStore(store, stageId, fix) {
  const current = store && typeof store === 'object' ? store : {}
  if (!stageId) return { store: current, point: null, applied: false, reason: 'geen-plek' }
  const existing = validPoint(current[stageId])
  const result = mergeFix(existing, fix)
  if (!result.applied) return { store: current, point: existing, applied: false, reason: result.reason }
  return { store: { ...current, [stageId]: result.point }, point: result.point, applied: true, reason: result.reason }
}
