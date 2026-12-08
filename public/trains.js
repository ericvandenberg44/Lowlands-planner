// De trein op vrijdagochtend van Zutphen naar Lelystad Centrum. Bron:
// Transitous, een openbare reisplanner op open ov-data (OpenOV NL) die geen
// sleutel vraagt. De tijden komen uit die bron; de app verzint er niets bij.
//
// Puur en zonder DOM, zodat het lezen van de reisadviezen te testen is
// (test/trains.test.js). De coördinaten van de haltes komen uit dezelfde bron.

export const TRAIN_STOPS = {
  from: { id: 'nl-OpenOV_stoparea:18004', name: 'Zutphen' },
  to: { id: 'nl-OpenOV_stoparea:18006', name: 'Lelystad Centrum' },
}

export const TRAINS_SOURCE = {
  label: 'Transitous',
  detail: 'open ov-data (OpenOV NL)',
  url: 'https://transitous.org/',
}

export const TRAINS_PLAN_URL = 'https://api.transitous.org/api/v1/plan'
export const TRAINS_CACHE_KEY = 'll27:trains'
export const TRAINS_FRESH_MS = 6 * 60 * 60 * 1000

// De ochtend loopt van 05:00 tot 12:00 plaatselijke tijd. Dat is het venster
// waarin de reis valt, geen beweerde vertrektijd.
export const TRAIN_WINDOW = { from: '05:00', to: '12:00' }

function isDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))
}

// 05:00 in augustus is CEST (+02:00); de API werkt met UTC.
function windowStart(date) {
  if (!isDate(date)) return null
  const ms = Date.parse(`${date}T${TRAIN_WINDOW.from}:00+02:00`)
  return Number.isFinite(ms) ? new Date(ms) : null
}

export function trainPlanUrl(startDate) {
  const start = windowStart(startDate)
  if (!start) return ''
  const params = new URLSearchParams({
    fromPlace: TRAIN_STOPS.from.id,
    toPlace: TRAIN_STOPS.to.id,
    time: start.toISOString(),
    numItineraries: '6',
  })
  return `${TRAINS_PLAN_URL}?${params.toString()}`
}

// Dezelfde reisplanner als link, voor als de bron niets geeft of je zelf wilt
// kijken. 07:00 is het vertrekpunt van de zoekopdracht, geen treintijd.
export function nsPlannerUrl(startDate) {
  if (!isDate(startDate)) return 'https://www.ns.nl/reisplanner'
  return `https://www.ns.nl/reisplanner/#/?vertrek=Zutphen&vertrektype=treinstation&aankomst=Lelystad%20Centrum&aankomsttype=treinstation&type=vertrek&tijd=${startDate}T07:00`
}

// Tijden in de tijdzone van de reiziger op het perron, niet in UTC.
export function trainClock(iso) {
  const ms = Date.parse(iso)
  if (!Number.isFinite(ms)) return ''
  return new Intl.DateTimeFormat('nl-NL', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Europe/Amsterdam',
  }).format(new Date(ms))
}

function isRail(leg) {
  return Boolean(leg && leg.mode) && !['WALK', 'BIKE', 'CAR', 'SCOOTER'].includes(leg.mode)
}

// De reisadviezen uit de bron: vertrek en aankomst van de treindelen, de
// overstapstations en de lijnen. Een reis met een vervallen treindeel telt
// niet mee, en alleen vertrekken binnen het ochtendvenster blijven staan.
export function trainTrips(payload, { max = 5, from = TRAIN_WINDOW.from, to = TRAIN_WINDOW.to } = {}) {
  const list = Array.isArray(payload && payload.itineraries) ? payload.itineraries : []
  const trips = []
  for (const itinerary of list) {
    const legs = (itinerary && Array.isArray(itinerary.legs) ? itinerary.legs : []).filter(isRail)
    if (!legs.length) continue
    if (legs.some((leg) => leg.cancelled)) continue
    const first = legs[0]
    const last = legs[legs.length - 1]
    if (!first.startTime || !last.endTime) continue
    const departure = trainClock(first.startTime)
    const arrival = trainClock(last.endTime)
    if (!departure || !arrival || departure < from || departure > to) continue
    const via = [...new Set(legs.slice(0, -1).map((leg) => leg.to && leg.to.name).filter(Boolean))]
    const lines = [...new Set(legs.map((leg) => leg.routeShortName || leg.routeLongName).filter(Boolean))]
    const duration = Number(itinerary.duration)
    trips.push({
      departure,
      arrival,
      via,
      lines,
      transfers: Math.max(0, legs.length - 1),
      minutes: Number.isFinite(duration) ? Math.round(duration / 60) : null,
    })
  }
  const unique = trips.filter(
    (trip, index) => trips.findIndex((other) => other.departure === trip.departure && other.arrival === trip.arrival) === index,
  )
  return unique.sort((a, b) => a.departure.localeCompare(b.departure)).slice(0, max)
}
