// Vertrekadvies: wanneer moet je weg om op tijd bij je volgende gekozen optreden
// te zijn? Loopsnelheid 3 km/u = 50 meter per minuut, zoals overal in de app.
//
// Puur en zonder DOM, zodat de rekensom los te testen is (test/leave.test.js).

import { TENT } from './places.js'

export const WALK_METERS_PER_MINUTE = 50

export function travelMinutes(meters) {
  if (meters == null) return null
  const value = Number(meters)
  if (!Number.isFinite(value) || value < 0) return null
  if (value === 0) return 0
  return Math.max(1, Math.round(value / WALK_METERS_PER_MINUTE))
}

// De rij van een plekkenpaar: een eigen meting gaat voor de kaartafstand. De id
// hoort gesorteerd te zijn, maar een rij die in reisvolgorde is opgeslagen
// (bravo|alpha) is dezelfde meting — die mag niet als "via" langs een omweg
// worden gelezen.
function routeRow(routes, from, to) {
  const id = [from, to].sort().join('|')
  const rows = (routes || []).filter((row) => {
    if (!row) return false
    if (row.id === id) return true
    return Boolean(row.from_stage && row.to_stage && [row.from_stage, row.to_stage].sort().join('|') === id)
  })
  if (!rows.length) return null
  return rows.find((row) => row.source !== 'kaart') || rows[0]
}

function rowMeters(row) {
  return row.meters == null ? Math.round(Number(row.minutes) * WALK_METERS_PER_MINUTE) : Number(row.meters)
}

// Afstand tussen twee podia: een eigen meting gaat voor de kaartafstand, en
// staat het podium niet op de plattegrond, dan is er geen afstand (null).
// Stilstaan op hetzelfde podium kost geen looptijd.
export function routeMetersBetween(routes, from, to) {
  if (!from || !to) return null
  if (from === to) return 0
  const row = routeRow(routes, from, to)
  return row ? rowMeters(row) : null
}

// Meer dan drie gemeten stukken achter elkaar is geen route meer maar een gok.
export const MAX_HOPS = 3

// De route tussen twee plekken: één meting als die er is, anders de som van de
// gemeten stukken via een tussenplek — bijvoorbeeld van de tent naar de ingang
// en van daar het terrein op. Elk stuk is een echte meting, dus de som is dat
// ook; `via` noemt de tussenplekken en `measures` hoeveel metingen erin zitten.
// Zonder aaneengesloten gemeten stukken is er geen route (null): dan verzint de
// app er geen afstand bij.
export function routePath(routes, from, to) {
  if (!from || !to) return null
  if (from === to) return { meters: 0, hops: [], via: [], kind: 'same', measures: 0 }

  const row = routeRow(routes, from, to)
  if (row) {
    const meters = rowMeters(row)
    return {
      meters,
      hops: [{ from, to, meters, source: row.source || 'zelf', measures: Number(row.measures) || 1 }],
      via: [],
      kind: 'direct',
      measures: 1,
    }
  }

  // Burenlijst van alle gemeten stukken, in beide richtingen.
  const graph = new Map()
  const link = (a, b, meters, source, measures) => {
    if (!graph.has(a)) graph.set(a, [])
    graph.get(a).push({ from: a, to: b, meters, source, measures })
  }
  for (const other of routes || []) {
    if (!other || !other.id) continue
    const [a, b] = String(other.id).split('|')
    if (!a || !b || a === b) continue
    const meters = rowMeters(other)
    if (!Number.isFinite(meters) || meters <= 0) continue
    const measures = Number(other.measures) || 1
    link(a, b, meters, other.source || 'zelf', measures)
    link(b, a, meters, other.source || 'zelf', measures)
  }

  // Kortste bekende route, met een grens op het aantal stukken.
  const best = new Map([[from, { meters: 0, hops: [] }]])
  const queue = [from]
  while (queue.length) {
    queue.sort((a, b) => best.get(a).meters - best.get(b).meters)
    const node = queue.shift()
    const current = best.get(node)
    if (node === to) break
    if (current.hops.length >= MAX_HOPS) continue
    for (const edge of graph.get(node) || []) {
      const candidate = { meters: current.meters + edge.meters, hops: [...current.hops, edge] }
      const known = best.get(edge.to)
      if (!known || candidate.meters < known.meters) {
        best.set(edge.to, candidate)
        if (!queue.includes(edge.to)) queue.push(edge.to)
      }
    }
  }

  const found = best.get(to)
  if (!found || !found.hops.length) return null
  // Eén stuk is één meting: dat is een directe route, geen som via een tussenplek.
  const direct = found.hops.length === 1
  return {
    meters: found.meters,
    hops: found.hops,
    via: found.hops.slice(0, -1).map((hop) => hop.to),
    kind: direct ? 'direct' : 'via',
    measures: found.hops.length,
  }
}

// Alleen de afstand; de route zelf (en hoeveel metingen erin zitten) komt uit
// routePath.
export function routeMeters(routes, from, to) {
  const path = routePath(routes, from, to)
  return path ? path.meters : null
}

// Wat is er eerlijk te zeggen over de tocht naar het volgende optreden? We kennen
// alleen afstanden tussen plekken die je zelf hebt gemeten (of die van de kaart
// tussen podia). Sta je nog nergens (eerste optreden van de dag), of is de
// afstand vanaf jouw plek niet gemeten, dan is er geen looptijd — en dus ook
// geen vertrektijd. Een kwartier gokken zou een aanname als advies verkopen; dan
// liever geen advies.
export function departureAdvice({ fromStage, toStage, routes }) {
  if (!toStage) return null
  if (!fromStage) return { kind: 'unknown-start', from: null, travel: null, via: [], measures: 0 }
  const path = routePath(routes, fromStage, toStage)
  if (!path) return { kind: 'unknown-route', from: fromStage, travel: null, via: [], measures: 0 }
  return {
    kind: path.meters === 0 ? 'same-stage' : 'walk',
    from: fromStage,
    travel: travelMinutes(path.meters),
    // Via welke tussenplek(ken) de som loopt, en uit hoeveel metingen hij bestaat.
    via: path.via,
    measures: path.measures,
  }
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
