import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:http'

import { Miniflare } from 'miniflare'

import { dutchDate, relativeDate } from '../src/news-feed.js'

execFileSync(process.execPath, ['test/build-test-worker.mjs'], { stdio: 'inherit' })

const ORIGIN = 'http://localhost'

const article = (title, link, pubDate) =>
  `<item><title>${title}</title><link>${link}</link><pubDate>${pubDate}</pubDate><description>${title}</description></item>`
const wrap = (items) => `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel>${items}</channel></rss>`

const LOWLANDS_LINK = 'https://festileaks.com/2026/11/nieuw-lowlands-bericht/'
const lowlandsArticle = article(
  'Lowlands 2027: Olivia Dean en Dua Lipa genoemd',
  LOWLANDS_LINK,
  'Mon, 16 Nov 2026 08:00:00 +0000',
)
const otherArticle = article(
  'Foo Fighters naar Werchter Parklife 2027',
  'https://festileaks.com/2026/11/foo-fighters-werchter-parklife/',
  'Mon, 16 Nov 2026 09:26:25 +0000',
)

// Een eigen feed in plaats van Festileaks, zodat de test deterministisch is en
// precies kan nabootsen dat de bron wél (of juist niet) over Lowlands schrijft.
let feedBody = wrap(lowlandsArticle + otherArticle)
let feedStatus = 200
let feedHits = 0
const feedServer = createServer((req, res) => {
  feedHits += 1
  res.writeHead(feedStatus, { 'content-type': 'application/rss+xml; charset=utf-8' })
  res.end(feedBody)
})
await new Promise((resolve) => feedServer.listen(0, '127.0.0.1', resolve))
const feedUrl = `http://127.0.0.1:${feedServer.address().port}/feed/`

const mf = new Miniflare({
  modules: true,
  scriptPath: 'test/.test-worker.js',
  compatibilityDate: '2026-08-06',
  d1Databases: { DB: 'news-refresh-' + Date.now() },
  bindings: {
    FREEBUFF_CLIENT_ID: 'test-client',
    FREEBUFF_ISSUER: 'https://freebuff.com/oidc',
    APP_ORIGIN: ORIGIN,
    NEWS_FEED_URL: feedUrl,
  },
})

const call = async (path, { user, method = 'GET', body } = {}) => {
  const res = await mf.dispatchFetch(ORIGIN + path, {
    method,
    headers: { 'content-type': 'application/json', origin: ORIGIN, ...(user ? { 'x-test-user': user } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  return { status: res.status, data: await res.json().catch(() => ({})) }
}
const state = async (user) => (await call('/api/state', { user })).data

after(async () => {
  await mf.dispose()
  await new Promise((resolve) => feedServer.close(resolve))
})

test('verversen haalt een nieuw Lowlands-bericht op met datum en bron', async () => {
  const joined = await call('/api/join', {
    user: 'u1',
    method: 'POST',
    body: { code: 'biddinghuizen2027', name: 'Eric' },
  })
  assert.equal(joined.status, 200)

  const res = await call('/api/news/refresh', { user: 'u1', method: 'POST' })
  assert.equal(res.status, 200)
  assert.equal(res.data.added, 1, 'één Lowlands-bericht toegevoegd')
  assert.equal(res.data.checked, 2, 'twee artikelen in de feed bekeken')
  assert.equal(res.data.error, null)

  const news = (await state('u1')).news
  const added = news.find((n) => n.source_url === LOWLANDS_LINK)
  assert.ok(added, 'het bericht staat in de staat')
  assert.equal(added.kind, 'nieuws')
  assert.equal(added.published_at, '2026-11-16')
  assert.equal(added.source_label, 'Festileaks, 16 november 2026')
  assert.equal(added.title, 'Lowlands 2027: Olivia Dean en Dua Lipa genoemd')
  assert.ok(!news.some((n) => n.source_url.includes('foo-fighters')), 'ander festivalnieuws komt er niet in')
})

test('nog eens verversen voegt hetzelfde bericht niet dubbel toe', async () => {
  const before = feedHits
  const res = await call('/api/news/refresh', { user: 'u1', method: 'POST' })
  assert.equal(res.status, 200)
  assert.equal(res.data.added, 0)
  assert.equal(res.data.checked, 2)
  assert.equal(res.data.error, null)
  assert.equal(feedHits, before + 1, 'de bron is echt opnieuw opgevraagd')

  const news = (await state('u1')).news.filter((n) => n.source_url === LOWLANDS_LINK)
  assert.equal(news.length, 1)
})

test('zonder Lowlands-bericht klopt de melding: niets toegevoegd, bron wel bereikbaar', async () => {
  feedBody = wrap(otherArticle)
  const res = await call('/api/news/refresh', { user: 'u1', method: 'POST' })
  assert.equal(res.status, 200)
  assert.equal(res.data.added, 0)
  assert.equal(res.data.checked, 1)
  assert.equal(res.data.error, null, 'geen foutmelding als de bron gewoon antwoordt')
})

test('een onbereikbare bron geeft een eerlijke fout in plaats van valse hoop', async () => {
  feedStatus = 500
  const res = await call('/api/news/refresh', { user: 'u1', method: 'POST' })
  assert.equal(res.status, 200)
  assert.equal(res.data.added, 0)
  assert.equal(res.data.checked, 0)
  assert.equal(res.data.error, 'De nieuwsbron is niet bereikbaar')
  assert.deepEqual(res.data.sources, [
    { name: 'Festileaks', found: 0, error: 'Festileaks: HTTP 500' },
  ])
})

// De officiële updates-pagina van lowlands.nl is HTML. Deze kaarten bootsen de
// echte markup na: een <a class="article-item"> met titel, inleiding en leeftijd.
const OFFICIAL_HTML = `<div><!--[--><a href="/updates/stagevacature-ll27/" class="article-item"><div class="tag-label article-item__tag"><span><!--[-->6 dagen geleden<!--[--></span></div><div class="article-item__inner"><h2 class="heading-2 article-item__title"><!--[-->Stagevacature LL27<!--[--></h2><div class="rich-text article-item__introduction"><p>Gezocht: dé festivalstagiair(e) van Lowlands 2027!</p></div></div></a><a href="/updates/zonder-leeftijd/" class="article-item"><h2>Zonder leeftijd</h2></a><!--]--></div>`

test('officieel lowlands.nl en 3voor12 komen er allebei in, elk met eigen bronregel', async () => {
  const htmlServer = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(OFFICIAL_HTML)
  })
  await new Promise((resolve) => htmlServer.listen(0, '127.0.0.1', resolve))
  const htmlUrl = `http://127.0.0.1:${htmlServer.address().port}/updates/`

  const threevoor12 = wrap(
    article(
      'Gerucht: The xx naar Lowlands 2027',
      'https://3voor12.vpro.nl/artikelen/lowlands-2027-gerucht',
      'Mon, 16 Nov 2026 10:00:00 +0000',
    ) +
      article(
        'Lowlands 2026: de beste acts van zondag',
        'https://3voor12.vpro.nl/artikelen/lowlands-2026-beste-acts',
        'Sun, 23 Aug 2026 10:00:00 +0000',
      ),
  )
  const secondServer = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'application/rss+xml; charset=utf-8' })
    res.end(threevoor12)
  })
  await new Promise((resolve) => secondServer.listen(0, '127.0.0.1', resolve))
  const secondUrl = `http://127.0.0.1:${secondServer.address().port}/rss.xml`

  const mf2 = new Miniflare({
    modules: true,
    scriptPath: 'test/.test-worker.js',
    compatibilityDate: '2026-08-06',
    d1Databases: { DB: 'news-multi-' + Date.now() },
    bindings: {
      FREEBUFF_CLIENT_ID: 'test-client',
      FREEBUFF_ISSUER: 'https://freebuff.com/oidc',
      APP_ORIGIN: ORIGIN,
      NEWS_SOURCES: JSON.stringify([
        { name: 'lowlands.nl', type: 'html', official: true, urls: [htmlUrl] },
        { name: '3voor12', type: 'rss', urls: [secondUrl] },
      ]),
    },
  })

  try {
    const call2 = async (path, { method = 'GET', body } = {}) => {
      const res = await mf2.dispatchFetch(ORIGIN + path, {
        method,
        headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-test-user': 'u2' },
        body: body ? JSON.stringify(body) : undefined,
      })
      return { status: res.status, data: await res.json().catch(() => ({})) }
    }

    const joined = await call2('/api/join', { method: 'POST', body: { code: 'biddinghuizen2027', name: 'Eric' } })
    assert.equal(joined.status, 200)

    const res = await call2('/api/news/refresh', { method: 'POST' })
    assert.equal(res.status, 200)
    assert.equal(res.data.error, null)
    assert.equal(res.data.added, 2, 'één officieel bericht en één 3voor12-bericht')
    assert.deepEqual(res.data.sources, [
      { name: 'lowlands.nl', found: 1 },
      { name: '3voor12', found: 1 },
    ])

    const news = (await call2('/api/state')).data.news
    const today = new Date().toISOString().slice(0, 10)
    const official = news.find((n) => n.source_url === 'https://lowlands.nl/updates/stagevacature-ll27/')
    assert.ok(official, 'het officiële bericht staat in de staat')
    assert.equal(official.title, 'Stagevacature LL27')
    assert.equal(official.kind, 'nieuws', 'wat lowlands.nl zelf plaatst is nieuws')
    assert.equal(official.published_at, relativeDate('6 dagen geleden', today))
    assert.equal(official.source_label, `lowlands.nl, ${dutchDate(relativeDate('6 dagen geleden', today))}`)

    const rumor = news.find((n) => n.source_url === 'https://3voor12.vpro.nl/artikelen/lowlands-2027-gerucht')
    assert.ok(rumor, 'het 3voor12-bericht staat er ook')
    assert.equal(rumor.kind, 'gerucht', 'bij een brede bron blijft een geruchtenkop een gerucht')
    assert.match(rumor.source_label, /^3voor12, /)
    assert.ok(
      !news.some((n) => String(n.source_url || '') === 'https://3voor12.vpro.nl/artikelen/lowlands-2026-beste-acts'),
      'een terugblik op de vorige editie komt uit de feed niet binnen',
    )
  } finally {
    await mf2.dispose()
    secondServer.close()
    htmlServer.close()
  }
})

test('de sitemap is de terugval als de updates-pagina niets meer oplevert', async () => {
  const SITEMAP = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://lowlands.nl/updates/</loc><lastmod>2026-02-03</lastmod></url>
  <url><loc>https://lowlands.nl/updates/stagevacature-ll27/</loc><lastmod>2026-11-10</lastmod></url>
  <url><loc>https://lowlands.nl/updates/nieuwe-site-update/</loc><lastmod>2026-11-14</lastmod></url>
</urlset>`

  let pageBody = OFFICIAL_HTML
  let sitemapHits = 0
  const pageServer = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(pageBody)
  })
  const sitemapServer = createServer((req, res) => {
    sitemapHits += 1
    res.writeHead(200, { 'content-type': 'application/xml; charset=utf-8' })
    res.end(SITEMAP)
  })
  await new Promise((resolve) => pageServer.listen(0, '127.0.0.1', resolve))
  await new Promise((resolve) => sitemapServer.listen(0, '127.0.0.1', resolve))

  const mf3 = new Miniflare({
    modules: true,
    scriptPath: 'test/.test-worker.js',
    compatibilityDate: '2026-08-06',
    d1Databases: { DB: 'news-sitemap-' + Date.now() },
    bindings: {
      FREEBUFF_CLIENT_ID: 'test-client',
      FREEBUFF_ISSUER: 'https://freebuff.com/oidc',
      APP_ORIGIN: ORIGIN,
      NEWS_SOURCES: JSON.stringify([
        {
          name: 'lowlands.nl',
          type: 'html',
          official: true,
          urls: [`http://127.0.0.1:${pageServer.address().port}/updates/`],
          sitemap: `http://127.0.0.1:${sitemapServer.address().port}/sitemap.xml`,
        },
      ]),
    },
  })

  try {
    const call3 = async (path, { method = 'GET', body } = {}) => {
      const res = await mf3.dispatchFetch(ORIGIN + path, {
        method,
        headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-test-user': 'u3' },
        body: body ? JSON.stringify(body) : undefined,
      })
      return { status: res.status, data: await res.json().catch(() => ({})) }
    }

    const joined = await call3('/api/join', { method: 'POST', body: { code: 'biddinghuizen2027', name: 'Guusje' } })
    assert.equal(joined.status, 200)

    // Zolang de pagina kaarten oplevert, blijft de sitemap ongebruikt.
    const first = await call3('/api/news/refresh', { method: 'POST' })
    assert.equal(first.status, 200)
    assert.equal(first.data.added, 1)
    assert.equal(sitemapHits, 0, 'de sitemap wordt niet opgevraagd als de pagina werkt')

    // Na een restyling levert de pagina niets meer op; dan pas de sitemap.
    pageBody = '<html><body><h1>De site is vernieuwd</h1><p>Geen artikelkaarten meer.</p></body></html>'
    const second = await call3('/api/news/refresh', { method: 'POST' })
    assert.equal(second.status, 200)
    assert.equal(sitemapHits, 1, 'nu valt hij terug op de sitemap')
    assert.equal(second.data.added, 1, 'het nieuwe bericht komt binnen; de stagevacature was al bekend')

    const news = (await call3('/api/state')).data.news
    const fallback = news.find((n) => n.source_url === 'https://lowlands.nl/updates/nieuwe-site-update/')
    assert.ok(fallback, 'het bericht uit de sitemap staat in de lijst')
    assert.equal(fallback.title, 'Nieuwe site update', 'de titel komt uit de slug')
    assert.equal(fallback.published_at, '2026-11-14', 'de echte lastmod-datum')
    assert.equal(fallback.kind, 'nieuws', 'wat lowlands.nl plaatst is nieuws')
    assert.equal(fallback.source_label, 'lowlands.nl, 14 november 2026')

    const third = await call3('/api/news/refresh', { method: 'POST' })
    assert.equal(third.data.added, 0)
    assert.equal(sitemapHits, 2, 'zolang de pagina leeg blijft, blijft de sitemap de bron')
  } finally {
    await mf3.dispose()
    pageServer.close()
    sitemapServer.close()
  }
})

test('de planner belt zelf als er nieuws over de kaartverkoop 2027 binnenkomt', async () => {
  const saleArticle = article(
    'Kaartverkoop Lowlands 2027 begint zaterdag 6 februari',
    'https://festileaks.com/2027/01/kaartverkoop-lowlands-2027/',
    'Wed, 20 Jan 2027 10:00:00 +0000',
  )
  const secondSale = article(
    'Ticketinformatie Lowlands 2027: vanaf 11:00',
    'https://festileaks.com/2027/01/ticketinformatie-lowlands-2027/',
    'Thu, 21 Jan 2027 09:00:00 +0000',
  )
  const normal = article(
    'Lowlands 2027: eerste namen onderweg',
    'https://festileaks.com/2027/02/lowlands-2027-namen/',
    'Mon, 01 Feb 2027 09:00:00 +0000',
  )

  let body = wrap(saleArticle)
  const server = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'application/rss+xml; charset=utf-8' })
    res.end(body)
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))

  const mf5 = new Miniflare({
    modules: true,
    scriptPath: 'test/.test-worker.js',
    compatibilityDate: '2026-08-06',
    d1Databases: { DB: 'news-tickets-' + Date.now() },
    bindings: {
      FREEBUFF_CLIENT_ID: 'test-client',
      FREEBUFF_ISSUER: 'https://freebuff.com/oidc',
      APP_ORIGIN: ORIGIN,
      NEWS_FEED_URL: `http://127.0.0.1:${server.address().port}/feed/`,
    },
  })

  try {
    const call5 = async (path, { user = 'u1', method = 'GET', payload } = {}) => {
      const res = await mf5.dispatchFetch(ORIGIN + path, {
        method,
        headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-test-user': user },
        body: payload ? JSON.stringify(payload) : undefined,
      })
      return { status: res.status, data: await res.json().catch(() => ({})) }
    }

    assert.equal((await call5('/api/join', { method: 'POST', payload: { code: 'biddinghuizen2027', name: 'Eric' } })).status, 200)
    assert.equal(
      (await call5('/api/join', { user: 'u2', method: 'POST', payload: { code: 'biddinghuizen2027', name: 'Guusje' } })).status,
      200,
    )

    const first = await call5('/api/news/refresh', { method: 'POST' })
    assert.equal(first.data.added, 1)
    assert.equal(first.data.ticketAlerts, 1, 'de planner belt één keer')

    // Guusje ziet de bel, en het bericht staat meteen bij Belangrijk.
    const seenByGuusje = (await call5('/api/state', { user: 'u2' })).data
    const item = seenByGuusje.news.find((n) => n.source_url === 'https://festileaks.com/2027/01/kaartverkoop-lowlands-2027/')
    assert.ok(item, 'het bericht staat in de lijst')
    assert.equal(item.important, 1)
    assert.equal(item.flagged_by, 'planner')
    assert.equal(seenByGuusje.newsAlerts.length, 1)
    assert.equal(seenByGuusje.newsAlerts[0].user_id, 'planner', 'de bel komt van de planner, niet van Eric')
    assert.equal(seenByGuusje.newsAlerts[0].news_id, item.id)
    assert.equal(seenByGuusje.newsAlerts[0].isNew, true)

    // Eric ziet dezelfde bel: hij is van de planner, niet van zijn maatje.
    const seenByEric = (await call5('/api/state')).data
    assert.equal(seenByEric.newsAlerts.length, 1)
    assert.equal(seenByEric.newsAlerts[0].isNew, true)

    // Nog eens verversen levert geen tweede bel op.
    const again = await call5('/api/news/refresh', { method: 'POST' })
    assert.equal(again.data.added, 0)
    assert.equal(again.data.ticketAlerts, 0)

    // Een tweede bericht over de verkoop wordt belangrijk, maar belt niet opnieuw.
    body = wrap(secondSale)
    const second = await call5('/api/news/refresh', { method: 'POST' })
    assert.equal(second.data.added, 1)
    assert.equal(second.data.ticketAlerts, 0, 'één bel per onderwerp')
    const after = (await call5('/api/state')).data
    assert.equal(after.news.filter((n) => n.important).length, 2)
    assert.equal(after.newsAlerts.length, 1)

    // Gewoon nieuws wordt niet belangrijk en belt niet.
    body = wrap(normal)
    const third = await call5('/api/news/refresh', { method: 'POST' })
    assert.equal(third.data.added, 1)
    const finalState = (await call5('/api/state')).data
    const normalItem = finalState.news.find((n) => n.title === 'Lowlands 2027: eerste namen onderweg')
    assert.equal(normalItem.important, 0)
    assert.equal(finalState.newsAlerts.length, 1)
  } finally {
    await mf5.dispose()
    server.close()
  }
})

test('een 2027-event op Ticketmaster komt binnen als belangrijk bericht met de bel', async () => {
  const event2027 = {
    title: 'Lowlands 2027 - Festivalticket',
    url: 'https://www.ticketmaster.nl/event/lowlands-2027-festivalticket-tickets/1783000001',
    dates: { startDate: '2027-08-20T10:00:00Z', onsaleDate: '2027-02-06T10:00:00Z' },
    venue: { name: 'Evenemententerrein Walibi Holland', city: 'Biddinghuizen' },
  }
  const event2026 = {
    title: 'Lowlands 2026 - Festivalticket',
    url: 'https://www.ticketmaster.nl/event/lowlands-2026-festivalticket-tickets/1783000002',
    dates: { startDate: '2026-08-21T10:00:00Z' },
    venue: { name: 'Evenemententerrein Walibi Holland', city: 'Biddinghuizen' },
  }
  let body = JSON.stringify({ total: 1, events: [event2027] })

  const server = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' })
    res.end(body)
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const url = `http://127.0.0.1:${server.address().port}/api/search/events/artist/877267`

  const mf6 = new Miniflare({
    modules: true,
    scriptPath: 'test/.test-worker.js',
    compatibilityDate: '2026-08-06',
    d1Databases: { DB: 'news-ticketmaster-' + Date.now() },
    bindings: {
      FREEBUFF_CLIENT_ID: 'test-client',
      FREEBUFF_ISSUER: 'https://freebuff.com/oidc',
      APP_ORIGIN: ORIGIN,
      NEWS_SOURCES: JSON.stringify([{ name: 'Ticketmaster', type: 'ticketmaster', urls: [url] }]),
    },
  })

  try {
    const call6 = async (path, { user = 'u1', method = 'GET', payload } = {}) => {
      const res = await mf6.dispatchFetch(ORIGIN + path, {
        method,
        headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-test-user': user },
        body: payload ? JSON.stringify(payload) : undefined,
      })
      return { status: res.status, data: await res.json().catch(() => ({})) }
    }

    assert.equal((await call6('/api/join', { method: 'POST', payload: { code: 'biddinghuizen2027', name: 'Eric' } })).status, 200)
    assert.equal(
      (await call6('/api/join', { user: 'u2', method: 'POST', payload: { code: 'biddinghuizen2027', name: 'Guusje' } })).status,
      200,
    )

    const first = await call6('/api/news/refresh', { method: 'POST' })
    assert.equal(first.data.added, 1)
    assert.equal(first.data.ticketAlerts, 1, 'de planner belt bij het eerste 2027-event')
    assert.deepEqual(first.data.sources, [{ name: 'Ticketmaster', found: 1 }])

    const state2 = (await call6('/api/state', { user: 'u2' })).data
    const item = state2.news.find((n) => n.source_url === event2027.url)
    assert.ok(item, 'het event staat in de nieuwslijst')
    assert.equal(item.title, 'Lowlands 2027 - Festivalticket')
    assert.equal(item.important, 1)
    assert.equal(item.flagged_by, 'planner')
    assert.equal(item.kind, 'gerucht', 'een Ticketmaster-event is nog niet bevestigd door lowlands.nl')
    assert.match(item.source_label, /^Ticketmaster, /)
    assert.match(item.summary, /20 augustus 2027/)
    assert.match(item.summary, /6 februari 2027/)
    assert.equal(state2.newsAlerts.length, 1)
    assert.equal(state2.newsAlerts[0].user_id, 'planner')
    assert.equal(state2.newsAlerts[0].news_id, item.id)

    // Nog eens verversen: hetzelfde event levert niets nieuws en geen tweede bel.
    const again = await call6('/api/news/refresh', { method: 'POST' })
    assert.equal(again.data.added, 0)
    assert.equal(again.data.ticketAlerts, 0)

    // Alleen een event van de vorige editie: geen bericht, geen bel.
    body = JSON.stringify({ total: 1, events: [event2026] })
    const old = await call6('/api/news/refresh', { method: 'POST' })
    assert.equal(old.data.added, 0)
    assert.equal(old.data.ticketAlerts, 0)
    assert.deepEqual(old.data.sources, [{ name: 'Ticketmaster', found: 0 }])
    assert.equal((await call6('/api/state', { user: 'u2' })).data.newsAlerts.length, 1)
  } finally {
    await mf6.dispose()
    server.close()
  }
})

test('een Ticketmaster-pagina zonder leesbare JSON telt als bronfout, niet als niets nieuws', async () => {
  // HTTP 200, maar HTML: zo ziet een blokkade- of foutpagina van Ticketmaster
  // eruit. De verversing hoort dat bij de bron te melden, niet als "found 0".
  const server = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end('<!doctype html><html><body><h1>Even geduld — je wordt doorgestuurd</h1></body></html>')
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const url = `http://127.0.0.1:${server.address().port}/api/search/events/artist/877267`

  const mf7 = new Miniflare({
    modules: true,
    scriptPath: 'test/.test-worker.js',
    compatibilityDate: '2026-08-06',
    d1Databases: { DB: 'news-ticketmaster-html-' + Date.now() },
    bindings: {
      FREEBUFF_CLIENT_ID: 'test-client',
      FREEBUFF_ISSUER: 'https://freebuff.com/oidc',
      APP_ORIGIN: ORIGIN,
      NEWS_SOURCES: JSON.stringify([{ name: 'Ticketmaster', type: 'ticketmaster', urls: [url] }]),
    },
  })

  try {
    const call7 = async (path, { method = 'GET', payload } = {}) => {
      const res = await mf7.dispatchFetch(ORIGIN + path, {
        method,
        headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-test-user': 'u1' },
        body: payload ? JSON.stringify(payload) : undefined,
      })
      return { status: res.status, data: await res.json().catch(() => ({})) }
    }

    assert.equal(
      (await call7('/api/join', { method: 'POST', payload: { code: 'biddinghuizen2027', name: 'Eric' } })).status,
      200,
    )

    const res = await call7('/api/news/refresh', { method: 'POST' })
    assert.equal(res.status, 200)
    assert.equal(res.data.added, 0)
    assert.deepEqual(res.data.sources, [
      { name: 'Ticketmaster', found: 0, error: 'Ticketmaster: geen leesbare JSON' },
    ])
    assert.equal(res.data.error, null, 'de bron antwoordde wel; de fout staat bij de bron zelf')
  } finally {
    await mf7.dispose()
    server.close()
  }
})

test('elke bron die niet antwoordt of een foutstatus geeft staat met naam en reden bij Ververs', async () => {
  // Vier manieren waarop het mis kan gaan, naast elkaar: HTML die een 503 geeft
  // maar via de sitemap alsnog nieuws levert, een RSS-bron waarvan de eerste
  // URL faalt en de tweede werkt, een RSS-bron met alleen foutstatus, en een
  // bron waar niets luistert. Alleen wie niets opleverde staat er met een reden.
  const pageServer = createServer((req, res) => res.writeHead(503).end('niet nu'))
  await new Promise((resolve) => pageServer.listen(0, '127.0.0.1', resolve))
  const pageUrl = `http://127.0.0.1:${pageServer.address().port}/updates/`

  const sitemapServer = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'application/xml; charset=utf-8' })
    res.end(
      '<urlset><url><loc>https://lowlands.nl/updates/nachtkaart-ll27/</loc><lastmod>2026-11-12</lastmod></url></urlset>',
    )
  })
  await new Promise((resolve) => sitemapServer.listen(0, '127.0.0.1', resolve))
  const sitemapUrl = `http://127.0.0.1:${sitemapServer.address().port}/sitemap.xml`

  const brokenServer = createServer((req, res) => res.writeHead(500).end('kapot'))
  await new Promise((resolve) => brokenServer.listen(0, '127.0.0.1', resolve))
  const brokenUrl = `http://127.0.0.1:${brokenServer.address().port}/feed/`

  const workingServer = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'application/rss+xml; charset=utf-8' })
    res.end(
      wrap(
        article(
          'Lowlands 2027: eerste namen voor de Alpha',
          'https://festivalinfo.nl/lowlands-2027-eerste-namen/',
          'Mon, 16 Nov 2026 07:00:00 +0000',
        ),
      ),
    )
  })
  await new Promise((resolve) => workingServer.listen(0, '127.0.0.1', resolve))
  const workingUrl = `http://127.0.0.1:${workingServer.address().port}/feed/`

  // Een poort waar niets luistert: daar komt geen antwoord van.
  const closed = createServer(() => {})
  await new Promise((resolve) => closed.listen(0, '127.0.0.1', resolve))
  const deadUrl = `http://127.0.0.1:${closed.address().port}/feed/`
  await new Promise((resolve) => closed.close(resolve))

  const mf8 = new Miniflare({
    modules: true,
    scriptPath: 'test/.test-worker.js',
    compatibilityDate: '2026-08-06',
    d1Databases: { DB: 'news-source-errors-' + Date.now() },
    bindings: {
      FREEBUFF_CLIENT_ID: 'test-client',
      FREEBUFF_ISSUER: 'https://freebuff.com/oidc',
      APP_ORIGIN: ORIGIN,
      NEWS_SOURCES: JSON.stringify([
        { name: 'lowlands.nl', type: 'html', official: true, urls: [pageUrl], sitemap: sitemapUrl },
        { name: 'Festivalinfo', type: 'rss', urls: [brokenUrl, workingUrl] },
        { name: '3voor12', type: 'rss', urls: [brokenUrl] },
        { name: 'OOR', type: 'rss', urls: [deadUrl] },
      ]),
    },
  })

  try {
    const call8 = async (path, { method = 'GET', payload } = {}) => {
      const res = await mf8.dispatchFetch(ORIGIN + path, {
        method,
        headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-test-user': 'u1' },
        body: payload ? JSON.stringify(payload) : undefined,
      })
      return { status: res.status, data: await res.json().catch(() => ({})) }
    }

    assert.equal(
      (await call8('/api/join', { method: 'POST', payload: { code: 'biddinghuizen2027', name: 'Eric' } })).status,
      200,
    )

    const res = await call8('/api/news/refresh', { method: 'POST' })
    assert.equal(res.status, 200)
    assert.equal(res.data.error, null, 'twee bronnen antwoordden, dus de verversing zelf is gelukt')
    assert.equal(res.data.added, 2)
    assert.deepEqual(res.data.sources, [
      { name: 'lowlands.nl', found: 1 },
      { name: 'Festivalinfo', found: 1 },
      { name: '3voor12', found: 0, error: '3voor12: HTTP 500' },
      { name: 'OOR', found: 0, error: 'OOR: niet bereikbaar' },
    ])
  } finally {
    await mf8.dispose()
    pageServer.close()
    sitemapServer.close()
    brokenServer.close()
    workingServer.close()
  }
})

// Een officieel bericht van lowlands.nl waarin de verkoopdatum staat.
// De link naar de ticketpagina staat ín de inleiding, zoals op de echte site; de
// kaart moet hem onthouden zodat de app hem kan aanbieden zonder te gokken.
const SALE_TICKET_URL = 'https://www.ticketmaster.nl/event/lowlands-2027-tickets/1783000009'
const SALE_HTML = `<div><a href="/updates/ticketverkoop-ll27/" class="article-item"><div class="tag-label article-item__tag"><span>2 dagen geleden</span></div><div class="article-item__inner"><h2 class="heading-2 article-item__title">Ticketverkoop Lowlands 2027</h2><div class="rich-text article-item__introduction"><p>De kaartverkoop voor Lowlands 2027 begint zaterdag 6 februari om 11:00 via <a href="${SALE_TICKET_URL}">Ticketmaster</a>. Een ticket kost €365, maximaal 4 per persoon.</p></div></div></a></div>`

test('de kaartverkoopkaart gaat vanzelf op bevestigd als lowlands.nl de datum meldt', async () => {
  const officialServer = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(SALE_HTML)
  })
  await new Promise((resolve) => officialServer.listen(0, '127.0.0.1', resolve))
  const officialUrl = `http://127.0.0.1:${officialServer.address().port}/updates/`

  const mf7 = new Miniflare({
    modules: true,
    scriptPath: 'test/.test-worker.js',
    compatibilityDate: '2026-08-06',
    d1Databases: { DB: 'sale-news-' + Date.now() },
    bindings: {
      FREEBUFF_CLIENT_ID: 'test-client',
      FREEBUFF_ISSUER: 'https://freebuff.com/oidc',
      APP_ORIGIN: ORIGIN,
      NEWS_SOURCES: JSON.stringify([{ name: 'lowlands.nl', type: 'html', official: true, urls: [officialUrl] }]),
    },
  })

  try {
    const call7 = async (path, { user = 'u1', method = 'GET', payload } = {}) => {
      const res = await mf7.dispatchFetch(ORIGIN + path, {
        method,
        headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-test-user': user },
        body: payload ? JSON.stringify(payload) : undefined,
      })
      return { status: res.status, data: await res.json().catch(() => ({})) }
    }
    assert.equal((await call7('/api/join', { method: 'POST', payload: { code: 'biddinghuizen2027', name: 'Eric' } })).status, 200)

    const before = (await call7('/api/state')).data
    assert.equal(before.sale, null, 'zonder officieel bericht nog geen bevestigde datum')

    const res = await call7('/api/news/refresh', { method: 'POST' })
    assert.equal(res.data.added, 1)
    assert.equal(res.data.error, null)

    const after = (await call7('/api/state')).data
    assert.ok(after.sale, 'de staat bevat nu de officiële verkoopdatum')
    assert.equal(after.ticketUrl, SALE_TICKET_URL, 'de directe verkooplink komt uit de kaart zelf')
    assert.equal(after.sale.price, '€365', 'de prijs komt uit hetzelfde bericht')
    assert.equal(after.sale.limit, 4, 'en het maximum per persoon ook')
    assert.equal(after.sale.date, '2027-02-06')
    assert.equal(after.sale.time, '11:00')
    assert.equal(after.sale.title, 'Ticketverkoop Lowlands 2027')
    assert.match(after.sale.link, /lowlands\.nl\/updates\/ticketverkoop-ll27/)
    assert.match(after.sale.sourceLabel, /^lowlands\.nl, /)
    assert.ok(after.news.some((n) => n.title === 'Ticketverkoop Lowlands 2027'), 'het bericht staat in de lijst')

    // De sprong naar bevestigd belt de planner, en dat blijft bij één bel: het
    // bericht kwam ook als kaartverkoopnieuws binnen, dus geen tweede.
    const item = after.news.find((n) => n.title === 'Ticketverkoop Lowlands 2027')
    const planner = after.newsAlerts.filter((a) => a.user_id === 'planner')
    assert.equal(planner.length, 1, 'één bel voor de bevestigde verkoopdatum')
    assert.equal(planner[0].news_id, item.id)

    const onceMore = (await call7('/api/state')).data
    assert.equal(onceMore.newsAlerts.filter((a) => a.user_id === 'planner').length, 1, 'geen tweede bel')
  } finally {
    await mf7.dispose()
    officialServer.close()
  }
})

const ANNOUNCEMENT_TICKET_URL = 'https://www.ticketmaster.nl/event/1389736774?brand=nl_lowlands'
const ANNOUNCEMENT_HTML = `<div><a href="/updates/eerste-namen-en-start-kaarverkoop/" class="article-item"><div class="tag-label article-item__tag"><span>21 uur geleden</span></div><div class="article-item__inner"><h2 class="heading-2 article-item__title">Eerste namen en start kaarverkoop</h2><div class="rich-text article-item__introduction" data-v-0fd2da1e><p>Sam Fender, BICEP en De Jeugd van Tegenwoordig zijn de eerste drie bevestigingen voor LL27! En er komt meer: tot en met vrijdag kondigen we elke dag nieuwe namen aan. Eyes peeled!</p><p>De kaartverkoop start zaterdag 12 december om 10.00 uur via <a href="${ANNOUNCEMENT_TICKET_URL}">Ticketmaster</a>.</p></div></div></a></div>`

test('de drie namen en de decemberverkoop komen uit een verse officiële update', async () => {
  const officialServer = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(ANNOUNCEMENT_HTML)
  })
  await new Promise((resolve) => officialServer.listen(0, '127.0.0.1', resolve))
  const officialUrl = `http://127.0.0.1:${officialServer.address().port}/updates/`

  const mfAnnounce = new Miniflare({
    modules: true,
    scriptPath: 'test/.test-worker.js',
    compatibilityDate: '2026-08-06',
    d1Databases: { DB: 'lineup-news-' + Date.now() },
    bindings: {
      FREEBUFF_CLIENT_ID: 'test-client',
      FREEBUFF_ISSUER: 'https://freebuff.com/oidc',
      APP_ORIGIN: ORIGIN,
      NEWS_SOURCES: JSON.stringify([{ name: 'lowlands.nl', type: 'html', official: true, urls: [officialUrl] }]),
    },
  })

  try {
    const callAnnounce = async (path, { method = 'GET', payload } = {}) => {
      const res = await mfAnnounce.dispatchFetch(ORIGIN + path, {
        method,
        headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-test-user': 'u1' },
        body: payload ? JSON.stringify(payload) : undefined,
      })
      return { status: res.status, data: await res.json().catch(() => ({})) }
    }

    assert.equal(
      (await callAnnounce('/api/join', { method: 'POST', payload: { code: 'biddinghuizen2027', name: 'Eric' } })).status,
      200,
    )

    const refreshed = await callAnnounce('/api/news/refresh', { method: 'POST' })
    assert.equal(refreshed.status, 200)
    assert.equal(refreshed.data.added, 1, 'de kaart met "21 uur geleden" telt mee')

    const after = (await callAnnounce('/api/state')).data
    assert.ok(after.news.some((item) => item.title === 'Eerste namen en start kaarverkoop'))
    assert.equal(after.sale.date, '2026-12-12')
    assert.equal(after.sale.time, '10:00')
    assert.equal(after.ticketUrl, ANNOUNCEMENT_TICKET_URL, 'de verkooplink komt uit de kaart zelf')

    const options2027 = after.edition.options.find((option) => option.id === '2027')
    assert.equal(options2027.confirmed, 3, 'de drie namen zijn bevestigd')
    assert.equal(options2027.rumors, 9, 'BICEP is van gerucht naar bevestigd gegaan')

    const db = await mfAnnounce.getD1Database('DB')
    const rows = await db.prepare("SELECT id, name, status, day FROM acts WHERE edition = '2027' ORDER BY name").all()
    const byName = new Map((rows.results || []).map((row) => [row.name, row]))
    for (const name of ['Sam Fender', 'BICEP', 'De Jeugd van Tegenwoordig']) {
      assert.ok(byName.has(name), name + ' staat in de artiestenlijst')
      assert.equal(byName.get(name).status, 'confirmed')
      assert.equal(byName.get(name).day, null, 'zonder verzonnen dag')
    }
    assert.equal(byName.get('BICEP').id, 'spec-bicep', 'de bestaande kandidaat wordt bevestigd, niet gedupliceerd')
  } finally {
    await mfAnnounce.dispose()
    officialServer.close()
  }
})

test('een bestaand officieel bericht met een lege samenvatting wordt bijgewerkt', async () => {
  // De eerste versie van de nieuwslezer sloeg de kaart wel op, maar kon de
  // inleiding met de namen en de verkoopdatum nog niet lezen. Zo'n rij moet bij
  // de volgende verversing alsnog worden aangevuld, anders blijft hij voor
  // altijd leeg en verschijnen de namen nooit.
  const officialServer = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(ANNOUNCEMENT_HTML)
  })
  await new Promise((resolve) => officialServer.listen(0, '127.0.0.1', resolve))
  const officialUrl = `http://127.0.0.1:${officialServer.address().port}/updates/`

  const mfBackfill = new Miniflare({
    modules: true,
    scriptPath: 'test/.test-worker.js',
    compatibilityDate: '2026-08-06',
    d1Databases: { DB: 'lineup-backfill-' + Date.now() },
    bindings: {
      FREEBUFF_CLIENT_ID: 'test-client',
      FREEBUFF_ISSUER: 'https://freebuff.com/oidc',
      APP_ORIGIN: ORIGIN,
      NEWS_SOURCES: JSON.stringify([{ name: 'lowlands.nl', type: 'html', official: true, urls: [officialUrl] }]),
    },
  })

  try {
    const callBackfill = async (path, { method = 'GET', payload } = {}) => {
      const res = await mfBackfill.dispatchFetch(ORIGIN + path, {
        method,
        headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-test-user': 'u1' },
        body: payload ? JSON.stringify(payload) : undefined,
      })
      return { status: res.status, data: await res.json().catch(() => ({})) }
    }

    assert.equal(
      (await callBackfill('/api/join', { method: 'POST', payload: { code: 'biddinghuizen2027', name: 'Eric' } })).status,
      200,
    )

    const db = await mfBackfill.getD1Database('DB')
    await db
      .prepare(
        `INSERT INTO news (id, title, summary, kind, published_at, source_url, source_label, added_by, created_at)
         VALUES (?, ?, NULL, 'nieuws', '2026-12-07', ?, 'lowlands.nl, 7 december 2026', 'feed', ?)`,
      )
      .bind(
        'news-lege-kaart',
        'Eerste namen en start kaarverkoop',
        'https://lowlands.nl/updates/eerste-namen-en-start-kaarverkoop/',
        '2026-12-07T09:00:00Z',
      )
      .run()

    const res = await callBackfill('/api/news/refresh', { method: 'POST' })
    assert.equal(res.status, 200)
    assert.equal(res.data.added, 0, 'het bestaande bericht wordt niet gedupliceerd')
    assert.equal(res.data.error, null)

    const after = (await callBackfill('/api/state')).data
    assert.equal(after.sale.date, '2026-12-12', 'de verkoopdatum komt uit de aangevulde inleiding')
    assert.equal(after.ticketUrl, ANNOUNCEMENT_TICKET_URL, 'de verkooplink komt uit de kaart zelf')
    const options2027 = after.edition.options.find((option) => option.id === '2027')
    assert.equal(options2027.confirmed, 3, 'de drie namen zijn alsnog bevestigd')

    const row = await db
      .prepare('SELECT summary, links FROM news WHERE id = ?')
      .bind('news-lege-kaart')
      .first()
    assert.match(row.summary || '', /Sam Fender/)
    assert.match(row.links || '', /ticketmaster/)
  } finally {
    await mfBackfill.dispose()
    officialServer.close()
  }
})

test('de sprong van GESCHAT naar BEVESTIGD zet één keer de bel van de planner', async () => {
  // Het officiële bericht staat al in de lijst (buiten Ververs om toegevoegd),
  // dus de kaart springt bij de eerstvolgende stand — en dan hoort de bel er
  // meteen te staan, niet pas na een verversing.
  const mf9 = new Miniflare({
    modules: true,
    scriptPath: 'test/.test-worker.js',
    compatibilityDate: '2026-08-06',
    d1Databases: { DB: 'sale-alert-' + Date.now() },
    bindings: {
      FREEBUFF_CLIENT_ID: 'test-client',
      FREEBUFF_ISSUER: 'https://freebuff.com/oidc',
      APP_ORIGIN: ORIGIN,
    },
  })

  try {
    const call9 = async (path, { user = 'u1', method = 'GET', payload } = {}) => {
      const res = await mf9.dispatchFetch(ORIGIN + path, {
        method,
        headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-test-user': user },
        body: payload ? JSON.stringify(payload) : undefined,
      })
      return { status: res.status, data: await res.json().catch(() => ({})) }
    }

    assert.equal(
      (await call9('/api/join', { method: 'POST', payload: { code: 'biddinghuizen2027', name: 'Eric' } })).status,
      200,
    )
    const before = (await call9('/api/state')).data
    assert.equal(before.sale, null, 'nog geen officiële datum')
    assert.equal(before.newsAlerts.length, 0, 'nog geen bel')

    const db = await mf9.getD1Database('DB')
    await db
      .prepare(
        `INSERT INTO news (id, title, summary, kind, published_at, source_url, source_label, important, created_at)
         VALUES (?, ?, ?, 'nieuws', ?, ?, ?, 0, ?)`,
      )
      .bind(
        'news-official-sale',
        'Ticketverkoop Lowlands 2027',
        'De kaartverkoop begint zaterdag 6 februari om 11:00.',
        '2026-11-10',
        'https://lowlands.nl/updates/ticketverkoop-ll27/',
        'lowlands.nl, 10 november 2026',
        '2026-11-10T09:00:00Z',
      )
      .run()

    const flip = (await call9('/api/state')).data
    assert.equal(flip.sale.date, '2027-02-06', 'de kaart springt naar bevestigd')
    const planner = flip.newsAlerts.filter((a) => a.user_id === 'planner')
    assert.equal(planner.length, 1, 'de bel staat meteen in dezelfde stand')
    assert.equal(planner[0].news_id, 'news-official-sale')
    assert.equal(planner[0].isNew, true)

    const again = (await call9('/api/state')).data
    assert.equal(again.newsAlerts.filter((a) => a.user_id === 'planner').length, 1, 'geen tweede bel bij de volgende stand')
  } finally {
    await mf9.dispose()
  }
})

test('zonder bericht over de verkoop blijft de kaart eerlijk op verwachting', async () => {
  const officialServer = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(OFFICIAL_HTML)
  })
  await new Promise((resolve) => officialServer.listen(0, '127.0.0.1', resolve))
  const officialUrl = `http://127.0.0.1:${officialServer.address().port}/updates/`

  const mf8 = new Miniflare({
    modules: true,
    scriptPath: 'test/.test-worker.js',
    compatibilityDate: '2026-08-06',
    d1Databases: { DB: 'sale-none-' + Date.now() },
    bindings: {
      FREEBUFF_CLIENT_ID: 'test-client',
      FREEBUFF_ISSUER: 'https://freebuff.com/oidc',
      APP_ORIGIN: ORIGIN,
      NEWS_SOURCES: JSON.stringify([{ name: 'lowlands.nl', type: 'html', official: true, urls: [officialUrl] }]),
    },
  })

  try {
    const call8 = async (path, { method = 'GET', payload } = {}) => {
      const res = await mf8.dispatchFetch(ORIGIN + path, {
        method,
        headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-test-user': 'u1' },
        body: payload ? JSON.stringify(payload) : undefined,
      })
      return { status: res.status, data: await res.json().catch(() => ({})) }
    }
    assert.equal((await call8('/api/join', { method: 'POST', payload: { code: 'biddinghuizen2027', name: 'Eric' } })).status, 200)
    const res = await call8('/api/news/refresh', { method: 'POST' })
    assert.equal(res.data.added, 1)
    const state = (await call8('/api/state')).data
    assert.equal(state.sale, null, 'een stagevacature bevestigt geen verkoopdatum')
  } finally {
    await mf8.dispose()
    officialServer.close()
  }
})

test('de bronregel leest de bronnen van de laatste verversing, met de foutreden erbij', async () => {
  // Een eigen feedserver voor deze test. De gedeelde server hoort bij de andere
  // tests en heeft een status die zij mogen aanpassen; deze test moet ook kloppen
  // als hij alleen, in een andere volgorde of naast een andere test draait.
  const eigenServer = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'application/rss+xml; charset=utf-8' })
    res.end(wrap(lowlandsArticle))
  })
  await new Promise((resolve) => eigenServer.listen(0, '127.0.0.1', resolve))
  const eigenFeedUrl = `http://127.0.0.1:${eigenServer.address().port}/feed/`
  const mf3 = new Miniflare({
    modules: true,
    scriptPath: 'test/.test-worker.js',
    compatibilityDate: '2026-08-06',
    d1Databases: { DB: 'news-sources-' + Date.now() },
    bindings: {
      FREEBUFF_CLIENT_ID: 'test-client',
      FREEBUFF_ISSUER: 'https://freebuff.com/oidc',
      APP_ORIGIN: ORIGIN,
      NEWS_SOURCES: JSON.stringify([
        { name: 'Festileaks', type: 'rss', urls: [eigenFeedUrl] },
        { name: 'OOR', type: 'rss', urls: ['http://127.0.0.1:1/feed/'] },
      ]),
    },
  })

  try {
    const call3 = async (path, { method = 'GET', body } = {}) => {
      const res = await mf3.dispatchFetch(ORIGIN + path, {
        method,
        headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-test-user': 'u3' },
        body: body ? JSON.stringify(body) : undefined,
      })
      return { status: res.status, data: await res.json().catch(() => ({})) }
    }

    await call3('/api/join', { method: 'POST', body: { code: 'biddinghuizen2027', name: 'Eric' } })

    // Nog nooit ververst: de regel noemt de bronnen die een verversing zou gebruiken.
    const voor = (await call3('/api/state')).data.newsSources
    assert.deepEqual(
      voor.sources.map((source) => source.name),
      ['Festileaks', 'OOR'],
    )
    assert.equal(voor.at, null, 'nog geen verversing gehad')
    assert.ok(voor.sources.every((source) => !source.error), 'zonder verversing geen foutreden')

    await call3('/api/news/refresh', { method: 'POST' })

    const na = (await call3('/api/state')).data.newsSources
    assert.ok(na.at, 'de tijd van de verversing staat erbij')
    assert.deepEqual(
      na.sources.map((source) => source.name),
      ['Festileaks', 'OOR'],
      'dezelfde namen als de verversing gebruikte',
    )
    assert.ok(!('official' in na.sources[0]), 'de staat noemt niet meer of een bron officieel is')
    assert.ok(!na.sources[0].error, 'Festileaks antwoordde')
    assert.match(String(na.sources[1].error), /niet bereikbaar/, 'de dichte bron houdt zijn reden')
  } finally {
    await mf3.dispose()
    await new Promise((resolve) => eigenServer.close(resolve))
  }
})

test('de app kijkt bij het openen zelf naar nieuws, maar niet vaker dan één keer per tien minuten', async () => {
  // Eigen feedserver: deze test telt hoe vaak de bron echt bevraagd wordt.
  let hits = 0
  let feed = wrap(lowlandsArticle)
  const server = createServer((req, res) => {
    hits += 1
    res.writeHead(200, { 'content-type': 'application/rss+xml; charset=utf-8' })
    res.end(feed)
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const url = `http://127.0.0.1:${server.address().port}/feed/`

  const mf10 = new Miniflare({
    modules: true,
    scriptPath: 'test/.test-worker.js',
    compatibilityDate: '2026-08-06',
    d1Databases: { DB: 'news-auto-' + Date.now() },
    bindings: {
      FREEBUFF_CLIENT_ID: 'test-client',
      FREEBUFF_ISSUER: 'https://freebuff.com/oidc',
      APP_ORIGIN: ORIGIN,
      NEWS_FEED_URL: url,
    },
  })

  try {
    const call10 = async (path, { method = 'GET', payload } = {}) => {
      const res = await mf10.dispatchFetch(ORIGIN + path, {
        method,
        headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-test-user': 'u1' },
        body: payload ? JSON.stringify(payload) : undefined,
      })
      return { status: res.status, data: await res.json().catch(() => ({})) }
    }

    await call10('/api/join', { method: 'POST', payload: { code: 'biddinghuizen2027', name: 'Eric' } })

    // Zoals de app bij het openen doet: meteen kijken of er nieuws is.
    const first = await call10('/api/news/refresh', { method: 'POST', payload: { auto: true } })
    assert.equal(first.status, 200)
    assert.equal(first.data.added, 1, 'de eerste automatische controle haalt het bericht op')
    assert.equal(hits, 1)

    // Binnen tien minuten: geen tweede ronde, dus ook geen tweede verzoek.
    const extra = article(
      'Lowlands 2027: nog een naam',
      'https://festileaks.com/2026/11/nog-een-naam/',
      'Tue, 17 Nov 2026 08:00:00 +0000',
    )
    feed = wrap(lowlandsArticle + extra)
    const second = await call10('/api/news/refresh', { method: 'POST', payload: { auto: true } })
    assert.equal(second.data.skipped, true, 'de rem houdt de tweede controle tegen')
    assert.equal(hits, 1, 'de bron is niet opnieuw bevraagd')

    // Handmatig Ververs slaat de rem over en ziet het nieuwe bericht wel.
    const manual = await call10('/api/news/refresh', { method: 'POST' })
    assert.equal(manual.data.added, 1)
    assert.equal(hits, 2)
  } finally {
    await mf10.dispose()
    await new Promise((resolve) => server.close(resolve))
  }
})
