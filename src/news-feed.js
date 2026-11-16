// Nieuws ophalen bij de bron (de RSS-feed van Festileaks) voor de knop Ververs.
// Alleen berichten die Lowlands in de titel noemen komen in de app, zodat de
// planner geen algemeen festivalnieuws verzamelt. Alles bewaart de echte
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

// Alleen echte artikelen (met jaar en maand in de link), geen festivalpagina's
// of andere site-onderdelen die ook in een feed kunnen staan.
const ARTICLE_URL = /\/20\d\d\/\d\d\//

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
    .filter((item) => item.title && /^https?:\/\//i.test(item.link) && ARTICLE_URL.test(item.link) && item.publishedAt)
}

// Alleen wat over Lowlands gaat, nieuwste eerst, met een bovengrens zodat één
// lange feed niet in honderden rijen verandert. Lowlands in de titel telt, en
// anders een samenvatting die Lowlands 2027 noemt (niet een oude editie).
export function lowlandsItems(xml, limit = 12) {
  return feedItems(xml)
    .filter((item) => LOWLANDS_MENTION.test(item.title) || /\blowlands\s*2027\b/i.test(item.summary))
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, limit)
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
