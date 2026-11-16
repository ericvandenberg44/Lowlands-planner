// Vertrekadvies: wanneer moet je weg om op tijd bij je volgende gekozen optreden
// te zijn? Loopsnelheid 3 km/u = 50 meter per minuut, zoals overal in de app.
//
// Puur en zonder DOM, zodat de rekensom los te testen is (test/leave.test.js).

import { GATE, TENT } from './places.js'

export const WALK_METERS_PER_MINUTE = 50

export function travelMinutes(meters) {
  if (meters == null) return null
  const value = Number(meters)
  if (!Number.isFinite(value) || value < 0) return null
  if (value === 0) return 0
  return Math.max(1, Math.round(value / WALK_METERS_PER_MINUTE))
}

// Afstand tussen twee podia: een eigen meting gaat voor de kaartafstand, en
// staat het podium niet op de plattegrond, dan is er geen afstand (null).
// Stilstaan op hetzelfde podium kost geen looptijd.
export function routeMetersBetween(routes, from, to) {
  if (!from || !to) return null
  if (from === to) return 0
  const id = [from, to].sort().join('|')
  const rows = (routes || []).filter((row) => row && row.id === id)
  if (!rows.length) return null
  const own = rows.find((row) => row.source !== 'kaart')
  const row = own || rows[0]
  return row.meters == null ? Math.round(Number(row.minutes) * WALK_METERS_PER_MINUTE) : Number(row.meters)
}

// De afstand tussen twee plekken, met de tent als bijzonder geval: van de tent
// loop je eerst naar de ingang en daarna het terrein op. Zijn beide stukken
// gemeten, dan is de som twee echte metingen achter elkaar — geen schatting.
// Zonder die twee metingen is er geen afstand vanaf de tent.
export function routeMeters(routes, from, to) {
  const direct = routeMetersBetween(routes, from, to)
  if (direct != null || from !== TENT || !to) return direct
  const toGate = routeMetersBetween(routes, TENT, GATE)
  const fromGate = routeMetersBetween(routes, GATE, to)
  return toGate != null && fromGate != null ? toGate + fromGate : null
}

// Wat is er eerlijk te zeggen over de tocht naar het volgende optreden? We kennen
// alleen afstanden tussen plekken die je zelf hebt gemeten (of die van de kaart
// tussen podia). Sta je nog nergens (eerste optreden van de dag), of is de
// afstand vanaf jouw plek niet gemeten, dan is er geen looptijd — en dus ook
// geen vertrektijd. Een kwartier gokken zou een aanname als advies verkopen; dan
// liever geen advies.
export function departureAdvice({ fromStage, toStage, routes }) {
  if (!toStage) return null
  if (!fromStage) return { kind: 'unknown-start', from: null, travel: null }
  const meters = routeMeters(routes, fromStage, toStage)
  if (meters == null) return { kind: 'unknown-route', from: fromStage, travel: null }
  return { kind: meters === 0 ? 'same-stage' : 'walk', from: fromStage, travel: travelMinutes(meters) }
}

// Waar je vandaan komt: het optreden dat nu loopt, anders de plek die je zelf
// hebt ingesteld. Zonder die keuze is er eerlijk gezegd geen vertrekpunt.
export function originFor({ actStage, here }) {
  if (actStage) return { place: actStage, source: 'act' }
  if (here && typeof here === 'string') return { place: here, source: 'here' }
  return { place: null, source: 'none' }
}

// Waarom er geen vertrektijd staat. Gewone taal, zonder aanname: de lezer ziet
// meteen wat er ontbreekt (een vertrekpunt of een gemeten afstand).
export function noAdviceNote(advice, stageLabel) {
  if (!advice || advice.travel != null) return null
  if (advice.kind === 'unknown-start') return 'stel in waar je staat, dan weet de app waar je vandaan komt'
  // Vanaf de tent telt de app twee stukken op; ontbreekt er één, dan staat hier
  // welke meting nog mist in plaats van een gegokte tijd.
  if (advice.from === TENT) return `meet eerst de tent → ingang en de ingang → ${stageLabel}`
  return `afstand vanaf ${stageLabel} nog niet bekend`
}

// Het starttijdstip min de looptijd. `minutesUntilLeave` is hoeveel minuten je
// nog hebt voordat je moet lopen; `late` betekent: het is tijd (of te laat).
export function leavePlan({ nowMinute, startMinute, travel }) {
  // Let op: Number(null) is 0, dus lege waarden eerst tot NaN maken.
  const values = [nowMinute, startMinute, travel].map((value) =>
    value == null || value === '' ? NaN : Number(value),
  )
  if (!values.every((value) => Number.isFinite(value)) || values[2] < 0) return null
  const leaveAt = values[1] - values[2]
  return {
    leaveAt,
    minutesUntilLeave: leaveAt - values[0],
    late: leaveAt <= values[0],
  }
}
