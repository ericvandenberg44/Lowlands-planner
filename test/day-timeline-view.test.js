import test from 'node:test'
import assert from 'node:assert/strict'

import { dayTimelineHtml } from '../public/day-timeline-view.js'

const NAMES = { alpha: 'Alpha', bravo: 'Bravo', echo: 'Echo', india: 'India', ingang: 'de ingang van het terrein' }
const placeName = (id) => NAMES[id] || String(id)
const esc = (value) => String(value == null ? '' : value).replace(/</g, '&lt;')
const rowOf = (act) => `<div class="act">${esc(act.name)}</div>`

const acts = [
  { id: 'a', name: 'Eerste', stage_id: 'tent', start_min: 600, end_min: 660 },
  { id: 'b', name: 'Tweede', stage_id: 'alpha', start_min: 690, end_min: 750 },
]

test('de tijdlijn noemt de tussenplek en het aantal metingen', () => {
  const routes = [
    { id: 'ingang|tent', from_stage: 'tent', to_stage: 'ingang', meters: 300, source: 'klok' },
    { id: 'alpha|ingang', from_stage: 'alpha', to_stage: 'ingang', meters: 500, source: 'klok' },
  ]
  const html = dayTimelineHtml({ acts, routes, rowOf, placeName })
  assert.match(html, /<div class="timeline">/)
  assert.match(html, /<div class="act">Eerste<\/div>/, 'de rij van het optreden komt van de app')
  assert.match(html, /class="plan-leg ok"/)
  assert.match(html, /via de ingang · 2 metingen/)
  assert.match(html, /class="tag plan-tag via">via</)
  assert.match(html, /16 min lopen/, '800 meter bij 3 km/u')
})

test('zonder gemeten afstand staat de ontbrekende afstand erin in plaats van een tijd', () => {
  const html = dayTimelineHtml({
    acts,
    routes: [],
    rowOf,
    placeName,
    metenButton: '<a class="meet" href="#">meten</a>',
  })
  assert.match(html, /class="plan-leg unknown"/)
  assert.match(html, /afstand onbekend — <a class="meet" href="#">meten<\/a>/)
  assert.doesNotMatch(html, /min lopen/, 'geen geschatte tijd')
})

test('een keuze zonder tijd staat onder de tijdlijn, niet erin', () => {
  const html = dayTimelineHtml({
    acts: [{ id: 'c', name: 'Nog geen tijd', stage_id: 'alpha', start_min: null }],
    routes: [],
    rowOf,
    placeName,
  })
  assert.doesNotMatch(html, /<div class="act">/)
  assert.match(html, /1 keuze heeft nog geen tijd/)
  assert.match(html, /Nog geen tijd/)
})

test('het etiket en de herkomst staan in het loopstuk', () => {
  const pair = [
    { id: 'a', name: 'Eerste', stage_id: 'alpha', start_min: 600, end_min: 660 },
    { id: 'b', name: 'Tweede', stage_id: 'bravo', start_min: 700, end_min: 760 },
  ]
  const leg = (route) =>
    dayTimelineHtml({ acts: pair, routes: [route], rowOf, placeName })

  const kaart = leg({ id: 'alpha|bravo', meters: 300, source: 'kaart' })
  assert.match(kaart, /class="tag plan-tag kaart">kaart</, 'alleen de kaart is geen meting')
  assert.match(kaart, /van de kaart/)

  const mediaan = leg({ id: 'alpha|bravo', meters: 300, source: 'mediaan', measures: 3 })
  assert.match(mediaan, /mediaan van 3 metingen/, 'hoeveel metingen erachter zitten')
  assert.match(mediaan, /class="tag plan-tag gemeten">gemeten</, 'een mediaan van eigen metingen is gemeten')

  const klok = leg({ id: 'alpha|bravo', meters: 300, source: 'klok' })
  assert.match(klok, /met de klok/)
  assert.doesNotMatch(klok, /van de kaart/)
})

test('zonder podium staat er geen pijl naar een lege plek', () => {
  const html = dayTimelineHtml({
    acts: [
      { id: 'a', name: 'Eerste', stage_id: null, start_min: 600, end_min: 660 },
      { id: 'b', name: 'Tweede', stage_id: 'alpha', start_min: 700, end_min: 760 },
    ],
    routes: [],
    rowOf,
    placeName,
  })
  assert.match(html, /podium onbekend \(Alpha\) · dus geen looptijd/)
  assert.doesNotMatch(html, /→ Alpha/, 'geen pijl zonder linkerkant')
})
