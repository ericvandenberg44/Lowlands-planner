// Loopklok voor op het terrein. Je tikt bij het ene podium op start en bij het
// andere op aankomst; die tijd is een eigen meting van de overstap en gaat dus
// niet via de kaart of een aanname.
//
// Puur en zonder DOM, zodat de rekenkundige kant los te testen is
// (test/walkclock.test.js).

export const WALK_CLOCK_KEY = 'll27:walk'

// Korter dan dit is geen loopmeting maar een misklik.
export const MIN_WALK_SECONDS = 15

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
