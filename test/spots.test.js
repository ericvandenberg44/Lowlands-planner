import test from 'node:test'
import assert from 'node:assert/strict'

import {
  insideMap,
  MAP_HEIGHT,
  MAP_WIDTH,
  metersOnMap,
  METERS_PER_PIXEL,
  pixelDistance,
  SPOT_KINDS,
  spotIcon,
  spotKind,
  spotLabel,
  walkMinutesFor,
} from '../public/spots.js'

test('de vijf soorten plekken staan vast, elk met eigen label en icoon', () => {
  assert.deepEqual(
    SPOT_KINDS.map((kind) => kind.id),
    ['wc', 'ehbo', 'eten', 'kraam', 'afspraak'],
  )
  assert.deepEqual(
    SPOT_KINDS.map((kind) => kind.label),
    ['WC', 'EHBO', 'Eten', 'Kraam', 'Afspreekplek'],
  )
  assert.equal(new Set(SPOT_KINDS.map((kind) => kind.id)).size, SPOT_KINDS.length, 'geen dubbele soorten')
  assert.ok(SPOT_KINDS.every((kind) => kind.icon), 'elk soort heeft een icoon voor op de kaart')
  assert.equal(spotKind('wc').label, 'WC')
  assert.equal(spotKind('onzin'), null)
})

test('een plek heet zoals je hem noemt, anders zoals zijn soort', () => {
  assert.equal(spotLabel({ kind: 'wc', name: 'WC bij Alpha' }), 'WC bij Alpha')
  assert.equal(spotLabel({ kind: 'wc', name: '   ' }), 'WC', 'geen lege naam, en niets verzonnen')
  assert.equal(spotLabel({ kind: 'afspraak' }), 'Afspreekplek')
  assert.equal(spotLabel({ kind: 'onbekend', name: '' }), 'Plek')
  assert.equal(spotLabel(null), 'Plek')
  assert.equal(spotIcon({ kind: 'ehbo' }), '➕')
  assert.equal(spotIcon({ kind: 'onbekend' }), '📍')
})

test('de afstand op de kaart rekent in pixels en meters, net als de podia', () => {
  assert.equal(pixelDistance({ x: 0, y: 0 }, { x: 3, y: 4 }), 5)
  assert.equal(pixelDistance({ x: 10, y: 10 }, { x: 10, y: 10 }), 0)
  assert.equal(pixelDistance({ x: 0, y: 0 }, { x: 'hier', y: 4 }), null)
  assert.equal(pixelDistance(null, { x: 0, y: 0 }), null)

  // Precies zoals de kaart is geijkt: 100 px × 0,4181 = 41,81 m, afgerond op 10 m.
  assert.equal(METERS_PER_PIXEL, 0.4181)
  assert.equal(metersOnMap({ x: 0, y: 0 }, { x: 100, y: 0 }), 40)
  assert.equal(metersOnMap({ x: 0, y: 0 }, { x: 1000, y: 0 }), 420)
  // Een herijkte kaart schuift mee: dezelfde afstand, andere schaal.
  assert.equal(metersOnMap({ x: 0, y: 0 }, { x: 1000, y: 0 }, 0.5), 500)
  // Nooit minder dan 10 m: twee plekken op dezelfde pixel zijn geen 0 meter.
  assert.equal(metersOnMap({ x: 5, y: 5 }, { x: 6, y: 5 }), 10)
  assert.equal(metersOnMap({ x: 0, y: 0 }, { x: 10, y: 0 }, 0), null, 'zonder schaal geen getal')
})

test('de looptijd gaat met 3 km/u, dus 50 meter per minuut', () => {
  assert.equal(walkMinutesFor(250), 5)
  assert.equal(walkMinutesFor(50), 1)
  assert.equal(walkMinutesFor(60), 1, 'naar boven afronden op hele minuten')
  assert.equal(walkMinutesFor(130), 3)
  assert.equal(walkMinutesFor(0), null)
  assert.equal(walkMinutesFor(null), null)
})

test('alleen een tik binnen de kaart is een plek', () => {
  assert.equal(MAP_WIDTH, 2560)
  assert.equal(MAP_HEIGHT, 2560)
  assert.equal(insideMap(0, 0), true)
  assert.equal(insideMap(MAP_WIDTH, MAP_HEIGHT), true)
  assert.equal(insideMap(1280, 1280), true)
  assert.equal(insideMap(-1, 100), false)
  assert.equal(insideMap(100, MAP_HEIGHT + 1), false)
  assert.equal(insideMap('hier', 100), false)
})
