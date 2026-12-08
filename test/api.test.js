import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'

import { Miniflare } from 'miniflare'

import { PACKING_VERSION } from '../public/packing.js'

execFileSync(process.execPath, ['test/build-test-worker.mjs'], { stdio: 'inherit' })

const ORIGIN = 'http://localhost'
const CODE = 'biddinghuizen2027'

const mf = new Miniflare({
  modules: true,
  scriptPath: 'test/.test-worker.js',
  // Nieuwste datum die de meegeleverde workerd ondersteunt; productie draait 2026-11-01.
  compatibilityDate: '2026-08-06',
  d1Databases: { DB: 'test-db-' + Date.now() },
  bindings: {
    FREEBUFF_CLIENT_ID: 'test-client',
    FREEBUFF_ISSUER: 'https://freebuff.com/oidc',
    APP_ORIGIN: ORIGIN,
  },
})

const call = async (path, { user, method = 'GET', body, origin = ORIGIN } = {}) => {
  const headers = { 'content-type': 'application/json' }
  if (user) headers['x-test-user'] = user
  if (origin) headers.origin = origin
  const res = await mf.dispatchFetch(ORIGIN + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  let data = {}
  try {
    data = JSON.parse(text)
  } catch {
    data = { raw: text.slice(0, 120) }
  }
  return { status: res.status, data, headers: res.headers }
}

const state = async (user) => (await call('/api/state', { user })).data

let program = [
  'naam,dag,start,eind,podium,status,genre,land',
  'Testheadliner,1,22:00,23:15,Alpha,bevestigd,rock,VS',
  'Testband,2,19:00,20:00,Bravo,bevestigd,indie,NL',
].join('\n')

test('zonder identiteit is de API gesloten', async () => {
  const res = await call('/api/state')
  assert.equal(res.status, 401)
  assert.match(String(res.headers.get('cache-control')), /no-store/)
})

test('deelnemen vereist de juiste huiscode', async () => {
  const wrong = await call('/api/join', { user: 'u1', method: 'POST', body: { code: 'fout', name: 'Eric' } })
  assert.equal(wrong.status, 403)

  const ok = await call('/api/join', { user: 'u1', method: 'POST', body: { code: CODE, name: 'Eric' } })
  assert.equal(ok.status, 200)
  assert.equal(ok.data.name, 'Eric')
})

test('de app opent in de oefenstand met de volledige line-up van 2026', async () => {
  const data = await state('u1')
  assert.equal(data.me.name, 'Eric')
  assert.equal(data.edition.active, '2026')
  assert.equal(data.festival.name, 'Lowlands 2026')
  assert.equal(data.festival.startDate, '2026-08-21')
  assert.equal(data.stages.length, 11)
  assert.ok(data.acts.length >= 140, 'verwacht de volle 2026-line-up, kreeg ' + data.acts.length)
  assert.ok(data.acts.every((a) => a.status === 'confirmed'))
  const clipse = data.acts.find((a) => a.id === 'll26-d3-clipse')
  assert.equal(clipse.day, 3)
  assert.equal(clipse.start_min, 20 * 60 + 30)
  const late = data.acts.find((a) => a.id === 'll26-d3-lorde')
  assert.equal(late.end_min, 23 * 60)
  assert.equal(data.edition.pendingSwitch, null)

  // De editie-keuze telt bevestigd en gerucht apart, net als de rest van de app.
  const options2026 = data.edition.options.find((o) => o.id === '2026')
  assert.equal(options2026.confirmed, data.acts.filter((a) => !a.cancelled).length)
  assert.equal(options2026.rumors, 0, 'in de oefenstand zitten geen geruchten')
})

test('overschakelen naar 2027 geeft de gerucht-kandidaten en een lege planning', async () => {
  const switched = await call('/api/edition', { user: 'u1', method: 'POST', body: { edition: '2027' } })
  assert.equal(switched.status, 200)
  const data = await state('u1')
  assert.equal(data.festival.name, 'Lowlands 2027')
  assert.equal(data.acts.length, 10, 'vier gerucht-kandidaten en zes speculaties van het forum')
  assert.equal(data.acts.filter((a) => a.status === 'rumor').length, 4, 'uit het weekrapport')
  assert.equal(data.acts.filter((a) => a.status === 'speculation').length, 6, 'van het Festileaks-forum')
  assert.ok(
    data.acts.every((a) => a.day == null && a.start_min == null && a.stage_id == null),
    'geen dag, tijd of podium verzonnen voor een kandidaat',
  )
  assert.ok(data.acts.every((a) => a.source_url), 'elke kandidaat heeft een bron')
  assert.ok(
    data.acts.every((a) => a.source_name && /^\d{4}-\d{2}-\d{2}$/.test(a.source_date || '')),
    'elke kandidaat noemt de bron bij naam en de datum waarop die de naam noemde',
  )
  assert.ok(
    data.acts.every((a) => a.source_title && a.source_quote),
    'elke kandidaat noemt de kop van het stuk en de letterlijke passage waarin de naam aan Lowlands hangt',
  )
  assert.ok(
    data.acts
      .filter((a) => a.status === 'speculation')
      .every((a) => /^https:\/\/forum\.festileaks\.com\/posts\/\d+\/$/.test(a.source_url)),
    'een speculatie wijst de post aan waar de naam staat, niet het hele topic',
  )
  assert.equal(data.changes.length, 0)
  assert.deepEqual(
    data.edition.options.map((o) => o.id),
    ['2026', '2027'],
  )

  const options2027 = data.edition.options.find((o) => o.id === '2027')
  assert.equal(options2027.confirmed, 0, 'nog geen artiest bevestigd voor 2027')
  assert.equal(options2027.rumors, 10, 'gerucht en speculatie tellen allebei als niet bevestigd')
  assert.equal(options2027.acts, 10)
})

test('een kandidaat verbergen haalt hem uit de lijst en de tellingen, terugzetten werkt', async () => {
  const hide = await call('/api/candidate/hide', { user: 'u1', method: 'POST', body: { actId: 'spec-bicep', hidden: true } })
  assert.equal(hide.status, 200)

  const after = await state('u1')
  assert.equal(after.acts.length, 9, 'niet meer in de artiestenlijst')
  assert.ok(!after.acts.some((a) => a.id === 'spec-bicep'))
  assert.deepEqual(
    after.hiddenCandidates.map((c) => c.id),
    ['spec-bicep'],
    'wel terug te vinden onder de verborgen namen',
  )
  const counted = after.edition.options.find((o) => o.id === '2027')
  assert.equal(counted.acts, 9, 'de telling loopt mee')
  assert.equal(counted.rumors, 9)

  const back = await call('/api/candidate/hide', { user: 'u1', method: 'POST', body: { actId: 'spec-bicep', hidden: false } })
  assert.equal(back.status, 200)
  const again = await state('u1')
  assert.equal(again.acts.length, 10)
  assert.equal(again.hiddenCandidates.length, 0)
})



test('beoordelen werkt en is idempotent', async () => {
  const first = await call('/api/rating', { user: 'u1', method: 'POST', body: { actId: 'rumor-aguilera', score: 5 } })
  assert.equal(first.status, 200)
  const second = await call('/api/rating', { user: 'u1', method: 'POST', body: { actId: 'rumor-aguilera', score: 4 } })
  assert.equal(second.status, 200)

  const data = await state('u1')
  const mine = data.ratings.filter((r) => r.user_id === 'u1')
  assert.equal(mine.length, 1)
  assert.equal(mine[0].score, 4)
})

test('tweede account ziet de beoordeling van de eerste, maar houdt eigen invoer', async () => {
  await call('/api/join', { user: 'u2', method: 'POST', body: { code: CODE, name: 'Guusje' } })
  const data = await state('u2')
  assert.equal(data.users.length, 2)
  assert.equal(data.me.name, 'Guusje')
  assert.equal(data.ratings.find((r) => r.user_id === 'u1').score, 4)
  assert.equal(data.ratings.filter((r) => r.user_id === 'u2').length, 0)
})

test('ongeldige score en onbekende act worden geweigerd', async () => {
  const bad = await call('/api/rating', { user: 'u1', method: 'POST', body: { actId: 'rumor-aguilera', score: 9 } })
  assert.equal(bad.status, 400)
  const missing = await call('/api/rating', { user: 'u1', method: 'POST', body: { actId: 'bestaat-niet', score: 3 } })
  assert.equal(missing.status, 404)
})

test('mutatie met vreemde Origin wordt geweigerd', async () => {
  const res = await call('/api/rating', {
    user: 'u1',
    method: 'POST',
    origin: 'https://kwaad.example',
    body: { actId: 'rumor-aguilera', score: 5 },
  })
  assert.equal(res.status, 403)
  const data = await state('u1')
  assert.equal(data.ratings.find((r) => r.user_id === 'u1').score, 4)
})

test('programma importeren maakt de acts en waarschuwt beide accounts', async () => {
  const preview = await call('/api/program/preview', { user: 'u1', method: 'POST', body: { text: program } })
  assert.equal(preview.status, 200)
  assert.equal(preview.data.counts.added, 2)
  assert.equal(preview.data.counts.changed, 0)

  const applied = await call('/api/program/apply', { user: 'u1', method: 'POST', body: { text: program } })
  assert.equal(applied.status, 200)
  assert.equal(applied.data.counts.added, 2)

  const data = await state('u1')
  assert.equal(data.acts.filter((a) => a.day != null).length, 2)
  assert.equal(data.acts.filter((a) => a.status === 'rumor' && a.day == null).length, 4)
  assert.equal(data.changes.length, 2)
  assert.ok(data.changes.every((c) => c.isNew))
})

test('gelezen markeren is per account', async () => {
  const before = await state('u2')
  assert.equal(before.changes.filter((c) => c.isNew).length, 2)

  const maxId = Math.max(...before.changes.map((c) => Number(c.id)))
  const seen = await call('/api/changes/seen', { user: 'u1', method: 'POST', body: { upTo: maxId } })
  assert.equal(seen.status, 200)

  const afterU1 = await state('u1')
  assert.equal(afterU1.changes.filter((c) => c.isNew).length, 0)

  const afterU2 = await state('u2')
  assert.equal(afterU2.changes.filter((c) => c.isNew).length, 2)
})

test('tijdwijziging levert een concrete waarschuwing op', async () => {
  const changed = program.replace('Testheadliner,1,22:00,23:15,Alpha', 'Testheadliner,1,21:15,22:45,Alpha')
  const res = await call('/api/program/apply', { user: 'u1', method: 'POST', body: { text: changed } })
  assert.equal(res.status, 200)
  assert.equal(res.data.counts.changed, 1)
  assert.equal(res.data.counts.added, 0)

  const data = await state('u1')
  const newest = data.changes.find((c) => c.isNew)
  assert.match(newest.detail, /22:00–23:15 → 21:15–22:45/)
})

test('podiumwijziging wordt als wijziging gemeld', async () => {
  const changed = program
    .replace('Testheadliner,1,22:00,23:15,Alpha', 'Testheadliner,1,21:15,22:45,India')
  const res = await call('/api/program/apply', { user: 'u1', method: 'POST', body: { text: changed } })
  assert.equal(res.data.counts.changed, 1)
  const data = await state('u1')
  assert.match(data.changes.find((c) => c.isNew).detail, /podium: Alpha → India/)
})

test('geschrapte act wordt afgelast en niet verwijderd', async () => {
  const shorter = program.split('\n').filter((l) => !l.startsWith('Testband')).join('\n')
  const res = await call('/api/program/apply', { user: 'u1', method: 'POST', body: { text: shorter, mode: 'replace' } })
  assert.equal(res.status, 200)
  assert.equal(res.data.counts.removed, 1)

  const data = await state('u1')
  const band = data.acts.find((a) => a.name === 'Testband')
  assert.equal(band.cancelled, 1)
  assert.match(data.changes.find((c) => c.isNew).detail, /niet meer in de nieuwe programmering/)
})

test('import zonder nieuwe verschillen maakt geen ruis', async () => {
  const same = program.split('\n').filter((l) => !l.startsWith('Testband')).join('\n')
  const res = await call('/api/program/apply', { user: 'u1', method: 'POST', body: { text: same, mode: 'replace' } })
  assert.equal(res.status, 200)
  assert.equal(res.data.counts.added + res.data.counts.changed + res.data.counts.removed, 0)
})

test('export bevat de volledige planning', async () => {
  const res = await call('/api/export', { user: 'u1' })
  assert.equal(res.status, 200)
  assert.ok(Array.isArray(res.data.acts))
  assert.ok(res.data.acts.length >= 5)
  assert.ok(Array.isArray(res.data.ratings))
})

test('naam wijzigen werkt', async () => {
  const res = await call('/api/profile', { user: 'u2', method: 'POST', body: { name: 'Guusje B.' } })
  assert.equal(res.status, 200)
  const data = await state('u2')
  assert.equal(data.me.name, 'Guusje B.')
})

test('bevestigde namen voor 2027 zetten de vraag klaar en 2026 afsluiten werkt', async () => {
  await call('/api/edition', { user: 'u1', method: 'POST', body: { edition: '2026' } })

  const warning = (await state('u1')).edition.pendingSwitch
  assert.ok(warning, 'verwacht een waarschuwing zodra er een bevestigde 2027-act staat')
  assert.equal(warning.edition, '2027')
  assert.deepEqual(warning.names, ['Testheadliner'])
  assert.equal(warning.count, 1)

  const dismissed = await call('/api/edition', { user: 'u1', method: 'POST', body: { dismissSwitch: true } })
  assert.equal(dismissed.status, 200)
  assert.equal((await state('u1')).edition.pendingSwitch, null)

  const more = ['naam,dag,start,eind,podium,status', 'Derde Naam,3,18:00,19:00,Lima,bevestigd'].join('\n')
  const applied = await call('/api/program/apply', { user: 'u1', method: 'POST', body: { text: more, edition: '2027' } })
  assert.equal(applied.status, 200)
  assert.equal(applied.data.edition, '2027')

  // Aanvullen is de standaard: de eerste 2027-naam mag de rest niet afgelasten.
  const exported = await call('/api/export', { user: 'u1' })
  assert.equal(exported.data.acts.find((a) => a.name === 'Testheadliner').cancelled, 0)

  const again = (await state('u1')).edition.pendingSwitch
  assert.ok(again, 'nieuwe naam laat de vraag terugkomen')
  assert.equal(again.count, 2)

  const accept = await call('/api/edition', { user: 'u1', method: 'POST', body: { edition: '2027' } })
  assert.equal(accept.status, 200)
  const final = await state('u1')
  assert.equal(final.edition.active, '2027')
  assert.equal(final.edition.pendingSwitch, null)
  assert.ok(final.acts.some((a) => a.name === 'Derde Naam'))
})

test('nieuws staat op datum gesorteerd met de nieuwste bovenaan', async () => {
  const data = await state('u2')
  assert.ok(data.news.length >= 8, 'verwacht de gebronde nieuwsseed, kreeg ' + data.news.length)
  const dates = data.news.map((n) => n.published_at)
  assert.deepEqual(dates, [...dates].sort().reverse())
  assert.ok(data.news.every((n) => n.kind === 'nieuws' || n.kind === 'gerucht'))
  assert.ok(data.news.every((n) => /^https?:\/\//.test(n.source_url)))
  assert.equal(data.news.find((n) => n.title.includes('Aguilera kanshebber')).kind, 'gerucht')
  assert.equal(data.news.find((n) => n.title.includes('20, 21 en 22 augustus')).kind, 'nieuws')

  // Het nieuwste bericht is recent: de lijst mag niet op 5 november blijven steken.
  assert.equal(data.news[0].published_at, '2026-11-11')
  assert.ok(data.news[0].source_label, 'het nieuwste bericht heeft een bron met datum')
  assert.ok(
    data.news.filter((n) => n.published_at > '2026-11-05').length >= 3,
    'er staat nieuws van na 5 november in',
  )
})

test('een nieuwe nieuwsseed komt meteen binnen, zonder herstart', async () => {
  const db = await mf.getD1Database('DB')
  const seeded = (await state('u1')).news.find((n) => n.published_at === '2026-11-11')
  assert.ok(seeded, 'de nieuwsseed staat erin')

  // Doe alsof de database nog op de vorige seedversie staat met een ontbrekend
  // bericht: de volgende staat-aanvraag hoort dat zelf te herstellen.
  await db.prepare('DELETE FROM news WHERE id = ?').bind(seeded.id).run()
  await db.prepare("UPDATE settings SET value = '2026.1' WHERE key = 'seed_news_version'").run()

  const again = await state('u1')
  assert.ok(again.news.some((n) => n.id === seeded.id), 'het ontbrekende bericht is teruggezet')
  const version = await db.prepare("SELECT value FROM settings WHERE key = 'seed_news_version'").first()
  assert.equal(version.value, '2026.2')
})

test('een belangrijk nieuwtje waarschuwt de ander, niet jezelf', async () => {
  const added = await call('/api/news', {
    user: 'u1',
    method: 'POST',
    body: {
      title: 'Testnieuwtje',
      summary: 'Voor de test',
      kind: 'nieuws',
      // Vandaag, zodat dit bericht echt bovenaan hoort te staan; de nieuwsseed
      // loopt inmiddels tot 11 november 2026.
      publishedAt: new Date().toISOString().slice(0, 10),
      sourceUrl: 'https://example.com/bericht',
      important: true,
    },
  })
  assert.equal(added.status, 200)
  assert.ok(added.data.id)

  const forU2 = await state('u2')
  assert.equal(forU2.news[0].id, added.data.id, 'nieuwste datum hoort bovenaan')
  assert.equal(forU2.news[0].important, 1)
  const alert = forU2.newsAlerts.find((a) => a.news_id === added.data.id)
  assert.ok(alert, 'verwacht een bel voor de ander')
  assert.equal(alert.user_id, 'u1')
  assert.equal(alert.isNew, true)

  const forU1 = await state('u1')
  assert.equal(forU1.newsAlerts.find((a) => a.news_id === added.data.id).user_id, 'u1')

  // Gezien markeren is per account.
  const maxId = Math.max(...forU2.newsAlerts.map((a) => Number(a.id)))
  const seen = await call('/api/news/seen', { user: 'u2', method: 'POST', body: { upTo: maxId } })
  assert.equal(seen.status, 200)
  assert.equal((await state('u2')).newsAlerts.filter((a) => a.isNew).length, 0)
  assert.ok((await state('u1')).newsAlerts.filter((a) => a.isNew).length >= 1)
})

test('bel eraf haalt de waarschuwing weg', async () => {
  const item = (await state('u1')).news.find((n) => n.title === 'Testnieuwtje')
  const off = await call('/api/news/important', { user: 'u1', method: 'POST', body: { id: item.id, important: false } })
  assert.equal(off.status, 200)

  const after = await state('u2')
  assert.equal(after.news.find((n) => n.id === item.id).important, 0)
  assert.equal(after.newsAlerts.filter((a) => a.news_id === item.id).length, 0)
})

test('nieuws sinds je vorige bezoek krijgt een merkteken', async () => {
  // Zonder eerder bezoek is niets nieuw: de bestaande lijst is niet ineens helemaal nieuw.
  assert.ok((await state('u2')).news.every((n) => n.isNew === false))

  // De app verlaat: alles wat er nu staat geldt als gezien.
  const seen = await call('/api/news/seen', { user: 'u2', method: 'POST', body: { news: true } })
  assert.equal(seen.status, 200)
  assert.ok((await state('u2')).news.every((n) => n.isNew === false))

  // Een milliseconde ruimte, zodat het nieuwe bericht zeker later is dan het moment.
  await new Promise((resolve) => setTimeout(resolve, 5))
  const added = await call('/api/news', {
    user: 'u1',
    method: 'POST',
    body: {
      title: 'Merktest',
      summary: 'Sinds je vorige bezoek',
      kind: 'nieuws',
      publishedAt: new Date().toISOString().slice(0, 10),
      sourceUrl: 'https://example.com/merktest',
    },
  })
  assert.equal(added.status, 200)

  const after = await state('u2')
  assert.equal(after.news.find((n) => n.id === added.data.id).isNew, true)
  assert.equal(after.news.filter((n) => n.isNew).length, 1, 'alleen het nieuwe bericht telt')
  // Per account: u1 heeft niets als gezien gemarkeerd.
  assert.equal((await state('u1')).news.find((n) => n.id === added.data.id).isNew, false)
})

test('ongeldig nieuws wordt geweigerd en een rare datum valt terug op vandaag', async () => {
  const empty = await call('/api/news', { user: 'u1', method: 'POST', body: { title: '   ' } })
  assert.equal(empty.status, 400)

  const unknown = await call('/api/news/important', { user: 'u1', method: 'POST', body: { id: 'bestaat-niet', important: true } })
  assert.equal(unknown.status, 404)

  const foreign = await call('/api/news', {
    user: 'u1',
    method: 'POST',
    origin: 'https://kwaad.example',
    body: { title: 'Kwaad bericht' },
  })
  assert.equal(foreign.status, 403)

  const badDate = await call('/api/news', {
    user: 'u1',
    method: 'POST',
    body: { title: 'Datumtest', publishedAt: 'morgen', kind: 'onzin', sourceUrl: 'javascript:alert(1)' },
  })
  assert.equal(badDate.status, 200)
  const created = (await state('u1')).news.find((n) => n.title === 'Datumtest')
  assert.match(created.published_at, /^\d{4}-\d{2}-\d{2}$/)
  assert.equal(created.kind, 'nieuws')
  assert.equal(created.source_url, null)
})

test('wensen zijn per account en blijven van jou', async () => {
  const added = await call('/api/wish', { user: 'u1', method: 'POST', body: { name: '  Froukje  ' } })
  assert.equal(added.status, 200)
  assert.equal(added.data.wish.name, 'Froukje', 'naam wordt opgeschoond')

  const again = await call('/api/wish', { user: 'u1', method: 'POST', body: { name: 'froukje' } })
  assert.equal(again.status, 200)
  assert.equal(again.data.duplicate, true, 'dezelfde wens komt er niet twee keer in')

  const other = await call('/api/wish', { user: 'u2', method: 'POST', body: { name: 'Froukje' } })
  assert.equal(other.status, 200)
  const both = await state('u1')
  assert.equal(both.wishes.filter((w) => /^froukje$/i.test(w.name)).length, 2, 'allebei mogen dezelfde artiest wensen')

  // Een id van de app (uit de wachtrij) blijft de id.
  const queued = await call('/api/wish', { user: 'u1', method: 'POST', body: { id: 'wish-test-0001', name: 'Spinvis' } })
  assert.equal(queued.data.wish.id, 'wish-test-0001')

  // Weghalen kan alleen je eigen wens.
  const mine = both.wishes.find((w) => w.name === 'Froukje' && w.user_id === 'u1')
  await call('/api/wish/remove', { user: 'u2', method: 'POST', body: { id: mine.id } })
  assert.ok((await state('u1')).wishes.some((w) => w.id === mine.id), 'andermans wens blijft staan')
  await call('/api/wish/remove', { user: 'u1', method: 'POST', body: { id: mine.id } })
  const after = await state('u1')
  assert.ok(!after.wishes.some((w) => w.id === mine.id))
  assert.ok(after.wishes.some((w) => w.user_id === 'u2' && w.name === 'Froukje'))

  const empty = await call('/api/wish', { user: 'u1', method: 'POST', body: { name: '   ' } })
  assert.equal(empty.status, 400)

  const foreign = await call('/api/wish', {
    user: 'u1',
    method: 'POST',
    origin: 'https://kwaad.example',
    body: { name: 'Kwaad' },
  })
  assert.equal(foreign.status, 403)
})

test('een zelf gekozen genre telt mee voor de smaak', async () => {
  const genres = (await state('u1')).genres
  assert.equal(genres.length, 7, 'de korte lijst komt uit de Worker')
  assert.ok(genres.every((entry) => entry.key && entry.label))

  const added = await call('/api/wish', {
    user: 'u1',
    method: 'POST',
    body: { id: 'wish-genre-0001', name: 'Zelfgekozen Band', genre: 'pop' },
  })
  assert.equal(added.status, 200)
  assert.equal(added.data.wish.genre, 'pop')
  assert.equal((await state('u1')).wishes.find((w) => w.id === 'wish-genre-0001').genre, 'pop')

  const bad = await call('/api/wish', {
    user: 'u1',
    method: 'POST',
    body: { id: 'wish-genre-0001', name: 'Zelfgekozen Band', genre: 'onzin' },
  })
  assert.equal(bad.status, 400, 'een genre buiten de lijst wordt geweigerd')

  // Later bijstellen kan met dezelfde id; het profiel rekent opnieuw.
  await call('/api/wish', {
    user: 'u1',
    method: 'POST',
    body: { id: 'wish-genre-0001', name: 'Zelfgekozen Band', genre: 'rock' },
  })
  const after = await state('u1')
  assert.equal(after.wishes.find((w) => w.id === 'wish-genre-0001').genre, 'rock')
  const rock = after.taste.families.find((family) => family.key === 'rock')
  assert.ok(rock && rock.weight >= 3, 'het gekozen genre weegt mee voor een artiest die de app niet kent')
  assert.ok(rock.examples.includes('Zelfgekozen Band'))

  // Een genre kiezen bij een artiest, en het weer wissen.
  const actId = 'rumor-tovelo'
  const chosen = await call('/api/act-genre', {
    user: 'u1',
    method: 'POST',
    body: { actId, genre: 'electronic' },
  })
  assert.equal(chosen.status, 200)
  assert.equal((await state('u1')).acts.find((a) => a.id === actId).genre_chosen, 'electronic')

  const badAct = await call('/api/act-genre', {
    user: 'u1',
    method: 'POST',
    body: { actId, genre: 'onzin' },
  })
  assert.equal(badAct.status, 400)

  const cleared = await call('/api/act-genre', { user: 'u1', method: 'POST', body: { actId, genre: '' } })
  assert.equal(cleared.status, 200)
  assert.equal((await state('u1')).acts.find((a) => a.id === actId).genre_chosen, null)
})

test('notities, keuzes en looptijden worden gedeeld en gevalideerd', async () => {
  const actId = 'rumor-tovelo'

  const choice = await call('/api/choice', { user: 'u1', method: 'POST', body: { actId, status: 'samen' } })
  assert.equal(choice.status, 200)
  const forU2 = await state('u2')
  assert.equal(forU2.choices.find((c) => c.act_id === actId).status, 'samen')
  assert.equal(forU2.choices.find((c) => c.act_id === actId).updated_by, 'u1')

  const nonsense = await call('/api/choice', { user: 'u1', method: 'POST', body: { actId, status: 'misschien' } })
  assert.equal(nonsense.status, 400)
  const missing = await call('/api/choice', { user: 'u1', method: 'POST', body: { actId: 'bestaat-niet', status: 'samen' } })
  assert.equal(missing.status, 404)

  const note = await call('/api/note', { user: 'u2', method: 'POST', body: { actId, note: 'Vorig jaar gemist' } })
  assert.equal(note.status, 200)
  const withNote = await state('u1')
  assert.equal(withNote.notes.find((n) => n.act_id === actId && n.user_id === 'u2').note, 'Vorig jaar gemist')

  const longNote = await call('/api/note', { user: 'u2', method: 'POST', body: { actId, note: 'x'.repeat(400) } })
  assert.equal(longNote.status, 200)
  assert.equal((await state('u2')).notes.find((n) => n.act_id === actId).note.length, 280)

  const tooFew = await call('/api/routes/calibrate', { user: 'u1', method: 'POST', body: {} })
  assert.equal(tooFew.status, 400)
  assert.match(tooFew.data.error, /drie/, 'herijken vraagt om minstens drie eigen metingen')

  const route = await call('/api/route', { user: 'u1', method: 'POST', body: { from: 'bravo', to: 'alpha', minutes: 8 } })
  assert.equal(route.status, 200)
  const routes = (await state('u1')).routes
  const saved = routes.filter((r) => r.id === 'alpha|bravo')
  assert.equal(saved.length, 1, 'dezelfde overstap heeft één rij, ongeacht richting')
  assert.equal(saved[0].minutes, 8)
  assert.equal(saved[0].meters, 400, 'oude invoer in minuten wordt omgerekend naar meters')
  assert.ok(routes.length > 40, 'de afstanden uit de plattegrond staan als startwaarde klaar')
  assert.ok(
    routes.some((r) => r.id === 'heineken|lima'),
    'een berekende overstap uit seed-routes.js staat in de lijst',
  )

  assert.equal(
    (await state('u1')).joinCode,
    'biddinghuizen2027',
    'de huiscode staat in de gedeelde staat, zodat je hem kunt delen',
  )

  const byMeters = await call('/api/route', { user: 'u1', method: 'POST', body: { from: 'bravo', to: 'echo', meters: 250 } })
  assert.equal(byMeters.status, 200)
  const meterRow = (await state('u1')).routes.find((r) => r.id === 'bravo|echo')
  assert.equal(meterRow.meters, 250)
  assert.equal(meterRow.minutes, 5, '3 km/u is 50 meter per minuut')
  const tooFar = await call('/api/route', { user: 'u1', method: 'POST', body: { from: 'bravo', to: 'echo', meters: 9000 } })
  assert.equal(tooFar.status, 400)

  const clock = await call('/api/route', {
    user: 'u1',
    method: 'POST',
    body: { from: 'lima', to: 'echo', minutes: 13, source: 'klok' },
  })
  assert.equal(clock.status, 200)
  const clockRow = (await state('u1')).routes.find((r) => r.id === 'echo|lima')
  assert.equal(clockRow.minutes, 13, 'de gemeten tijd is de looptijd van de overstap')
  assert.equal(clockRow.meters, 650, 'de app bewaart de afstand die bij 3 km/u bij die tijd hoort')
  assert.equal(clockRow.source, 'klok', 'een klokmeting blijft herkenbaar als eigen meting')

  // Meerdere metingen van hetzelfde stuk: elke meting blijft bewaard met zijn
  // tijdstip, en de mediaan bepaalt de overstap. Eén misklik verschuift hem niet.
  const one = await call('/api/route', {
    user: 'u1',
    method: 'POST',
    body: { from: 'xray', to: 'adonis', meters: 300, source: 'klok', measuredAt: '2026-08-21T18:00:00.000Z' },
  })
  assert.equal(one.status, 200)
  assert.equal(one.data.measures, 1)
  await call('/api/route', {
    user: 'u1',
    method: 'POST',
    body: { from: 'xray', to: 'adonis', meters: 320, source: 'klok', measuredAt: '2026-08-21T18:30:00.000Z' },
  })
  const thirdMeasure = await call('/api/route', {
    user: 'u1',
    method: 'POST',
    body: { from: 'adonis', to: 'xray', meters: 1600, source: 'klok', measuredAt: '2026-08-21T19:00:00.000Z' },
  })
  assert.equal(thirdMeasure.status, 200)
  assert.equal(thirdMeasure.data.measures, 3)
  assert.equal(thirdMeasure.data.meters, 320, 'de uitschieter van 1600 m verschuift de mediaan niet')

  const mixedRow = (await state('u1')).routes.find((r) => r.id === 'adonis|xray')
  assert.equal(mixedRow.meters, 320)
  assert.equal(mixedRow.minutes, 6)
  assert.equal(mixedRow.measures, 3, 'de app weet hoeveel metingen erachter zitten')
  assert.equal(mixedRow.source, 'klok', 'drie klokmetingen blijven klokmetingen')

  const history = (await state('u1')).routeMeasures.filter((m) => m.pair === 'adonis|xray')
  assert.equal(history.length, 3, 'elke meting staat er apart in, ook de misklik')
  assert.deepEqual(
    history.map((m) => m.meters),
    [1600, 320, 300],
    'nieuwste eerst, zodat de geschiedenis leesbaar is',
  )
  assert.deepEqual(
    history.map((m) => m.measured_at),
    ['2026-08-21T19:00:00.000Z', '2026-08-21T18:30:00.000Z', '2026-08-21T18:00:00.000Z'],
    'elke meting houdt het tijdstip waarop hij gedaan is',
  )

  const claim = await call('/api/walks/claim', { user: 'u1', method: 'POST', body: {} })
  assert.equal(claim.status, 200)
  assert.equal((await state('u1')).canImportWalks, true, 'de eigenaar ziet de import')
  assert.equal((await state('u2')).canImportWalks, false, 'de ander ziet de import niet')
  const stealClaim = await call('/api/walks/claim', { user: 'u2', method: 'POST', body: {} })
  assert.equal(stealClaim.status, 403, 'de import is van één account en niet over te nemen')

  const walk = await call('/api/walks', {
    user: 'u1',
    method: 'POST',
    body: { from: 'alpha', to: 'india', seconds: 760, meters: 610, startedAt: '2026-08-21T21:12:05.000Z' },
  })
  assert.equal(walk.status, 200)
  assert.equal(walk.data.minutes, 13, '12 min 40 s wordt 13 minuten in de overstap')
  const mine = await state('u1')
  assert.equal(mine.walks.length, 1, 'de wandeling staat in je eigen staat')
  assert.equal(mine.walks[0].meters, 610, 'de afstand uit de gps blijft bewaard voor het totaal')
  assert.equal(mine.walks[0].seconds, 760)
  const gpxRoute = mine.routes.find((r) => r.id === 'alpha|india')
  assert.equal(gpxRoute.minutes, 13)
  assert.equal(gpxRoute.meters, 650, 'de overstap rekent met de gemeten tijd bij 3 km/u')
  assert.equal(gpxRoute.source, 'gpx')
  const partnerState = await state('u2')
  assert.equal((partnerState.walks || []).length, 0, 'de ander ziet jouw wandelingen niet')
  const foreignImport = await call('/api/walks', {
    user: 'u2',
    method: 'POST',
    body: { from: 'alpha', to: 'india', seconds: 760, meters: 610, startedAt: '2026-08-21T21:12:05.000Z' },
  })
  assert.equal(foreignImport.status, 403, 'de ander kan geen wandeling toevoegen, ook niet via de api')
  const tooShort = await call('/api/walks', {
    user: 'u1',
    method: 'POST',
    body: { from: 'alpha', to: 'india', seconds: 5, meters: 610, startedAt: '2026-08-21T21:12:05.000Z' },
  })
  assert.equal(tooShort.status, 400, 'een misklik is geen wandeling')

  const check = await call('/api/routes/check', { user: 'u1' })
  assert.equal(check.status, 200)
  const compared = check.data.rows.find((r) => r.id === 'bravo|echo')
  assert.ok(compared, 'de zelf ingevulde overstap wordt vergeleken')
  assert.equal(compared.userMeters, 250)
  assert.ok(compared.mapMeters > 0, 'de kaart heeft een berekende waarde voor dezelfde overstap')
  assert.equal(compared.diff, compared.userMeters - compared.mapMeters)

  // Een derde eigen meting, zodat er genoeg is om de schaal te herijken.
  const third = await call('/api/route', { user: 'u1', method: 'POST', body: { from: 'bravo', to: 'lima', meters: 610 } })
  assert.equal(third.status, 200)
  const beforeCalibration = await state('u1')
  const ownIds = ['alpha|bravo', 'bravo|echo', 'bravo|lima']
  const ownBefore = beforeCalibration.routes.filter((r) => ownIds.includes(r.id))
  const mapBefore = new Map(
    beforeCalibration.routes.filter((r) => r.source === 'kaart').map((r) => [r.id, r.meters]),
  )

  const calibrated = await call('/api/routes/calibrate', { user: 'u1', method: 'POST', body: {} })
  assert.equal(calibrated.status, 200)
  assert.ok(calibrated.data.scale > 0.5 && calibrated.data.scale < 1.6, 'de herijkte schaal blijft realistisch')
  assert.ok(calibrated.data.updated > 0, 'de berekende overstappen zijn opnieuw doorgerekend')
  assert.ok(
    calibrated.data.meanAbsAfter <= calibrated.data.meanAbsBefore,
    'na herijken liggen de berekende afstanden dichter bij de eigen metingen',
  )

  const afterCalibration = await state('u1')
  for (const own of ownBefore) {
    const row = afterCalibration.routes.find((r) => r.id === own.id)
    assert.equal(row.meters, own.meters, 'eigen meters blijven staan bij herijken')
  }
  const mapAfter = new Map(afterCalibration.routes.filter((r) => r.source === 'kaart').map((r) => [r.id, r.meters]))
  const rescaled = [...mapBefore].filter(([id, meters]) => mapAfter.get(id) !== meters)
  assert.ok(rescaled.length > 0, 'de kaartafstanden zijn opnieuw berekend')
  assert.equal(calibrated.data.changed, true, 'de schaal is echt veranderd')
  assert.equal(calibrated.data.used, 3, 'alle drie de metingen deden mee')

  // De herijking wordt bewaard, zodat de uitleg na een herstart blijft staan.
  const remembered = (await state('u1')).mapCalibration
  assert.ok(remembered.scale, 'de schaalherijking is opgeslagen')
  assert.equal(remembered.scale.used, 3)
  assert.equal(remembered.scale.value, calibrated.data.scale)
  assert.ok(!Number.isNaN(Date.parse(remembered.scale.at)), 'met een tijdstip')

  // Nog eens herijken met precies dezelfde metingen: er valt niets meer te
  // winnen, dus de schaal blijft gelijk en het antwoord zegt dat ook.
  const again = await call('/api/routes/calibrate', { user: 'u1', method: 'POST', body: {} })
  assert.equal(again.status, 200)
  assert.equal(again.data.scale, calibrated.data.scale)
  assert.equal(again.data.changed, false, 'twee keer herijken verandert niets')

  // Een typefout (2900 in plaats van 290 meter) mag de andere metingen niet
  // scheeftrekken: hij valt af en de schaal blijft staan.
  const typo = await call('/api/route', { user: 'u1', method: 'POST', body: { from: 'echo', to: 'hacienda', meters: 2900 } })
  assert.equal(typo.status, 200)
  const robust = await call('/api/routes/calibrate', { user: 'u1', method: 'POST', body: {} })
  assert.equal(robust.status, 200)
  assert.ok(
    robust.data.excluded.some((p) => p.id === 'echo|hacienda'),
    'de uitschieter wordt buiten beschouwing gelaten',
  )
  assert.equal(robust.data.used, 3)
  assert.ok(
    Math.abs(robust.data.scale - calibrated.data.scale) < 0.02,
    'de schaal blijft vrijwel gelijk ondanks de uitschieter',
  )

  const badRoute = await call('/api/route', { user: 'u1', method: 'POST', body: { from: 'alpha', to: 'alpha', minutes: 5 } })
  assert.equal(badRoute.status, 400)
  const slow = await call('/api/route', { user: 'u1', method: 'POST', body: { from: 'alpha', to: 'echo', minutes: 99 } })
  assert.equal(slow.status, 400)

  const cleared = await call('/api/choice', { user: 'u1', method: 'POST', body: { actId, status: '' } })
  assert.equal(cleared.status, 200)
  assert.equal((await state('u1')).choices.length, 0)

  const noteGone = await call('/api/note', { user: 'u2', method: 'POST', body: { actId, note: '   ' } })
  assert.equal(noteGone.status, 200)
  assert.equal((await state('u2')).notes.length, 0)

  const exported = await call('/api/export', { user: 'u1' })
  assert.ok(Array.isArray(exported.data.choices))
  assert.ok(Array.isArray(exported.data.notes))
  assert.ok(Array.isArray(exported.data.routes))
})

test('notitie wijzigen is per account, beoordelingen blijven gescheiden', async () => {
  await call('/api/note', { user: 'u1', method: 'POST', body: { actId: 'rumor-aguilera', note: 'Staan vooraan' } })
  const mine = await state('u1')
  const theirs = await state('u2')
  assert.equal(mine.ratings.find((r) => r.act_id === 'rumor-aguilera').score, 4)
  assert.equal(mine.notes.find((n) => n.act_id === 'rumor-aguilera' && n.user_id === 'u1').note, 'Staan vooraan')
  assert.equal(theirs.notes.find((n) => n.act_id === 'rumor-aguilera' && n.user_id === 'u2'), undefined)
})

test.after(async () => {
  await mf.dispose()
})

test('een tip over een act komt bij de ander binnen en is daarna gelezen', async () => {
  await call('/api/edition', { user: 'u1', method: 'POST', body: { edition: '2026' } })
  const data = await state('u1')
  const act = data.acts[0]

  const sent = await call('/api/tip', { user: 'u1', method: 'POST', body: { actId: act.id, message: 'Deze moet je zien' } })
  assert.equal(sent.status, 200)

  const other = await state('u2')
  const tip = other.tips.find((t) => t.act_id === act.id && t.message === 'Deze moet je zien')
  assert.ok(tip, 'tip ontbreekt bij de ontvanger')
  assert.equal(tip.from_user, 'u1')
  assert.equal(tip.to_user, 'u2')
  assert.equal(tip.read_at, null)

  const read = await call('/api/tip/read', { user: 'u2', method: 'POST', body: { actId: act.id } })
  assert.equal(read.status, 200)
  const after = await state('u2')
  assert.ok(after.tips.find((t) => t.id === tip.id).read_at)
})

test('een lege tip en een tip van een andere origin worden geweigerd', async () => {
  const data = await state('u1')
  const actId = data.acts[0].id

  const empty = await call('/api/tip', { user: 'u1', method: 'POST', body: { actId, message: '   ' } })
  assert.equal(empty.status, 400)

  const unknown = await call('/api/tip', { user: 'u1', method: 'POST', body: { actId: 'bestaat-niet', message: 'hoi' } })
  assert.equal(unknown.status, 404)

  const foreign = await call('/api/tip', {
    user: 'u1',
    method: 'POST',
    body: { actId, message: 'hoi' },
    origin: 'https://kwaad.example',
  })
  assert.equal(foreign.status, 403)
})

test('elke 2026-act heeft een soort optreden en dat is aan te passen', async () => {
  const data = await state('u1')
  assert.ok(data.acts.every((a) => a.kind), 'elke act hoort een soort te hebben')
  assert.ok(data.acts.some((a) => a.kind === 'theater-dans'))

  // Alleen de categorieën die Lowlands zelf op lowlands.nl/acts gebruikt, en geen
  // oude waarden als dj, cabaret of theater meer.
  const KINDS = new Set(['muziek', 'comedie', 'wetenschap', 'theater-dans', 'film', 'kunst', 'specials', 'talks', 'literatuur', 'onbekend'])
  assert.ok(data.acts.every((a) => KINDS.has(a.kind)), 'elk soort hoort bij de categorieën van Lowlands')
  assert.ok(!data.acts.some((a) => ['dj', 'cabaret', 'stand-up', 'theater', 'dans', 'overig'].includes(a.kind)))
  // De oefendata zijn wél overal ingedeeld; onbekend is alleen voor acts zonder bron.
  assert.ok(
    data.acts.filter((a) => a.edition === '2026').every((a) => a.kind !== 'onbekend'),
    'de oefendata hebben overal een bepaald soort',
  )
  assert.ok(data.acts.some((a) => a.kind === 'muziek'))
  assert.ok(data.acts.some((a) => a.genre), 'een deel van de acts hoort een muzieksoort te hebben')

  const act = data.acts.find((a) => a.kind === 'muziek')
  const changed = await call('/api/act-kind', { user: 'u1', method: 'POST', body: { actId: act.id, kind: 'comedie' } })
  assert.equal(changed.status, 200)

  const other = await state('u2')
  assert.equal(other.acts.find((a) => a.id === act.id).kind, 'comedie')

  const bad = await call('/api/act-kind', { user: 'u1', method: 'POST', body: { actId: act.id, kind: 'onzin' } })
  assert.equal(bad.status, 400)
})

test('de back-up bevat tips en soorten', async () => {
  const dump = await call('/api/export', { user: 'u1' })
  assert.equal(dump.status, 200)
  assert.ok(Array.isArray(dump.data.tips))
  assert.ok(dump.data.tips.length >= 1)
  assert.ok(dump.data.acts.some((a) => a.kind === 'comedie'))
  // Geïmporteerde acts zonder soort in de bron blijven eerlijk onbekend.
  assert.ok(dump.data.acts.some((a) => a.kind === 'onbekend'), 'een act zonder bron voor het soort blijft onbekend')
})

test('de positie van één podium herijkt met de metingen van dat podium', async () => {
  const few = await call('/api/routes/position', { user: 'u1', method: 'POST', body: { stage: 'juliet' } })
  assert.equal(few.status, 400, 'zonder metingen valt er niets te bepalen')
  assert.match(few.data.error, /drie/)

  const before = await state('u1')
  const partners = ['alpha', 'xray', 'juliet', 'india']
  const mapBefore = new Map(before.routes.filter((r) => r.source === 'kaart').map((r) => [r.id, r.meters]))
  const unrelated = before.routes.find((r) => r.id === 'bravo|india').meters

  // Vier metingen die alle vier 20% langer zijn dan de kaart: het podium hoort
  // op te schuiven en de gemiddelde afwijking hoort te zakken.
  for (const partner of partners) {
    const id = [partner, 'heineken'].sort().join('|')
    const current = before.routes.find((r) => r.id === id)
    assert.ok(current, id + ' staat op de kaart')
    const saved = await call('/api/route', {
      user: 'u1',
      method: 'POST',
      body: { from: partner, to: 'heineken', meters: Math.round(current.meters * 1.2) },
    })
    assert.equal(saved.status, 200)
  }

  const moved = await call('/api/routes/position', { user: 'u1', method: 'POST', body: { stage: 'heineken' } })
  assert.equal(moved.status, 200)
  assert.equal(moved.data.stage, 'heineken')
  assert.equal(moved.data.changed, true, 'de positie verschuift echt')
  assert.ok(moved.data.movedMeters > 10, 'verschoven: ' + moved.data.movedMeters + ' m')
  assert.equal(moved.data.used, 4)
  assert.equal(moved.data.excluded.length, 0, 'vier metingen die hetzelfde zeggen')
  assert.ok(
    moved.data.meanAbsAfter < moved.data.meanAbsBefore,
    `gemiddelde afwijking ${moved.data.meanAbsBefore}% → ${moved.data.meanAbsAfter}%`,
  )
  assert.ok(moved.data.pairs.every((p) => p.mapAfter !== p.mapBefore), 'elke afstand van dit podium is opnieuw berekend')

  const after = await state('u1')
  const changedRows = after.routes.filter((r) => r.source === 'kaart' && r.id.split('|').includes('heineken'))
  assert.ok(
    changedRows.some((r) => mapBefore.get(r.id) !== r.meters),
    'de kaartafstanden van dit podium zijn bijgewerkt',
  )
  assert.equal(after.routes.find((r) => r.id === 'bravo|india').meters, unrelated, 'andere overstappen blijven staan')

  // Dezelfde metingen nog eens: dan staat het podium al goed.
  const again = await call('/api/routes/position', { user: 'u1', method: 'POST', body: { stage: 'heineken' } })
  assert.equal(again.status, 200)
  assert.equal(again.data.changed, false, 'twee keer herijken verschuift niets meer')

  // Ook de podiumverschuiving blijft bewaard, met tijdstip en aantal metingen.
  const remembered = (await state('u1')).mapCalibration
  assert.ok(remembered.positions.heineken, 'de verschuiving is opgeslagen')
  assert.equal(remembered.positions.heineken.used, 4)
  assert.equal(remembered.positions.heineken.movedMeters, moved.data.movedMeters)
  assert.ok(!Number.isNaN(Date.parse(remembered.positions.heineken.at)), 'met een tijdstip')
})

test('waar je staat is per account, en de camping telt als plek', async () => {
  assert.equal((await state('u1')).me.here, null, 'zonder keuze staat er niets')

  const set = await call('/api/here', { user: 'u1', method: 'POST', body: { here: 'alpha' } })
  assert.equal(set.status, 200)
  assert.equal(set.data.here, 'alpha')
  assert.equal((await state('u1')).me.here, 'alpha', 'de keuze wordt onthouden')
  assert.equal((await state('u2')).me.here, null, 'de ander houdt zijn eigen plek')

  const camping = await call('/api/here', { user: 'u1', method: 'POST', body: { here: 'camping' } })
  assert.equal(camping.status, 200)
  assert.equal((await state('u1')).me.here, 'camping', 'de camping is ook een plek')

  // De tent en de ingang zijn net zulke plekken: je kunt er staan en er een
  // afstand vanaf meten.
  const tent = await call('/api/here', { user: 'u1', method: 'POST', body: { here: 'tent' } })
  assert.equal(tent.status, 200)
  assert.equal((await state('u1')).me.here, 'tent', 'de tent is ook een plek')
  const gate = await call('/api/here', { user: 'u1', method: 'POST', body: { here: 'ingang' } })
  assert.equal(gate.status, 200)
  await call('/api/here', { user: 'u1', method: 'POST', body: { here: 'camping' } })

  const bad = await call('/api/here', { user: 'u1', method: 'POST', body: { here: 'mars' } })
  assert.equal(bad.status, 404, 'een verzonnen plek bestaat niet')
  assert.equal((await state('u1')).me.here, 'camping', 'de oude keuze blijft staan')

  const clear = await call('/api/here', { user: 'u1', method: 'POST', body: { here: '' } })
  assert.equal(clear.status, 200)
  assert.equal((await state('u1')).me.here, null, 'je kunt de plek ook wissen')

  // Vanaf de camping naar een podium is een gewone, zelf in te vullen afstand.
  const camp = await call('/api/route', { user: 'u1', method: 'POST', body: { from: 'camping', to: 'alpha', meters: 850 } })
  assert.equal(camp.status, 200)
  assert.equal(camp.data.minutes, 17)

  // En de twee stukken vanaf de tent tellen net zo mee: tent → ingang meet je
  // met de loopklok, ingang → podium daarna.
  const legToGate = await call('/api/route', {
    user: 'u1',
    method: 'POST',
    body: { from: 'tent', to: 'ingang', minutes: 6, source: 'klok' },
  })
  assert.equal(legToGate.status, 200)
  assert.equal(legToGate.data.id, 'ingang|tent', 'dezelfde rij, ongeacht de volgorde')
  assert.equal(legToGate.data.meters, 300, 'zes minuten bij 3 km/u')
  const legToStage = await call('/api/route', {
    user: 'u1',
    method: 'POST',
    body: { from: 'ingang', to: 'bravo', minutes: 9, source: 'klok' },
  })
  assert.equal(legToStage.status, 200)
  const rows = (await state('u1')).routes.filter((row) => /tent|ingang/.test(row.id))
  assert.deepEqual(
    rows.map((row) => [row.id, row.meters, row.source]).sort(),
    [
      ['bravo|ingang', 450, 'klok'],
      ['ingang|tent', 300, 'klok'],
    ],
    'beide stukken staan als eigen meting in de routes',
  )

  // Een verzonnen plek blijft fout, ook bij een afstand.
  const unknown = await call('/api/route', {
    user: 'u1',
    method: 'POST',
    body: { from: 'tent', to: 'mars', meters: 400 },
  })
  assert.equal(unknown.status, 404)
  const row = (await state('u1')).routes.find((r) => r.id === 'alpha|camping')
  assert.ok(row, 'de afstand camping → alpha staat bij de overstappen')
  assert.equal(row.meters, 850)
  assert.equal(row.source, 'zelf')
})

test('de tent is één gedeeld punt, met de nauwkeurigheid erbij', async () => {
  assert.equal((await state('u1')).tent, null, 'zonder vastlegging geen tent')

  const saved = await call('/api/tent', {
    user: 'u1',
    method: 'POST',
    body: { lat: 52.50312, lon: 5.30123, accuracy: 7.4 },
  })
  assert.equal(saved.status, 200)
  assert.equal(saved.data.tent.accuracy, 8, 'nauwkeurigheid naar boven afgerond')
  assert.equal(saved.data.tent.by, 'u1')
  assert.ok(!Number.isNaN(Date.parse(saved.data.tent.updated_at)))

  // Guusje ziet dezelfde tent: jullie slapen er samen in.
  const shared = await state('u2')
  assert.equal(shared.tent.lat, 52.50312)
  assert.equal(shared.tent.lon, 5.30123)

  // Te onnauwkeurig of onzin: geen tent, en de oude blijft staan.
  const rough = await call('/api/tent', { user: 'u2', method: 'POST', body: { lat: 52.5, lon: 5.3, accuracy: 400 } })
  assert.equal(rough.status, 400, 'een meting van 400 m legt geen tent vast')
  const broken = await call('/api/tent', { user: 'u2', method: 'POST', body: { lat: 'hier', lon: 5.3, accuracy: 10 } })
  assert.equal(broken.status, 400)
  assert.equal((await state('u1')).tent.lat, 52.50312, 'de oude tent blijft staan')

  // De laatste vastlegging wint: Guusje kan hem bijstellen.
  const moved = await call('/api/tent', { user: 'u2', method: 'POST', body: { lat: 52.5032, lon: 5.3013, accuracy: 5 } })
  assert.equal(moved.status, 200)
  assert.equal((await state('u1')).tent.by, 'u2')

  const cleared = await call('/api/tent', { user: 'u1', method: 'POST', body: { remove: true } })
  assert.equal(cleared.status, 200)
  assert.equal((await state('u1')).tent, null, 'wissen kan ook')
})

test('plekken op de kaart: gedeeld, met de schaal van de podia', async () => {
  const before = await state('u1')
  assert.deepEqual(before.spots, [], 'nog geen plekken op de kaart')
  assert.equal(before.map.width, 2560)
  assert.equal(before.map.height, 2560)
  // De schaal is de ijkmaat van de kaart (0,4181 m per pixel) maal de herijking;
  // een eerdere test in dit bestand heeft de kaart al herijkt.
  const scale = Number(before.map.scale) || 1
  assert.ok(
    Math.abs(before.map.metersPerPixel - 0.4181 * scale) < 0.001,
    'meters per pixel volgt dezelfde schaal als de podia',
  )
  assert.equal(before.map.stages.alpha.x, 2068, 'de podia staan in kaartpixels, net als de plekken')
  assert.equal(before.map.stages.adonis, undefined, 'Adonis staat niet op de kaart')

  const added = await call('/api/spots', {
    user: 'u1',
    method: 'POST',
    body: { id: 'spot-wc-bij-alpha', kind: 'wc', name: 'WC bij Alpha', x: 2010, y: 1150 },
  })
  assert.equal(added.status, 200)
  assert.equal(added.data.spot.kind, 'wc')
  assert.equal(added.data.spot.x, 2010)

  // Guusje ziet dezelfde plek: de kaart is van jullie samen.
  const seen = await state('u2')
  assert.equal(seen.spots.length, 1)
  assert.equal(seen.spots[0].name, 'WC bij Alpha')

  // Zonder naam krijgt de plek het soort als naam; er wordt niets verzonnen.
  const unnamed = await call('/api/spots', { user: 'u2', method: 'POST', body: { kind: 'ehbo', x: 900, y: 900 } })
  assert.equal(unnamed.status, 200)
  assert.equal(unnamed.data.spot.name, 'EHBO')

  // Onbekend soort of buiten de kaart: niets bewaren.
  const badKind = await call('/api/spots', { user: 'u2', method: 'POST', body: { kind: 'bier', x: 900, y: 900 } })
  assert.equal(badKind.status, 400)
  const outside = await call('/api/spots', { user: 'u2', method: 'POST', body: { kind: 'wc', x: 5000, y: 900 } })
  assert.equal(outside.status, 400)
  assert.equal((await state('u1')).spots.length, 2, 'de mislukte pogingen hebben niets toegevoegd')

  // Dezelfde tik nog eens (bijvoorbeeld uit de wachtrij) maakt geen tweede plek.
  const again = await call('/api/spots', {
    user: 'u1',
    method: 'POST',
    body: { id: 'spot-wc-bij-alpha', kind: 'wc', x: 2010, y: 1150 },
  })
  assert.equal(again.status, 200)
  assert.equal(again.data.duplicate, true)
  assert.equal((await state('u1')).spots.length, 2)

  // Weghalen mag allebei: het is gedeelde kaart.
  const removed = await call('/api/spots/remove', { user: 'u2', method: 'POST', body: { id: added.data.spot.id } })
  assert.equal(removed.status, 200)
  const after = await state('u1')
  assert.equal(after.spots.length, 1)
  assert.equal(after.spots[0].kind, 'ehbo')

  const unknown = await call('/api/spots/remove', { user: 'u2', method: 'POST', body: { id: 'spot-bestaat-niet' } })
  assert.equal(unknown.status, 404)
})

test('een bericht over een editie die al geweest is blijft buiten de nieuwslijst', async () => {
  const review = await call('/api/news', {
    user: 'u1',
    method: 'POST',
    body: {
      title: 'Bezeten Dijon is de grootste perfectionist van Lowlands',
      summary: 'Zondagavond in de Heineken, met een unieke sound.',
      publishedAt: '2026-08-24',
    },
  })
  assert.equal(review.status, 200)
  const news2027 = await call('/api/news', {
    user: 'u1',
    method: 'POST',
    body: { title: 'Lowlands breidt het terrein uit', summary: 'Meer ruimte bij de Alpha.', publishedAt: '2026-11-10' },
  })
  assert.equal(news2027.status, 200)

  const news = (await state('u1')).news
  assert.ok(!news.some((n) => n.title.startsWith('Bezeten Dijon')), 'de recensie over 2026 valt buiten de planning')
  assert.ok(news.some((n) => n.title === 'Lowlands breidt het terrein uit'), 'het nieuws zonder jaartal blijft staan')
})

test('alleen een kandidaat zonder dag kun je verbergen', async () => {
  await call('/api/edition', { user: 'u1', method: 'POST', body: { edition: '2027' } })
  await call('/api/program/apply', {
    user: 'u1',
    method: 'POST',
    body: {
      text: ['naam,dag,start,eind,podium,status', 'Verborgen Test,1,22:00,23:00,Alpha,bevestigd'].join(String.fromCharCode(10)),
      mode: 'merge',
    },
  })
  const bevestigd = (await state('u1')).acts.find((a) => a.name === 'Verborgen Test')
  assert.ok(bevestigd && bevestigd.day != null, 'een bevestigd optreden met een dag')

  const res = await call('/api/candidate/hide', {
    user: 'u1',
    method: 'POST',
    body: { actId: bevestigd.id, hidden: true },
  })
  assert.equal(res.status, 400, 'programmering verberg je niet')
  assert.ok(!(await state('u1')).hiddenCandidates.some((c) => c.id === bevestigd.id))

  const missing = await call('/api/candidate/hide', { user: 'u1', method: 'POST', body: { actId: 'bestaat-niet' } })
  assert.equal(missing.status, 404)
})

test('de paklijst komt mee in de stand en een vinkje blijft staan', async () => {
  await call('/api/edition', { user: 'u1', method: 'POST', body: { edition: '2027' } })
  const before = await state('u1')
  assert.ok(before.packing.length >= 90, 'de hele paklijst zit in de stand')
  assert.ok(before.packing.every((row) => row.checked === 0 || row.checked === 1), 'alleen 0 of 1 als vinkje')
  const item = before.packing.find((row) => row.checked === 0)

  const res = await call('/api/packing/check', { user: 'u1', method: 'POST', body: { id: item.id, checked: true } })
  assert.equal(res.status, 200)
  const row = (await state('u1')).packing.find((r) => r.id === item.id)
  assert.equal(row.checked, 1, 'het vinkje staat')
  assert.equal(row.checked_by, 'Eric', 'met de naam van wie het afvinkte')

  const terug = await call('/api/packing/check', { user: 'u1', method: 'POST', body: { id: item.id, checked: false } })
  assert.equal(terug.status, 200)
  const weer = (await state('u1')).packing.find((r) => r.id === item.id)
  assert.equal(weer.checked, 0)
  assert.equal(weer.checked_by, null, 'geen naam meer bij een leeg vakje')

  const onbekend = await call('/api/packing/check', { user: 'u1', method: 'POST', body: { id: 'bestaat-niet' } })
  assert.equal(onbekend.status, 404)
  const leeg = await call('/api/packing/check', { user: 'u1', method: 'POST', body: {} })
  assert.equal(leeg.status, 400)
})

test('een paklijstitem kan voor allebei, voor één iemand of gedeeld zijn', async () => {
  const before = await state('u1')
  const eric = before.users.find((user) => user.id === 'u1')
  const guusje = before.users.find((user) => user.id === 'u2')
  const added = await call('/api/packing/add', {
    user: 'u1',
    method: 'POST',
    body: { label: 'Test persoonlijk', group: 'Verzorging', scope: 'both' },
  })
  assert.equal(added.status, 200)
  const id = added.data.id
  const row = async () => (await state('u1')).packing.find((item) => item.id === id)

  let item = await row()
  assert.equal(item.scope, 'both')
  assert.equal(item.owner_id, null)
  assert.equal(item.checks.length, 2, 'allebei betekent een vinkje per persoon')
  assert.ok(item.checks.every((check) => check.checked === 0))

  // Kopen staat los van inpakken; het blijft staan tot het item klaar is.
  const meta = await call('/api/packing/meta', {
    user: 'u1',
    method: 'POST',
    body: { id, scope: 'both', owner: null, buy: 1 },
  })
  assert.equal(meta.status, 200)
  item = await row()
  assert.equal(item.buy, 1)
  assert.equal(item.checked, 0)

  const first = await call('/api/packing/check', { user: 'u1', method: 'POST', body: { id, checked: true } })
  assert.equal(first.status, 200)
  item = await row()
  assert.equal(item.checked, 0, 'één van de twee is nog niet klaar')
  assert.equal(item.checks.find((check) => check.user_id === 'u1').checked, 1)
  assert.equal(item.checked_by, eric.name)
  assert.equal(item.buy, 1)

  const second = await call('/api/packing/check', {
    user: 'u2',
    method: 'POST',
    body: { id, checked: true, for: 'u2' },
  })
  assert.equal(second.status, 200)
  item = await row()
  assert.equal(item.checked, 1)
  assert.equal(item.checked_by, `${eric.name} + ${guusje.name}`)
  assert.equal(item.buy, 0, 'afgevinkt betekent gekocht')

  // Eén iemand: de keuze wist de oude vinkjes en alleen dat vinkje telt.
  await call('/api/packing/meta', {
    user: 'u1',
    method: 'POST',
    body: { id, scope: 'owner', owner: 'u2', buy: 0 },
  })
  item = await row()
  assert.equal(item.scope, 'owner')
  assert.equal(item.owner_id, 'u2')
  assert.deepEqual(item.checks.map((check) => check.user_id), ['u2'])
  assert.equal(item.checked, 0, 'de oude vinkjes horen niet bij de nieuwe keuze')

  const forGuusje = await call('/api/packing/check', { user: 'u1', method: 'POST', body: { id, checked: true } })
  assert.equal(forGuusje.status, 200)
  assert.equal(forGuusje.data.for, 'u2', 'de server zet het vinkje bij de eigenaar')
  item = await row()
  assert.equal(item.checked, 1)
  assert.equal(item.checked_by, guusje.name)
  await call('/api/packing/check', { user: 'u1', method: 'POST', body: { id, checked: false } })

  // Gedeeld met een eigenaar: één vinkje, en de eigenaar staat erbij.
  await call('/api/packing/meta', {
    user: 'u1',
    method: 'POST',
    body: { id, scope: 'shared', owner: 'u1', buy: 1 },
  })
  item = await row()
  assert.equal(item.scope, 'shared')
  assert.equal(item.owner_id, 'u1')
  assert.deepEqual(item.checks, [])
  assert.equal(item.buy, 1)

  await call('/api/packing/check', { user: 'u2', method: 'POST', body: { id, checked: true } })
  item = await row()
  assert.equal(item.checked, 1)
  assert.equal(item.checked_by, guusje.name)
  assert.equal(item.buy, 0)

  await call('/api/packing/meta', {
    user: 'u1',
    method: 'POST',
    body: { id, scope: 'shared', owner: null, buy: 0 },
  })
  await call('/api/packing/remove', { user: 'u1', method: 'POST', body: { id } })
})

test('hetzelfde paklijstitem nog eens toevoegen maakt geen tweede regel', async () => {
  const first = await call('/api/packing/add', {
    user: 'u1',
    method: 'POST',
    body: { label: 'Dubbel testitem', group: 'Vaak vergeten' },
  })
  assert.equal(first.status, 200)

  const again = await call('/api/packing/add', {
    user: 'u1',
    method: 'POST',
    body: { label: '  dubbel   TESTITEM. ', group: 'Kamperen / Camping' },
  })
  assert.equal(again.status, 200)
  assert.equal(again.data.duplicate, true)
  assert.equal(again.data.id, first.data.id, 'het bestaande item blijft staan')
  assert.equal(again.data.group, 'Vaak vergeten')
  const rows = (await state('u1')).packing.filter((item) => /dubbel testitem/i.test(item.label))
  assert.equal(rows.length, 1, 'geen tweede rij met hetzelfde label')

  // Weghalen en opnieuw toevoegen zet hetzelfde item terug, met zijn vinkje.
  await call('/api/packing/check', { user: 'u1', method: 'POST', body: { id: first.data.id, checked: true } })
  await call('/api/packing/remove', { user: 'u1', method: 'POST', body: { id: first.data.id } })
  assert.ok(!(await state('u1')).packing.some((item) => item.id === first.data.id))

  const back = await call('/api/packing/add', {
    user: 'u1',
    method: 'POST',
    body: { label: 'Dubbel testitem', group: 'Kamperen / Camping' },
  })
  assert.equal(back.status, 200)
  assert.equal(back.data.restored, true)
  assert.equal(back.data.id, first.data.id, 'het verwijderde item komt terug')
  const row = (await state('u1')).packing.find((item) => item.id === first.data.id)
  assert.ok(row, 'het item staat weer in de lijst')
  assert.equal(row.group_label, 'Vaak vergeten', 'het item houdt zijn eigen groep')
  assert.equal(row.checked, 1, 'en zijn oude vinkje')

  await call('/api/packing/remove', { user: 'u1', method: 'POST', body: { id: first.data.id } })
})

test('een eigen paklijstitem kun je hernoemen, verplaatsen en van een notitie voorzien', async () => {
  const added = await call('/api/packing/add', {
    user: 'u1',
    method: 'POST',
    body: { label: 'Notitie testitem', group: 'Vaak vergeten' },
  })
  assert.equal(added.status, 200)
  const id = added.data.id

  // Een item uit de bronlijst houdt zijn naam en groep, maar krijgt wel een
  // notitie. Zo blijft de bron herkenbaar voor een volgende lijstversie.
  const bron = await call('/api/packing/edit', {
    user: 'u1',
    method: 'POST',
    body: {
      id: 'je-festivalticket',
      label: 'Iets anders',
      group: 'Verzorging',
      note: '  zit  in het  mapje ',
    },
  })
  assert.equal(bron.status, 200)
  assert.equal(bron.data.label, 'Je festivalticket', 'de naam van de bron blijft')
  assert.equal(bron.data.group, 'Ticket, (reis)documenten en geld', 'en de groep ook')
  assert.equal(bron.data.note, 'zit in het mapje')
  const bronRow = (await state('u1')).packing.find((item) => item.id === 'je-festivalticket')
  assert.equal(bronRow.label, 'Je festivalticket')
  assert.equal(bronRow.group_label, 'Ticket, (reis)documenten en geld')
  assert.equal(bronRow.note, 'zit in het mapje')
  // Notitie weer leeg, zodat hij niet doorwerkt in de rest van de tests.
  await call('/api/packing/edit', { user: 'u1', method: 'POST', body: { id: 'je-festivalticket', note: '' } })

  const edited = await call('/api/packing/edit', {
    user: 'u1',
    method: 'POST',
    body: { id, label: '  Notitie   testitem 2 ', group: 'Verzorging', note: '  ligt  in de blauwe tas ' },
  })
  assert.equal(edited.status, 200)
  const row = (await state('u1')).packing.find((item) => item.id === id)
  assert.equal(row.label, 'Notitie testitem 2', 'witruimte is opgeruimd')
  assert.equal(row.group_label, 'Verzorging', 'het item staat in de nieuwe groep')
  assert.equal(row.note, 'ligt in de blauwe tas')

  // Hernoemen naar een naam die er al is, maakt geen dubbel.
  await call('/api/packing/add', {
    user: 'u1',
    method: 'POST',
    body: { label: 'Ander eigen item', group: 'Verzorging' },
  })
  const dubbel = await call('/api/packing/edit', {
    user: 'u1',
    method: 'POST',
    body: { id, label: 'ander EIGEN item.', group: 'Verzorging' },
  })
  assert.equal(dubbel.status, 409)
  assert.equal((await state('u1')).packing.find((item) => item.id === id).label, 'Notitie testitem 2')

  // Hernoemen naar de naam van iets in de prullenbak levert geen dubbel paar
  // op: dat item moet eerst terug. De melding zegt waar het staat.
  const weg = await call('/api/packing/add', {
    user: 'u1',
    method: 'POST',
    body: { label: 'Prullenbak dubbel', group: 'Verzorging' },
  })
  await call('/api/packing/remove', { user: 'u1', method: 'POST', body: { id: weg.data.id } })
  const naarTrash = await call('/api/packing/edit', {
    user: 'u1',
    method: 'POST',
    body: { id, label: 'prullenbak  DUBBEL', group: 'Verzorging' },
  })
  assert.equal(naarTrash.status, 409)
  assert.match(naarTrash.data.error, /prullenbak/i)
  const na = await state('u1')
  assert.equal(na.packing.find((item) => item.id === id).label, 'Notitie testitem 2')
  assert.ok(!na.packing.some((row) => row.label === 'Prullenbak dubbel'), 'geen tweede zichtbare rij')
  assert.equal(
    na.packingTrash.filter((row) => row.label === 'Prullenbak dubbel').length,
    1,
    'het verborgene blijft in de prullenbak staan',
  )

  // Een lege naam of een te lange notitie wordt geweigerd.
  const leeg = await call('/api/packing/edit', {
    user: 'u1',
    method: 'POST',
    body: { id, label: '   ', group: 'Verzorging' },
  })
  assert.equal(leeg.status, 400)
  const lang = await call('/api/packing/edit', {
    user: 'u1',
    method: 'POST',
    body: { id, label: 'Notitie testitem 2', group: 'Verzorging', note: 'x'.repeat(281) },
  })
  assert.equal(lang.status, 400)
})

test('wat je weghaalt staat in de prullenbak en komt van daar terug', async () => {
  const added = await call('/api/packing/add', {
    user: 'u1',
    method: 'POST',
    body: { label: 'Prullenbak testitem', group: 'Vaak vergeten' },
  })
  const id = added.data.id
  assert.ok(
    !(await state('u1')).packingTrash.some((row) => row.id === id),
    'een zichtbaar item staat niet in de prullenbak',
  )

  const removed = await call('/api/packing/remove', { user: 'u1', method: 'POST', body: { id } })
  assert.equal(removed.status, 200)
  const after = await state('u1')
  assert.ok(!after.packing.some((row) => row.id === id), 'het item is uit de lijst')
  const trash = after.packingTrash.find((row) => row.id === id)
  assert.ok(trash, 'het item staat in de prullenbak')
  assert.equal(trash.label, 'Prullenbak testitem')
  assert.equal(trash.group_label, 'Vaak vergeten')
  // Genoeg om het item ook offline terug te zetten zoals het was.
  assert.equal(trash.scope, 'shared')
  assert.equal(trash.checked, 0)
  assert.equal(trash.custom, 1)
  assert.equal(typeof trash.sort, 'number')

  const restored = await call('/api/packing/restore', { user: 'u1', method: 'POST', body: { id } })
  assert.equal(restored.status, 200)
  const back = await state('u1')
  assert.ok(back.packing.some((row) => row.id === id), 'terug in de lijst')
  assert.ok(!back.packingTrash.some((row) => row.id === id), 'en uit de prullenbak')
})

test('een onbekende doelgroep of eigenaar wordt geweigerd', async () => {
  const item = (await state('u1')).packing.find((row) => row.scope === 'shared')
  const scope = await call('/api/packing/meta', {
    user: 'u1',
    method: 'POST',
    body: { id: item.id, scope: 'iedereen' },
  })
  assert.equal(scope.status, 400)

  const owner = await call('/api/packing/meta', {
    user: 'u1',
    method: 'POST',
    body: { id: item.id, scope: 'owner', owner: null },
  })
  assert.equal(owner.status, 400)

  const unknown = await call('/api/packing/meta', {
    user: 'u1',
    method: 'POST',
    body: { id: item.id, scope: 'shared', owner: 'bestaat-niet' },
  })
  assert.equal(unknown.status, 400)

  const missing = await call('/api/packing/meta', {
    user: 'u1',
    method: 'POST',
    body: { id: 'bestaat-niet', scope: 'shared' },
  })
  assert.equal(missing.status, 404)

  const addOwner = await call('/api/packing/add', {
    user: 'u1',
    method: 'POST',
    body: { label: 'Zonder persoon', group: 'Verzorging', scope: 'owner' },
  })
  assert.equal(addOwner.status, 400)
})

test('je kunt zelf een paklijstitem toevoegen, weghalen en terughalen', async () => {
  const clientId = 'custom-offline-12345678'
  const added = await call('/api/packing/add', {
    user: 'u1',
    method: 'POST',
    body: { id: clientId, label: '  Testitem voor de paklijst  ', group: 'Vaak vergeten' },
  })
  assert.equal(added.status, 200)
  assert.equal(added.data.id, clientId, 'de app mag de id meegeven voor offline toevoegen')

  const row = (await state('u1')).packing.find((item) => item.id === added.data.id)
  assert.ok(row, 'het item staat in de lijst')
  assert.equal(row.label, 'Testitem voor de paklijst', 'witruimte is opgeruimd')
  assert.equal(row.group_label, 'Vaak vergeten')
  assert.equal(row.checked, 0)

  // Opnieuw proberen na een verloren antwoord mag geen tweede rij maken.
  const retry = await call('/api/packing/add', {
    user: 'u1',
    method: 'POST',
    body: { id: clientId, label: 'Ander label', group: 'Kleding' },
  })
  assert.equal(retry.status, 200)
  const same = (await state('u1')).packing.filter((item) => item.id === clientId)
  assert.equal(same.length, 1, 'hetzelfde id staat er maar één keer in')
  assert.equal(same[0].label, 'Testitem voor de paklijst', 'de eerste toevoeging blijft staan')

  const checked = await call('/api/packing/check', {
    user: 'u1',
    method: 'POST',
    body: { id: added.data.id, checked: true },
  })
  assert.equal(checked.status, 200)

  const removed = await call('/api/packing/remove', {
    user: 'u1',
    method: 'POST',
    body: { id: added.data.id },
  })
  assert.equal(removed.status, 200)
  assert.ok(
    !(await state('u1')).packing.some((item) => item.id === added.data.id),
    'het item is uit de lijst',
  )

  const again = await call('/api/packing/remove', {
    user: 'u1',
    method: 'POST',
    body: { id: added.data.id },
  })
  assert.equal(again.status, 404, 'twee keer verwijderen is geen tweede verwijdering')

  const restored = await call('/api/packing/restore', {
    user: 'u1',
    method: 'POST',
    body: { id: added.data.id },
  })
  assert.equal(restored.status, 200)
  const terug = (await state('u1')).packing.find((item) => item.id === added.data.id)
  assert.ok(terug, 'het item staat weer in de lijst')
  assert.equal(terug.label, 'Testitem voor de paklijst')
  assert.equal(terug.checked, 1, 'een eerdere afvinking blijft bewaard')

  const visible = await call('/api/packing/restore', {
    user: 'u1',
    method: 'POST',
    body: { id: added.data.id },
  })
  assert.equal(visible.status, 404, 'alleen een verwijderd item kan terug')
  const empty = await call('/api/packing/restore', { user: 'u1', method: 'POST', body: {} })
  assert.equal(empty.status, 400)

  await call('/api/packing/remove', { user: 'u1', method: 'POST', body: { id: added.data.id } })
})

test('een leeg, te lang of onbekend paklijstitem wordt geweigerd', async () => {
  const empty = await call('/api/packing/add', {
    user: 'u1',
    method: 'POST',
    body: { label: '   ', group: 'Vaak vergeten' },
  })
  assert.equal(empty.status, 400)

  const group = await call('/api/packing/add', {
    user: 'u1',
    method: 'POST',
    body: { label: 'Iets', group: 'Bestaat niet' },
  })
  assert.equal(group.status, 400)

  const long = await call('/api/packing/add', {
    user: 'u1',
    method: 'POST',
    body: { label: 'x'.repeat(121), group: 'Vaak vergeten' },
  })
  assert.equal(long.status, 400)

  const bron = await call('/api/packing/add', {
    user: 'u1',
    method: 'POST',
    body: { id: 'll26-dosis', label: 'Iets', group: 'Vaak vergeten' },
  })
  assert.equal(bron.status, 400, 'alleen een eigen custom-id is toegestaan')
})

test('een nieuwe paklijstversie laat verwijderde en eigen items staan', async () => {
  const db = await mf.getD1Database('DB')
  const visible = await call('/api/packing/add', {
    user: 'u1',
    method: 'POST',
    body: { label: 'Blijft in de lijst', group: 'Vaak vergeten' },
  })
  const hidden = await call('/api/packing/add', {
    user: 'u1',
    method: 'POST',
    body: { label: 'Eigen item weg', group: 'Vaak vergeten' },
  })
  await call('/api/packing/remove', { user: 'u1', method: 'POST', body: { id: hidden.data.id } })
  const removed = await call('/api/packing/remove', {
    user: 'u1',
    method: 'POST',
    body: { id: 'je-festivalticket' },
  })
  assert.equal(removed.status, 200)

  // Een broncorrectie moet bij een nieuwe versie meekomen; een oude rij die
  // niet meer in de bron staat verdwijnt.
  await db.prepare("UPDATE packing SET label = 'Verouderd' WHERE id = 'reisplan'").run()
  await db.prepare(
    "INSERT OR IGNORE INTO packing (id, edition, group_label, label, sort, checked, custom) VALUES ('bron-verdwenen', '2027', 'Vaak vergeten', 'Oude bron', 999, 0, 0)",
  ).run()
  await db.prepare("UPDATE settings SET value = '2027-0' WHERE key = 'seed_packing_version'").run()

  const after = await state('u1')
  assert.ok(!after.packing.some((item) => item.id === 'je-festivalticket'), 'verwijderd blijft weg')
  assert.ok(after.packing.some((item) => item.id === visible.data.id), 'eigen item blijft')
  assert.ok(!after.packing.some((item) => item.id === hidden.data.id), 'verwijderd eigen item blijft weg')
  assert.equal(after.packing.find((item) => item.id === 'reisplan').label, 'Reisplan', 'broncorrectie komt mee')

  const rows = await db
    .prepare('SELECT id, hidden, custom FROM packing WHERE id IN (?, ?, ?)')
    .bind('je-festivalticket', hidden.data.id, visible.data.id)
    .all()
  const byId = new Map(rows.results.map((row) => [row.id, row]))
  assert.equal(byId.get('je-festivalticket').hidden, 1, 'verwijderen is zacht, de rij blijft')
  assert.equal(byId.get(hidden.data.id).hidden, 1, 'ook een eigen item wordt niet opgeruimd')
  assert.equal(byId.get(visible.data.id).custom, 1)
  assert.equal(await db.prepare("SELECT id FROM packing WHERE id = 'bron-verdwenen'").first(), null)
  const version = await db.prepare("SELECT value FROM settings WHERE key = 'seed_packing_version'").first()
  assert.equal(version.value, PACKING_VERSION)

  await call('/api/packing/restore', { user: 'u1', method: 'POST', body: { id: 'je-festivalticket' } })
  await call('/api/packing/remove', { user: 'u1', method: 'POST', body: { id: visible.data.id } })
})
