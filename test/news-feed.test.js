import test from 'node:test'
import assert from 'node:assert/strict'
import { dutchDate, FEED_URLS, feedItems, lowlandsItems, newsIdFor, plainText, rumorTitle } from '../src/news-feed.js'

const article = (title, link, pubDate) =>
  `<item><title>${title}</title><link>${link}</link><pubDate>${pubDate}</pubDate><description>${title}</description></item>`
const wrap = (items) => `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel>${items}</channel></rss>`

const FEED = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
  <item>
    <title>Geruchtenoverzicht Lowlands 2027: Olivia Dean kanshebber</title>
    <link>https://festileaks.com/2026/11/geruchtenoverzicht-lowlands-2027/</link>
    <pubDate>Wed, 11 Nov 2026 12:05:00 +0000</pubDate>
    <description><![CDATA[<p>De sterkste <b>geruchten</b> voor Lowlands 2027 &amp; meer.</p>]]></description>
  </item>
  <item>
    <title>Foo Fighters naar Werchter Parklife 2027</title>
    <link>https://festileaks.com/2026/11/foo-fighters-werchter-parklife/</link>
    <pubDate>Mon, 16 Nov 2026 09:26:25 +0000</pubDate>
    <description><![CDATA[<p>De band is bevestigd.</p>]]></description>
  </item>
  <item>
    <title>LOWLANDS 2027: eerste namen in aantocht</title>
    <link>https://festileaks.com/2026/11/lowlands-2027-eerste-namen/</link>
    <pubDate>Sun, 15 Nov 2026 14:11:39 +0000</pubDate>
    <description>Nog niets bevestigd.</description>
  </item>
  <item>
    <title>Robyn naar Way Out West</title>
    <link>https://festileaks.com/2026/11/robyn-way-out-west/</link>
    <pubDate>Mon, 16 Nov 2026 08:00:00 +0000</pubDate>
    <description>Een optreden op Lowlands 2027 ligt nu open.</description>
  </item>
  <item>
    <title>Tame Impala op Rock Werchter</title>
    <link>https://festileaks.com/2026/11/tame-impala-rock-werchter/</link>
    <pubDate>Sun, 15 Nov 2026 14:11:39 +0000</pubDate>
    <description>De band speelde eerder op Lowlands in 2015.</description>
  </item>
  <item>
    <title>Zonder datum telt niet mee</title>
    <link>https://festileaks.com/2026/11/zonder-datum-lowlands/</link>
    <pubDate>geen datum</pubDate>
    <description>x</description>
  </item>
</channel></rss>`

test('de feed wordt gelezen met titel, link, datum en samenvatting', () => {
  const items = feedItems(FEED)
  assert.equal(items.length, 5, 'het item zonder datum valt af')
  assert.equal(items[0].publishedAt, '2026-11-11')
  assert.equal(items[0].link, 'https://festileaks.com/2026/11/geruchtenoverzicht-lowlands-2027/')
  assert.match(items[0].summary, /De sterkste geruchten voor Lowlands 2027 & meer\./, 'CDATA, tags en entities opgeruimd')
  assert.equal(items[1].publishedAt, '2026-11-16')
  assert.equal(feedItems('').length, 0)
})

test('alleen Lowlands-berichten komen door, nieuwste eerst', () => {
  const items = lowlandsItems(FEED)
  assert.deepEqual(
    items.map((item) => item.title),
    [
      'Robyn naar Way Out West',
      'LOWLANDS 2027: eerste namen in aantocht',
      'Geruchtenoverzicht Lowlands 2027: Olivia Dean kanshebber',
    ],
    'Lowlands in de titel of Lowlands 2027 in de samenvatting; een oude editie (2015) telt niet',
  )
  assert.equal(lowlandsItems(FEED, 1).length, 1, 'de bovengrens werkt')
})

test('een geruchtenkop wordt als gerucht herkend', () => {
  assert.equal(rumorTitle('Geruchtenoverzicht Lowlands 2027'), true)
  assert.equal(rumorTitle('Sterk gerucht: The xx naar Lowlands'), true)
  assert.equal(rumorTitle('Teaser wijst op nieuwe namen'), true)
  assert.equal(rumorTitle('Foo Fighters bevestigd voor Werchter'), false)
  assert.equal(rumorTitle(''), false)
})

test('hetzelfde bericht krijgt hetzelfde id, zodat verversen niet dubbelt', () => {
  const link = 'https://festileaks.com/2026/11/lowlands-2027-eerste-namen/'
  const id = newsIdFor(link)
  assert.match(id, /^news-rss-[0-9a-f]+$/)
  assert.equal(newsIdFor(link), id)
  assert.notEqual(newsIdFor(link + 'x'), id)
})

test('de Lowlands-tag is de eerste bron, de hoofdfeed de terugval', () => {
  assert.equal(FEED_URLS[0], 'https://festileaks.com/tag/lowlands-2027/feed/')
  assert.equal(FEED_URLS[1], 'https://festileaks.com/feed/')
})

test('festivalpagina\'s en andere site-onderdelen zijn geen nieuws', () => {
  const page = `<item><title>Lowlands 2027</title><link>https://festileaks.com/festival/lowlands/2027/</link><pubDate>Mon, 16 Nov 2026 08:00:00 +0000</pubDate><description>x</description></item>`
  assert.equal(feedItems(wrap(page)).length, 0, 'een pagina zonder jaar/maand in de link telt niet mee')
  assert.equal(feedItems(wrap(article('Lowlands 2027: nieuws', 'https://festileaks.com/2026/11/lowlands-nieuws/', 'Mon, 16 Nov 2026 08:00:00 +0000'))).length, 1)
})

test('de bronregel krijgt een Nederlandse datum', () => {
  assert.equal(dutchDate('2026-11-11'), '11 november 2026')
  assert.equal(dutchDate('2027-01-05'), '5 januari 2027')
  assert.equal(dutchDate('11-11-2026'), '')
  assert.equal(plainText('<p>a &amp; b</p>'), 'a & b')
})
