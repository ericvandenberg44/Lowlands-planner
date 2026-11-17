import test from 'node:test'
import assert from 'node:assert/strict'

import { PACKING, PACKING_SOURCE, PACKING_VERSION, packingFlat, packingId } from '../public/packing.js'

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
