import test from 'node:test'
import assert from 'node:assert/strict'
import {
  accuracyText,
  fixQuality,
  GOOD_ACCURACY,
  MAX_FIX_ACCURACY,
  mergeFix,
  mergePointStore,
  readFix,
  straightLineMeters,
  tentState,
} from '../public/geofix.js'

const position = (lat, lon, accuracy, timestamp = 1_760_000_000_000) => ({
  coords: { latitude: lat, longitude: lon, accuracy },
  timestamp,
})

test('een gps-meting wordt gelezen, onbruikbare metingen niet', () => {
  assert.deepEqual(readFix(position(52.5, 5.3, 18.4)), {
    lat: 52.5,
    lon: 5.3,
    accuracy: 19,
    at: 1_760_000_000_000,
  })
  assert.equal(readFix(null), null)
  assert.equal(readFix({}), null, 'zonder coördinaten geen meting')
  assert.equal(readFix(position(91, 5.3, 10)), null, 'breedtegraad buiten bereik')
  assert.equal(readFix(position(52.5, 181, 10)), null, 'lengtegraad buiten bereik')
  assert.equal(readFix(position(52.5, 5.3, 0)), null, 'nauwkeurigheid 0 is geen meting')
  assert.equal(readFix(position(52.5, 5.3, MAX_FIX_ACCURACY + 1)), null, 'te onnauwkeurig om te bewaren')
  assert.equal(readFix(position(52.5, 5.3, 5000)), null)
  assert.equal(readFix({ coords: { latitude: 52.5, longitude: 5.3, accuracy: 12 } }).at, null, 'zonder tijd geen tijd')
})

test('de nauwkeurigheid wordt in gewone taal samengevat', () => {
  assert.equal(fixQuality(12), 'goed')
  assert.equal(fixQuality(GOOD_ACCURACY), 'goed')
  assert.equal(fixQuality(GOOD_ACCURACY + 1), 'redelijk')
  assert.equal(fixQuality(120), 'zwak')
  assert.equal(fixQuality(null), 'onbekend')
  assert.equal(fixQuality(0), 'onbekend')
  assert.equal(accuracyText(18.4), '± 19 m — goed')
  assert.equal(accuracyText(75), '± 75 m — zwak')
  assert.equal(accuracyText(null), 'onbekende nauwkeurigheid')
})

test('de afstand tussen twee check-ins is hemelsbreed, geen gelopen pad', () => {
  // Een graad breedte is ongeveer 111 km.
  const a = { lat: 52.5, lon: 5.3 }
  const b = { lat: 52.6, lon: 5.3 }
  const meters = straightLineMeters(a, b)
  assert.ok(meters > 11_000 && meters < 11_200, `verwacht ongeveer 11,1 km, kreeg ${meters}`)
  assert.equal(straightLineMeters(a, a), 0)
  assert.equal(straightLineMeters(null, b), null)
  assert.equal(straightLineMeters({ lat: 'x', lon: 5.3 }, b), null)
})

test('de eerste meting maakt het punt, een tweede verfijnt het', () => {
  const first = mergeFix(null, { lat: 52.5, lon: 5.3, accuracy: 20, at: 1000 })
  assert.equal(first.applied, true)
  assert.equal(first.reason, 'eerste')
  assert.deepEqual(first.point, { lat: 52.5, lon: 5.3, accuracy: 20, best: 20, fixes: 1, updatedAt: 1000 })

  // Een nauwkeuriger meting iets verderop trekt het gemiddelde naar zich toe.
  const second = mergeFix(first.point, { lat: 52.5001, lon: 5.3, accuracy: 10, at: 2000 })
  assert.equal(second.applied, true)
  assert.equal(second.reason, 'bijgewerkt')
  assert.equal(second.point.fixes, 2)
  assert.equal(second.point.best, 10)
  assert.equal(second.point.updatedAt, 2000)
  assert.ok(second.point.lat > 52.5 && second.point.lat < 52.5001, 'het gemiddelde ligt tussen de twee metingen')
  assert.ok(
    second.point.lat - 52.5 > 52.5001 - second.point.lat,
    'de nauwkeurigste meting weegt het zwaarst',
  )
  assert.ok(second.point.accuracy < 20, 'het punt wordt nauwkeuriger')
  assert.ok(second.point.accuracy >= 6, 'maar nooit beter dan 60% van de beste losse meting')
})

test('een uitschieter verpest een punt dat al vaker is gemeten niet', () => {
  let point = null
  for (const at of [1000, 2000, 3000]) point = mergeFix(point, { lat: 52.5, lon: 5.3, accuracy: 12, at }).point
  assert.equal(point.fixes, 3)

  // 1,5 km verderop: een slechte fix, geen verhuizing.
  const bad = mergeFix(point, { lat: 52.5135, lon: 5.3, accuracy: 25, at: 4000 })
  assert.equal(bad.applied, false)
  assert.equal(bad.reason, 'te-ver')
  assert.deepEqual(bad.point, point, 'het punt blijft staan')

  // Bij één eerdere meting weten we nog niet beter: dan nemen we hem mee.
  const young = mergeFix({ lat: 52.5, lon: 5.3, accuracy: 12, best: 12, fixes: 1, updatedAt: 1 }, {
    lat: 52.5135,
    lon: 5.3,
    accuracy: 20,
    at: 2,
  })
  assert.equal(young.applied, true)
})

test('een ongeldige meting laat het punt met rust', () => {
  const point = { lat: 52.5, lon: 5.3, accuracy: 20, best: 20, fixes: 2, updatedAt: 1000 }
  const result = mergeFix(point, { lat: 52.5, lon: 5.3, accuracy: 0 })
  assert.equal(result.applied, false)
  assert.equal(result.reason, 'ongeldig')
  assert.equal(result.point, point)
  assert.equal(mergeFix(null, null).point, null)
})

test('punten worden per podium hergebruikt en verfijnd', () => {
  const empty = {}
  const first = mergePointStore(empty, 'alpha', { lat: 52.5, lon: 5.3, accuracy: 30, at: 1 })
  assert.equal(first.applied, true)
  assert.equal(first.store.alpha.fixes, 1)
  assert.equal(empty.alpha, undefined, 'de oude opslag blijft ongewijzigd')

  const second = mergePointStore(first.store, 'alpha', { lat: 52.50005, lon: 5.3, accuracy: 15, at: 2 })
  assert.equal(second.store.alpha.fixes, 2)
  assert.equal(second.store.alpha.best, 15)

  // Een ander podium krijgt zijn eigen punt, en raakt dat van alpha niet aan.
  const other = mergePointStore(second.store, 'bravo', { lat: 52.49, lon: 5.31, accuracy: 40, at: 3 })
  assert.equal(other.store.bravo.fixes, 1)
  assert.deepEqual(other.store.alpha, second.store.alpha)

  // Een derde meting op alpha, zodat een uitschieter herkenbaar is; die schrijft
  // niets en laat de opslag met rust.
  const third = mergePointStore(other.store, 'alpha', { lat: 52.50002, lon: 5.3, accuracy: 20, at: 3.5 })
  assert.equal(third.store.alpha.fixes, 3)
  const rejected = mergePointStore(third.store, 'alpha', { lat: 60, lon: 5.3, accuracy: 40, at: 4 })
  assert.equal(rejected.applied, false)
  assert.equal(rejected.reason, 'te-ver')
  assert.equal(rejected.store, third.store)

  // Zonder plek geen punt.
  const nowhere = mergePointStore(third.store, '', { lat: 52.5, lon: 5.3, accuracy: 20 })
  assert.equal(nowhere.applied, false)
  assert.equal(nowhere.reason, 'geen-plek')
  assert.equal(nowhere.store, third.store)
})

test('een check-in levert nooit een looptijd of wandelafstand op', () => {
  // De module kent alleen plekken en hemelsbrede afstanden; tijd komt van de
  // loopklok. Zo kan een check-in nooit als gelopen pad in het totaal belanden.
  const point = mergeFix(null, { lat: 52.5, lon: 5.3, accuracy: 10, at: 1000 }).point
  assert.deepEqual(Object.keys(point).sort(), ['accuracy', 'best', 'fixes', 'lat', 'lon', 'updatedAt'])
  assert.equal(straightLineMeters(point, point), 0)
})

test('de tent vind je terug binnen vijf meter, en niet harder dan de gps weet', () => {
  const tent = { lat: 52.5, lon: 5.3, accuracy: 8 }
  // Ongeveer 3,3 m verderop: binnen de straal.
  const close = tentState({ tent, fix: { lat: 52.50003, lon: 5.3, accuracy: 6 } })
  assert.equal(close.kind, 'here')
  assert.equal(close.certain, true, 'met een goede meting mag je zeggen dat je er bent')
  assert.ok(close.meters <= 5)

  // Ongeveer 11 m verderop: nog lopen.
  const further = tentState({ tent, fix: { lat: 52.5001, lon: 5.3, accuracy: 6 } })
  assert.equal(further.kind, 'near')
  assert.ok(further.meters > 5 && further.meters < 20)

  // Binnen de straal maar met een slechte meting: wel melden, niet stellig.
  const vague = tentState({ tent, fix: { lat: 52.50003, lon: 5.3, accuracy: 40 } })
  assert.equal(vague.kind, 'here')
  assert.equal(vague.certain, false, 'bij een meting van 40 m weet je niet of je er echt staat')
  assert.equal(vague.accuracy, 40, 'de slechtste van de twee telt')

  // De tent zelf is ook maar zo nauwkeurig als hij is vastgelegd.
  const roughTent = tentState({ tent: { ...tent, accuracy: 30 }, fix: { lat: 52.50003, lon: 5.3, accuracy: 6 } })
  assert.equal(roughTent.certain, false)
  assert.equal(roughTent.accuracy, 30)
})

test('onderweg naar de tent zie je of je dichterbij komt', () => {
  const tent = { lat: 52.5, lon: 5.3, accuracy: 8 }
  const at = (lat, accuracy = 8) => ({ lat, lon: 5.3, accuracy })
  const first = tentState({ tent, fix: at(52.502) })
  const second = tentState({ tent, fix: at(52.5012), previousMeters: first.meters })
  assert.equal(second.trend, 'closer')
  const third = tentState({ tent, fix: at(52.5018), previousMeters: second.meters })
  assert.equal(third.trend, 'farther')
  const still = tentState({ tent, fix: at(52.5012), previousMeters: second.meters })
  assert.equal(still.trend, 'same')

  // Zonder tent of zonder meting geen afstand, en geen verzonnen getal.
  assert.deepEqual(tentState({ tent: null, fix: at(52.5) }), { kind: 'no-tent' })
  assert.deepEqual(tentState({ tent, fix: null }), { kind: 'no-fix' })
})
