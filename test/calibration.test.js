import test from 'node:test'
import assert from 'node:assert/strict'
import { BIG_DEVIATION, worstStage } from '../public/calibration.js'

const row = (from, to, pct) => ({ from, to, pct, userMeters: 100, mapMeters: 100 })

test('drie metingen dezelfde kant op wijzen het podium aan', () => {
  assert.equal(BIG_DEVIATION, 25)
  const rows = [
    row('heineken', 'alpha', 27),
    row('heineken', 'india', 27),
    row('heineken', 'xray', 27),
  ]
  const target = worstStage(rows)
  assert.equal(target.stage, 'heineken')
  assert.equal(target.count, 3)
  assert.equal(target.direction, 1, 'alle drie verder dan de kaart')
})

test('gemengde afwijkingen zijn geen systematische fout', () => {
  const rows = [
    row('bravo', 'alpha', 30),
    row('bravo', 'india', 30),
    row('bravo', 'lima', -30),
    row('bravo', 'echo', -30),
  ]
  assert.equal(worstStage(rows), null, 'twee verder en twee korter: verschuiven lost niets op')
})

test('kleine verschillen en ontbrekende podia tellen niet mee', () => {
  const rows = [
    row('heineken', 'alpha', 24),
    row('heineken', 'india', 24),
    row('heineken', 'xray', 24),
    row(null, 'bravo', 40),
  ]
  assert.equal(worstStage(rows), null)
  assert.equal(worstStage([]), null)
  assert.equal(worstStage(null), null)
})

test('het podium met de meeste afwijkingen in één richting wint', () => {
  const rows = [
    row('alpha', 'bravo', 40),
    row('alpha', 'india', 40),
    row('alpha', 'lima', 40),
    row('alpha', 'echo', 40),
    row('alpha', 'xray', -40),
    row('bravo', 'india', 30),
    row('bravo', 'lima', 30),
    row('bravo', 'echo', 30),
  ]
  const target = worstStage(rows)
  assert.equal(target.stage, 'alpha', 'vier dezelfde kant op verslaat drie')
  assert.equal(target.count, 4)
  assert.equal(target.direction, 1)

  // Precies op de grens telt mee; één minder niet.
  assert.equal(worstStage([row('india', 'lima', 25), row('india', 'echo', 25), row('india', 'juliet', 25)]).stage, 'india')
  assert.equal(worstStage([row('india', 'lima', 25), row('india', 'echo', 25)]), null)
})
