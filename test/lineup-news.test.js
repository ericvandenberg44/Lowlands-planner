import test from 'node:test'
import assert from 'node:assert/strict'

import { confirmedNamesFromNews } from '../src/lineup-news.js'

const announcement = (overrides = {}) => ({
  title: 'Eerste namen en start kaarverkoop',
  summary:
    'Sam Fender, BICEP en De Jeugd van Tegenwoordig zijn de eerste drie bevestigingen voor LL27! En er komt meer: tot en met vrijdag kondigen we elke dag nieuwe namen aan. Eyes peeled! De kaartverkoop start zaterdag 12 december om 10.00 uur via Ticketmaster.',
  published_at: '2026-12-07',
  source_url: 'https://lowlands.nl/updates/eerste-namen-en-start-kaarverkoop/',
  source_label: 'lowlands.nl, 7 december 2026',
  ...overrides,
})

test('de drie namen uit de officiële aankondiging', () => {
  const names = confirmedNamesFromNews([announcement()])
  assert.deepEqual(
    names.map((entry) => entry.name),
    ['Sam Fender', 'BICEP', 'De Jeugd van Tegenwoordig'],
  )
  assert.match(names[0].quote, /bevestigingen voor LL27/)
  assert.equal(names[0].link, 'https://lowlands.nl/updates/eerste-namen-en-start-kaarverkoop/')
  assert.equal(names[0].publishedAt, '2026-12-07')
})

test('alleen de organisatie zelf bevestigt namen', () => {
  const other = announcement({
    source_url: 'https://festileaks.com/2026/12/lowlands-2027-namen/',
    source_label: 'Festileaks, 7 december 2026',
  })
  assert.deepEqual(confirmedNamesFromNews([other]), [])
})

test('zonder verwijzing naar de komende editie geen namen', () => {
  const noEdition = announcement({ summary: 'Sam Fender, BICEP en De Jeugd van Tegenwoordig zijn bevestigd.' })
  assert.deepEqual(confirmedNamesFromNews([noEdition]), [])
})

test('een bericht over de vorige editie levert geen namen op', () => {
  const old = announcement({
    summary: 'Sam Fender, BICEP en De Jeugd van Tegenwoordig waren bevestigd voor Lowlands 2026.',
  })
  assert.deepEqual(confirmedNamesFromNews([old]), [])
})

test('een aankondiging zonder namen of met losse woorden levert niets op', () => {
  const noNames = announcement({
    summary: 'Er komen deze week elke dag nieuwe namen voor LL27. De kaartverkoop is bevestigd.',
  })
  assert.deepEqual(confirmedNamesFromNews([noNames]), [])

  const generic = announcement({
    summary: 'Het is bevestigd dat Lowlands 2027 doorgaat. De kaartverkoop start in december.',
  })
  assert.deepEqual(confirmedNamesFromNews([generic]), [])
})

test('een bevestiging zonder opsomming en een dubbele-puntenlijst werken ook', () => {
  const single = confirmedNamesFromNews([
    announcement({
      title: 'Nieuwe naam voor LL27',
      summary: 'Sam Fender is bevestigd voor Lowlands 2027.',
    }),
  ])
  assert.deepEqual(single.map((entry) => entry.name), ['Sam Fender'])

  const list = confirmedNamesFromNews([
    announcement({
      title: 'De eerste namen voor LL27',
      summary: 'De eerste namen voor LL27: Sam Fender, BICEP en De Jeugd van Tegenwoordig.',
    }),
  ])
  assert.deepEqual(
    list.map((entry) => entry.name),
    ['Sam Fender', 'BICEP', 'De Jeugd van Tegenwoordig'],
  )
})

test('dezelfde naam twee keer of met andere hoofdletters is één artiest', () => {
  const names = confirmedNamesFromNews([
    announcement(),
    announcement({
      published_at: '2026-12-08',
      title: 'BICEP nog eens bevestigd',
      summary: 'BICEP is bevestigd voor LL27.',
    }),
  ])
  assert.equal(names.filter((entry) => entry.name === 'BICEP').length, 1)
})
