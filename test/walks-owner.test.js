import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'

import { Miniflare } from 'miniflare'

execFileSync(process.execPath, ['test/build-test-worker.mjs'], { stdio: 'inherit' })

const ORIGIN = 'http://localhost'

// Eigen database, zodat de volgorde van deelnemen hier vastligt.
const mf = new Miniflare({
  modules: true,
  scriptPath: 'test/.test-worker.js',
  compatibilityDate: '2026-08-06',
  d1Databases: { DB: 'walks-owner-' + Date.now() },
  bindings: {
    FREEBUFF_CLIENT_ID: 'test-client',
    FREEBUFF_ISSUER: 'https://freebuff.com/oidc',
    APP_ORIGIN: ORIGIN,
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

const join = (user, name) =>
  call('/api/join', { user, method: 'POST', body: { code: 'biddinghuizen2027', name } })

test('de Strava-import hoort bij het eerste account, niet bij een naam', async () => {
  // Let op de namen: het tweede account heet "Eric", maar deed later mee.
  assert.equal((await join('account-a', 'Guusje')).status, 200)
  assert.equal((await join('account-b', 'Eric')).status, 200)

  const first = await call('/api/state', { user: 'account-a' })
  assert.equal(first.data.canImportWalks, true, 'wie als eerste bij het huis kwam is de eigenaar')

  const second = await call('/api/state', { user: 'account-b' })
  assert.equal(second.data.canImportWalks, false, 'de naam "Eric" geeft geen toegang')

  const steal = await call('/api/walks/claim', { user: 'account-b', method: 'POST', body: {} })
  assert.equal(steal.status, 403, 'het eigendom is niet over te nemen')

  const importAttempt = await call('/api/walks', {
    user: 'account-b',
    method: 'POST',
    body: { from: 'alpha', to: 'india', seconds: 760, meters: 610, startedAt: '2026-08-21T21:12:05.000Z' },
  })
  assert.equal(importAttempt.status, 403, 'de server weigert de import voor een ander account')

  // En de eigenaar zelf mag het wel, ook als hij zijn naam verandert.
  assert.equal((await join('account-a', 'Eric')).status, 200)
  const afterRename = await call('/api/state', { user: 'account-a' })
  assert.equal(afterRename.data.canImportWalks, true, 'naamsverandering doet niets met de eigenaar')
})

test('hetzelfde bestand telt niet dubbel en een verkeerde import kun je weghalen', async () => {
  const walkBody = {
    from: 'heineken',
    to: 'lima',
    seconds: 900,
    meters: 700,
    startedAt: '2026-08-22T18:00:00.000Z',
  }
  const first = await call('/api/walks', { user: 'account-a', method: 'POST', body: walkBody })
  assert.equal(first.status, 200)
  assert.equal(first.data.minutes, 15)

  // Intussen een andere meting voor dezelfde overstap: een dubbele import mag
  // die niet opnieuw overschrijven.
  await call('/api/route', { user: 'account-a', method: 'POST', body: { from: 'heineken', to: 'lima', minutes: 9 } })
  const duplicate = await call('/api/walks', { user: 'account-a', method: 'POST', body: walkBody })
  assert.equal(duplicate.status, 200)
  assert.equal(duplicate.data.duplicate, true, 'hetzelfde bestand is dezelfde wandeling')

  const afterDuplicate = await call('/api/state', { user: 'account-a' })
  assert.equal(afterDuplicate.data.walks.length, 1, 'geen tweede rij in het totaal')
  assert.equal(
    afterDuplicate.data.routes.find((r) => r.id === 'heineken|lima').minutes,
    12,
    'de dubbele import telt niet mee: de mediaan van 9 en 15 minuten is 12',
  )
  assert.equal(
    afterDuplicate.data.routeMeasures.filter((m) => m.pair === 'heineken|lima').length,
    2,
    'twee echte metingen, geen derde uit hetzelfde bestand',
  )

  // Verwijderen: wandeling weg, overstap terug naar de kaart.
  const imported = afterDuplicate.data.walks[0]
  const foreign = await call('/api/walks/remove', { user: 'account-b', method: 'POST', body: { id: imported.id } })
  assert.equal(foreign.status, 403, 'de ander kan jouw wandeling niet weghalen')
  const removed = await call('/api/walks/remove', { user: 'account-a', method: 'POST', body: { id: imported.id } })
  assert.equal(removed.status, 200)
  assert.equal(removed.data.route, 'zelf', 'de zelf ingevulde meting blijft over')
  assert.equal(removed.data.minutes, 9, 'zonder de wandeling telt de mediaan van wat er nog is')

  const afterRemove = await call('/api/state', { user: 'account-a' })
  assert.equal(afterRemove.data.walks.length, 0, 'de wandeling is weg uit het totaal')
  const restored = afterRemove.data.routes.find((r) => r.id === 'heineken|lima')
  assert.equal(restored.source, 'zelf', 'de zelf ingevulde meting geldt weer')
  assert.equal(restored.minutes, 9)
  assert.equal(
    afterRemove.data.routeMeasures.filter((m) => m.pair === 'heineken|lima').length,
    1,
    'precies de geïmporteerde meting is weg',
  )

  // Na verwijderen mag hetzelfde bestand opnieuw: het is geen duplicaat meer.
  const again = await call('/api/walks', { user: 'account-a', method: 'POST', body: walkBody })
  assert.equal(again.status, 200)
  assert.notEqual(again.data.duplicate, true, 'opnieuw importeren kan na verwijderen')

  await mf.dispose()
})
