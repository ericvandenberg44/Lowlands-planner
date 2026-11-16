import test from 'node:test'
import assert from 'node:assert/strict'

import { measureSource, medianMeters } from '../src/route-stats.js'

test('de mediaan van meerdere metingen negeert één uitschieter', () => {
  assert.equal(medianMeters([420, 430, 1600]), 430, 'de misklik van 1600 m telt niet zwaarder')
  assert.equal(medianMeters([420]), 420, 'één meting is de mediaan')
  assert.equal(medianMeters([200, 300]), 250, 'bij twee metingen het midden van de twee')
  assert.equal(medianMeters([100, 400, 440, 1600]), 420, 'bij vier metingen het gemiddelde van de middelste twee')
  assert.equal(medianMeters([]), null, 'geen metingen, geen afstand')
  assert.equal(medianMeters([0, -5, 'kapot', null]), null, 'ongeldige waarden tellen niet mee')
})

test('afstanden gaan in stappen van tien meter', () => {
  assert.equal(medianMeters([404, 411]), 410)
  assert.equal(medianMeters([405]), 410)
  assert.equal(medianMeters([1149]), 1150)
})

test('de herkomst blijft één naam als alle metingen op dezelfde manier zijn gedaan', () => {
  assert.equal(measureSource(['klok', 'klok']), 'klok')
  assert.equal(measureSource(['gpx']), 'gpx')
  assert.equal(measureSource(['klok', 'zelf']), 'mediaan', 'gemengd is het eerlijkst "mediaan"')
  assert.equal(measureSource([]), 'zelf')
})
