// Loopklok voor op het terrein. Je tikt bij het ene podium op start en bij het
// andere op aankomst; die tijd is een eigen meting van de overstap en gaat dus
// niet via de kaart of een aanname.
//
// Puur en zonder DOM, zodat de rekenkundige kant los te testen is
// (test/walkclock.test.js).

export const WALK_CLOCK_KEY = 'll27:walk'

// Korter dan dit is geen loopmeting maar een misklik.
export const MIN_WALK_SECONDS = 15

// Het festival staat in Biddinghuizen; de dag van een wandeling is de dag daar,
// niet die in UTC. Een wandeling van 00:30 plaatselijke tijd valt in UTC nog op
// de dag ervoor, en zo'n wandeling hoort gewoon bij de nieuwe dag.
export const FESTIVAL_TZ = 'Europe/Amsterdam'

export function walkDay(value, timeZone = FESTIVAL_TZ) {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const parts = () =>
    new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date)
  let year, month, day
  try {
    for (const part of parts()) {
      if (part.type === 'year') year = part.value
      if (part.type === 'month') month = part.value
      if (part.type === 'day') day = part.value
    }
  } catch {
    year = String(date.getFullYear())
    month = String(date.getMonth() + 1).padStart(2, '0')
    day = String(date.getDate()).padStart(2, '0')
  }
  return year && month && day ? `${year}-${month}-${day}` : ''
}

// Wat je op één dag gelopen hebt, met de festivaldag als grens.
export function walkedToday(walks, now = Date.now()) {
  const today = walkDay(now)
  if (!today || !Array.isArray(walks)) return 0
  return walks
    .filter((w) => w && walkDay(w.started_at) === today)
    .reduce((sum, w) => sum + Number(w.meters || 0), 0)
}

export function startWalk(from, startedAt) {
  if (!from || !Number.isFinite(startedAt)) return null
  return { from, startedAt, to: null, stoppedAt: null }
}

export function stopWalk(walk, to, stoppedAt) {
  if (!walk || !walk.from || !to) return null
  if (to === walk.from) return null
  if (!Number.isFinite(stoppedAt) || stoppedAt < walk.startedAt) return null
  return { ...walk, to, stoppedAt }
}

// Verstreken seconden: tot de aankomst, of tot nu zolang de klok loopt.
export function walkSeconds(walk, nowMs = Date.now()) {
  if (!walk || !Number.isFinite(walk.startedAt)) return null
  const end = walk.stoppedAt == null ? nowMs : walk.stoppedAt
  if (!Number.isFinite(end)) return null
  const seconds = Math.round((end - walk.startedAt) / 1000)
  return seconds >= 0 ? seconds : null
}

// 0:42, 12:05 of 1:03:20 — nooit een tijd die je voor iets anders aanziet.
export function clockText(seconds) {
  if (seconds == null || !Number.isFinite(seconds)) return '—'
  const total = Math.max(0, Math.round(seconds))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const rest = total % 60
  const mmss = `${minutes}:${String(rest).padStart(2, '0')}`
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}` : mmss
}

// De gemeten tijd in hele minuten, zoals de app overal met looptijden rekent.
// Te korte metingen leveren null: dan is er niets eerlijks te bewaren.
export function measuredMinutes(seconds) {
  if (seconds == null || !Number.isFinite(seconds)) return null
  if (seconds < MIN_WALK_SECONDS) return null
  return Math.max(1, Math.round(seconds / 60))
}

// Wat er in de opslag mag staan: alleen een meting met een vertrekpunt en een
// begintijd. Een halve of vervuilde regel telt niet mee.
export function validWalk(walk) {
  if (!walk || typeof walk !== 'object') return null
  if (typeof walk.from !== 'string' || !walk.from) return null
  if (!Number.isFinite(Number(walk.startedAt))) return null
  const startedAt = Number(walk.startedAt)
  const stoppedAt = Number(walk.stoppedAt)
  if (walk.stoppedAt != null) {
    if (!Number.isFinite(stoppedAt) || stoppedAt < startedAt) return { from: walk.from, startedAt, to: null, stoppedAt: null }
    if (typeof walk.to !== 'string' || !walk.to || walk.to === walk.from) {
      return { from: walk.from, startedAt, to: null, stoppedAt: null }
    }
    return { from: walk.from, startedAt, to: walk.to, stoppedAt }
  }
  return { from: walk.from, startedAt, to: null, stoppedAt: null }
}
