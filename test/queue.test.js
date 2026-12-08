import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  applyPackingQueue,
  dropOp,
  hereOp,
  packingAddOp,
  packingCheckOp,
  packingEditOp,
  packingMetaOp,
  packingRemoveOp,
  packingRestoreOp,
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

test('offline toevoegen en verwijderen staat meteen in de paklijst', () => {
  const base = [
    { id: 'a', group_label: 'Kleding', label: 'Sokken', sort: 1, checked: 0, checked_by: null },
    { id: 'b', group_label: 'Eten', label: 'Beker', sort: 2, checked: 1, checked_by: 'Guusje' },
  ]
  const add = packingAddOp({ id: 'custom-abc12345', label: 'Extra laken', group: 'Kamperen' })
  assert.equal(add.type, 'packing-add')
  assert.equal(add.url, '/api/packing/add')
  assert.equal(add.key, 'packing-add:custom-abc12345')
  assert.deepEqual(add.payload, {
    id: 'custom-abc12345',
    label: 'Extra laken',
    group: 'Kamperen',
    scope: 'shared',
    owner: null,
  })

  let ops = upsertOp([], add)
  let rows = applyPackingQueue(base, ops, 'Eric')
  assert.equal(base.length, 2, 'de serverstand blijft onaangeroerd')
  assert.equal(rows.length, 3)
  const added = rows.find((row) => row.id === 'custom-abc12345')
  assert.equal(added.label, 'Extra laken')
  assert.equal(added.group_label, 'Kamperen')
  assert.equal(added.pending, true, 'je ziet dat hij nog onderweg is')
  assert.equal(added.custom, 1)

  // Een vinkje op een item dat zelf nog in de wachtrij staat, telt meteen mee.
  ops = upsertOp(ops, packingCheckOp('custom-abc12345', true))
  assert.equal(ops.find((op) => op.type === 'packing').key, 'packing:custom-abc12345:samen')
  rows = applyPackingQueue(base, ops, 'Eric')
  assert.equal(rows.find((row) => row.id === 'custom-abc12345').checked, 1)
  assert.equal(rows.find((row) => row.id === 'custom-abc12345').checked_by, 'Eric')

  // Een offline verwijdering valt weg, ook van een bronitem.
  ops = upsertOp(ops, packingRemoveOp('b'))
  assert.deepEqual(
    ops.find((op) => op.key === 'packing-remove:b').payload,
    { id: 'b' },
    'alleen de id gaat naar de server',
  )
  rows = applyPackingQueue(base, ops, 'Eric')
  assert.ok(!rows.some((row) => row.id === 'b'))
  assert.equal(rows.length, 2)

  // Nog eens toepassen maakt geen tweede rij.
  assert.deepEqual(
    applyPackingQueue(rows, ops, 'Eric').map((row) => row.id),
    ['a', 'custom-abc12345'],
  )

  // Een offline toevoeging meteen weer weghalen: de toevoeging blijft staan en
  // een verwijderregel haalt het item uit de lijst. Terugzetten is die regel
  // intrekken, dus zonder server en zonder de toevoeging te verliezen.
  const removeAdd = packingRemoveOp('custom-abc12345', { label: 'Extra laken', group_label: 'Kamperen' })
  assert.equal(removeAdd.item.label, 'Extra laken', 'de prullenbak kent de naam')
  const staged = upsertOp(ops, removeAdd)
  assert.ok(!applyPackingQueue(base, staged, 'Eric').some((row) => row.id === 'custom-abc12345'))
  assert.ok(
    applyPackingQueue(base, dropOp(staged, removeAdd.key), 'Eric').some((row) => row.id === 'custom-abc12345'),
    'de ingetrokken verwijdering zet het item terug',
  )

  // En een ingetrokken verwijdering komt terug zonder server.
  const terug = applyPackingQueue(base, dropOp(ops, 'packing-remove:b'), 'Eric')
  assert.ok(terug.some((row) => row.id === 'b'))
})

test('terugzetten uit de prullenbak gaat offline mee en zet het item meteen terug', () => {
  const base = [{ id: 'a', group_label: 'Kleding', label: 'Sokken', sort: 1, checked: 0 }]
  const trashed = {
    id: 'b',
    label: 'Tentlamp',
    group_label: 'Kamperen',
    note: 'blauwe tas',
    sort: 2,
    checked: 1,
    custom: 1,
    scope: 'shared',
  }
  const op = packingRestoreOp('b', trashed)
  assert.equal(op.type, 'packing-restore')
  assert.equal(op.url, '/api/packing/restore')
  assert.equal(op.key, 'packing-restore:b')
  assert.deepEqual(op.payload, { id: 'b' }, 'alleen de id gaat naar de server')

  const rows = applyPackingQueue(base, [op], 'Eric')
  assert.deepEqual(
    rows.map((row) => row.id),
    ['a', 'b'],
    'terug op de plek van zijn sorteernummer',
  )
  const back = rows.find((row) => row.id === 'b')
  assert.equal(back.label, 'Tentlamp')
  assert.equal(back.group_label, 'Kamperen')
  assert.equal(back.note, 'blauwe tas')
  assert.equal(back.checked, 1, 'het oude vinkje blijft staan')
  assert.equal(back.custom, 1)
  assert.equal(back.pending, true, 'je ziet dat het terugzetten nog onderweg is')
  assert.equal(base.length, 1, 'de serverstand blijft onaangeroerd')

  // Nog eens toepassen maakt geen tweede rij; de regel intrekken laat het item
  // weer weg, want dan blijft het op de server verborgen.
  assert.equal(applyPackingQueue(rows, [op], 'Eric').length, 2)
  assert.ok(!applyPackingQueue(base, dropOp([op], op.key), 'Eric').some((row) => row.id === 'b'))
})

test('offline voor allebei kiezen en per persoon afvinken', () => {
  const users = [
    { id: 'u1', name: 'Eric' },
    { id: 'u2', name: 'Guusje' },
  ]
  const me = users[0]
  const base = [{ id: 'a', group_label: 'Verzorging', label: 'Tandenborstel', sort: 1, checked: 0, checked_by: null }]
  let ops = upsertOp([], packingMetaOp('a', { scope: 'both', buy: 1 }))
  assert.equal(ops[0].url, '/api/packing/meta')
  assert.deepEqual(ops[0].payload, { id: 'a', scope: 'both', owner: null, buy: 1 })

  let rows = applyPackingQueue(base, ops, me, users)
  let row = rows[0]
  assert.equal(row.scope, 'both')
  assert.equal(row.buy, 1)
  assert.equal(row.checked, 0)
  assert.deepEqual(row.checks.map((check) => check.user_id), ['u1', 'u2'])

  // Eric vinkt af; het item is pas klaar als Guusje dat ook deed.
  ops = upsertOp(ops, packingCheckOp('a', true, 'u1'))
  rows = applyPackingQueue(base, ops, me, users)
  row = rows[0]
  assert.equal(row.checks.find((check) => check.user_id === 'u1').checked, 1)
  assert.equal(row.checked, 0)
  assert.equal(row.buy, 1, 'nog niet klaar, dus nog te kopen')

  ops = upsertOp(ops, packingCheckOp('a', true, 'u2'))
  rows = applyPackingQueue(base, ops, me, users)
  row = rows[0]
  assert.equal(row.checked, 1)
  assert.equal(row.checked_by, 'Eric + Guusje')
  assert.equal(row.buy, 0, 'afgevinkt betekent gekocht')

  ops = upsertOp(ops, packingCheckOp('a', false, 'u1'))
  rows = applyPackingQueue(base, ops, me, users)
  row = rows[0]
  assert.equal(row.checked, 0)
  assert.equal(row.checks.find((check) => check.user_id === 'u1').checked, 0)
  assert.equal(row.checks.find((check) => check.user_id === 'u2').checked, 1)

  // Eén iemand: alleen dat vinkje telt, en een nieuwe keuze wist de oude.
  ops = upsertOp(ops, packingMetaOp('a', { scope: 'owner', owner: 'u2' }))
  rows = applyPackingQueue(base, ops, me, users)
  row = rows[0]
  assert.equal(row.scope, 'owner')
  assert.equal(row.owner_id, 'u2')
  assert.deepEqual(row.checks.map((check) => check.user_id), ['u2'])
  assert.equal(row.checked, 0, 'de oude vinkjes horen niet bij de nieuwe keuze')
})

test('een offline toegevoegd item houdt zijn doelgroep', () => {
  const users = [
    { id: 'u1', name: 'Eric' },
    { id: 'u2', name: 'Guusje' },
  ]
  const add = packingAddOp({ id: 'custom-abc12345', label: 'Medicatie', group: 'Verzorging', scope: 'both' })
  assert.equal(add.payload.scope, 'both')
  const rows = applyPackingQueue([], upsertOp([], add), users[1], users)
  assert.equal(rows[0].scope, 'both')
  assert.equal(rows[0].owner_id, null)
})

test('een eigen item hernoemen of van een notitie voorzien gaat offline mee', () => {
  const base = [{ id: 'custom-a', group_label: 'Kamperen', label: 'Laken', sort: 1, checked: 0, custom: 1 }]
  const op = packingEditOp('custom-a', { label: 'Extra laken', group: 'Verzorging', note: 'ligt in de blauwe tas' })
  assert.equal(op.url, '/api/packing/edit')
  assert.equal(op.type, 'packing-edit')
  assert.equal(op.key, 'packing-edit:custom-a')

  const rows = applyPackingQueue(base, [op], 'Eric')
  assert.equal(rows[0].label, 'Extra laken')
  assert.equal(rows[0].group_label, 'Verzorging')
  assert.equal(rows[0].note, 'ligt in de blauwe tas')
  assert.equal(base[0].label, 'Laken', 'de serverstand blijft onaangeroerd')

  // Twee keer aanpassen is één regel: de laatste bewerking telt.
  const twice = upsertOp(upsertOp([], op), packingEditOp('custom-a', { label: 'Laken 2', group: 'Kleding', note: '' }))
  assert.equal(twice.length, 1)
  const again = applyPackingQueue(base, twice, 'Eric')[0]
  assert.equal(again.label, 'Laken 2')
  assert.equal(again.group_label, 'Kleding')
  assert.equal(again.note, null, 'een lege notitie haalt de oude weg')

  // Een notitie bij een bronitem: alleen de notitie gaat mee, de naam en groep
  // van de bron blijven staan (ook in de lokale weergave).
  const alleenNotitie = packingEditOp('bron-a', { note: 'ligt boven' })
  assert.deepEqual(alleenNotitie.payload, { id: 'bron-a', note: 'ligt boven' })
  const bron = [{ id: 'bron-a', group_label: 'Verzorging', label: 'Tandenborstel', sort: 1, checked: 0 }]
  const bronRow = applyPackingQueue(bron, [alleenNotitie], 'Eric')[0]
  assert.equal(bronRow.label, 'Tandenborstel')
  assert.equal(bronRow.group_label, 'Verzorging')
  assert.equal(bronRow.note, 'ligt boven')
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
