// Nieuws ophalen bij meerdere bronnen voor de knop Ververs: de officiële
// updates van lowlands.nl, de Lowlands-tag van Festileaks, 3voor12, OOR en
// Festivalinfo. Alleen berichten die Lowlands noemen komen in de app, zodat de
// planner geen algemeen festivalnieuws verzamelt — en een bericht over een
// editie die al geweest is telt niet mee. Alles bewaart de echte
// publicatiedatum en de echte link; er wordt niets verzonnen.
//
// Puur en zonder netwerk, zodat het te testen is (test/news-feed.test.js).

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
]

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

// Lowlands valt altijd in augustus. Een bericht dat Lowlands noemt en in een
// augustus van een eerder jaar verscheen, gaat over de editie van dat jaar — die
// is dan al geweest. Zo vallen ook de recensies van OOR en 3voor12 af die geen
// jaartal in de titel noemen.
function publishedInPastAugust(item, currentYear) {
  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(String(item.publishedAt || ''))
  if (!match) return false
  return Number(match[2]) === 8 && Number(match[1]) < currentYear
}

// Gaat dit bericht over een editie die al geweest is? Het jaartal mag in de
// titel of de inleiding staan; zonder jaartal verraden een terugblik-woord of
// een publicatiedatum in een eerdere augustus de oude editie. Noemt een bericht
// de komende editie wél ergens ("vlekkenplannen voor 2027"), dan telt het mee —
// ook als het daarnaast terugkijkt op de vorige editie.
export function aboutPastEdition(item, currentYear = 2027) {
  const text = `${String(item.title || '')} ${String(item.summary || '')}`
  const years = lowlandsYears(text)
  const upcomingNamed =
    years.some((year) => year >= currentYear) || new RegExp(`\\b${currentYear}\\b`).test(text)
  // "Lowlands 2026 in foto's, volgend jaar weer" blijft een terugblik.
  if (RETROSPECTIVE.test(text) && !years.some((year) => year >= currentYear)) return true
  if (years.length) return !upcomingNamed
  return publishedInPastAugust(item, currentYear) && !upcomingNamed
}

// Gaat dit bericht over de editie die nog moet komen? Lowlands in de titel telt,
// en anders een samenvatting die Lowlands <huidige editie> noemt. Een bericht
// over een editie die al geweest is ("Lowlands 2026 in foto's", of een recensie
// zonder jaartal) is een terugblik en geen nieuws voor de planning.
export function relevantToPlanner(item, currentYear = 2027) {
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

// "6 dagen geleden" van de officiële updates omzetten naar een echte datum, met
// de dag van ophalen als ijkpunt. Onbekende tekst levert niets op: liever geen
// datum dan een verzonnen datum.
export function relativeDate(text, today) {
  const label = String(text || '').toLowerCase()
  const stamp = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(today || ''))
  if (!stamp) return ''
  let days = null
  if (/\bvandaag\b/.test(label)) days = 0
  else if (/\bgisteren\b/.test(label)) days = 1
  else if (/\beergisteren\b/.test(label)) days = 2
  else {
    const match = /(\d+)\s*(dag|dagen|week|weken|maand|maanden|jaar)/.exec(label)
    if (match) {
      const n = Number(match[1])
      const unit = match[2]
      if (unit === 'dag' || unit === 'dagen') days = n
      else if (unit === 'week' || unit === 'weken') days = n * 7
      else if (unit === 'maand' || unit === 'maanden') days = n * 30
      else days = n * 365
    }
  }
  if (days === null || days > 3650) return ''
  const at = new Date(`${stamp[1]}-${stamp[2]}-${stamp[3]}T12:00:00Z`)
  at.setUTCDate(at.getUTCDate() - days)
  return at.toISOString().slice(0, 10)
}

// De officiële updates-pagina is HTML: elk bericht is een <a class="article-item">
// met een titel, een inleiding en een label als "6 dagen geleden". Alleen wat
// echt in de pagina staat komt eruit; zonder titel of link telt een kaart niet.
export function updateCards(html) {
  const cards = []
  for (const match of String(html || '').matchAll(/<a\b[^>]*href="(\/updates\/[^"]+)"[^>]*>/gi)) {
    const tag = match[0]
    if (!/article-item/.test(tag)) continue
    const start = match.index + tag.length
    const end = String(html).indexOf('</a>', start)
    if (end === -1) continue
    const block = String(html).slice(start, end)
    const title = plainText((/<h2\b[^>]*>([\s\S]*?)<\/h2>/i.exec(block) || [])[1])
    const intro = plainText((/<div class="rich-text[^"]*">([\s\S]*?)<\/div>/i.exec(block) || [])[1])
    const age = plainText((/article-item__tag[^>]*>\s*<span[^>]*>([\s\S]*?)<\/span>/i.exec(block) || [])[1])
    if (!title) continue
    cards.push({ title, summary: intro.slice(0, 600), link: `https://lowlands.nl${match[1]}`, age })
  }
  return cards
}

// Klaar om te bewaren: kaarten met een titel én een datum. De leeftijd zegt de
// site zelf; die rekenen we om naar de dag waarop we ophalen.
export function updateItems(html, today, currentYear = 2027) {
  return updateCards(html)
    .map((card) => ({ title: card.title, summary: card.summary, link: card.link, publishedAt: relativeDate(card.age, today) }))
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
export function sitemapItems(xml, limit = 6, currentYear = 2027) {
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

export function ticketSaleNews(item, { official = false, currentYear = 2027 } = {}) {
  const text = `${String(item.title || '')} ${String(item.summary || '')}`
  if (!TICKET_SALE.test(text)) return false
  // Wat lowlands.nl zelf plaatst hoeft Lowlands niet in de titel te noemen; bij
  // de brede feeds is Lowlands juist de voorwaarde.
  if (!official && !LOWLANDS_MENTION.test(text)) return false
  if (aboutPastEdition(item, currentYear)) return false
  if (upcomingYearMentioned(text, currentYear)) return true
  const stamp = /^(\d{4})-(\d{2})-/.exec(String(item.publishedAt || ''))
  return Boolean(stamp) && Number(stamp[1]) === currentYear && Number(stamp[2]) <= 7
}

// De concertenlijst van Ticketmaster is JSON. Kapotte of onbekende inhoud
// levert niets op; alleen de velden die er echt staan komen eruit.
export function ticketmasterEvents(payload) {
  let data = payload
  if (typeof payload === 'string') {
    try {
      data = JSON.parse(payload)
    } catch {
      return []
    }
  }
  const events = Array.isArray(data && data.events) ? data.events : []
  const items = []
  for (const event of events) {
    const title = String((event && (event.title || event.name)) || '').trim()
    const link = String((event && event.url) || '').trim()
    const dates = (event && event.dates) || {}
    const venue = [(event && event.venue && event.venue.name) || '', (event && event.venue && event.venue.city) || '']
      .filter(Boolean)
      .join(', ')
    if (!title || !/^https?:\/\//i.test(link)) continue
    items.push({
      title,
      link,
      startDate: String(dates.startDate || '').slice(0, 10),
      onsaleDate: String(dates.onsaleDate || '').slice(0, 10),
      venue,
    })
  }
  return items
}

// Zodra Ticketmaster een Lowlands-event van de komende editie noemt, is dat
// nieuws: de festivaldatums en de verkoopstart staan er dan, eerder dan op
// lowlands.nl. Zonder startdatum telt een event niet mee, want dan weten we
// niet over welke editie het gaat. `sale` zegt de verversing dat dit bericht
// de bel mag laten rinkelen, net als bij kaartverkoopnieuws uit de feeds.
export function ticketmasterItems(payload, today, currentYear = 2027) {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(String(today || '')) ? String(today) : ''
  if (!day) return []
  const seen = new Set()
  const items = []
  for (const event of ticketmasterEvents(payload)) {
    if (!LOWLANDS_MENTION.test(event.title)) continue
    if (!event.startDate || Number(event.startDate.slice(0, 4)) < currentYear) continue
    if (seen.has(event.title)) continue
    seen.add(event.title)
    const where = [dutchDate(event.startDate), event.venue].filter(Boolean).join(' · ')
    const sale = event.onsaleDate ? ` Verkoopstart volgens Ticketmaster: ${dutchDate(event.onsaleDate)}.` : ''
    items.push({
      title: event.title,
      summary:
        `${where ? where + '.' : ''}${sale} Ticketmaster noemt dit event zelf; lowlands.nl hoeft het nog niet gemeld te hebben.`.trim(),
      link: event.link,
      publishedAt: day,
      // Ticketmaster is niet de organisatie: het event staat er wel, maar
      // lowlands.nl heeft het nog niet bevestigd. Daarom een gerucht, geen
      // officieel bericht.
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

// De verkoopdatum uit een bericht halen: alleen een datum die er echt staat
// ("zaterdag 6 februari 2027", "06-02-2027"). Zonder jaartal geldt het
// editiejaar — de verkoop voor een editie ligt altijd in of vlak voor dat jaar.
// Een onmogelijke datum (31 februari) levert niets op, en de tijd alleen als
// hij bij de datum staat ("om 11:00", "11.00 uur", "11 uur").
export function saleDateFromText(text, editionYear = 2027) {
  const value = String(text || '')
  let day = null
  let month = null
  let year = null
  let at = 0
  const named = new RegExp(`\\b(\\d{1,2})\\s+(${MONTH_WORDS})\\s*(\\d{4})?`, 'i').exec(value)
  if (named) {
    day = Number(named[1])
    month = MONTH_NUMBERS[named[2].toLowerCase()]
    year = named[3] ? Number(named[3]) : null
    at = named.index
  } else {
    const numeric = /\b(\d{1,2})[-/](\d{1,2})[-/](\d{4})\b/.exec(value)
    if (numeric) {
      day = Number(numeric[1])
      month = Number(numeric[2])
      year = Number(numeric[3])
      at = numeric.index
    }
  }
  if (!day || !month) return null
  if (year === null) year = Number(editionYear)
  if (!Number.isInteger(year) || year < 2019 || year > 2100) return null
  const stamp = new Date(Date.UTC(year, month - 1, day))
  if (stamp.getUTCFullYear() !== year || stamp.getUTCMonth() !== month - 1 || stamp.getUTCDate() !== day) return null
  const near = value.slice(at, at + 120)
  const clock = /\b(\d{1,2})[:.](\d{2})(?:\s*uur)?/.exec(near) || /\b(\d{1,2})\s*uur\b/.exec(near)
  let time = null
  if (clock) {
    const hours = Number(clock[1])
    const minutes = clock[2] ? Number(clock[2]) : 0
    if (hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59) {
      time = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
    }
  }
  const date = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  return { date, time }
}

// De officiële verkoopdatum, zoals lowlands.nl hem zelf meldt. Alleen berichten
// van lowlands.nl tellen, alleen over de kaartverkoop van de komende editie, en
// alleen als de datum er echt in staat. Zo zet het eerstvolgende officiële
// bericht de kaart vanzelf op bevestigd.
// Bestaat er wel zo'n bericht zonder leesbare datum, dan komt dat terug met
// date: null — de kaart zegt dan eerlijk dat de datum er nog niet is.
export function officialSaleFromNews(rows, { editionYear = 2027 } = {}) {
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
    const parsed = saleDateFromText(`${row.title || ''} ${row.summary || ''}`, editionYear)
    if (parsed) {
      return {
        date: parsed.date,
        time: parsed.time,
        title: String(row.title || ''),
        link: String(row.source_url || ''),
        sourceLabel: String(row.source_label || 'lowlands.nl'),
        publishedAt: row.published_at ? String(row.published_at).slice(0, 10) : null,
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
    publishedAt: first.published_at ? String(first.published_at).slice(0, 10) : null,
  }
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
