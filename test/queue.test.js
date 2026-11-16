import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dropOp, queueSummary, shouldRetry, upsertOp } from '../public/queue.js'
import { earlyReferences } from '../scripts/declaration-order.mjs'

test('de wachtrij houdt één regel per act bij en de laatste invoer wint', () => {
  let list = []
  list = upsertOp(list, { type: 'rating', key: 'rating:alpha', url: '/api/rating', payload: { actId: 'alpha', score: 3 }, at: '2026-11-16T10:00:00.000Z' })
  list = upsertOp(list, { type: 'note', key: 'note:alpha', url: '/api/note', payload: { actId: 'alpha', note: 'vanaf vooraan' }, at: '2026-11-16T10:01:00.000Z' })
  assert.equal(list.length, 2, 'twee verschillende onderwerpen staan er allebei in')

  list = upsertOp(list, { type: 'rating', key: 'rating:alpha', url: '/api/rating', payload: { actId: 'alpha', score: 5 }, at: '2026-11-16T10:02:00.000Z' })
  assert.equal(list.length, 2, 'hetzelfde onderwerp niet dubbel')
  const rating = list.find((op) => op.key === 'rating:alpha')
  assert.equal(rating.payload.score, 5, 'het laatste cijfer telt')
  assert.equal(list[list.length - 1].key, 'rating:alpha', 'de nieuwste invoer gaat achteraan')

  list = dropOp(list, 'rating:alpha')
  assert.deepEqual(list.map((op) => op.key), ['note:alpha'])
  assert.equal(upsertOp([], { type: 'choice', key: 'choice:bravo', url: '/api/choice', payload: { actId: 'bravo', status: 'ja' } }).at.length > 0, true, 'een tijdstip wordt ingevuld')
})

test('opnieuw proberen alleen zonder bereik of bij een serverstoring', () => {
  assert.equal(shouldRetry({ error: 'Geen verbinding' }), true)
  assert.equal(shouldRetry({ error: 'Server error (503)' }), true)
  assert.equal(shouldRetry(null), true, 'afgebroken verzoek is opnieuw proberen')
  assert.equal(shouldRetry({ error: 'Ongeldige beoordeling' }), false)
  assert.equal(shouldRetry({ error: 'Niet ingelogd' }), false)
  assert.equal(shouldRetry({ error: 'Geen toegang' }), false)
  assert.equal(shouldRetry({ ok: true }), false)
})

test('de wachtrij-sleutel staat klaar voordat de startcode hem leest', () => {
  // Deze fout sloop er één keer in: de sleutel stond onderaan het bestand, waardoor
  // loadQueue() bij het starten een TDZ-fout kreeg, die in de try/catch als "lege
  // wachtrij" werd opgevat. Na een herstart verdween daardoor de teller.
  const src = readFileSync('public/app.js', 'utf8')
  const key = src.indexOf("const QUEUE_KEY = 'll27:queue'")
  const boot = src.indexOf('state.queue = loadQueue()')
  assert.ok(key > -1, 'QUEUE_KEY staat in app.js')
  assert.ok(boot > -1, 'de startcode leest de wachtrij')
  assert.ok(key < boot, 'QUEUE_KEY moet vóór de startcode staan')
})

test('geen enkele top-level declaratie wordt gebruikt voordat hij bestaat', () => {
  // Dezelfde soort fout als hierboven, maar dan voor het hele bestand: een
  // const/let/class die pas verderop staat terwijl code erboven hem al leest.
  const src = readFileSync('public/app.js', 'utf8')
  const hits = earlyReferences(src)
  const report = hits
    .map((h) => `regel ${h.usedOnLine} gebruikt ${h.name} (${h.kind}, gedeclareerd op regel ${h.declaredOnLine})`)
    .join('; ')
  assert.deepEqual(hits, [], `declaratie volgt gebruik: ${report}`)
})

test('de controle ziet een gebruik vóór de declaratie, ook binnen een template', () => {
  const sample = [
    'const eerste = 1',
    'const tekst = "later"',
    'const tpl = `tekst later ${eerste} en ${later}`',
    '// later in een comment',
    'function gebruik() { return later + 1 }',
    'console.log(obj.later)',
    'const later = 2',
  ].join('\n')
  const hits = earlyReferences(sample).map((hit) => `${hit.usedOnLine}:${hit.name}`)
  assert.deepEqual(hits, ['3:later', '5:later'], 'tekst in strings, comments en eigenschappen telt niet mee')
})

test('de teller splitst de wachtrij naar soort', () => {
  const summary = queueSummary([
    { type: 'rating', key: 'a' },
    { type: 'rating', key: 'b' },
    { type: 'choice', key: 'c' },
    { type: 'note', key: 'd' },
  ])
  assert.deepEqual(summary, { count: 4, ratings: 2, choices: 1, notes: 1 })
  assert.deepEqual(queueSummary(null), { count: 0, ratings: 0, choices: 0, notes: 0 })
})
