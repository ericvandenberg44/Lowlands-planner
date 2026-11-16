import test from 'node:test'
import assert from 'node:assert/strict'
import {
  departureAdvice,
  originFor,
  leavePlan,
  noAdviceNote,
  routeMeters,
  routePath,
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

test('vanaf de tent telt de app de twee gemeten stukken op', () => {
  const toGate = { id: 'ingang|tent', from: 'tent', to: 'ingang', meters: 300, minutes: 6, source: 'klok' }
  const toStage = { id: 'alpha|ingang', from: 'ingang', to: 'alpha', meters: 500, minutes: 10, source: 'klok' }

  assert.equal(routeMeters([toGate, toStage], 'tent', 'alpha'), 800, 'tent → ingang → alpha is de som')
  assert.equal(routeMetersBetween([toGate, toStage], 'tent', 'alpha'), null, 'er is geen directe rij')

  // Eén stuk ontbreekt: dan is er geen afstand vanaf de tent, geen gok.
  assert.equal(routeMeters([toGate], 'tent', 'alpha'), null)
  assert.equal(routeMeters([toStage], 'tent', 'alpha'), null)

  // Een direct gemeten tent → podium gaat voor de som.
  const direct = { id: 'alpha|tent', from: 'tent', to: 'alpha', meters: 700, minutes: 14, source: 'klok' }
  assert.equal(routeMeters([toGate, toStage, direct], 'tent', 'alpha'), 700)

  // Het advies rekent met de som, en zegt welke meting er mist als die er niet is.
  assert.deepEqual(departureAdvice({ fromStage: 'tent', toStage: 'alpha', routes: [toGate, toStage] }), {
    kind: 'walk',
    from: 'tent',
    travel: 16,
    via: ['ingang'],
    measures: 2,
  })
  assert.equal(
    noAdviceNote(departureAdvice({ fromStage: 'tent', toStage: 'alpha', routes: [] }), 'alpha'),
    'meet eerst de tent → ingang en de ingang → alpha',
  )
})

test('een rij die in reisvolgorde is opgeslagen is nog steeds een directe meting', () => {
  const routes = [{ id: 'bravo|alpha', from_stage: 'bravo', to_stage: 'alpha', meters: 400, source: 'klok' }]
  const path = routePath(routes, 'alpha', 'bravo')
  assert.equal(path.kind, 'direct', 'geen omweg verzinnen als de meting er gewoon is')
  assert.equal(path.meters, 400)
  assert.equal(path.measures, 1)
  assert.deepEqual(path.via, [])
})

test('zonder directe meting telt de route de gemeten stukken via een tussenplek op', () => {
  const routes = [
    { id: 'ingang|tent', from: 'tent', to: 'ingang', meters: 300, source: 'klok' },
    { id: 'alpha|ingang', from: 'ingang', to: 'alpha', meters: 500, source: 'zelf' },
    { id: 'alpha|bravo', from: 'alpha', to: 'bravo', meters: 400, source: 'klok' },
  ]

  const path = routePath(routes, 'tent', 'alpha')
  assert.equal(path.kind, 'via')
  assert.equal(path.meters, 800, '300 + 500 meter, twee echte metingen')
  assert.deepEqual(path.via, ['ingang'], 'de tussenplek staat erbij')
  assert.equal(path.measures, 2)
  assert.equal(path.hops.length, 2)

  // Ook de andere kant op, en met een derde stuk erbij.
  assert.equal(routePath(routes, 'alpha', 'tent').meters, 800)
  const three = routePath(routes, 'tent', 'bravo')
  assert.equal(three.kind, 'via')
  assert.equal(three.meters, 1200)
  assert.deepEqual(three.via, ['ingang', 'alpha'])
  assert.equal(three.measures, 3)

  // Een directe meting gaat voor de som.
  const direct = [...routes, { id: 'alpha|tent', from: 'tent', to: 'alpha', meters: 700, source: 'klok' }]
  const own = routePath(direct, 'tent', 'alpha')
  assert.equal(own.kind, 'direct')
  assert.equal(own.meters, 700)
  assert.deepEqual(own.via, [])
  assert.equal(own.measures, 1)

  // Zonder aaneengesloten gemeten stukken is er geen route.
  assert.equal(routePath(routes, 'echo', 'alpha'), null)
  assert.equal(routeMeters(routes, 'echo', 'alpha'), null)

  // Meer dan drie stukken achter elkaar is geen route meer maar een gok.
  const chain = ['a|b', 'b|c', 'c|d', 'd|e'].map((id) => ({ id, meters: 100, source: 'zelf' }))
  assert.equal(routePath(chain, 'a', 'd').measures, 3)
  assert.equal(routePath(chain, 'a', 'e'), null)
})

test('zonder bekende afstand komt er geen vertrektijd, in plaats van een aanname', () => {
  const routes = [{ id: 'alpha|bravo', from: 'alpha', to: 'bravo', meters: 420, minutes: 8, source: 'kaart' }]

  // Eerste gekozen optreden van de dag: je staat nog nergens, dus er is geen
  // vertrekpunt. Een kwartier gokken zou een verzonnen tijd als advies geven.
  assert.deepEqual(departureAdvice({ fromStage: null, toStage: 'alpha', routes }), {
    kind: 'unknown-start',
    from: null,
    travel: null,
    via: [],
    measures: 0,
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
    via: [],
    measures: 1,
  })
  assert.deepEqual(departureAdvice({ fromStage: 'bravo', toStage: 'bravo', routes }), {
    kind: 'same-stage',
    from: 'bravo',
    travel: 0,
    via: [],
    measures: 0,
  })
  assert.equal(departureAdvice({ fromStage: 'alpha', toStage: null, routes }), null)
})

test('de uitleg zegt wat er ontbreekt in plaats van een geschatte tijd', () => {
  const routes = []
  const first = departureAdvice({ fromStage: null, toStage: 'alpha', routes })
  assert.equal(noAdviceNote(first, 'Alpha'), 'stel in waar je staat, dan weet de app waar je vandaan komt')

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

test('je vertrekpunt is het optreden dat loopt, anders de plek die je instelde', () => {
  assert.deepEqual(originFor({ actStage: 'alpha', here: 'camping' }), { place: 'alpha', source: 'act' })
  assert.deepEqual(originFor({ actStage: null, here: 'bravo' }), { place: 'bravo', source: 'here' })
  assert.deepEqual(originFor({ actStage: null, here: 'camping' }), { place: 'camping', source: 'here' })
  assert.deepEqual(originFor({ actStage: null, here: null }), { place: null, source: 'none' })
  assert.deepEqual(originFor({}), { place: null, source: 'none' })
})

test('vanaf de camping rekent het advies met de afstand die je zelf invult', () => {
  const routes = [
    { id: 'alpha|camping', from_stage: 'camping', to_stage: 'alpha', minutes: 6, meters: 300, source: 'zelf' },
  ]
  // Eerste optreden van de dag: geen podium waar je nu staat, wel een plek.
  const origin = originFor({ actStage: null, here: 'camping' })
  const advice = departureAdvice({ fromStage: origin.place, toStage: 'alpha', routes })
  assert.equal(advice.kind, 'walk')
  assert.equal(advice.travel, 6, '300 meter vanaf de camping is 6 minuten')
  assert.equal(noAdviceNote(advice, 'de camping'), null)

  // Zonder die afstand blijft het eerlijk onbekend, met de camping als reden.
  const unknown = departureAdvice({ fromStage: 'camping', toStage: 'bravo', routes })
  assert.equal(unknown.kind, 'unknown-route')
  assert.equal(noAdviceNote(unknown, 'de camping'), 'afstand vanaf de camping nog niet bekend')
})
