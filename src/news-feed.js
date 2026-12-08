// Nieuws ophalen bij meerdere bronnen voor de knop Ververs: de officiële
// updates van lowlands.nl, de Lowlands-tag van Festileaks, 3voor12, OOR en
// Festivalinfo. Alleen berichten die Lowlands noemen komen in de app, zodat de
// planner geen algemeen festivalnieuws verzamelt — en een bericht over een
// editie die al geweest is telt niet mee. Alles bewaart de echte
// publicatiedatum en de echte link; er wordt niets verzonnen.
//
// Puur en zonder netwerk, zodat het te testen is (test/news-feed.test.js).

import { TICKET_EDITION_YEAR } from '../public/tickets.js'

const MONTHS = [
  'januari',
  'februari',
  'maart',
  'april',
  'mei',
  'juni',
  'juli',
  'augustus',
  'september',
  'oktober',
  'november',
  'december',
]

// De tagpagina van Festileaks bevat alleen Lowlands-2027-berichten; de hoofdfeed
// is de terugval voor het geval die tag verdwijnt of leeg raakt. De hoofdfeed
// noemt Lowlands zelden in een titel, waardoor verversen daar meestal niets vond.
export const TAG_FEED_URL = 'https://festileaks.com/tag/lowlands-2027/feed/'
export const MAIN_FEED_URL = 'https://festileaks.com/feed/'
export const FEED_URLS = [TAG_FEED_URL, MAIN_FEED_URL]
export const LOWLANDS_MENTION = /\blowlands\b/i

// De bronnen waar de knop Ververs langskomt. Officieel = lowlands.nl zelf; die
// berichten zijn per definitie nieuws en geen gerucht. De RSS-bronnen zijn
// breed (algemeen festivalnieuws), dus daar filtert lowlandsItems op Lowlands.
// Ticketmaster houdt een eigen artiestpagina bij. In 2022 stond de datum daar
// eerder dan op lowlands.nl, dus die pagina is een bron op zich. De concerten
// laadt de pagina met JavaScript — in de HTML staan ze niet — daarom vragen we
// dezelfde lijst op die de pagina zelf gebruikt. Alleen wat Ticketmaster echt
// teruggeeft komt erin, met de datums zoals ze er staan.
export const TICKETMASTER_ARTIST_URL = 'https://www.ticketmaster.nl/artist/lowlands-festival-tickets/877267'
export const TICKETMASTER_EVENTS_URL =
  'https://www.ticketmaster.nl/api/search/events/artist/877267?countryCodes=NL&page=0&productStatuses=onsale,offsale,rescheduled&spanMultipleDays=no'
// NU.nl houdt een eigen dossier bij met een feed: titel, link en publicatiedatum,
// en elk bericht houdt zijn eigen bronregel ("NU.nl, 23 augustus 2026"), zodat je
// ziet waar het vandaan komt. Festival Fans stond hier ook, met zijn Lowlands-tag,
// maar die plaatst sinds augustus 2023 niets meer en leverde dus nooit iets op.
export const NU_LOWLANDS_FEED_URL = 'https://www.nu.nl/rss/lowlands-festival'
// jfk.nl is een lifestylemagazine; alleen de Lowlands-tag gaat over het festival.
export const JFK_LOWLANDS_FEED_URL = 'https://jfk.nl/tag/lowlands/feed/'
export const OFFICIAL_UPDATES_URL = 'https://lowlands.nl/updates/'
// Terugval als de updates-pagina ooit anders in elkaar zit en geen kaarten meer
// oplevert: de sitemap noemt elke update met zijn echte <lastmod>.
export const OFFICIAL_SITEMAP_URL = 'https://lowlands.nl/sitemap.xml'
export const SOURCES = [
  { name: 'lowlands.nl', type: 'html', official: true, urls: [OFFICIAL_UPDATES_URL], sitemap: OFFICIAL_SITEMAP_URL },
  { name: 'Ticketmaster', type: 'ticketmaster', official: false, urls: [TICKETMASTER_EVENTS_URL] },
  { name: 'Festileaks', type: 'rss', official: false, urls: FEED_URLS },
  { name: '3voor12', type: 'rss', official: false, urls: ['https://3voor12.vpro.nl/rss.xml'] },
  { name: 'OOR', type: 'rss', official: false, urls: ['https://oor.nl/feed/?s=lowlands'] },
  {
    name: 'Festivalinfo',
    type: 'rss',
    official: false,
    urls: ['https://www.festivalinfo.nl/rss/FestivalinfoNewsRSS.xml'],
  },
  { name: 'NU.nl', type: 'rss', official: false, urls: [NU_LOWLANDS_FEED_URL] },
  { name: 'jfk.nl', type: 'rss', official: false, urls: [JFK_LOWLANDS_FEED_URL] },
]

// De bronregel onder Nieuws: de namen komen uit de configuratie, de foutredenen
// uit het logboek van de laatste verversing. Zo staat een bron die erbij komt of
// weggaat er meteen goed, en blijft alleen de reden hangen aan de naam die hem
// veroorzaakte. Een logboek van vroeger (met found en official erin) leest nog
// gewoon; die velden doen niet meer mee. De staat noemt per bron alleen de naam
// en eventueel de reden: de regel toont nergens meer of een bron officieel is.
export function sourceLine(sources, rawLog) {
  let log = null
  try {
    log = typeof rawLog === 'string' ? JSON.parse(rawLog) : rawLog
  } catch {
    log = null
  }
  const errors = {}
  const entries = log && Array.isArray(log.sources) ? log.sources : []
  for (const entry of entries) {
    if (entry && entry.name && entry.error) errors[String(entry.name)] = String(entry.error)
  }
  // Alleen een echte tijd: `[].at` is een functie, en een logboek hoort een
  // object met een datum te zijn.
  const at = log && typeof log === 'object' && typeof log.at === 'string' ? log.at : null
  return {
    at,
    sources: (sources || []).map((source) => ({
      name: source.name,
      ...(errors[source.name] ? { error: errors[source.name] } : {}),
    })),
  }
}

// Alleen echte artikelen, geen festivalpagina's, tagpagina's of overzichten die
// ook in een feed kunnen staan. Festileaks zet het jaartal in de link, 3voor12,
// OOR en Festivalinfo niet — daarom kijken we naar het soort pagina, niet naar
// een datum in de link.
const NON_ARTICLE_PATH = /\/(festival|festivals|tag|thema|topics|overzicht|zoek|search)\//i

function isArticleLink(link) {
  const url = String(link || '')
  if (!/^https?:\/\//i.test(url)) return false
  const path = url.replace(/^https?:\/\/[^/]+/i, '').split(/[?#]/)[0]
  return path.length > 1 && !NON_ARTICLE_PATH.test(path)
}

function decodeEntities(value) {
  return String(value || '')
    .replace(/&#(\d+);/g, (_, code) => {
      const point = Number(code)
      return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : ''
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
}

// RSS-tekst leesbaar maken: CDATA eraf, tags weg, entities terug, witruimte plat.
export function plainText(value) {
  return decodeEntities(
    String(value || '')
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/<[^>]*>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim()
}

function field(block, name) {
  const match = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i'))
  return match ? match[1] : ''
}

export function feedItems(xml) {
  const blocks = String(xml || '').match(/<item\b[\s\S]*?<\/item>/gi) || []
  return blocks
    .map((block) => {
      const title = plainText(field(block, 'title'))
      const link = plainText(field(block, 'link'))
      const summary = plainText(field(block, 'description')).slice(0, 600)
      const published = new Date(plainText(field(block, 'pubDate')))
      const publishedAt = Number.isNaN(published.getTime()) ? '' : published.toISOString().slice(0, 10)
      return { title, link, summary, publishedAt }
    })
    .filter((item) => item.title && isArticleLink(item.link) && item.publishedAt)
}

// De jaartallen die een bericht aan Lowlands zelf hangt: "Lowlands 2027",
// "Lowlands '26", "de editie van 2026". We kijken naar titel én inleiding, want
// OOR en 3voor12 zetten het jaartal vaak pas in de eerste alinea ("Gezien:
// Lowlands 2026") en niet in de kop.
function lowlandsYears(text) {
  const years = []
  const patterns = [/\blowlands\s*['’]?(\d{2}|\d{4})\b/gi, /\beditie\s+(?:van\s+)?['’]?(\d{2}|\d{4})\b/gi]
  for (const pattern of patterns) {
    for (const match of String(text || '').matchAll(pattern)) {
      const year = match[1].length === 2 ? 2000 + Number(match[1]) : Number(match[1])
      if (year > 1990 && year < 2100) years.push(year)
    }
  }
  return years
}

// Een terugblik herkennen we aan het soort stuk: een recensie, verslag,
// aftermovie of fotoserie kan niet over een editie gaan die nog moet komen.
const RETROSPECTIVE = /\b(recensie|recensies|review|reviews|verslag|terugblik|nabeschouwing|aftermovie|hoogtepunten|fotoreportage|foto['’]s|in beeld|gezien:)/i

// Lowlands valt in augustus. Een bericht dat vóór september van het jaar
// daarvoor verscheen, kan niet over de komende editie gaan — de vorige editie
// moest toen nog beginnen. Zo vallen ook de oude archieven van RSS-feeds af
// (een bericht uit juli 2026 over "Lowlands" gaat over 2026, niet over 2027) en
// de recensies van OOR en 3voor12 zonder jaartal in de titel.
function publishedBeforeLastEdition(item, currentYear) {
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(String(item.publishedAt || ''))
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  if (year < currentYear - 1) return true
  return year === currentYear - 1 && month < 9
}

// Gaat dit bericht over een editie die al geweest is? Het jaartal mag in de
// titel of de inleiding staan; zonder jaartal verraden een terugblik-woord of
// een publicatiedatum van vóór de vorige editie de oude editie. Noemt een bericht
// de komende editie wél ergens ("vlekkenplannen voor 2027"), dan telt het mee —
// ook als het daarnaast terugkijkt op de vorige editie.
export function aboutPastEdition(item, currentYear = TICKET_EDITION_YEAR) {
  const text = `${String(item.title || '')} ${String(item.summary || '')}`
  const years = lowlandsYears(text)
  const upcomingNamed =
    years.some((year) => year >= currentYear) || new RegExp(`\\b${currentYear}\\b`).test(text)
  // "Lowlands 2026 in foto's, volgend jaar weer" blijft een terugblik.
  if (RETROSPECTIVE.test(text) && !years.some((year) => year >= currentYear)) return true
  if (years.length) return !upcomingNamed
  return publishedBeforeLastEdition(item, currentYear) && !upcomingNamed
}

// Gaat dit bericht over de editie die nog moet komen? Lowlands in de titel telt,
// en anders een samenvatting die Lowlands <huidige editie> noemt. Een bericht
// over een editie die al geweest is ("Lowlands 2026 in foto's", of een recensie
// zonder jaartal) is een terugblik en geen nieuws voor de planning.
export function relevantToPlanner(item, currentYear = TICKET_EDITION_YEAR) {
  const title = String(item.title || '')
  const summary = String(item.summary || '')
  const titleHit = LOWLANDS_MENTION.test(title)
  const summaryHit = new RegExp(`\\blowlands\\s*['’]?${currentYear}\\b`, 'i').test(summary)
  if (!titleHit && !summaryHit) return false
  return !aboutPastEdition(item, currentYear)
}

// Alleen wat over Lowlands gaat, nieuwste eerst, met een bovengrens zodat één
// lange feed niet in honderden rijen verandert.
export function lowlandsItems(xml, limit = 12) {
  return feedItems(xml)
    .filter((item) => relevantToPlanner(item))
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, limit)
}

// "21 uur geleden" of "6 dagen geleden" van de officiële updates omzetten naar
// een echte datum, met het moment van ophalen als ijkpunt. Uren tellen mee: de
// site zegt bij een verse update vaak "21 uur geleden", en zo'n kaart mag niet
// verdwijnen alleen omdat er geen dagen staat. Onbekende tekst levert niets op:
// liever geen datum dan een verzonnen datum.
export function relativeDate(text, today) {
  const label = String(text || '').toLowerCase()
  const stamp = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(String(today || ''))
  if (!stamp) return ''
  // Zonder tijd op de dag zelf rekenen we vanaf 12:00 UTC. Zo is "21 uur
  // geleden" op een datum van vandaag eenduidig de vorige dag.
  const at = Date.UTC(
    Number(stamp[1]),
    Number(stamp[2]) - 1,
    Number(stamp[3]),
    stamp[4] === undefined ? 12 : Number(stamp[4]),
    stamp[5] === undefined ? 0 : Number(stamp[5]),
    stamp[6] === undefined ? 0 : Number(stamp[6]),
  )
  let ago = null
  if (/\bvandaag\b/.test(label)) ago = 0
  else if (/\bgisteren\b/.test(label)) ago = 24 * 3600000
  else if (/\beergisteren\b/.test(label)) ago = 2 * 24 * 3600000
  else {
    const match = /(\d+)\s*(minuut|minuten|uur|uren|dag|dagen|week|weken|maand|maanden|jaar|jaren)/.exec(label)
    if (match) {
      const n = Number(match[1])
      const unit = match[2]
      if (unit === 'minuut' || unit === 'minuten') ago = n * 60000
      else if (unit === 'uur' || unit === 'uren') ago = n * 3600000
      else if (unit === 'dag' || unit === 'dagen') ago = n * 86400000
      else if (unit === 'week' || unit === 'weken') ago = n * 7 * 86400000
      else if (unit === 'maand' || unit === 'maanden') ago = n * 30 * 86400000
      else ago = n * 365 * 86400000
    }
  }
  if (ago === null || ago > 3650 * 86400000) return ''
  return new Date(at - ago).toISOString().slice(0, 10)
}

// De officiële updates-pagina is HTML: elk bericht is een <a class="article-item">
// met een titel, een inleiding en een label als "6 dagen geleden". Alleen wat
// echt in de pagina staat komt eruit; zonder titel of link telt een kaart niet.
// Een href uit de kaart als volledige URL. Een relatief pad hoort bij
// lowlands.nl; wat geen http(s) is (mailto:, javascript:) telt niet mee.
function absoluteHref(href) {
  const value = String(href || '').trim()
  if (/^https?:\/\//i.test(value)) return value
  return value.startsWith('/') ? `https://lowlands.nl${value}` : ''
}

// Waar de kaart ophoudt. Een kaart mag zelf linkjes bevatten (de inleiding linkt
// vaak naar Ticketmaster), dus de eerste `</a>` is niet het einde: we tellen de
// geneste ankers mee.
function cardEnd(html, start) {
  const tag = /<\/?a\b/gi
  tag.lastIndex = start
  let depth = 1
  let match
  while ((match = tag.exec(html))) {
    depth += match[0] === '</a' ? -1 : 1
    if (depth === 0) return match.index
  }
  return -1
}

export function updateCards(html) {
  const cards = []
  for (const match of String(html || '').matchAll(/<a\b[^>]*href="(\/updates\/[^"]+)"[^>]*>/gi)) {
    const tag = match[0]
    if (!/article-item/.test(tag)) continue
    const start = match.index + tag.length
    const end = cardEnd(String(html), start)
    if (end === -1) continue
    const block = String(html).slice(start, end)
    const title = plainText((/<h2\b[^>]*>([\s\S]*?)<\/h2>/i.exec(block) || [])[1])
    // De site zet naast de class ook eigen data-attributen op de inleiding
    // (`data-v-…`), dus die mogen tussen de class en de `>` staan.
    const intro = plainText((/<div class="rich-text[^"]*"[^>]*>([\s\S]*?)<\/div>/i.exec(block) || [])[1])
    const age = plainText((/article-item__tag[^>]*>\s*<span[^>]*>([\s\S]*?)<\/span>/i.exec(block) || [])[1])
    if (!title) continue
    // De hrefs ín de kaart onthouden we: daar staat soms de directe link naar de
    // verkoop in, en die verzinnen we niet zelf.
    const links = [...block.matchAll(/<a\b[^>]*href="([^"#]+)"[^>]*>/gi)]
      .map((href) => absoluteHref(href[1]))
      .filter(Boolean)
    cards.push({ title, summary: intro.slice(0, 600), link: `https://lowlands.nl${match[1]}`, age, links })
  }
  return cards
}

// Klaar om te bewaren: kaarten met een titel én een datum. De leeftijd zegt de
// site zelf; die rekenen we om naar de dag waarop we ophalen.
export function updateItems(html, today, currentYear = TICKET_EDITION_YEAR) {
  return updateCards(html)
    .map((card) => ({
      title: card.title,
      summary: card.summary,
      link: card.link,
      links: card.links,
      publishedAt: relativeDate(card.age, today),
    }))
    // Ook de eigen site blikt soms terug ("De Lowlands 2026 Aftermovie"): dat
    // is geen nieuws voor de planning.
    .filter((item) => item.title && item.publishedAt && !aboutPastEdition(item, currentYear))
}

// De sitemap noemt alleen de link, geen kop. De titel komt daarom uit de slug:
// "stagevacature-ll27" wordt "Stagevacature ll27". Kaal, maar niets verzonnen.
function sitemapTitle(link) {
  const slug = String(link || '').replace(/[?#].*$/, '').split('/').filter(Boolean).pop() || ''
  const words = slug.replace(/[-_]+/g, ' ').trim()
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : ''
}

// Terugval op lowlands.nl/sitemap.xml: elke <url> met een echte <lastmod> binnen
// /updates/ is een officieel bericht. De index /updates/ zelf telt niet mee, en
// een entry zonder lastmod levert geen datum op — liever geen bericht dan een
// verzonnen datum. Dezelfde regel voor oude edities geldt hier ook.
export function sitemapItems(xml, limit = 6, currentYear = TICKET_EDITION_YEAR) {
  const blocks = String(xml || '').match(/<url\b[\s\S]*?<\/url>/gi) || []
  const items = []
  for (const block of blocks) {
    const loc = plainText((/<loc[^>]*>([\s\S]*?)<\/loc>/i.exec(block) || [])[1])
    if (!/^https:\/\/lowlands\.nl\/updates\/[^/]+\/?$/i.test(loc)) continue
    const lastmod = plainText((/<lastmod[^>]*>([\s\S]*?)<\/lastmod>/i.exec(block) || [])[1])
    if (!/^\d{4}-\d{2}-\d{2}/.test(lastmod)) continue
    const title = sitemapTitle(loc)
    if (!title) continue
    items.push({ title, summary: '', link: loc, publishedAt: lastmod.slice(0, 10) })
  }
  return items
    .filter((item) => !aboutPastEdition(item, currentYear))
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, limit)
}

// Een bericht over de kaartverkoop: het onderwerp moet in de titel of inleiding
// staan, en het moet over de komende editie gaan. Het jaartal mag ontbreken als
// het bericht in het verkoopjaar zelf vóór de zomer verscheen — een bericht van
// februari 2027 over "de kaartverkoop" gaat over 2027, niet over 2026.
const TICKET_SALE = /\b(tickets?|ticketverkoop|ticketinformatie|kaartverkoop|voorverkoop|presale|kaarten|kaartjes?|in de verkoop)\b/i

function upcomingYearMentioned(text, currentYear) {
  const short = String(currentYear).slice(2)
  return new RegExp(`(\\b${currentYear}\\b|['’]${short}\\b|\\bll${short}\\b)`, 'i').test(text)
}

export function ticketSaleNews(item, { official = false, currentYear = TICKET_EDITION_YEAR } = {}) {
  const text = `${String(item.title || '')} ${String(item.summary || '')}`
  if (!TICKET_SALE.test(text)) return false
  // Wat lowlands.nl zelf plaatst hoeft Lowlands niet in de titel te noemen; bij
  // de brede feeds is Lowlands juist de voorwaarde.
  if (!official && !LOWLANDS_MENTION.test(text)) return false
  if (aboutPastEdition(item, currentYear)) return false
  if (upcomingYearMentioned(text, currentYear)) return true
  const stamp = /^(\d{4})-(\d{2})-/.exec(String(item.publishedAt || ''))
  if (!stamp) return false
  const year = Number(stamp[1])
  const month = Number(stamp[2])
  // De verkoop voor een editie valt in het editiejaar (meestal februari), maar
  // Lowlands kan de kaarten ook al in december van het jaar daarvoor verkopen.
  // Een bericht uit die maanden hoort er dus bij, ook zonder jaartal in de kop.
  if (year === currentYear && month <= 8) return true
  return year === currentYear - 1 && month >= 9
}

// De concertenlijst van Ticketmaster, als berichten. Eén functie doet het hele
// werk: JSON lezen, de Lowlands-events van de komende editie eruit halen en er
// een bericht van maken met de datums die Ticketmaster zelf noemt.
//
// `null` betekent: geen leesbare JSON. Een blokkade- of foutpagina is een
// bronfout, geen lege lijst — anders lijkt een dichte deur op "niets nieuws".
// `[]` betekent: geldige JSON, maar geen event dat meetelt. Elk event is een
// gerucht: Ticketmaster is niet de organisatie, dus lowlands.nl heeft het nog
// niet bevestigd. `sale` laat de planner bellen, net als bij kaartverkoopnieuws.
export function ticketmasterItems(text, today, currentYear = TICKET_EDITION_YEAR) {
  let data
  try {
    data = JSON.parse(String(text || ''))
  } catch {
    return null
  }
  const items = []
  for (const event of Array.isArray(data && data.events) ? data.events : []) {
    const title = String((event && event.title) || '').trim()
    const link = String((event && event.url) || '').trim()
    if (!title || !LOWLANDS_MENTION.test(title) || !/^https?:\/\//i.test(link)) continue
    // Zonder startdatum weten we de editie niet, en een event van een vorige
    // editie is geen nieuws meer.
    const dates = (event && event.dates) || {}
    const startDate = String(dates.startDate || '').slice(0, 10)
    if (!startDate || Number(startDate.slice(0, 4)) < currentYear) continue
    const onsaleDate = String(dates.onsaleDate || '').slice(0, 10)
    const venue = [(event.venue && event.venue.name) || '', (event.venue && event.venue.city) || '']
      .filter(Boolean)
      .join(', ')
    const where = [dutchDate(startDate), venue].filter(Boolean).join(' · ')
    const sale = onsaleDate ? ` Verkoopstart volgens Ticketmaster: ${dutchDate(onsaleDate)}.` : ''
    items.push({
      title,
      summary: `${where ? where + '.' : ''}${sale} Ticketmaster noemt dit event zelf; lowlands.nl heeft het nog niet bevestigd.`.trim(),
      link,
      publishedAt: String(today || ''),
      kind: 'gerucht',
      sale: true,
    })
  }
  return items
}

const MONTH_NUMBERS = {
  januari: 1,
  februari: 2,
  maart: 3,
  april: 4,
  mei: 5,
  juni: 6,
  juli: 7,
  augustus: 8,
  september: 9,
  oktober: 10,
  november: 11,
  december: 12,
}
const MONTH_WORDS = Object.keys(MONTH_NUMBERS).join('|')

// De woorden die van een datum een verkoopdatum maken. Noemt een bericht eerst
// de festivaldatum, dan staat die te ver van deze woorden af (of in een andere
// zin) en telt hij niet mee. Zonder dit onderscheid zou de kaart de verkeerde
// datum bevestigen.
const SALE_WORD = /\b(kaartverkoop|ticketverkoop|verkoopstart|verkoop|tickets?|te koop)\b/gi

// Meer tekens tussen het verkoopwoord en de datum is het verband te zwak om een
// kaart op te bevestigen; dan blijft de app bij de verwachting.
const SALE_REACH = 80

// "van 20 tot 22 augustus" of "(20–22 augustus)" is een periode, geen moment;
// de datum die daar staat is de festivaldatum.
const RANGE_BEFORE = /(\b(?:tot|t\/m)\s+|\d{1,2}\s*[–—-]\s*)$/i

// Alles wat op een datum lijkt, met zijn plek in de tekst. Kandidaten, nog geen
// verkoopdata.
function dateCandidates(value) {
  const named = new RegExp(`\\b(\\d{1,2})\\s+(${MONTH_WORDS})\\s*(\\d{4})?`, 'gi')
  const numeric = /\b(\d{1,2})[-/](\d{1,2})[-/](\d{4})\b/g
  const found = []
  for (const match of value.matchAll(named)) {
    found.push({
      day: Number(match[1]),
      month: MONTH_NUMBERS[match[2].toLowerCase()],
      year: match[3] ? Number(match[3]) : null,
      index: match.index,
      length: match[0].trimEnd().length,
    })
  }
  for (const match of value.matchAll(numeric)) {
    found.push({
      day: Number(match[1]),
      month: Number(match[2]),
      year: Number(match[3]),
      index: match.index,
      length: match[0].length,
    })
  }
  return found.sort((a, b) => a.index - b.index)
}

// De afstand tot het dichtstbijzijnde verkoopwoord in dezelfde zin. Een punt,
// vraagteken of uitroepteken ertussen betekent: andere zin, dus geen verband.
function saleGap(value, candidate) {
  const start = candidate.index
  const end = start + candidate.length
  let best = Infinity
  for (const match of value.matchAll(SALE_WORD)) {
    const wordStart = match.index
    const wordEnd = wordStart + match[0].length
    const before = wordEnd <= start
    const between = before ? value.slice(wordEnd, start) : value.slice(end, wordStart)
    if (/[.!?]/.test(between)) continue
    const gap = before ? start - wordEnd : wordStart - end
    if (gap >= 0 && gap < best) best = gap
  }
  return best
}

// De zinnen waarin het over de verkoop gaat. Prijs en maximum halen we alleen
// daaruit: een bedrag uit een andere zin (de camping, parkeren) hoort niet bij
// het kaartje.
function saleSentences(text) {
  return text.split(/(?<=[.!?])\s+/).filter((sentence) => TICKET_SALE.test(sentence))
}

// Een bedrag dat er echt staat: alleen met een euroteken, in een zin over de
// verkoop. "vanaf" ervoor hoort erbij — dat is wat er staat, en zonder dat woord
// zou één prijs een vastere belofte lijken dan het bericht doet.
const EURO_AMOUNT = /(vanaf\s+)?€\s?(\d{1,3}(?:\.\d{3})+|\d{1,4})(?:,(\d{2}))?/i

function salePrice(text) {
  for (const sentence of saleSentences(text)) {
    const match = EURO_AMOUNT.exec(sentence)
    if (!match) continue
    const cents = match[3] ? `,${match[3]}` : ''
    return `${/vanaf/i.test(match[1] || '') ? 'vanaf ' : ''}€${match[2]}${cents}`
  }
  return null
}

// Het maximum per persoon: een getal vlak bij "per persoon" of "p.p." in een
// zin over de verkoop. Zonder dat getal geen maximum — "maximaal 4 kaarten"
// zonder "per persoon" is geen maximum per persoon.
const PER_PERSON = /per persoon|p\.\s?p\.|\bpp\b/i

function saleLimit(text) {
  for (const sentence of saleSentences(text)) {
    const match = PER_PERSON.exec(sentence)
    if (!match) continue
    const before = sentence.slice(Math.max(0, match.index - 40), match.index)
    const after = sentence.slice(match.index + match[0].length, match.index + match[0].length + 24)
    const numbers = [...before.matchAll(/\b(\d{1,2})\b/g)].map((one) => Number(one[1]))
    if (!numbers.length) numbers.push(...[...after.matchAll(/\b(\d{1,2})\b/g)].map((one) => Number(one[1])))
    const limit = numbers.filter((number) => number >= 1 && number <= 20).pop()
    if (limit) return limit
  }
  return null
}

// De feiten uit een verkoopbericht: alleen een datum die er echt staat
// ("zaterdag 6 februari 2027", "06-02-2027") én die bij de verkoopwoorden in
// de buurt staat. Zonder jaartal geldt het editiejaar, behalve bij een datum in
// september–december: die hoort bij het jaar vóór de editie, want Lowlands kan
// de kaarten al in december verkopen. Een onmogelijke datum (31 februari)
// levert niets op, en de tijd alleen als hij bij de datum staat ("om 11:00",
// "11.00 uur", "11 uur"). Prijs en maximum komen uit dezelfde stap en alleen
// als ze er staan; ontbreken ze, dan staat de sleutel er niet.
export function saleFactsFromText(text, editionYear = TICKET_EDITION_YEAR) {
  const value = String(text || '')
  let pick = null
  for (const candidate of dateCandidates(value)) {
    if (RANGE_BEFORE.test(value.slice(Math.max(0, candidate.index - 12), candidate.index))) continue
    const gap = saleGap(value, candidate)
    if (gap > SALE_REACH) continue
    const year =
      candidate.year === null
        ? candidate.month >= 9
          ? Number(editionYear) - 1
          : Number(editionYear)
        : candidate.year
    if (!Number.isInteger(year) || year < 2019 || year > 2100) continue
    const stamp = new Date(Date.UTC(year, candidate.month - 1, candidate.day))
    if (stamp.getUTCFullYear() !== year || stamp.getUTCMonth() !== candidate.month - 1 || stamp.getUTCDate() !== candidate.day) continue
    if (!pick || gap < pick.gap) pick = { ...candidate, year, gap }
  }
  if (!pick) return null

  const near = value.slice(pick.index, pick.index + 120)
  const clock = /\b(\d{1,2})[:.](\d{2})(?:\s*uur)?/.exec(near) || /\b(\d{1,2})\s*uur\b/.exec(near)
  let time = null
  if (clock) {
    const hours = Number(clock[1])
    const minutes = clock[2] ? Number(clock[2]) : 0
    if (hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59) {
      time = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
    }
  }
  const date = `${String(pick.year).padStart(4, '0')}-${String(pick.month).padStart(2, '0')}-${String(pick.day).padStart(2, '0')}`
  const facts = { date, time }
  const price = salePrice(value)
  if (price) facts.price = price
  const limit = saleLimit(value)
  if (limit) facts.limit = limit
  return facts
}

// De officiële verkoopdatum, zoals lowlands.nl hem zelf meldt. Alleen berichten
// van lowlands.nl tellen, alleen over de kaartverkoop van de komende editie, en
// alleen als de datum er echt in staat. Zo zet het eerstvolgende officiële
// bericht de kaart vanzelf op bevestigd.
// Bestaat er wel zo'n bericht zonder leesbare datum, dan komt dat terug met
// date: null — de kaart zegt dan eerlijk dat de datum er nog niet is.
export function officialSaleFromNews(rows, { editionYear = TICKET_EDITION_YEAR } = {}) {
  const list = Array.isArray(rows) ? rows : []
  const candidates = list
    .filter((row) => {
      if (!row || !/^https?:\/\/(www\.)?lowlands\.nl\//i.test(String(row.source_url || ''))) return false
      const item = { title: row.title, summary: row.summary, publishedAt: row.published_at }
      if (aboutPastEdition(item, editionYear)) return false
      return ticketSaleNews(item, { official: true, currentYear: editionYear })
    })
    .sort((a, b) => String(b.published_at || '').localeCompare(String(a.published_at || '')))
  if (!candidates.length) return null
  for (const row of candidates) {
    const parsed = saleFactsFromText(`${row.title || ''} ${row.summary || ''}`, editionYear)
    if (parsed) {
      return {
        date: parsed.date,
        time: parsed.time,
        ...(parsed.price ? { price: parsed.price } : {}),
        ...(parsed.limit ? { limit: parsed.limit } : {}),
        title: String(row.title || ''),
        link: String(row.source_url || ''),
        sourceLabel: String(row.source_label || 'lowlands.nl'),
      }
    }
  }
  const first = candidates[0]
  return {
    date: null,
    time: null,
    title: String(first.title || ''),
    link: String(first.source_url || ''),
    sourceLabel: String(first.source_label || 'lowlands.nl'),
  }
}

// Waar koop je de kaarten? Alleen een link die er echt staat: eerst een
// Ticketmaster-event van de komende editie, anders de ticketpagina die het
// officiële bericht zelf noemt. Zonder zo'n href blijft het leeg — een verkoop-URL
// verzinnen we niet.
const TICKETMASTER_EVENT = /^https?:\/\/(www\.)?ticketmaster\.[a-z.]+\/event\//i
const LOWLANDS_TICKETS = /^https?:\/\/(www\.)?lowlands\.nl\/tickets(\/|\.html|$)/i

function linksOf(row) {
  try {
    const list = JSON.parse(String((row && row.links) || '[]'))
    return Array.isArray(list) ? list.map(String) : []
  } catch {
    return []
  }
}

export function saleUrlFromLinks(links) {
  const list = Array.isArray(links) ? links.map(String) : []
  return list.find((href) => TICKETMASTER_EVENT.test(href)) || list.find((href) => LOWLANDS_TICKETS.test(href)) || ''
}

export function ticketSaleUrl(rows, { editionYear = TICKET_EDITION_YEAR } = {}) {
  const list = Array.isArray(rows) ? rows : []
  const year = String(editionYear)
  // Ticketmaster houdt de eventpagina zelf bij, en die staat als bron-URL in de
  // rij: de link die de gebruiker ook op de site zou aanklikken.
  const event = list.find(
    (row) => TICKETMASTER_EVENT.test(String(row.source_url || '')) && `${row.title || ''} ${row.source_url}`.includes(year),
  )
  if (event) return String(event.source_url)
  // Anders de ticketpagina die het officiële bericht noemt, liefst uit het
  // nieuwste bericht dat er een heeft.
  const official = list
    .filter((row) => {
      if (!/^https?:\/\/(www\.)?lowlands\.nl\//i.test(String(row.source_url || ''))) return false
      const item = { title: row.title, summary: row.summary, publishedAt: row.published_at }
      if (aboutPastEdition(item, editionYear)) return false
      return ticketSaleNews(item, { official: true, currentYear: editionYear })
    })
    .sort((a, b) => String(b.published_at || '').localeCompare(String(a.published_at || '')))
  for (const row of official) {
    const url = saleUrlFromLinks(linksOf(row))
    if (url) return url
  }
  return ''
}

// Een gerucht herkennen we aan het woord in de titel; al het andere is nieuws.
export function rumorTitle(title) {
  return /\b(gerucht\w*|hint\w*|teaser\w*|speculat\w*|kanshebber\w*)\b/i.test(String(title || ''))
}

// Deterministisch id, zodat hetzelfde bericht bij een volgende verversing niet
// nog eens wordt toegevoegd.
export function newsIdFor(link) {
  const url = String(link || '')
  let hash = 2166136261
  for (let i = 0; i < url.length; i += 1) {
    hash ^= url.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return `news-rss-${(hash >>> 0).toString(16)}`
}

export function dutchDate(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''))
  if (!match) return ''
  const day = Number(match[3])
  const month = MONTHS[Number(match[2]) - 1]
  return month ? `${day} ${month} ${match[1]}` : ''
}
