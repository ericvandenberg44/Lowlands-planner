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
