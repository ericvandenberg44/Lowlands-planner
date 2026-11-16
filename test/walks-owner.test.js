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

  await mf.dispose()
})
