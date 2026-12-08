import test from 'node:test'
import assert from 'node:assert/strict'

import {
  countdownParts,
  countdownText,
  EXPECTED_SALE,
  officialFromState,
  saleDayLabel,
  saleMoment,
  salePattern,
  saleStatus,
  SALE_HISTORY,
} from '../public/tickets.js'

test('de aangekondigde verkoop is zaterdag 12 december 2026 om 10:00', () => {
  assert.equal(EXPECTED_SALE.date, '2026-12-12')
  assert.equal(EXPECTED_SALE.time, '10:00')
  assert.equal(saleDayLabel(EXPECTED_SALE.date), 'zaterdag 12 december 2026')
  assert.equal(saleDayLabel(EXPECTED_SALE.date, 'short'), 'za 12 dec 2026')
  assert.equal(new Date(EXPECTED_SALE.date + 'T12:00:00Z').getUTCDay(), 6, '12 december 2026 is een zaterdag')
  assert.equal(saleMoment(EXPECTED_SALE), Date.parse('2026-12-12T10:00:00'))
  assert.match(EXPECTED_SALE.source.link, /^https:\/\/lowlands\.nl\/updates\//, 'de datum heeft de officiële bron')
})

test('de aftelklok rekent in dagen, uren, minuten en seconden', () => {
  const target = saleMoment(EXPECTED_SALE)
  assert.ok(Number.isFinite(target))

  const parts = countdownParts(target - (86400 + 3661) * 1000, target)
  assert.deepEqual(
    { days: parts.days, hours: parts.hours, minutes: parts.minutes, seconds: parts.seconds },
    { days: 1, hours: 1, minutes: 1, seconds: 1 },
  )
  assert.equal(parts.started, false)

  assert.equal(countdownParts(target - 1000, target).seconds, 1)
  assert.equal(countdownParts(target - 1000, target).started, false)

  const started = countdownParts(target + 1000, target)
  assert.equal(started.started, true)
  assert.equal(started.days, 0)
  assert.equal(started.hours, 0)
  assert.equal(started.minutes, 0)
  assert.equal(started.seconds, 0, 'na de start telt hij niet terug')

  assert.equal(countdownParts(Date.now(), null), null, 'zonder geldige datum geen klok')
})

test('de tekst voor de schermlezer is eerlijk, ook vlak voor en na de start', () => {
  const at = (days, hours = 0) => ({ started: false, days, hours, minutes: 0, seconds: 0 })
  assert.equal(countdownText(at(81)), 'nog 81 dagen')
  assert.equal(countdownText(at(1)), 'nog 1 dag')
  assert.equal(countdownText(at(0, 5)), 'nog 5 uur')
  assert.equal(countdownText(at(0, 0)), 'minder dan een uur')
  assert.equal(countdownText({ ...at(0), started: true }), 'de verkoop is begonnen')
})

test('elk verkoopmoment in de historie heeft een bron', () => {
  assert.equal(SALE_HISTORY.length, 8, '2019 tot en met 2026')
  assert.deepEqual(SALE_HISTORY.map((entry) => entry.year), [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026])
  for (const entry of SALE_HISTORY) {
    assert.match(String(entry.sourceUrl), /^https:\/\//, `${entry.year} heeft een echte bronlink`)
    assert.ok(String(entry.sourceLabel || '').trim().length > 3, `${entry.year} noemt zijn bron`)
  }
})

test('de reguliere verkopen waren op zaterdag in februari om 11:00', () => {
  const regular = SALE_HISTORY.filter((entry) => entry.date)
  assert.equal(regular.length, 7, '2021 had geen reguliere verkoop')
  for (const entry of regular) {
    const day = new Date(entry.date + 'T12:00:00Z')
    assert.equal(day.getUTCDay(), 6, `${entry.year} was een zaterdag`)
    assert.equal(day.getUTCMonth(), 1, `${entry.year} was in februari`)
    assert.equal(entry.time, '11:00', `${entry.year} begon om 11:00`)
  }
  const skipped = SALE_HISTORY.find((entry) => entry.year === 2021)
  assert.equal(skipped.date, null)
  assert.match(skipped.note, /22 april 2021/)
})

test('het patroon komt uit de historie zelf', () => {
  assert.deepEqual(salePattern(), { sales: 7, allSaturdays: true, allEleven: true })
  assert.deepEqual(salePattern([{ date: '2027-02-07', time: '11:00' }]), {
    sales: 1,
    allSaturdays: false,
    allEleven: true,
  })
  assert.deepEqual(salePattern([{ date: '2030-02-09', time: '12:00' }, { date: null, time: null }]), {
    sales: 1,
    allSaturdays: true,
    allEleven: false,
  })
})

test('een onbekende datum levert geen datumlabel of klok op', () => {
  assert.equal(saleDayLabel(''), '')
  assert.equal(saleDayLabel('geen datum'), '')
  assert.equal(saleMoment({ date: '', time: '11:00' }), null)
  assert.equal(saleMoment({ date: '2027-02-06', time: null }), null, 'zonder tijd geen aftelklok')
})

test('de kaart zegt zelf of de datum geschat of bevestigd is', () => {
  const estimate = saleStatus(false)
  assert.equal(estimate.confirmed, false)
  assert.equal(estimate.badge, 'GESCHAT')
  assert.equal(estimate.day, 'geschatte datum')
  assert.match(estimate.countdown, /verwachte verkoop/)
  assert.match(estimate.started, /geschatte verkoopdatum/)

  const confirmed = saleStatus(true)
  assert.equal(confirmed.confirmed, true)
  assert.equal(confirmed.badge, 'BEVESTIGD')
  assert.equal(confirmed.day, 'bevestigde datum')
  assert.equal(confirmed.countdown, 'tot de verkoop')
  assert.equal(confirmed.started, 'De verkoop is begonnen')
})

test('de officiële datum uit het lowlands.nl-bericht vervangt de verwachting', () => {
  const sale = {
    date: '2027-02-13',
    time: '11:00',
    title: 'Ticketverkoop Lowlands 2027',
    link: 'https://lowlands.nl/updates/ticketverkoop-ll27/',
    sourceLabel: 'lowlands.nl, 10 november 2026',
    publishedAt: '2026-11-10',
  }
  const official = officialFromState(sale)
  assert.equal(official.date, '2027-02-13')
  assert.equal(saleMoment(official), Date.parse('2027-02-13T11:00:00'))
  assert.equal(official.source.title, sale.title)
  assert.equal(official.source.link, sale.link)
  assert.equal(official.source.label, sale.sourceLabel)

  const withoutTime = officialFromState({ ...sale, time: '11:00 uur' })
  assert.equal(withoutTime.time, null, 'geen halve tijd')
  assert.equal(saleMoment(withoutTime), null, 'zonder tijd geen aftelklok')
  assert.equal(withoutTime.date, '2027-02-13', 'de datum blijft wel staan')

  assert.equal(officialFromState({ date: null }), null)
  assert.equal(officialFromState({ date: '2027-02-30' }), null, 'een onmogelijke datum telt niet')
  assert.equal(officialFromState(null), null)
})
