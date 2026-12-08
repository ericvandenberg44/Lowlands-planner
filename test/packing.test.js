import test from 'node:test'
import assert from 'node:assert/strict'

import { PACKING, PACKING_SOURCE, PACKING_VERSION, packingFlat, packingId } from '../public/packing.js'
import {
  packingCheckFor,
  packingDuplicate,
  packingLabelKey,
  packingMatches,
  packingNote,
  packingProgress,
  packingTrash,
} from '../public/packing-view.js'

const list = packingFlat()

test('de paklijst komt van Festileaks en heeft een versie', () => {
  assert.match(PACKING_SOURCE.url, /^https:\/\/festileaks\.com\//)
  assert.match(PACKING_SOURCE.label, /Festileaks/)
  assert.match(PACKING_VERSION, /^\d{4}-\d+$/)
})

test('elke groep heeft items en de hele lijst staat erin', () => {
  assert.ok(PACKING.length >= 6, 'de categorieën van de bron')
  for (const group of PACKING) {
    assert.ok(group.group && group.group.trim(), 'een groep zonder naam')
    assert.ok(group.items.length >= 5, `${group.group} heeft te weinig items`)
  }
  assert.ok(list.length >= 90, `de hele lijst, nu ${list.length} items`)
})

test('elke id is uniek en volgt uit de tekst, niet uit de plek', () => {
  const ids = list.map((item) => item.id)
  assert.equal(new Set(ids).size, ids.length, 'twee items met dezelfde id')
  assert.equal(packingId('Zonnebrand en aftersun'), 'zonnebrand-en-aftersun')
  assert.equal(packingId('Bril / lenzen / lenzenvloeistof'), 'bril-lenzen-lenzenvloeistof')
  assert.equal(packingId('Één'), 'een')
  assert.equal(packingId('  '), '')
})

test('geen links of verkooppraatjes in de lijst', () => {
  for (const item of list) {
    assert.ok(!/https?:\/\//.test(item.label), item.label)
    assert.ok(!/bestel je/i.test(item.label), item.label)
    assert.ok(item.label.length <= 120, `te lang: ${item.label}`)
  }
})

test('de volgorde is die van de bron: groep voor groep', () => {
  const groepen = list.map((item) => item.group)
  const eerstePerGroep = groepen.filter((group, index) => groepen.indexOf(group) === index)
  assert.deepEqual(eerstePerGroep, PACKING.map((group) => group.group))
  assert.equal(list[0].sort, 0)
  assert.deepEqual(
    list.map((item) => item.sort),
    list.map((_, index) => index),
    'de volgnummers lopen op',
  )
})

test('de prullenbak toont wat de server verborg en wat je offline weghaalde', () => {
  const server = [{ id: 'x', label: 'Tentlamp', group_label: 'Kamperen', note: null, custom: 0 }]
  const ops = [
    {
      key: 'packing-remove:y',
      type: 'packing-remove',
      url: '/api/packing/remove',
      payload: { id: 'y' },
      item: { label: 'Sokken', group_label: 'Kleding', note: 'blauwe tas' },
    },
    // Een al verzonden verwijdering staat in de serverstand en niet dubbel.
    {
      key: 'packing-remove:x',
      type: 'packing-remove',
      url: '/api/packing/remove',
      payload: { id: 'x' },
      item: { label: 'Tentlamp' },
    },
  ]
  const trash = packingTrash(server, ops)
  assert.deepEqual(
    trash.map((row) => row.id),
    ['x', 'y'],
  )
  assert.ok(!trash[0].queued, 'wat de server al verborg is geen wachtrijregel')
  assert.equal(trash[1].label, 'Sokken')
  assert.equal(trash[1].group_label, 'Kleding')
  assert.equal(trash[1].note, 'blauwe tas')
  assert.equal(trash[1].queued, true, 'je ziet dat de verwijdering nog niet verzonden is')
  assert.equal(packingTrash(null, null).length, 0)

  // Een gepland terugzetten haalt het item meteen uit de prullenbak.
  const metTerug = packingTrash(server, [
    ...ops,
    { key: 'packing-restore:x', type: 'packing-restore', payload: { id: 'x' }, item: { label: 'Tentlamp' } },
  ])
  assert.deepEqual(
    metTerug.filter((row) => !row.queued).map((row) => row.id),
    [],
    'wat je terugzette staat niet meer in de prullenbak',
  )

  // Een naam uit de prullenbak telt als dubbel: de app kan dat vóór het
  // opslaan zeggen, ook zonder bereik.
  assert.equal(packingDuplicate(trash, ' tentlamp ').id, 'x')

  // Een oude wachtrijregel zonder item houdt toch een bruikbare naam.
  const oud = packingTrash([], [{ type: 'packing-remove', payload: { id: 'z' } }])
  assert.equal(oud[0].label, 'Item')
  assert.equal(oud[0].queued, true)
})

test('voortgang, persoonlijke vinkjes en filters tellen goed', () => {
  const users = [
    { id: 'u1', name: 'Eric' },
    { id: 'u2', name: 'Guusje' },
  ]
  const rows = [
    { id: 'shared', group_label: 'Kamperen', label: 'Tent', scope: 'shared', checked: 1, buy: 0 },
    {
      id: 'both',
      group_label: 'Verzorging',
      label: 'Tandenborstel',
      scope: 'both',
      checked: 0,
      buy: 1,
      checks: [
        { user_id: 'u1', name: 'Eric', checked: 1 },
        { user_id: 'u2', name: 'Guusje', checked: 0 },
      ],
    },
    {
      id: 'eric',
      group_label: 'Verzorging',
      label: 'Medicatie',
      scope: 'owner',
      owner_id: 'u1',
      checked: 0,
      buy: 0,
      checks: [{ user_id: 'u1', name: 'Eric', checked: 0 }],
    },
    {
      id: 'guusje',
      group_label: 'Verzorging',
      label: 'Contactlenzen',
      scope: 'owner',
      owner_id: 'u2',
      checked: 1,
      buy: 0,
      checks: [{ user_id: 'u2', name: 'Guusje', checked: 1 }],
    },
  ]
  assert.equal(packingCheckFor(rows[0], 'u2'), true, 'gedeeld telt voor allebei')
  assert.equal(packingCheckFor(rows[1], 'u1'), true)
  assert.equal(packingCheckFor(rows[1], 'u2'), false)
  assert.equal(packingCheckFor(rows[2], 'u2'), false, 'een item van Eric is niet van Guusje')

  const stats = packingProgress(rows, users)
  assert.equal(stats.total, 4)
  assert.equal(stats.done, 2, 'gedeeld en Guusjes item zijn klaar')
  assert.equal(stats.buy, 1)
  assert.equal(stats.personal, true)
  assert.deepEqual(
    stats.people.map((person) => [person.name, person.done, person.total]),
    [
      ['Eric', 2, 3],
      ['Guusje', 2, 3],
    ],
  )

  assert.equal(packingMatches(rows[1], { query: 'tand' }), true)
  assert.equal(packingMatches(rows[1], { query: 'kamperen' }), false, 'de groep hoort bij de tent, niet bij de tandenborstel')
  assert.equal(packingMatches(rows[0], { filter: 'open' }), false)
  assert.equal(packingMatches(rows[1], { filter: 'open' }), true)
  assert.equal(packingMatches(rows[1], { filter: 'kopen' }), true)
  assert.equal(packingMatches(rows[0], { filter: 'kopen' }), false)
  assert.equal(packingMatches(rows[1], { filter: 'mijn', meId: 'u1' }), true, 'allebei is ook van jou')
  assert.equal(packingMatches(rows[2], { filter: 'mijn', meId: 'u1' }), true)
  assert.equal(packingMatches(rows[3], { filter: 'mijn', meId: 'u1' }), false)
  assert.equal(packingMatches(rows[0], { filter: 'mijn', meId: 'u1' }), false, 'gedeeld zonder eigenaar is van niemand')
})

test('de notitie is één regel, met dezelfde regel in de app en op de server', () => {
  assert.equal(packingNote('  ligt in de blauwe tas '), 'ligt in de blauwe tas')
  assert.equal(packingNote('twee  keer\ngewoon   één regel'), 'twee keer gewoon één regel')
  assert.equal(packingNote('\t\n '), '')
  assert.equal(packingNote(null), '')
})

test('een dubbel label wordt herkend, ook met andere spaties en hoofdletters', () => {
  const rows = [
    { id: 'a', label: 'Tandenborstel', group_label: 'Verzorging' },
    { id: 'b', label: 'Extra laken', group_label: 'Kamperen', pending: true },
  ]
  assert.equal(packingLabelKey('  Tandenborstel! '), 'tandenborstel')
  assert.equal(packingLabelKey('Extra   laken'), 'extra laken')
  assert.equal(packingDuplicate(rows, 'tandenborstel'), rows[0])
  assert.equal(packingDuplicate(rows, 'EXTRA LAKEN'), rows[1], 'ook een item in de wachtrij telt mee')
  assert.equal(packingDuplicate(rows, 'Sokken'), null)
  assert.equal(packingDuplicate(rows, '   '), null, 'een leeg label is nooit een dubbel')
  assert.equal(packingDuplicate(rows, 'Tandenborstel', { exceptId: 'a' }), null, 'het item zelf telt niet mee')
})
