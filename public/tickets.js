// Kaartverkoop. De datum voor 2027 is een verwachting: lowlands.nl heeft nog
// niets gemeld. De historie hieronder is het bewijs — elk verkoopmoment met de
// bron erbij. Geen bron, geen regel. Komt er wel een officieel bericht, dan
// komt de datum daaruit (zie `officialFromState`) en zegt de kaart dat.

export const OFFICIAL_TICKETS_URL = 'https://lowlands.nl/tickets/ticketinformatie'

// Het jaar waar de kaartverkoop over gaat. Eén constante voor de app, de
// worker en de nieuwslezer: de verkoop voor een editie ligt in of vlak voor
// dat jaar, dus app en worker hoeven niet elk hun eigen 2027 te onthouden.
export const TICKET_EDITION_YEAR = 2027

// De aangekondigde verkoop: zaterdag 12 december 2026 om 10:00 via
// Ticketmaster. Lowlands bevestigde hem op 7 december 2026 in het bericht
// "Eerste namen en start kaarverkoop". De datum uit het nieuws gaat voor; deze
// constante is dezelfde datum als de app (nog) geen nieuws heeft, zodat de klok
// nooit naar de oude verwachting van februari telt.
export const EXPECTED_SALE = {
  date: '2026-12-12',
  time: '10:00',
  seller: 'Ticketmaster',
  source: {
    title: 'Eerste namen en start kaarverkoop',
    link: 'https://lowlands.nl/updates/eerste-namen-en-start-kaarverkoop/',
    label: 'lowlands.nl, 7 december 2026',
  },
}

// De verkoopmomenten zoals ze echt gemeld zijn. `date` is de openbare verkoop;
// 2021 had er geen (de 2020-kaarten bleven geldig), dus daar staat null.
export const SALE_HISTORY = [
  {
    year: 2019,
    date: '2019-02-02',
    time: '11:00',
    price: 'vanaf €200',
    note: 'Drie dagen, camping en pendelbus inbegrepen.',
    sourceLabel: 'Persbericht Lowlands, februari 2019',
    sourceUrl: 'https://ihouseu.com/lowlands-festival-drops-the-first-wave-of-acts-for-2019/',
  },
  {
    year: 2020,
    date: '2020-02-08',
    time: '11:00',
    note: 'Binnen vijf uur uitverkocht; de editie werd later afgelast.',
    sourceLabel: 'Festival Fans, 4 februari 2020',
    sourceUrl: 'https://festivalfans.nl/lowlands-maakt-eerste-55-namen-bekend',
  },
  {
    year: 2021,
    date: null,
    time: null,
    note: 'Wie een kaart voor 2020 had, hield hem. De laatste 1.500 tickets gingen op donderdag 22 april 2021 weg, in drie seconden.',
    sourceLabel: 'Festileaks, 23 april 2021',
    sourceUrl: 'https://festileaks.com/2021/04/laatste-tickets-lowlands-2021-in-3-seconden-verkocht',
  },
  {
    year: 2022,
    date: '2022-02-12',
    time: '11:00',
    price: '€255 inclusief servicekosten',
    note: 'Eerst op 5 februari een presale voor wie een kaart voor 2020 of 2021 had; de rest ging op 12 februari om 11:00 in de verkoop.',
    sourceLabel: 'Festivalinfo, 1 februari 2022',
    sourceUrl:
      'https://www.festivalinfo.nl/news/50763/Lowlands-bevestigt-eerste-68-namen-zelfs-8-meer-dan-gisteren-gelekt-en-komt-met-informatie-over-voorverkoop',
  },
  {
    year: 2023,
    date: '2023-02-04',
    time: '11:00',
    price: '€300',
    note: 'Binnen twintig minuten uitverkocht, met ruim 100.000 mensen in de wachtrij.',
    sourceLabel: 'Omroep Flevoland, 4 februari 2023',
    sourceUrl: 'https://www.omroepflevoland.nl/nieuws/319822/lowlands-ondanks-duurdere-kaarten-binnen-20-minuten-uitverkocht',
  },
  {
    year: 2024,
    date: '2024-02-03',
    time: '11:00',
    price: '€325 inclusief servicekosten',
    note: 'De eerste namen kwamen een dag eerder; de verkoop startte de volgende ochtend om 11:00.',
    sourceLabel: 'BHZNet, 2 februari 2024',
    sourceUrl: 'https://www.bhznet.nl/Nieuws.asp?Id=31528',
  },
  {
    year: 2025,
    date: '2025-02-08',
    time: '11:00',
    price: '€349 inclusief servicekosten',
    note: 'Eerste namen, ticketprijs en verkoopdatum kwamen tegelijk naar buiten.',
    sourceLabel: 'Festileaks, 5 februari 2025',
    sourceUrl: 'https://festileaks.com/2025/02/ticketinfo-lowlands-2025-bekend-zoveel-kost-een-kaartje',
  },
  {
    year: 2026,
    date: '2026-02-07',
    time: '11:00',
    price: '€365 inclusief servicekosten',
    note: 'Mobile only via Ticketmaster, geen dagkaarten.',
    sourceLabel: 'lowlands.nl, ticketinformatie',
    sourceUrl: 'https://lowlands.nl/tickets/ticketinformatie',
  },
]

// De officiële datum zoals de app hem uit het nieuws van lowlands.nl haalt.
// Zonder leesbare datum levert dit niets op: dan blijft de kaart bij de
// verwachting en zegt hij wat er wel staat.
export function officialFromState(sale) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String((sale && sale.date) || ''))
  if (!match) return null
  // Een datum die niet bestaat (30 februari) is geen datum.
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const stamp = new Date(Date.UTC(year, month - 1, day))
  if (stamp.getUTCFullYear() !== year || stamp.getUTCMonth() !== month - 1 || stamp.getUTCDate() !== day) return null
  const time = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(sale.time || '')) ? String(sale.time) : null
  return {
    date: String(sale.date),
    // Zonder tijd geen aftelklok: de app rekent niet met een uur dat er niet is.
    time,
    // Prijs en maximum per persoon komen alleen mee als lowlands.nl ze noemt;
    // anders blijft het veld leeg en toont de kaart er niets over.
    price: String((sale && sale.price) || ''),
    limit: Number((sale && sale.limit) || 0) || null,
    seller: 'Ticketmaster',
    source: {
      title: String(sale.title || ''),
      link: String(sale.link || ''),
      label: String(sale.sourceLabel || 'lowlands.nl'),
    },
  }
}

// De kaart moet in één oogopslag zeggen of de datum een schatting of een
// bevestiging is. Die woorden staan hier bij elkaar, zodat de kaart, de klok en
// de tests dezelfde taal gebruiken — en er maar één plek is om te kiezen.
export function saleStatus(confirmed) {
  return {
    confirmed: Boolean(confirmed),
    badge: confirmed ? 'BEVESTIGD' : 'GESCHAT',
    day: confirmed ? 'bevestigde datum' : 'geschatte datum',
    countdown: confirmed ? 'tot de verkoop' : 'tot de verwachte verkoop',
    started: confirmed ? 'De verkoop is begonnen' : 'De geschatte verkoopdatum is voorbij',
  }
}

// Het moment in milliseconden, uit de datum en de tijd zoals ze op de kaart
// staan. Zonder tijd of datum geen getal: dan toont de app geen klok in plaats
// van een verzonnen aftelling.
export function saleMoment(sale = EXPECTED_SALE) {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String((sale && sale.date) || '')) ? sale.date : ''
  const time = /^([01]\d|2[0-3]):[0-5]\d$/.test(String((sale && sale.time) || '')) ? sale.time : ''
  if (!date || !time) return null
  const ms = Date.parse(`${date}T${time}:00`)
  return Number.isFinite(ms) ? ms : null
}

export function countdownParts(nowMs, targetMs) {
  if (!Number.isFinite(targetMs)) return null
  const total = Math.max(0, Math.floor((targetMs - Number(nowMs)) / 1000))
  return {
    started: targetMs <= Number(nowMs),
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  }
}

// De tekst voor een schermlezer: dagen zolang het ver weg is, anders uren, en
// het laatste uur gewoon "minder dan een uur" — seconden zijn voor een
// planning niet interessant en de klok zelf telt ze al.
export function countdownText(parts) {
  if (!parts || parts.started) return 'de verkoop is begonnen'
  if (parts.days >= 1) return `nog ${parts.days} ${parts.days === 1 ? 'dag' : 'dagen'}`
  if (parts.hours >= 1) return `nog ${parts.hours} uur`
  return 'minder dan een uur'
}

// "zaterdag 6 februari 2027" of "za 6 feb 2027". De datum is een kalenderdatum
// (geen tijd), dus we formatteren hem in UTC om niet een dag te verschuiven.
export function saleDayLabel(date, style = 'long') {
  const ms = Date.parse(`${String(date || '')}T12:00:00Z`)
  if (!Number.isFinite(ms)) return ''
  return new Intl.DateTimeFormat('nl-NL', {
    weekday: style === 'short' ? 'short' : 'long',
    day: 'numeric',
    month: style === 'short' ? 'short' : 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(ms))
}

// Wat de historie zelf zegt: hoeveel reguliere verkopen er waren, en of ze
// allemaal op een zaterdag in februari om 11:00 begonnen. Zo is de onderbouwing
// van de verwachting na te rekenen in plaats van beweerd.
export function salePattern(history = SALE_HISTORY) {
  const sales = history.filter((entry) => entry.date && entry.time)
  const saturday = (entry) => new Date(`${entry.date}T12:00:00Z`).getUTCDay() === 6
  return {
    sales: sales.length,
    allSaturdays: sales.every(saturday),
    allEleven: sales.every((entry) => entry.time === '11:00'),
  }
}
