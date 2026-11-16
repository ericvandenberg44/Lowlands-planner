import test from 'node:test'
import assert from 'node:assert/strict'
import { dayTimeline, walkDaySummary, walkStep } from '../public/dayplan.js'

const act = (id, start, end, stage) => ({ id, name: id, start_min: start, end_min: end, stage_id: stage, day: 1 })
const routes = [
  { id: 'alpha|bravo', from: 'alpha', to: 'bravo', meters: 300, minutes: 6, source: 'klok' },
  { id: 'bravo|charlie', from: 'bravo', to: 'charlie', meters: 150, minutes: 3, source: 'zelf' },
]

test('de tijdlijn zet de optredens op tijd en de loopstukken ertussen', () => {
  const acts = [act('c', 20 * 60, 21 * 60, 'charlie'), act('a', 18 * 60, 19 * 60, 'alpha'), act('b', 19 * 60 + 30, 20 * 60 - 10, 'bravo')]
  const steps = dayTimeline({ acts, routes })
  assert.deepEqual(
    steps.filter((step) => step.kind === 'act').map((step) => step.act.id),
    ['a', 'b', 'c'],
    'op begintijd, ongeacht de volgorde waarin ze binnenkomen',
  )
  assert.deepEqual(
    steps.map((step) => step.kind),
    ['act', 'ok', 'act', 'ok', 'act'],
    'tussen twee optredens staat precies één loopstuk, met zijn oordeel als soort',
  )
  const first = steps[1]
  assert.equal(first.prev.id, 'a', 'het loopstuk hoort bij het optreden ervoor')
  assert.equal(first.gap, 30, '19:00 → 19:30 is dertig minuten')
  assert.equal(first.travel, 6, '300 meter bij 3 km/u')
  assert.equal(first.slack, 24, 'vierentwintig minuten over')
})

test('krap en te laat worden benoemd, met de getallen erbij', () => {
  const tight = walkStep(act('a', 600, 660, 'alpha'), act('b', 666, 700, 'bravo'), routes)
  assert.equal(tight.kind, 'tight', 'zes minuten overstap voor zes minuten lopen')
  assert.equal(tight.slack, 0)

  // De grens zelf: vijf minuten speling is rustig, vier is krap.
  const comfy = walkStep(act('a', 600, 660, 'bravo'), act('b', 668, 700, 'charlie'), routes)
  assert.equal(comfy.slack, 5)
  assert.equal(comfy.kind, 'ok', 'vijf minuten speling is rustig')
  const onEdge = walkStep(act('a', 600, 660, 'bravo'), act('b', 667, 700, 'charlie'), routes)
  assert.equal(onEdge.slack, 4)
  assert.equal(onEdge.kind, 'tight', 'vier minuten speling is krap')

  const late = walkStep(act('a', 600, 660, 'alpha'), act('b', 661, 700, 'bravo'), routes)
  assert.equal(late.kind, 'late')
  assert.equal(late.slack, -5, 'je komt vijf minuten te laat')

  const overlap = walkStep(act('a', 600, 660, 'alpha'), act('b', 640, 700, 'bravo'), routes)
  assert.equal(overlap.kind, 'overlap', 'eerst overlappen ze, dan pas lopen')
})

test('zonder afstand is er geen tijd: de overstap blijft onbekend', () => {
  const unknown = walkStep(act('a', 600, 660, 'alpha'), act('b', 700, 760, 'echo'), routes)
  assert.equal(unknown.kind, 'unknown')
  assert.equal(unknown.travel, undefined, 'geen verzonnen looptijd')
  assert.equal(unknown.gap, 40, 'de overstap zelf is wel bekend')

  const noEnd = walkStep(act('a', 600, null, 'alpha'), act('b', 700, 760, 'bravo'), routes)
  assert.equal(noEnd.kind, 'unknown-end', 'zonder eindtijd is de overstap niet te berekenen')

  const noStage = walkStep(act('a', 600, 660, null), act('b', 700, 760, 'bravo'), routes)
  assert.equal(noStage.kind, 'unknown-stage')
})

test('een loopstuk via de ingang zegt dat het uit twee metingen bestaat', () => {
  const viaRoutes = [
    { id: 'ingang|tent', from: 'tent', to: 'ingang', meters: 300, source: 'klok' },
    { id: 'alpha|ingang', from: 'ingang', to: 'alpha', meters: 500, source: 'klok' },
  ]
  const step = walkStep(act('a', 600, 660, 'tent'), act('b', 680, 720, 'alpha'), viaRoutes)
  assert.equal(step.kind, 'tight', 'twintig minuten overstap, zestien minuten lopen')
  assert.equal(step.travel, 16)
  assert.equal(step.path.kind, 'via')
  assert.deepEqual(step.path.via, ['ingang'])
  assert.equal(step.path.measures, 2)

  // Zonder de tweede meting is de overstap nog steeds onbekend.
  const half = walkStep(act('a', 600, 660, 'tent'), act('b', 680, 720, 'alpha'), [viaRoutes[0]])
  assert.equal(half.kind, 'unknown')
  assert.equal(half.travel, undefined)
})

test('hetzelfde podium is geen overstap', () => {
  const same = walkStep(act('a', 600, 660, 'alpha'), act('b', 661, 700, 'alpha'), routes)
  assert.equal(same.kind, 'same')
  assert.equal(same.travel, undefined)
})

test('twee optredens op hetzelfde podium die overlappen zijn een overlap, geen leeg loopstuk', () => {
  const clash = walkStep(act('a', 600, 660, 'alpha'), act('b', 640, 700, 'alpha'), routes)
  assert.equal(clash.kind, 'overlap', 'je kunt niet twee dingen tegelijk zien, ook niet op één podium')

  const na = walkStep(act('a', 600, 660, 'alpha'), act('b', 670, 700, 'alpha'), routes)
  assert.equal(na.kind, 'same', 'na elkaar op hetzelfde podium: geen loopstuk')
})

test('de dagen waarop een overstap misgaat staan erbij, niet alleen een getal', () => {
  assert.deepEqual(
    walkDaySummary([{ next: { day: 2 } }, { next: { day: 1 } }, { next: { day: 2 } }, { next: {} }]),
    [
      { day: 1, count: 1 },
      { day: 2, count: 2 },
    ],
  )
  assert.deepEqual(walkDaySummary([]), [])
  assert.deepEqual(walkDaySummary(null), [])
})
