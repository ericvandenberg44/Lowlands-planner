import test from 'node:test'
import assert from 'node:assert/strict'
import {
  dutchDate,
  FEED_URLS,
  feedItems,
  lowlandsItems,
  newsIdFor,
  plainText,
  relativeDate,
  relevantToPlanner,
  rumorTitle,
  SOURCES,
  updateCards,
  updateItems,
} from '../src/news-feed.js'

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

test('festivalpagina\'s en overzichten zijn geen nieuws', () => {
  const page = `<item><title>Lowlands 2027</title><link>https://festileaks.com/festival/lowlands/2027/</link><pubDate>Mon, 16 Nov 2026 08:00:00 +0000</pubDate><description>x</description></item>`
  const tag = `<item><title>Lowlands 2027</title><link>https://festileaks.com/tag/lowlands-2027/</link><pubDate>Mon, 16 Nov 2026 08:00:00 +0000</pubDate><description>x</description></item>`
  assert.equal(feedItems(wrap(page)).length, 0, 'een festivalpagina telt niet mee')
  assert.equal(feedItems(wrap(tag)).length, 0, 'een tagpagina telt niet mee')
  assert.equal(feedItems(wrap(article('Lowlands 2027: nieuws', 'https://festileaks.com/2026/11/lowlands-nieuws/', 'Mon, 16 Nov 2026 08:00:00 +0000'))).length, 1)
  // 3voor12, OOR en Festivalinfo zetten geen datum in de link; hun artikelen
  // moeten er dus ook doorheen komen.
  assert.equal(feedItems(wrap(article('Lowlands 2027: eerste namen', 'https://3voor12.vpro.nl/artikelen/lowlands-2027-eerste-namen', 'Mon, 16 Nov 2026 08:00:00 +0000'))).length, 1)
  assert.equal(feedItems(wrap(article('Lowlands nieuws', 'https://www.festivalinfo.nl/news/59300/Lowlands-nieuws', 'Mon, 16 Nov 2026 08:00:00 +0000'))).length, 1)
  assert.equal(feedItems(wrap(article('Kick That Ass Award', 'https://oor.nl/news/kick-that-ass-award/', 'Mon, 16 Nov 2026 08:00:00 +0000'))).length, 1)
})

test('de bronregel krijgt een Nederlandse datum', () => {
  assert.equal(dutchDate('2026-11-11'), '11 november 2026')
  assert.equal(dutchDate('2027-01-05'), '5 januari 2027')
  assert.equal(dutchDate('11-11-2026'), '')
  assert.equal(plainText('<p>a &amp; b</p>'), 'a & b')
})

// De officiële updates-pagina van lowlands.nl is HTML; deze kaarten lijken op de
// echte markup (een <a class="article-item"> met titel, inleiding en leeftijd).
const OFFICIAL = `<div><!--[--><a href="/updates/stagevacature-ll27/" class="article-item"><div class="image-hero-block "><picture><img alt="Stagevacature LL27"></picture></div><div class="tag-label article-item__tag"><span><!--[-->6 dagen geleden<!--[--></span></div><div class="article-item__inner"><h2 class="heading-2 article-item__title"><!--[-->Stagevacature LL27<!--[--></h2><div class="rich-text article-item__introduction"><p data-block-key="x">Gezocht: dé festivalstagiair(e) van Lowlands 2027!</p></div></div></a><a href="/updates/zonder-datum/" class="article-item"><h2>Zonder leeftijd</h2></a><a href="/updates/aftermovie/" class="article-item"><div class="tag-label article-item__tag"><span>2 weken geleden</span></div><h2>De Lowlands Aftermovie</h2></a><!--]--></div>`

test('de officiële updates worden uit de HTML gelezen, met titel, link en leeftijd', () => {
  const cards = updateCards(OFFICIAL)
  assert.equal(cards.length, 3)
  assert.equal(cards[0].title, 'Stagevacature LL27')
  assert.equal(cards[0].link, 'https://lowlands.nl/updates/stagevacature-ll27/')
  assert.match(cards[0].summary, /festivalstagiair/, 'de inleiding komt mee')
  assert.equal(cards[0].age, '6 dagen geleden')
  assert.equal(cards[2].age, '2 weken geleden')
  assert.equal(updateCards('').length, 0)
})

test('de leeftijd van een officieel bericht wordt een echte datum', () => {
  const items = updateItems(OFFICIAL, '2026-11-16')
  assert.equal(items.length, 2, 'een kaart zonder leeftijd levert geen datum en valt af')
  assert.equal(items[0].publishedAt, '2026-11-10')
  assert.equal(items[1].publishedAt, '2026-11-02')
})

test('relatieve leeftijden omrekenen, en niets verzinnen bij onbekende tekst', () => {
  assert.equal(relativeDate('vandaag', '2026-11-16'), '2026-11-16')
  assert.equal(relativeDate('gisteren', '2026-11-16'), '2026-11-15')
  assert.equal(relativeDate('eergisteren', '2026-11-16'), '2026-11-14')
  assert.equal(relativeDate('6 dagen geleden', '2026-11-16'), '2026-11-10')
  assert.equal(relativeDate('2 weken geleden', '2026-11-16'), '2026-11-02')
  assert.equal(relativeDate('3 maanden geleden', '2026-11-16'), '2026-08-18')
  assert.equal(relativeDate('', '2026-11-16'), '')
  assert.equal(relativeDate('ooit eens', '2026-11-16'), '')
  assert.equal(relativeDate('6 dagen geleden', 'geen datum'), '')
})

test('een terugblik op een oude editie is geen nieuws voor de planning', () => {
  assert.equal(relevantToPlanner({ title: "Lowlands 2026 in foto's", summary: 'Mooie plaatjes' }), false)
  assert.equal(relevantToPlanner({ title: 'Lowlands 2027: eerste namen', summary: '' }), true)
  assert.equal(relevantToPlanner({ title: "Lowlands '27: blokkenschema bekend", summary: '' }), true)
  assert.equal(relevantToPlanner({ title: 'Robyn naar Way Out West', summary: 'Een optreden op Lowlands 2027 ligt nu open.' }), true)
  assert.equal(relevantToPlanner({ title: 'Tame Impala op Rock Werchter', summary: 'De band speelde eerder op Lowlands in 2015.' }), false)
  assert.equal(relevantToPlanner({ title: 'Iets heel anders', summary: 'Zonder festivalnaam' }), false)
})

test('de planner haalt nieuws bij meer bronnen dan Festileaks alleen', () => {
  assert.deepEqual(
    SOURCES.map((source) => source.name),
    ['lowlands.nl', 'Festileaks', '3voor12', 'OOR', 'Festivalinfo'],
  )
  assert.deepEqual(SOURCES.filter((source) => source.official).map((source) => source.name), ['lowlands.nl'], 'alleen de eigen site is officieel')
  const festileaks = SOURCES.find((source) => source.name === 'Festileaks')
  assert.deepEqual(festileaks.urls, FEED_URLS, 'de tag blijft de eerste Festileaks-bron')
  assert.ok(SOURCES.every((source) => source.urls.every((url) => /^https:\/\//.test(url))))
})
