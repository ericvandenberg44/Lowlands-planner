import test from 'node:test'
import assert from 'node:assert/strict'

import {
  BASE_POSITIONS,
  STAGES_ON_MAP,
  distanceBetween,
  positionsWith,
  seedMeters,
  solvePosition,
} from '../src/map-geometry.js'

test('de afgeleide posities reproduceren de kaartafstanden', () => {
  assert.equal(STAGES_ON_MAP.length, 10)
  for (const a of STAGES_ON_MAP) {
    for (const b of STAGES_ON_MAP) {
      if (a === b) continue
      const afgeleid = distanceBetween(BASE_POSITIONS, a, b)
      const kaart = seedMeters(a, b)
      assert.ok(
        Math.abs(afgeleid - kaart) <= 8,
        `${a}-${b}: ${afgeleid.toFixed(1)} m tegenover ${kaart} m op de kaart`,
      )
    }
  }
})

test('een verschoven podium wordt met de metingen teruggevonden', () => {
  const base = BASE_POSITIONS.get('bravo')
  const verschoven = { x: base.x + 40, y: base.y - 25 }
  const constraints = ['alpha', 'heineken', 'lima', 'india', 'xray'].map((id) => {
    const p = BASE_POSITIONS.get(id)
    return { x: p.x, y: p.y, distance: Math.hypot(p.x - verschoven.x, p.y - verschoven.y) }
  })

  const oplossing = solvePosition(base, constraints)
  assert.ok(Math.abs(oplossing.x - verschoven.x) < 1, 'x komt terug')
  assert.ok(Math.abs(oplossing.y - verschoven.y) < 1, 'y komt terug')
})

test('een verschuiving raakt alleen dat ene podium', () => {
  const posities = positionsWith({ bravo: [40, -25] })
  assert.ok(
    Math.abs(distanceBetween(posities, 'bravo', 'alpha') - seedMeters('bravo', 'alpha')) > 10,
    'de afstanden vanaf bravo veranderen mee',
  )
  assert.equal(
    distanceBetween(posities, 'alpha', 'heineken'),
    distanceBetween(BASE_POSITIONS, 'alpha', 'heineken'),
    'andere podia blijven staan',
  )
})
