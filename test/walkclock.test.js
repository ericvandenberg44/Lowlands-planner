import test from 'node:test'
import assert from 'node:assert/strict'
import {
  clockText,
  measuredMinutes,
  MIN_WALK_SECONDS,
  startWalk,
  stopWalk,
  validWalk,
  walkedToday,
  walkDay,
  walkSeconds,
} from '../public/walkclock.js'

test('de klok start met een podium en een begintijd', () => {
  assert.deepEqual(startWalk('alpha', 1000), { from: 'alpha', startedAt: 1000, to: null, stoppedAt: null })
  assert.equal(startWalk('', 1000), null, 'zonder vertrekpunt geen meting')
  assert.equal(startWalk('alpha', NaN), null)
})

test('de klok loopt door tot de aankomst en stopt daar', () => {
  const walk = startWalk('alpha', 1000)
  assert.equal(walkSeconds(walk, 61000), 60, 'na een minuut lopen')
  const stopped = stopWalk(walk, 'bravo', 121000)
  assert.deepEqual(stopped, { from: 'alpha', startedAt: 1000, to: 'bravo', stoppedAt: 121000 })
  assert.equal(walkSeconds(stopped, 999000), 120, 'na de aankomst telt de tijd niet door')
  assert.equal(stopWalk(walk, 'alpha', 5000), null, 'aankomst op hetzelfde podium telt niet')
  assert.equal(stopWalk(walk, 'bravo', 500), null, 'een aankomst vóór de start telt niet')
})

test('de klok leest als mm:ss en pas boven een uur met uren erbij', () => {
  assert.equal(clockText(0), '0:00')
  assert.equal(clockText(42), '0:42')
  assert.equal(clockText(725), '12:05')
  assert.equal(clockText(3800), '1:03:20')
  assert.equal(clockText(null), '—')
})

test('de gemeten tijd wordt in hele minuten omgezet, korte metingen tellen niet', () => {
  assert.equal(measuredMinutes(725), 12)
  assert.equal(measuredMinutes(760), 13, '12:40 wordt 13 minuten')
  assert.equal(measuredMinutes(60), 1)
  assert.equal(measuredMinutes(MIN_WALK_SECONDS - 1), null, 'een misklik is geen looptijd')
  assert.equal(measuredMinutes(null), null)
})

test('een bewaarde meting komt alleen terug als hij compleet is', () => {
  assert.deepEqual(validWalk({ from: 'alpha', startedAt: 1000 }), {
    from: 'alpha',
    startedAt: 1000,
    to: null,
    stoppedAt: null,
  })
  assert.deepEqual(validWalk({ from: 'alpha', startedAt: 1000, to: 'bravo', stoppedAt: 61000 }), {
    from: 'alpha',
    startedAt: 1000,
    to: 'bravo',
    stoppedAt: 61000,
  })
  assert.equal(validWalk(null), null)
  assert.equal(validWalk({ startedAt: 1000 }), null, 'zonder podium geen meting')
  assert.equal(validWalk({ from: 'alpha' }), null, 'zonder begintijd geen meting')
  assert.deepEqual(
    validWalk({ from: 'alpha', startedAt: 1000, to: 'alpha', stoppedAt: 61000 }),
    { from: 'alpha', startedAt: 1000, to: null, stoppedAt: null },
    'een aankomst op hetzelfde podium valt terug op een lopende klok',
  )
  assert.deepEqual(
    validWalk({ from: 'alpha', startedAt: 1000, to: 'bravo', stoppedAt: 500 }),
    { from: 'alpha', startedAt: 1000, to: null, stoppedAt: null },
    'een aankomst vóór de start is onzin',
  )
})

test('het vandaag-totaal rekent met de festivaldag, niet met UTC', () => {
  // 22:30 UTC op 22 augustus is 00:30 in Biddinghuizen op 23 augustus.
  const lateWalk = { started_at: '2026-08-22T22:30:00.000Z', meters: 300 }
  assert.equal(walkDay(lateWalk.started_at), '2026-08-23', 'de dag van de wandeling is de lokale dag')
  assert.equal(
    String(lateWalk.started_at).slice(0, 10),
    '2026-08-22',
    'de UTC-dag zou hem op de vorige dag zetten',
  )
  assert.equal(walkedToday([lateWalk], Date.parse('2026-08-23T00:10:00+02:00')), 300, 'telt bij de nieuwe dag')
  assert.equal(walkedToday([lateWalk], Date.parse('2026-08-22T23:50:00+02:00')), 0, 'niet meer bij de dag ervoor')

  // Een avondwandeling en de nachtwandeling erna vallen op verschillende dagen.
  const evening = { started_at: '2026-08-22T19:00:00.000Z', meters: 500 }
  assert.equal(walkDay(evening.started_at), '2026-08-22')
  assert.equal(walkedToday([evening], Date.parse('2026-08-22T23:00:00+02:00')), 500)
  assert.equal(walkedToday([evening, lateWalk], Date.parse('2026-08-23T00:05:00+02:00')), 300)

  // Zomertijd en wintertijd: de grens blijft de lokale middernacht.
  assert.equal(walkDay('2026-12-31T23:30:00.000Z'), '2027-01-01')
  assert.equal(walkDay('2026-01-01T23:30:00.000Z'), '2026-01-02')

  assert.equal(walkDay('geen datum'), '', 'zonder datum geen dag')
  assert.equal(walkedToday(null, Date.now()), 0)
  assert.equal(walkedToday([{ meters: 400 }], Date.parse('2026-08-23T12:00:00+02:00')), 0, 'zonder begintijd telt niets mee')
})
