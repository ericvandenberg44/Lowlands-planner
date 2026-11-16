// De kaartverkoop in je agenda (.ics). Puur en zonder DOM, zodat de regels te
// testen zijn (test/ics.test.js); de app hangt het bestand aan een download.
//
// Tijden gaan als UTC het bestand in: lowlands.nl noemt de verkoop in
// Europe/Amsterdam, en met een vaste UTC-waarde klopt de afspraak op elke
// telefoon zonder dat er een tijdzoneblok mee hoeft. Zonder tijd wordt het een
// afspraak voor de hele dag, zonder alarm — een uur dat er niet is, valt niet te
// wekken.

import { OFFICIAL_TICKETS_URL } from './tickets.js'

// Een uur en tien minuten vooraf: genoeg tijd om wakker te worden, in te loggen
// en in de wachtrij te staan voordat de verkoop opengaat.
export const SALE_ALARM_MINUTES = 70

const pad = (value) => String(value).padStart(2, '0')

// De klok van Amsterdam op een UTC-moment, teruggelezen als UTC. Het verschil is
// de zomertijd van dat moment, en dat scheelt in de zomer een uur.
function amsterdamOffsetMs(ms) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Amsterdam',
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(ms))
  const at = (type) => Number(parts.find((part) => part.type === type).value)
  const clock = Date.UTC(at('year'), at('month') - 1, at('day'), at('hour') % 24, at('minute'), at('second'))
  return clock - Math.floor(ms / 1000) * 1000
}

// "2027-02-06" → "20270206", en niets als het geen datum is.
function icsDay(date) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date || ''))
  return match ? `${match[1]}${match[2]}${match[3]}` : ''
}

function nextDay(stamp) {
  const day = new Date(
    Date.UTC(Number(stamp.slice(0, 4)), Number(stamp.slice(4, 6)) - 1, Number(stamp.slice(6, 8)) + 1),
  )
  return `${day.getUTCFullYear()}${pad(day.getUTCMonth() + 1)}${pad(day.getUTCDate())}`
}

function icsStamp(ms) {
  const date = new Date(ms)
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(
    date.getUTCHours(),
  )}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
}

// Het verkoopmoment in UTC. Zonder tijd is het middernacht UTC — alleen een
// rekenwaarde om de datum te controleren, want dan gaat de afspraak als hele dag
// het bestand in.
export function saleStartUtc(date, time) {
  const stamp = icsDay(date)
  if (!stamp) return null
  const clock = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(time || ''))
  const base = Date.UTC(
    Number(stamp.slice(0, 4)),
    Number(stamp.slice(4, 6)) - 1,
    Number(stamp.slice(6, 8)),
    clock ? Number(clock[1]) : 0,
    clock ? Number(clock[2]) : 0,
  )
  // 30 februari bestaat niet: dan blijft er niets over om in de agenda te zetten.
  const check = new Date(base)
  if (`${check.getUTCFullYear()}${pad(check.getUTCMonth() + 1)}${pad(check.getUTCDate())}` !== stamp) return null
  if (!clock) return base
  // Twee stappen, want de zomertijd kan op deze dag net omgaan.
  return base - amsterdamOffsetMs(base - amsterdamOffsetMs(base))
}

// Tekst in een agenda-veld: komma's, puntkomma's en regeleindes moeten ontsnapt,
// anders leest de agenda ze als scheidingsteken.
const field = (value) =>
  String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n')

// Regels mogen niet langer zijn dan 75 tekens; een vervolgregel begint met een
// spatie. 60 houdt ruimte over voor accenten, die in utf-8 twee bytes zijn.
function fold(line) {
  if (line.length <= 60) return line
  const parts = []
  for (let at = 0; at < line.length; at += 60) parts.push(`${at ? ' ' : ''}${line.slice(at, at + 60)}`)
  return parts.join('\r\n')
}

function alarmTrigger(minutes) {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return `-PT${hours ? `${hours}H` : ''}${rest ? `${rest}M` : ''}`
}

// De afspraak zelf. Leeg als er geen leesbare datum is, zodat de app niets
// aanbiedt in plaats van een lege agenda-afspraak.
export function saleIcs(sale, nowMs = Date.now()) {
  const stamp = icsDay(sale && sale.date)
  const start = saleStartUtc(sale && sale.date, sale && sale.time)
  if (!stamp || start === null) return ''
  const time = /^([01]\d|2[0-3]):[0-5]\d$/.test(String((sale && sale.time) || '')) ? String(sale.time) : ''
  const edition = stamp.slice(0, 4)
  const summary = `Kaartverkoop Lowlands ${edition}`
  const source = String((sale && sale.source) || '').trim()
  const description = time
    ? [`De kaartverkoop begint om ${time} (Europe/Amsterdam) via Ticketmaster.`, source].filter(Boolean).join(' ')
    : [`De kaartverkoop begint deze dag: lowlands.nl noemt nog geen tijd.`, source].filter(Boolean).join(' ')
  const hours = Math.floor(SALE_ALARM_MINUTES / 60)
  const minutes = SALE_ALARM_MINUTES % 60

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Lowlands Planner//Kaartverkoop//NL',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:kaartverkoop-${edition}@lowlands-planner`,
    `DTSTAMP:${icsStamp(nowMs)}`,
  ]
  // Zonder tijd een hele-dag-afspraak; de einddatum is de volgende dag, want die
  // telt in de agenda niet mee. Met tijd geen eindtijd: wanneer de verkoop stopt
  // weet niemand, en dat verzint de app niet.
  if (time) lines.push(`DTSTART:${icsStamp(start)}`)
  else lines.push(`DTSTART;VALUE=DATE:${stamp}`, `DTEND;VALUE=DATE:${nextDay(stamp)}`)
  lines.push(`SUMMARY:${field(summary)}`, `DESCRIPTION:${field(description)}`)
  if (sale && sale.url) lines.push(`URL:${sale.url}`)
  else lines.push(`URL:${OFFICIAL_TICKETS_URL}`)
  if (time) {
    lines.push(
      'BEGIN:VALARM',
      `TRIGGER:${alarmTrigger(SALE_ALARM_MINUTES)}`,
      'ACTION:DISPLAY',
      `DESCRIPTION:${field(`${summary} begint over ${hours} uur en ${minutes} minuten`)}`,
      'END:VALARM',
    )
  }
  lines.push('END:VEVENT', 'END:VCALENDAR')
  return `${lines.map(fold).join('\r\n')}\r\n`
}

export function icsFilename(date) {
  const stamp = icsDay(date)
  return `lowlands-kaartverkoop-${stamp ? stamp.slice(0, 4) : 'agenda'}.ics`
}
