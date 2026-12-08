// Wat de Home-pagina bovenaan zet, volgt de kalender. Puur en zonder DOM,
// zodat de grenzen te testen zijn (test/home-plan.test.js):
// - de kaartverkoop verdwijnt pas als de verkoop volgens lowlands.nl begonnen
//   is, niet als alleen de schatting voorbij is;
// - de aftelling gaat naar het echte begin: vrijdag 10:00 op de eerste dag;
// - in de laatste week horen het weer en de trein bovenaan;
// - vanaf de eerste festivaldag staan de wijzigingen in de programmering
//   direct onder het weer.

import { officialFromState, saleMoment } from './tickets.js'

// Lowlands begint op vrijdag om 10:00; de datum komt uit de editie. Augustus
// valt in CEST (+02:00).
const START_TIME = '10:00:00'
const UTC_OFFSET = '+02:00'
const WEEK_BEFORE_MS = 7 * 86400000

function stamp(date, time) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) return null
  const ms = Date.parse(`${date}T${time}${UTC_OFFSET}`)
  return Number.isFinite(ms) ? ms : null
}

// De aftelling in gewone taal. Ver weg telt hij in dagen; in de laatste week
// komen de uren erbij, en op de dag zelf de minuten. Nooit een tijd die niet
// uit de datum volgt.
export function startCountdown(startDate, now = Date.now()) {
  const target = stamp(startDate, START_TIME)
  if (target === null) return null
  const diff = target - Number(now)
  if (diff <= 0) return { started: true, text: 'Het is nu' }
  const days = Math.floor(diff / 86400000)
  const hours = Math.floor((diff % 86400000) / 3600000)
  const minutes = Math.floor((diff % 3600000) / 60000)
  let text
  if (days >= 7) text = `Nog ${days} ${days === 1 ? 'dag' : 'dagen'}`
  else if (days >= 1) text = `Nog ${days} ${days === 1 ? 'dag' : 'dagen'}${hours ? ` en ${hours} uur` : ''}`
  else if (hours >= 1) text = `Nog ${hours} uur${minutes ? ` en ${minutes} min` : ''}`
  else text = minutes >= 1 ? `Nog ${minutes} min` : 'Het begint nu'
  return { started: false, text }
}

// Alleen een bevestigde verkoopdatum laat de kaart verdwijnen. Is de datum nog
// een schatting, dan blijft de kaart eerlijk staan — ook als die schatting
// inmiddels voorbij is.
function saleStarted(sale, now) {
  const official = officialFromState(sale)
  if (!official) return false
  const moment = saleMoment(official)
  return moment !== null && Number(now) >= moment
}

export function homeStage({ startDate, endDate, sale, now = Date.now() } = {}) {
  const start = stamp(startDate, START_TIME)
  const dayStart = stamp(startDate, '00:00:00')
  const end = stamp(endDate, '23:59:59')
  const time = Number(now)
  return {
    saleStarted: saleStarted(sale, time),
    weekBefore: start !== null && time >= start - WEEK_BEFORE_MS && time < start,
    programNews: dayStart !== null && end !== null && time >= dayStart && time <= end,
  }
}
