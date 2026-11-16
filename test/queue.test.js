import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  dropOp,
  hereOp,
  pendingWalks,
  queueSummary,
  routeOp,
  shouldRetry,
  upsertOp,
  walkKey,
  walkOp,
} from '../public/queue.js'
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
  assert.deepEqual(summary, { count: 4, ratings: 2, choices: 1, notes: 1, walks: 0, routes: 0 })
  assert.deepEqual(queueSummary(null), { count: 0, ratings: 0, choices: 0, notes: 0, walks: 0, routes: 0 })
  assert.deepEqual(
    queueSummary([{ type: 'walk', key: 'a' }, { type: 'route', key: 'b' }, { type: 'walk-remove', key: 'c' }]),
    { count: 3, ratings: 0, choices: 0, notes: 0, walks: 1, routes: 1 },
  )
})

test('een wandeling gaat in dezelfde wachtrij, zonder dubbel te tellen', () => {
  const walk = { from: 'alpha', to: 'bravo', seconds: 760, meters: 610, startedAt: '2026-08-21T21:12:05.000Z' }
  const first = walkOp(walk)
  assert.equal(first.type, 'walk')
  assert.equal(first.url, '/api/walks')
  assert.equal(first.key, walkKey(walk))

  // Hetzelfde bestand twee keer: dezelfde sleutel, dus één regel.
  let list = upsertOp([], first)
  list = upsertOp(list, walkOp({ ...walk }))
  assert.equal(list.length, 1, 'hetzelfde bestand staat er maar één keer in')

  // Een andere wandeling is een andere regel.
  list = upsertOp(list, walkOp({ ...walk, startedAt: '2026-08-22T18:00:00.000Z' }))
  assert.equal(list.length, 2)

  // En de klok is een ander onderwerp dan een bestand met dezelfde tijd.
  list = upsertOp(list, routeOp({ from: 'bravo', to: 'alpha', minutes: 13, source: 'klok' }))
  assert.equal(list.length, 3)
  const route = list.find((op) => op.type === 'route')
  assert.equal(route.key, 'route:alpha|bravo', 'het podepaar is de sleutel, ongeacht de looprichting')
  assert.equal(route.url, '/api/route')
})

test('nog niet verzonden wandelingen tellen meteen mee in de stand', () => {
  const ops = [
    walkOp({ from: 'alpha', to: 'bravo', seconds: 760, meters: 610, startedAt: '2026-08-21T21:12:05.000Z' }),
    { type: 'rating', key: 'rating:x', url: '/api/rating', payload: { actId: 'x', score: 4 } },
    walkOp({ from: 'heineken', to: 'lima', seconds: 900, meters: 700, startedAt: '2026-08-22T18:00:00.000Z' }),
  ]
  const rows = pendingWalks(ops)
  assert.equal(rows.length, 2, 'alleen wandelingen')
  assert.deepEqual(rows[0], {
    id: walkKey(ops[0].payload),
    from_stage: 'alpha',
    to_stage: 'bravo',
    meters: 610,
    seconds: 760,
    started_at: '2026-08-21T21:12:05.000Z',
    pending: true,
  })
  assert.equal(pendingWalks(null).length, 0)
  // Onbruikbare getallen worden geen verzonnen afstand.
  assert.equal(pendingWalks([{ type: 'walk', key: 'walk:x', payload: { from: 'a', to: 'b' } }])[0].meters, 0)
})

test('waar je staat is één regel in de wachtrij', () => {
  const op = hereOp('alpha')
  assert.equal(op.key, 'here')
  assert.equal(op.url, '/api/here')
  assert.equal(op.type, 'here')
  let list = upsertOp([], op)
  list = upsertOp(list, hereOp('camping'))
  assert.equal(list.length, 1, 'de laatste keuze telt, niet allebei')
  assert.equal(list[0].payload.here, 'camping')
  assert.equal(hereOp('').payload.here, '', 'wissen kan ook')
})
