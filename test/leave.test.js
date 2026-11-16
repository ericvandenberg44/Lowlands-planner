import test from 'node:test'
import assert from 'node:assert/strict'
import {
  departureAdvice,
  leavePlan,
  noAdviceNote,
  routeMetersBetween,
  travelMinutes,
  WALK_METERS_PER_MINUTE,
} from '../public/leave.js'

test('looptijd volgt uit de afstand: 3 km/u, dus 50 meter per minuut', () => {
  assert.equal(WALK_METERS_PER_MINUTE, 50)
  assert.equal(travelMinutes(600), 12)
  assert.equal(travelMinutes(620), 12, 'naar hele minuten afgerond')
  assert.equal(travelMinutes(60), 1, 'een korte oversteek is nog steeds minstens een minuut')
  assert.equal(travelMinutes(0), 0, 'op dezelfde plek kost niets')
  assert.equal(travelMinutes(null), null)
  assert.equal(travelMinutes(-5), null)
  assert.equal(travelMinutes('480'), 10)
})

test('de afstand tussen twee podia: eigen meting gaat voor de kaart', () => {
  const routes = [
    { id: 'alpha|bravo', from: 'alpha', to: 'bravo', meters: 420, minutes: 8, source: 'kaart' },
    { id: 'lima|xray', from: 'lima', to: 'xray', meters: null, minutes: 7, source: 'kaart' },
  ]
  assert.equal(routeMetersBetween(routes, 'bravo', 'alpha'), 420, 'volgorde maakt niet uit')
  assert.equal(routeMetersBetween(routes, 'xray', 'lima'), 350, 'oude rijen met alleen minuten worden omgerekend')
  assert.equal(routeMetersBetween(routes, 'alpha', 'alpha'), 0)
  assert.equal(routeMetersBetween(routes, 'alpha', 'india'), null, 'zonder rij geen advies')
  assert.equal(routeMetersBetween([], 'alpha', 'bravo'), null)

  const own = [...routes, { id: 'alpha|bravo', from: 'alpha', to: 'bravo', meters: 500, minutes: 10, source: 'zelf' }]
  assert.equal(routeMetersBetween(own, 'alpha', 'bravo'), 500, 'je eigen meting telt boven de kaart')
})

test('zonder bekende afstand komt er geen vertrektijd, in plaats van een aanname', () => {
  const routes = [{ id: 'alpha|bravo', from: 'alpha', to: 'bravo', meters: 420, minutes: 8, source: 'kaart' }]

  // Eerste gekozen optreden van de dag: je staat nog nergens, dus er is geen
  // vertrekpunt. Een kwartier gokken zou een verzonnen tijd als advies geven.
  assert.deepEqual(departureAdvice({ fromStage: null, toStage: 'alpha', routes }), {
    kind: 'unknown-start',
    from: null,
    travel: null,
  })
  assert.equal(departureAdvice({ fromStage: null, toStage: 'bravo', routes }).travel, null, 'ook met een bekende route geldt: geen vertrekpunt, geen tijd')

  // Vorige podium wel bekend, maar de afstand ernaartoe is nooit gemeten.
  const noRoute = departureAdvice({ fromStage: 'india', toStage: 'bravo', routes })
  assert.equal(noRoute.kind, 'unknown-route')
  assert.equal(noRoute.travel, null)
  assert.equal(noRoute.from, 'india', 'de melding kan wel zeggen vanaf welk podium het niet bekend is')

  // Wel bekend: dan pas een tijd.
  assert.deepEqual(departureAdvice({ fromStage: 'alpha', toStage: 'bravo', routes }), {
    kind: 'walk',
    from: 'alpha',
    travel: 8,
  })
  assert.deepEqual(departureAdvice({ fromStage: 'bravo', toStage: 'bravo', routes }), {
    kind: 'same-stage',
    from: 'bravo',
    travel: 0,
  })
  assert.equal(departureAdvice({ fromStage: 'alpha', toStage: null, routes }), null)
})

test('de uitleg zegt wat er ontbreekt in plaats van een geschatte tijd', () => {
  const routes = []
  const first = departureAdvice({ fromStage: null, toStage: 'alpha', routes })
  assert.equal(noAdviceNote(first, 'Alpha'), 'eerste optreden van de dag, afstand vanaf je camping onbekend')

  const unknownRoute = departureAdvice({ fromStage: 'india', toStage: 'bravo', routes })
  assert.equal(noAdviceNote(unknownRoute, 'India'), 'afstand vanaf India nog niet bekend')

  // Bij een bekende afstand is er niets uit te leggen: dan komt er een tijd.
  const known = departureAdvice({
    fromStage: 'alpha',
    toStage: 'bravo',
    routes: [{ id: 'alpha|bravo', from: 'alpha', to: 'bravo', meters: 420, minutes: 8 }],
  })
  assert.equal(noAdviceNote(known, 'Alpha'), null)
  assert.equal(noAdviceNote(null, 'Alpha'), null)
})

test('je moet weg op de starttijd min de looptijd', () => {
  // 600 m bij 50 m/min is 12 minuten lopen; het optreden begint om 21:30 (1290).
  const plan = leavePlan({ nowMinute: 1270, startMinute: 1290, travel: 12 })
  assert.equal(plan.leaveAt, 1278, '21:18')
  assert.equal(plan.minutesUntilLeave, 8)
  assert.equal(plan.late, false)

  assert.equal(leavePlan({ nowMinute: 1278, startMinute: 1290, travel: 12 }).late, true, 'op het vertrekmoment is het tijd')
  assert.equal(leavePlan({ nowMinute: 1295, startMinute: 1290, travel: 12 }).late, true, 'te laat is ook tijd')

  const sameStage = leavePlan({ nowMinute: 1285, startMinute: 1290, travel: 0 })
  assert.equal(sameStage.leaveAt, 1290)
  assert.equal(sameStage.late, false, 'op dezelfde plek hoef je pas te gaan als het begint')

  const afterMidnight = leavePlan({ nowMinute: 1430, startMinute: 1470, travel: 10 })
  assert.equal(afterMidnight.leaveAt, 1460, '00:20 voor een optreden van 00:30')

  assert.equal(leavePlan({ nowMinute: null, startMinute: 1290, travel: 12 }), null)
  assert.equal(leavePlan({ nowMinute: 1270, startMinute: 1290, travel: -3 }), null)
})
