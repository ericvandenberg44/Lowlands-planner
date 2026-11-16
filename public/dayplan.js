// De dag als tijdlijn: de gekozen optredens op tijd, met de loopstukken ertussen.
// De looptijd komt alleen uit een afstand die echt bekend is — zelf gemeten, met
// de loopklok, uit een gpx of van de kaart. Ontbreekt die, dan is de overstap
// onbekend en zegt de app dat, in plaats van een tijd te gokken. Puur en zonder
// DOM, zodat de regels los te testen zijn (test/dayplan.test.js).
import { routePath, travelMinutes } from './leave.js'

// Vanaf deze speling is een overstap rustig; daaronder is hij krap.
const COMFORT_MINUTES = 5

// Alleen optredens met een begintijd zijn te plaatsen; de rest hoort niet in een
// tijdlijn maar eronder, als "nog zonder tijd".
function timedActs(acts) {
  return (Array.isArray(acts) ? acts : [])
    .filter((act) => act && act.start_min != null)
    .slice()
    .sort((a, b) => Number(a.start_min) - Number(b.start_min) || Number(a.end_min ?? a.start_min) - Number(b.end_min ?? b.start_min))
}

// Het loopstuk tussen twee optredens. Elke uitkomst zegt eerlijk wat er bekend
// is: een tijd met zijn herkomst, of waarom er geen tijd is.
export function walkStep(prev, next, routes) {
  const from = prev.stage_id || null
  const to = next.stage_id || null
  const base = { prev, next, from, to }
  if (from && to && from === to) {
    // Zelfde podium: geen loopstuk. Botsen ze in tijd, dan is het wél een overlap —
    // dat mag de tijdlijn niet verzwijgen omdat er niet gelopen hoeft te worden.
    const clash = prev.end_min != null && Number(next.start_min) < Number(prev.end_min)
    return { ...base, kind: clash ? 'overlap' : 'same' }
  }
  // Alleen de eindtijd kan ontbreken: dayTimeline laat optredens zonder begintijd
  // weg, dus die komen hier nooit binnen.
  if (prev.end_min == null) return { ...base, kind: 'unknown-end' }
  if (!from || !to) return { ...base, kind: 'unknown-stage' }
  const gap = Number(next.start_min) - Number(prev.end_min)
  // De route kent ook de weg via een tussenplek (bijvoorbeeld de ingang); het
  // pad reist mee zodat de kaart kan zeggen via welke plek en hoeveel metingen.
  const path = routePath(routes, from, to)
  if (!path) return { ...base, kind: 'unknown', gap }
  const travel = travelMinutes(path.meters)
  const slack = gap - travel
  const kind = gap < 0 ? 'overlap' : slack < 0 ? 'late' : slack < COMFORT_MINUTES ? 'tight' : 'ok'
  return { ...base, kind, gap, travel, slack, path }
}

export function dayTimeline({ acts = [], routes = [] }) {
  const list = timedActs(acts)
  const steps = []
  for (let index = 0; index < list.length; index += 1) {
    steps.push({ kind: 'act', act: list[index] })
    const next = list[index + 1]
    if (next) steps.push(walkStep(list[index], next, routes))
  }
  return steps
}

// Op welke dagen gaat er een overstap mis, en hoeveel per dag? Een teller zonder
// dagen zegt niet waar je moet kijken; de tijdlijn van die dag laat de overstap
// zelf zien. Puur, zodat het los te testen is.
export function walkDaySummary(issues) {
  const out = []
  for (const issue of issues || []) {
    const day = Number(issue && issue.next && issue.next.day)
    if (!day) continue
    const row = out.find((entry) => entry.day === day)
    if (row) row.count += 1
    else out.push({ day, count: 1 })
  }
  return out.sort((a, b) => a.day - b.day)
}
