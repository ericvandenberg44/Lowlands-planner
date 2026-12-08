import test from 'node:test'
import assert from 'node:assert/strict'
import {
  aboutPastEdition,
  dutchDate,
  FEED_URLS,
  feedItems,
  lowlandsItems,
  newsIdFor,
  JFK_LOWLANDS_FEED_URL,
  OFFICIAL_SITEMAP_URL,
  NU_LOWLANDS_FEED_URL,
  plainText,
  relativeDate,
  relevantToPlanner,
  officialSaleFromNews,
  rumorTitle,
  saleFactsFromText,
  saleUrlFromLinks,
  sitemapItems,
  sourceLine,
  ticketSaleNews,
  ticketSaleUrl,
  ticketmasterItems,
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
  assert.equal(items.length, 1, 'een kaart zonder leeftijd valt af, net als de aftermovie (terugblik)')
  assert.equal(items[0].publishedAt, '2026-11-10')
})

test('relatieve leeftijden omrekenen, en niets verzinnen bij onbekende tekst', () => {
  assert.equal(relativeDate('vandaag', '2026-11-16'), '2026-11-16')
  assert.equal(relativeDate('gisteren', '2026-11-16'), '2026-11-15')
  assert.equal(relativeDate('eergisteren', '2026-11-16'), '2026-11-14')
  assert.equal(relativeDate('6 dagen geleden', '2026-11-16'), '2026-11-10')
  assert.equal(relativeDate('2 weken geleden', '2026-11-16'), '2026-11-02')
  assert.equal(relativeDate('3 maanden geleden', '2026-11-16'), '2026-08-18')
  assert.equal(relativeDate('21 uur geleden', '2026-12-08'), '2026-12-07', 'uren tellen ook')
  assert.equal(relativeDate('2 uur geleden', '2026-12-08T01:00:00Z'), '2026-12-07', 'met het ophaalmoment als ijkpunt')
  assert.equal(relativeDate('30 minuten geleden', '2026-12-08T12:00:00Z'), '2026-12-08')
  assert.equal(relativeDate('', '2026-11-16'), '')
  assert.equal(relativeDate('ooit eens', '2026-11-16'), '')
  assert.equal(relativeDate('6 dagen geleden', 'geen datum'), '')
})

test('een verse officiële update met "21 uur geleden" valt niet weg', () => {
  const html = `<div><a href="/updates/eerste-namen-en-start-kaarverkoop/" class="article-item"><div class="tag-label article-item__tag"><span>21 uur geleden</span></div><div class="article-item__inner"><h2>Eerste namen en start kaarverkoop</h2><div class="rich-text article-item__introduction" data-v-0fd2da1e><p>Sam Fender, BICEP en De Jeugd van Tegenwoordig zijn de eerste drie bevestigingen voor LL27!</p><p>De kaartverkoop start zaterdag 12 december om 10.00 uur via Ticketmaster.</p></div></div></a></div>`
  const items = updateItems(html, '2026-12-08T08:00:00Z')
  assert.equal(items.length, 1, 'de kaart met uren erop telt mee')
  assert.equal(items[0].publishedAt, '2026-12-07')
  assert.match(items[0].summary, /Sam Fender, BICEP en De Jeugd van Tegenwoordig/)
  assert.match(items[0].summary, /12 december om 10\.00 uur/)
})

test('een terugblik op een oude editie is geen nieuws voor de planning', () => {
  assert.equal(relevantToPlanner({ title: "Lowlands 2026 in foto's", summary: 'Mooie plaatjes' }), false)
  assert.equal(relevantToPlanner({ title: 'Lowlands 2027: eerste namen', summary: '' }), true)
  assert.equal(relevantToPlanner({ title: "Lowlands '27: blokkenschema bekend", summary: '' }), true)
  assert.equal(relevantToPlanner({ title: 'Robyn naar Way Out West', summary: 'Een optreden op Lowlands 2027 ligt nu open.' }), true)
  assert.equal(relevantToPlanner({ title: 'Tame Impala op Rock Werchter', summary: 'De band speelde eerder op Lowlands in 2015.' }), false)
  assert.equal(relevantToPlanner({ title: 'Iets heel anders', summary: 'Zonder festivalnaam' }), false)
})

test('de directe verkooplink komt alleen uit wat er echt staat', () => {
  const html = `<div><a href="/updates/ticketverkoop-ll27/" class="article-item"><div class="tag-label article-item__tag"><span>2 dagen geleden</span></div><div class="article-item__inner"><h2>Ticketverkoop Lowlands 2027</h2><div class="rich-text article-item__introduction"><p>De kaartverkoop begint zaterdag 6 februari om 11:00 via Ticketmaster.</p><p><a href="/tickets/ticketinformatie">Tickets</a> <a href="mailto:info@lowlands.nl">Mail ons</a></p></div></div></a></div>`
  const [card] = updateCards(html)
  assert.deepEqual(card.links, ['https://lowlands.nl/tickets/ticketinformatie'], 'relatief wordt volledig, mailto telt niet')
  assert.deepEqual(updateItems(html, '2026-11-16')[0].links, card.links, 'de hrefs gaan mee de rij in')

  // Een Ticketmaster-event gaat voor de ticketpagina, en zonder link blijft het leeg.
  assert.equal(
    saleUrlFromLinks([
      'https://lowlands.nl/tickets/ticketinformatie',
      'https://www.ticketmaster.nl/event/lowlands-2027-tickets/1783000001',
    ]),
    'https://www.ticketmaster.nl/event/lowlands-2027-tickets/1783000001',
  )
  assert.equal(saleUrlFromLinks(['https://festileaks.com/lowlands-2027']), '', 'geen ticketlink is geen verkooplink')
  assert.equal(saleUrlFromLinks([]), '')

  const official = {
    title: 'Ticketverkoop Lowlands 2027',
    summary: 'De kaartverkoop begint zaterdag 6 februari om 11:00 via Ticketmaster.',
    source_url: 'https://lowlands.nl/updates/ticketverkoop-ll27/',
    published_at: '2026-11-10',
    links: JSON.stringify(card.links),
  }
  const event = {
    title: 'Lowlands 2027 - Festivalticket',
    source_url: 'https://www.ticketmaster.nl/event/lowlands-2027-festivalticket-tickets/1783000001',
    published_at: '2026-11-16',
  }
  assert.equal(ticketSaleUrl([official, event]), event.source_url, 'het Ticketmaster-event wint')
  assert.equal(ticketSaleUrl([official]), 'https://lowlands.nl/tickets/ticketinformatie', 'anders de ticketpagina uit het bericht')
  assert.equal(
    ticketSaleUrl([{ ...event, title: 'Lowlands 2026 - Festivalticket', source_url: 'https://www.ticketmaster.nl/event/lowlands-2026-tickets/1783000002' }]),
    '',
    'een event van een vorige editie is geen verkooplink voor 2027',
  )
  assert.equal(ticketSaleUrl([]), '')
})

test('een recensie zonder jaartal in de titel is een terugblik, geen nieuws', () => {
  // Zo staan ze echt in de feeds: OOR zet het jaartal in de inleiding of alleen
  // in de \"Gezien:\"-regel, 3voor12 noemt het vaak nergens.
  const lorde = {
    title: 'Lorde snoert de zeurpieten vakkundig de mond op Lowlands',
    summary: 'In de laatste anderhalf uur van Lowlands 2026 snoert de zangeres al die zeurpieten de mond.',
    publishedAt: '2026-08-24',
  }
  const dijon = {
    title: 'Bezeten Dijon is de grootste perfectionist van Lowlands',
    summary: 'Zondagavond in de Heineken, met een unieke sound.',
    publishedAt: '2026-08-24',
  }
  assert.equal(aboutPastEdition(lorde), true, 'het jaartal staat in de inleiding')
  assert.equal(relevantToPlanner(lorde), false)
  assert.equal(aboutPastEdition(dijon), true, 'in augustus gaat Lowlands-nieuws over de editie van dat jaar')
  assert.equal(relevantToPlanner(dijon), false)

  // Ook de oude archieven van de feeds vallen af: juli 2026 gaat over 2026, en
  // 2023 is al helemaal oud nieuws. Zonder jaartal in de tekst, maar de datum
  // zegt het.
  assert.equal(
    aboutPastEdition({
      title: 'Lowlands is nog altijd niet uitverkocht, maar organisatie maakt zich geen zorgen',
      summary: 'Ruim vijf maanden na de start van de verkoop zijn er nog tickets.',
      publishedAt: '2026-07-15',
    }),
    true,
  )
  assert.equal(
    aboutPastEdition({
      title: 'Zelfs met een fikse prijsverhoging zijn Lowlands en Tomorrowland uitverkocht',
      summary: '',
      publishedAt: '2023-02-06',
    }),
    true,
  )
  assert.equal(
    aboutPastEdition({ title: 'Lowlands breidt het terrein uit', summary: '', publishedAt: '2026-09-10' }),
    false,
    'na de vorige editie gaat het over de komende',
  )

  assert.equal(
    relevantToPlanner({ title: "Terugblik: Lowlands in foto's", summary: '', publishedAt: '2026-11-02' }),
    false,
    'een terugblik kan niet over een editie gaan die nog moet komen',
  )
  assert.equal(relevantToPlanner({ title: "Lowlands 2026 in foto's", summary: '', publishedAt: '2026-08-30' }), false)
  assert.equal(
    relevantToPlanner({ title: 'Lowlands zoekt een stagiair', summary: 'Voor de editie van 2026.', publishedAt: '2026-09-01' }),
    false,
    'ook \"de editie van 2026\" telt als jaartal',
  )

  // En het nieuws dat wél over 2027 gaat blijft staan, ook zonder jaartal.
  assert.equal(
    relevantToPlanner({ title: 'Lowlands breidt het terrein uit', summary: 'Meer ruimte bij de Alpha.', publishedAt: '2026-11-10' }),
    true,
  )
  assert.equal(
    relevantToPlanner({ title: 'Lowlands: eerste namen onderweg', summary: 'De geruchten gaan over 2027.', publishedAt: '2026-11-10' }),
    true,
  )
  assert.equal(
    relevantToPlanner({ title: 'Lowlands 2027: eerste namen', summary: 'In 2015 stond de band er al.', publishedAt: '2026-11-10' }),
    true,
    'een oud jaartal in de inleiding weegt niet zwaarder dan 2027 in de titel',
  )

  // Een bericht dat terugkijkt én vooruitkijkt hoort er wel bij: het jaartal van
  // de komende editie telt, ook als het niet aan \"Lowlands\" vastgeplakt staat.
  assert.equal(
    relevantToPlanner({
      title: "Lowlands bouwt om: 'vlekkenplannen' voor 2027",
      summary: 'Na Lowlands 2026, drukker dan ooit, gaat het terrein op de schop voor 2027.',
      publishedAt: '2026-09-01',
    }),
    true,
  )
  assert.equal(
    relevantToPlanner({
      title: "Lowlands 2026 in foto's, tot volgend jaar!",
      summary: 'We zien jullie weer in 2027.',
      publishedAt: '2026-08-30',
    }),
    false,
    'een terugblik-woord houdt het bij de oude editie',
  )
})

test('een feed met recensies levert alleen het bericht over de komende editie', () => {
  const mixed = wrap(
    article(
      'Lorde snoert de zeurpieten vakkundig de mond op Lowlands',
      'https://oor.nl/concerten/lorde-snoert-de-zeurpieten-de-mond-op-lowlands/',
      'Mon, 24 Aug 2026 11:27:34 +0000',
    ) +
      article(
        'Bezeten Dijon is de grootste perfectionist van Lowlands',
        'https://oor.nl/concerten/bezeten-dijon-is-de-grootste-perfectionist-van-lowlands/',
        'Mon, 24 Aug 2026 09:34:50 +0000',
      ) +
      article(
        'Lowlands breidt het terrein uit voor 2027',
        'https://oor.nl/news/lowlands-terrein-2027/',
        'Mon, 16 Nov 2026 08:00:00 +0000',
      ),
  )
  assert.deepEqual(
    lowlandsItems(mixed).map((item) => item.title),
    ['Lowlands breidt het terrein uit voor 2027'],
    'de twee recensies van de vorige editie vallen af',
  )
})

test('ook de eigen site laat een terugblik op de vorige editie vallen', () => {
  const html = `<div><a href="/updates/aftermovie/" class="article-item"><div class="tag-label article-item__tag"><span>2 weken geleden</span></div><h2>De Lowlands 2026 Aftermovie</h2><div class="rich-text article-item__introduction"><p>Lowlands 2026 was van jullie.</p></div></a><a href="/updates/save-the-date/" class="article-item"><div class="tag-label article-item__tag"><span>2 maanden geleden</span></div><h2>Save the date: Lowlands 2027</h2><div class="rich-text article-item__introduction"><p>20, 21 en 22 augustus 2027 in Biddinghuizen.</p></div></a></div>`
  const items = updateItems(html, '2026-11-16')
  assert.deepEqual(items.map((item) => item.title), ['Save the date: Lowlands 2027'])
})

test('een bericht over de kaartverkoop van de komende editie wordt herkend', () => {
  const sale = {
    title: 'Kaartverkoop Lowlands 2027 begint zaterdag 6 februari',
    summary: 'Om 11:00 via Ticketmaster.',
    publishedAt: '2027-01-20',
  }
  assert.equal(ticketSaleNews(sale), true)
  assert.equal(
    ticketSaleNews(
      { title: 'Ticketinformatie LL27', summary: 'De kaartverkoop begint zaterdag om 11:00.', publishedAt: '2027-01-20' },
      { official: true },
    ),
    true,
    'de officiële pagina hoeft Lowlands niet in de titel te noemen',
  )
  assert.equal(
    ticketSaleNews(
      { title: 'Openbaar vervoer naar Lowlands 2027', summary: 'De ticketverkoop start zaterdag 6 februari.', publishedAt: '2027-01-20' },
    ),
    true,
    'het onderwerp mag ook in de inleiding staan',
  )
  assert.equal(
    ticketSaleNews({ title: 'Kaartverkoop Lowlands begint zaterdag', summary: 'Om 11:00.', publishedAt: '2027-02-01' }),
    true,
    'zonder jaartal telt een bericht uit februari 2027 mee',
  )
  assert.equal(
    ticketSaleNews({ title: 'Kaartverkoop Lowlands begint zaterdag', summary: '', publishedAt: '2026-08-20' }),
    false,
    'zonder jaartal en vóór september van het jaar daarvoor niet',
  )
  assert.equal(
    ticketSaleNews(
      {
        title: 'Eerste namen en start kaartverkoop',
        summary: 'De kaartverkoop start zaterdag 12 december om 10.00 uur.',
        publishedAt: '2026-12-07',
      },
      { official: true },
    ),
    true,
    'een decemberverkoop in het jaar vóór de editie telt mee, ook zonder jaartal',
  )
  assert.equal(
    ticketSaleNews({ title: 'Lowlands 2027: eerste namen onderweg', summary: '', publishedAt: '2026-11-10' }),
    false,
    'geen ticketonderwerp',
  )
  assert.equal(
    ticketSaleNews({ title: 'Kaartverkoop Lowlands 2026 begint zaterdag', summary: '', publishedAt: '2026-02-01' }),
    false,
    'een oude editie telt niet',
  )
  assert.equal(
    ticketSaleNews({ title: 'Tickets voor Pinkpop 2027', summary: '', publishedAt: '2027-01-10' }),
    false,
    'zonder Lowlands geen melding',
  )
  assert.equal(
    ticketSaleNews({ title: 'Ticketinformatie LL26', summary: '', publishedAt: '2026-02-01' }, { official: true }),
    false,
    'een officieel bericht over 2026 telt niet',
  )
})

// De sitemap van lowlands.nl: elke update is een <url> met een echte <lastmod>,
// en de index /updates/ staat er zelf ook in.
const SITEMAP = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://lowlands.nl/</loc><lastmod>2026-11-11</lastmod></url>
  <url><loc>https://lowlands.nl/updates/</loc><lastmod>2026-02-03</lastmod></url>
  <url><loc>https://lowlands.nl/updates/stagevacature-ll27/</loc><lastmod>2026-11-10</lastmod></url>
  <url><loc>https://lowlands.nl/updates/de-lowlands-2026-aftermovie/</loc><lastmod>2026-11-02</lastmod></url>
  <url><loc>https://lowlands.nl/updates/mega-photo-dump-lowlands-2027/</loc><lastmod>2026-09-02</lastmod></url>
  <url><loc>https://lowlands.nl/updates/jip-van-someren-winnaar-kick-that-ass-award-2026/</loc><lastmod>2026-10-21T09:00:00+00:00</lastmod></url>
  <url><loc>https://lowlands.nl/updates/zonder-datum/</loc></url>
</urlset>`

test('de sitemap levert de officiële updates met hun echte lastmod-datum', () => {
  assert.equal(OFFICIAL_SITEMAP_URL, 'https://lowlands.nl/sitemap.xml')
  const items = sitemapItems(SITEMAP)
  assert.deepEqual(
    items.map((item) => item.title),
    ['Stagevacature ll27', 'Jip van someren winnaar kick that ass award 2026', 'Mega photo dump lowlands 2027'],
    'de index, de aftermovie (oude editie) en een entry zonder datum vallen af',
  )
  assert.deepEqual(
    items.map((item) => item.publishedAt),
    ['2026-11-10', '2026-10-21', '2026-09-02'],
    'de echte lastmod, nieuwste eerst, en een datum met tijd wordt een dag',
  )
  assert.equal(items[0].link, 'https://lowlands.nl/updates/stagevacature-ll27/')
  assert.equal(items[0].summary, '', 'geen verzonnen samenvatting: de sitemap heeft er geen')
  assert.equal(sitemapItems(SITEMAP, 1).length, 1, 'de bovengrens werkt')
  assert.equal(sitemapItems('').length, 0)
  assert.equal(sitemapItems('<urlset><url><loc>https://lowlands.nl/updates/x/</loc></url></urlset>').length, 0)
})

test('de planner haalt nieuws bij meer bronnen dan Festileaks alleen', () => {
  assert.deepEqual(
    SOURCES.map((source) => source.name),
    ['lowlands.nl', 'Ticketmaster', 'Festileaks', '3voor12', 'OOR', 'Festivalinfo', 'NU.nl', 'jfk.nl'],
  )
  assert.deepEqual(SOURCES.filter((source) => source.official).map((source) => source.name), ['lowlands.nl'], 'alleen de eigen site is officieel')
  const festileaks = SOURCES.find((source) => source.name === 'Festileaks')
  assert.deepEqual(festileaks.urls, FEED_URLS, 'de tag blijft de eerste Festileaks-bron')
  // Twee bronnen met een eigen Lowlands-feed, allebei met een eigen naam in de
  // bronregel zodat je bij elk bericht ziet waar het vandaan komt.
  assert.deepEqual(SOURCES.find((source) => source.name === 'NU.nl').urls, [NU_LOWLANDS_FEED_URL])
  // Alleen de Lowlands-tag: de hoofd-feed van jfk.nl gaat over auto's en horloges.
  assert.deepEqual(SOURCES.find((source) => source.name === 'jfk.nl').urls, [JFK_LOWLANDS_FEED_URL])
  assert.ok(SOURCES.every((source) => source.urls.every((url) => /^https:\/\//.test(url))))
  assert.equal(new Set(SOURCES.map((source) => source.name)).size, SOURCES.length, 'elke bron heeft een eigen naam')
})

test('een 2027-event op Ticketmaster is nieuws, met de datum die daar staat', () => {
  const payload = JSON.stringify({
    total: 3,
    events: [
      {
        title: 'Lowlands 2027 - Festivalticket',
        url: 'https://www.ticketmaster.nl/event/lowlands-2027-festivalticket-tickets/1783000001',
        dates: { startDate: '2027-08-20T10:00:00Z', onsaleDate: '2027-02-06T10:00:00Z' },
        venue: { name: 'Evenemententerrein Walibi Holland', city: 'Biddinghuizen' },
      },
      {
        title: 'Lowlands 2026 - Festivalticket',
        url: 'https://www.ticketmaster.nl/event/lowlands-2026-festivalticket-tickets/1783000002',
        dates: { startDate: '2026-08-21T10:00:00Z' },
      },
      {
        title: "Oasis Live '27",
        url: 'https://www.ticketmaster.nl/event/oasis-live-27-tickets/1783000003',
        dates: { startDate: '2027-07-16T17:00:00Z' },
      },
    ],
  })

  const items = ticketmasterItems(payload, '2026-11-16')
  assert.equal(items.length, 1, 'alleen het Lowlands-event van de komende editie')
  assert.equal(items[0].title, 'Lowlands 2027 - Festivalticket')
  assert.equal(items[0].link, 'https://www.ticketmaster.nl/event/lowlands-2027-festivalticket-tickets/1783000001')
  assert.equal(items[0].publishedAt, '2026-11-16', 'de dag waarop wij het zagen')
  assert.equal(items[0].sale, true, 'de verversing laat hier de bel van de planner rinkelen')
  assert.equal(items[0].kind, 'gerucht', 'Ticketmaster is niet de organisatie: nog niet bevestigd')
  assert.match(items[0].summary, /20 augustus 2027/)
  assert.match(items[0].summary, /6 februari 2027/, 'de verkoopstart staat erbij')
  assert.match(items[0].summary, /Evenemententerrein Walibi Holland, Biddinghuizen/)

  // Zonder verkoopstart geen verzonnen verkoopdatum.
  const noSale = ticketmasterItems(
    JSON.stringify({
      events: [
        {
          title: 'Lowlands 2027 - Festivalticket',
          url: 'https://www.ticketmaster.nl/event/lowlands-2027/4',
          dates: { startDate: '2027-08-20T10:00:00Z' },
        },
      ],
    }),
    '2026-11-16',
  )
  assert.equal(noSale.length, 1)
  assert.doesNotMatch(noSale[0].summary, /Verkoopstart/)

  // Zonder startdatum weten we de editie niet, dus telt het event niet mee.
  assert.deepEqual(
    ticketmasterItems(
      JSON.stringify({ events: [{ title: 'Lowlands 2027', url: 'https://www.ticketmaster.nl/event/x/5', dates: {} }] }),
      '2026-11-16',
    ),
    [],
  )
  assert.deepEqual(ticketmasterItems('{"events":[]}', '2026-11-16'), [], 'geldige JSON zonder events is een lege lijst')
  // Geen leesbare JSON is iets anders dan een lege lijst: dat is een bronfout.
  assert.equal(ticketmasterItems('<!doctype html><html><body>Even geduld</body></html>', '2026-11-16'), null)
  assert.equal(ticketmasterItems('', '2026-11-16'), null)
})

test('een datum telt alleen als hij bij de verkoopwoorden staat', () => {
  // Het officiële bericht noemt eerst de festivaldatum; die mag de kaart nooit
  // als verkoopdatum bevestigen.
  assert.deepEqual(
    saleFactsFromText('Lowlands 2027 is van 20 tot 22 augustus 2027. De kaartverkoop begint op zaterdag 6 februari om 11:00.'),
    { date: '2027-02-06', time: '11:00' },
  )
  // Omgekeerd: de verkoopdatum eerst, de festivalperiode erna.
  assert.deepEqual(
    saleFactsFromText('Kaartverkoop 6 februari om 11:00; het festival duurt van 20 tot 22 augustus 2027.'),
    { date: '2027-02-06', time: '11:00' },
  )
  // Een periode met een streepje is ook geen moment.
  assert.deepEqual(
    saleFactsFromText('De kaartverkoop voor Lowlands 2027 (20–22 augustus) begint op 6 februari 2027.'),
    { date: '2027-02-06', time: null },
  )
  // Zonder jaartal hoort een decemberdatum bij het jaar vóór de editie: de
  // verkoop voor Lowlands 2027 begon op 12 december 2026.
  assert.deepEqual(
    saleFactsFromText('De kaartverkoop start zaterdag 12 december om 10.00 uur via Ticketmaster.'),
    { date: '2026-12-12', time: '10:00' },
  )
  // Alleen een festivaldatum, zonder verkoopwoord in de buurt: geen datum.
  assert.equal(saleFactsFromText('Lowlands 2027 is van 20 tot 22 augustus.'), null)
  // Een verkoopwoord in een andere zin telt niet mee.
  assert.equal(saleFactsFromText('Lowlands duurt tot 22 augustus 2027. De kaartverkoop begint in februari.'), null)
  // Te ver weg in dezelfde zin is ook te zwak om op te bevestigen.
  assert.equal(
    saleFactsFromText(
      'De kaartverkoop van deze editie verloopt via Ticketmaster, met wachtrijen, accounts en betaalafspraken, en de datum die daarbij hoort is 20 augustus 2027.',
    ),
    null,
  )
})

test('prijs en maximum per persoon komen alleen uit de zin over de verkoop', () => {
  const withPrice = saleFactsFromText(
    'De kaartverkoop begint zaterdag 6 februari om 11:00. Een ticket kost €365 inclusief servicekosten.',
  )
  assert.equal(withPrice.price, '€365')
  assert.equal('limit' in withPrice, false, 'zonder maximum geen sleutel, geen gok')

  const withBoth = saleFactsFromText('Kaarten vanaf €200, maximaal 2 per persoon, verkoop vanaf 6 februari.')
  assert.equal(withBoth.price, 'vanaf €200', '"vanaf" hoort erbij: dat staat er')
  assert.equal(withBoth.limit, 2)

  // Een bedrag uit een andere zin is niet de ticketprijs.
  assert.equal(
    saleFactsFromText('De camping kost €60 per nacht. De kaartverkoop begint 6 februari om 11:00.').price,
    undefined,
  )
  assert.equal(saleFactsFromText('Kaartverkoop 6 februari: max 4 kaarten p.p.').limit, 4, 'ook p.p. telt')
  assert.equal(
    'limit' in saleFactsFromText('Kaartverkoop 6 februari: maximaal 4 kaarten.'),
    false,
    'zonder "per persoon" is vier kaarten geen maximum per persoon',
  )
})

test('de officiële verkoopdatum komt uit het bericht van lowlands.nl zelf', () => {
  assert.deepEqual(saleFactsFromText('De kaartverkoop begint zaterdag 6 februari om 11:00.'), {
    date: '2027-02-06',
    time: '11:00',
  })
  assert.deepEqual(saleFactsFromText('Lowlands 2027: kaartverkoop op 6 februari 2027, 11.00 uur'), {
    date: '2027-02-06',
    time: '11:00',
  })
  assert.deepEqual(saleFactsFromText('Verkoop start 06-02-2027 om 10:00'), { date: '2027-02-06', time: '10:00' })
  assert.equal(saleFactsFromText('De verkoop begint in februari'), null, 'zonder dag geen datum')
  assert.equal(saleFactsFromText('31 februari 2027'), null, 'een onmogelijke datum telt niet')
  assert.deepEqual(
    saleFactsFromText('Kaartverkoop 6 februari', 2028),
    { date: '2028-02-06', time: null },
    'zonder jaartal het editiejaar',
  )

  const official = {
    title: 'Ticketverkoop Lowlands 2027',
    summary: 'De kaartverkoop voor Lowlands 2027 begint zaterdag 6 februari om 11:00.',
    source_url: 'https://lowlands.nl/updates/ticketverkoop-ll27/',
    source_label: 'lowlands.nl, 10 november 2026',
    published_at: '2026-11-10',
  }
  const sale = officialSaleFromNews([official])
  assert.equal(sale.date, '2027-02-06')
  assert.equal(sale.time, '11:00')
  assert.equal(sale.link, official.source_url)
  assert.equal(sale.sourceLabel, official.source_label)
  assert.equal(sale.title, official.title)

  // Alleen lowlands.nl bevestigt; een artikel van Festileaks doet dat niet.
  assert.equal(
    officialSaleFromNews([{ ...official, source_url: 'https://festileaks.com/2026/11/ticketverkoop-lowlands-2027/' }]),
    null,
  )
  // Een bericht over de vorige editie telt niet voor 2027.
  assert.equal(
    officialSaleFromNews([
      { ...official, title: 'Ticketverkoop Lowlands 2026', summary: 'De kaartverkoop begon op 7 februari 2026.' },
    ]),
    null,
  )
  // Wel een officieel bericht, maar zonder leesbare datum: dat komt terug zonder datum.
  const noDate = officialSaleFromNews([
    { ...official, summary: 'De kaartverkoop voor Lowlands 2027 gaat binnenkort beginnen.' },
  ])
  assert.equal(noDate.date, null)
  assert.equal(noDate.link, official.source_url)
  assert.equal(officialSaleFromNews([]), null)
  // Het nieuwste bericht wint: dat met de datum die erin staat.
  const newer = {
    ...official,
    published_at: '2026-11-12',
    summary: 'De kaartverkoop begint op zaterdag 13 februari om 11:00.',
  }
  assert.equal(officialSaleFromNews([official, newer]).date, '2027-02-13')
})

test('de bronregel haalt de namen uit de configuratie en de redenen uit het logboek', () => {
  const config = [{ name: 'lowlands.nl', official: true }, { name: '3voor12' }, { name: 'jfk.nl' }]
  // Een logboek van een verversing van vroeger: een bron die niet meer bestaat,
  // eentje die nog wel bestaat met een fout, en een geslaagde met oude velden.
  const log = JSON.stringify({
    at: '2026-11-17T10:00:00.000Z',
    sources: [
      { name: 'Festival Fans', error: 'HTTP 404', found: 0, official: false },
      { name: '3voor12', error: 'HTTP 500', found: 0, official: false },
      { name: 'NU.nl', found: 3, official: false },
    ],
  })
  const line = sourceLine(config, log)
  assert.equal(line.at, '2026-11-17T10:00:00.000Z')
  assert.deepEqual(
    line.sources,
    [
      { name: 'lowlands.nl' },
      { name: '3voor12', error: 'HTTP 500' },
      { name: 'jfk.nl' },
    ],
    'namen uit de configuratie: Festival Fans en NU.nl staan er niet meer in',
  )
})

test('zonder leesbaar logboek staan de namen er zonder reden', () => {
  const config = [{ name: 'OOR' }]
  for (const log of [null, '', 'geen json', '{}', '[]']) {
    const line = sourceLine(config, log)
    assert.equal(line.at, null)
    assert.deepEqual(line.sources, [{ name: 'OOR' }])
  }
  assert.deepEqual(sourceLine([], '{}'), { at: null, sources: [] })
})

test('een bron die het weer doet verliest zijn reden', () => {
  const config = [{ name: 'OOR' }]
  const met = sourceLine(config, JSON.stringify({ at: 'x', sources: [{ name: 'OOR', error: 'HTTP 500' }] }))
  assert.equal(met.sources[0].error, 'HTTP 500')
  const zonder = sourceLine(config, JSON.stringify({ at: 'y', sources: [] }))
  assert.ok(!('error' in zonder.sources[0]), 'geen oude fout meer')
})
