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
export const OFFICIAL_UPDATES_URL = 'https://lowlands.nl/updates/'
export const SOURCES = [
  { name: 'lowlands.nl', type: 'html', official: true, urls: [OFFICIAL_UPDATES_URL] },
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

// De jaartallen die een titel aan Lowlands hangt: "Lowlands 2027", "Lowlands '26".
function lowlandsYears(text) {
  const years = []
  for (const match of String(text || '').matchAll(/\blowlands\s*['’]?(\d{2}|\d{4})\b/gi)) {
    const year = match[1].length === 2 ? 2000 + Number(match[1]) : Number(match[1])
    if (year > 1990 && year < 2100) years.push(year)
  }
  return years
}

// Gaat dit bericht over de editie die nog moet komen? Lowlands in de titel telt,
// en anders een samenvatting die Lowlands <huidige editie> noemt. Een titel die
// alleen een oude editie noemt ("Lowlands 2026 in foto's") is een terugblik en
// geen nieuws voor de planning.
export function relevantToPlanner(item, currentYear = 2027) {
  const title = String(item.title || '')
  const summary = String(item.summary || '')
  const titleHit = LOWLANDS_MENTION.test(title)
  const summaryHit = new RegExp(`\\blowlands\\s*['’]?${currentYear}\\b`, 'i').test(summary)
  if (!titleHit && !summaryHit) return false
  const years = lowlandsYears(title)
  if (years.length) return years.some((year) => year >= currentYear)
  return true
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
export function updateItems(html, today) {
  return updateCards(html)
    .map((card) => ({ title: card.title, summary: card.summary, link: card.link, publishedAt: relativeDate(card.age, today) }))
    .filter((item) => item.title && item.publishedAt)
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
