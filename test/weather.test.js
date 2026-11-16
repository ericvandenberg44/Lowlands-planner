import test from 'node:test'
import assert from 'node:assert/strict'

import {
  FORECAST_HORIZON_DAYS,
  LOWLANDS_DAYS,
  SHOWER_CHANCE,
  WEATHER_PLACE,
  beaufort,
  daysBetween,
  forecastOpensOn,
  forecastStatus,
  rainWindows,
  weatherAdvice,
  weatherCodeText,
  weatherDays,
  weatherUrl,
} from '../public/weather.js'

// Een klein Open-Meteo-antwoord met de velden die de app echt opvraagt.
function payloadFor(dates) {
  const daily = {
    time: dates,
    weather_code: dates.map(() => 61),
    temperature_2m_max: dates.map(() => 23.4),
    temperature_2m_min: dates.map(() => 13.6),
    precipitation_probability_max: dates.map(() => 55),
    precipitation_sum: dates.map(() => 1.25),
    cloud_cover_mean: dates.map(() => 68),
    wind_speed_10m_max: dates.map(() => 22.2),
    wind_gusts_10m_max: dates.map(() => 41.8),
    uv_index_max: dates.map(() => 6.2),
  }
  const hourly = {
    time: [],
    temperature_2m: [],
    precipitation_probability: [],
    cloud_cover: [],
    wind_speed_10m: [],
    uv_index: [],
  }
  for (const date of dates) {
    for (const [hour, temp] of [
      ['09', 17.2],
      ['15', 23.4],
      ['19', 19.1],
      ['23', 14.4],
    ]) {
      hourly.time.push(`${date}T${hour}:00`)
      hourly.temperature_2m.push(temp)
      hourly.precipitation_probability.push(40)
      hourly.cloud_cover.push(70)
      hourly.wind_speed_10m.push(18)
      hourly.uv_index.push(5)
    }
  }
  return { daily, hourly }
}

test('de weervraag gaat over het festivalterrein in Biddinghuizen en de drie dagen', () => {
  assert.deepEqual(LOWLANDS_DAYS, ['2027-08-20', '2027-08-21', '2027-08-22'])
  assert.equal(WEATHER_PLACE.lat, 52.44)
  assert.equal(WEATHER_PLACE.lon, 5.77)
  const url = weatherUrl()
  assert.match(url, /^https:\/\/api\.open-meteo\.com\/v1\/forecast\?/)
  assert.match(url, /latitude=52\.44/)
  assert.match(url, /longitude=5\.77/)
  assert.match(url, /timezone=Europe%2FAmsterdam/)
  assert.match(url, /start_date=2027-08-20/)
  assert.match(url, /end_date=2027-08-22/)
  for (const field of ['temperature_2m_max', 'precipitation_probability_max', 'cloud_cover_mean', 'wind_speed_10m_max', 'uv_index_max']) {
    assert.ok(url.includes(field), `de vraag bevat ${field}`)
  }
  assert.ok(url.includes('temperature_2m'), 'uurlijkse temperatuur voor het verloop van de dag')
  assert.equal(weatherUrl([]), '', 'zonder dagen geen vraag')
})

test('de verwachting kan pas vanaf zestien dagen voor de eerste festivaldag', () => {
  assert.equal(FORECAST_HORIZON_DAYS, 16)
  assert.equal(forecastOpensOn(), '2027-08-04')
  assert.equal(daysBetween('2026-11-16', '2027-08-20'), 277)

  const early = forecastStatus(LOWLANDS_DAYS, '2026-11-16')
  assert.equal(early.state, 'too-early')
  assert.equal(early.opensOn, '2027-08-04')
  assert.ok(early.daysUntil > 200)

  assert.equal(forecastStatus(LOWLANDS_DAYS, '2027-08-03').state, 'too-early')
  assert.equal(forecastStatus(LOWLANDS_DAYS, '2027-08-04').state, 'forecast', 'precies op de grens mag het')
  assert.equal(forecastStatus(LOWLANDS_DAYS, '2027-08-20').state, 'forecast')
  assert.equal(forecastStatus(LOWLANDS_DAYS, '2027-08-21').state, 'forecast')
  assert.equal(forecastStatus(LOWLANDS_DAYS, '2027-08-23').state, 'past')
  assert.equal(forecastStatus(LOWLANDS_DAYS, '').state, 'unknown')
  assert.equal(forecastStatus([], '2027-08-01').state, 'unknown')
})

test('de dag van de verwachting heeft temperatuur door de dag, neerslag, wolken, wind en UV', () => {
  const dates = ['2027-08-20', '2027-08-21', '2027-08-22']
  const days = weatherDays(payloadFor(dates), [...dates, '2027-08-23'])
  assert.equal(days.length, 3, 'een dag die de bron niet geeft komt er niet bij')
  const first = days[0]
  assert.equal(first.date, '2027-08-20')
  assert.equal(first.max, 23.4)
  assert.equal(first.min, 13.6)
  assert.equal(first.rainChance, 55)
  assert.equal(first.rainMm, 1.25)
  assert.equal(first.cloud, 68)
  assert.equal(first.wind, 22.2)
  assert.equal(first.gusts, 41.8)
  assert.equal(first.uv, 6.2)
  assert.equal('sunshineHours' in first, false, 'zonuren worden niet berekend als niets ze toont')
  assert.deepEqual(
    first.slots.map((slot) => [slot.key, slot.temp]),
    [
      ['ochtend', 17.2],
      ['middag', 23.4],
      ['avond', 19.1],
      ['nacht', 14.4],
    ],
  )
  assert.deepEqual(Object.keys(first.slots[0]), ['key', 'temp'], 'de momenten tonen alleen de temperatuur')
  assert.deepEqual(
    first.rainWindows.map((window) => [window.from, window.to, window.peak]),
    [
      ['09:00', '10:00', 40],
      ['15:00', '16:00', 40],
      ['19:00', '20:00', 40],
      ['23:00', '00:00', 40],
    ],
    'elk nat uur is een tijdvak als de uren ertussen droog zijn',
  )
  assert.equal(weatherDays({}, dates).length, 0, 'zonder gegevens geen dagen')
  assert.equal(weatherDays(payloadFor(dates), ['2027-08-20']).length, 1)
})

test('regenuren worden tijdvakken, met de hoogste kans erbij', () => {
  const hourly = {
    time: Array.from({ length: 10 }, (_, index) => `2027-08-21T${String(12 + index).padStart(2, '0')}:00`),
    precipitation_probability: [10, 45, 60, 65, 30, 55, 50, 20, 80, 0],
  }
  // De 30% om 16:00 telt mee (zie de grens hieronder), de 20% om 19:00 niet:
  // daar ligt de splitsing.
  assert.deepEqual(rainWindows(hourly, '2027-08-21'), [
    { from: '13:00', to: '19:00', peak: 65 },
    { from: '20:00', to: '21:00', peak: 80 },
  ])
  assert.deepEqual(
    rainWindows(hourly, '2027-08-21', 60),
    [
      { from: '14:00', to: '16:00', peak: 65 },
      { from: '20:00', to: '21:00', peak: 80 },
    ],
    'een hogere grens laat de lichte buien vallen',
  )
  assert.deepEqual(rainWindows(hourly, '2027-08-22'), [], 'een dag zonder uren heeft geen tijdvakken')
  assert.deepEqual(rainWindows(null, '2027-08-21'), [])
  assert.deepEqual(
    rainWindows({ time: ['2027-08-21T23:00'], precipitation_probability: [70] }, '2027-08-21'),
    [{ from: '23:00', to: '00:00', peak: 70 }],
    'het laatste uur loopt tot middernacht',
  )
})

test('regenuren en het regenadvies spreken vanaf dezelfde grens', () => {
  assert.equal(SHOWER_CHANCE, 30)
  const at = (chance) => ({ time: ['2027-08-21T14:00'], precipitation_probability: [chance] })
  assert.deepEqual(rainWindows(at(29), '2027-08-21'), [], 'onder de grens geen tijdvak')
  assert.deepEqual(rainWindows(at(30), '2027-08-21'), [{ from: '14:00', to: '15:00', peak: 30 }])
  assert.match(weatherAdvice({ rainChance: 29 }).rain, /Waarschijnlijk droog/)
  assert.match(weatherAdvice({ rainChance: 30 }).rain, /Kans op buien/, 'precies op de grens zegt het advies hetzelfde')
})

test('het advies volgt vaste regels: zonnebrand, kleding, regen en wind', () => {
  const warm = weatherAdvice({ max: 27, min: 16, uv: 7.2, rainChance: 10, wind: 10 })
  assert.equal(warm.sun.level, 'alert')
  assert.match(warm.sun.text, /Zonnebrandalarm: UV 7,2/, 'dezelfde afronding als de cijfers')
  assert.match(warm.clothing, /^Kort en luchtig/)
  assert.match(warm.rain, /Waarschijnlijk droog \(10%/)
  assert.match(warm.wind, /Weinig wind \(2 Bft\)/)

  const nat = weatherAdvice({ max: 16, min: 9, uv: 2, rainChance: 70, wind: 40 })
  assert.equal(nat.sun.level, 'laag')
  assert.match(nat.rain, /Regen waarschijnlijk \(70%\)/)
  assert.match(nat.rain, /poncho/)
  assert.match(nat.clothing, /T-shirt met vest of hoodie/)
  assert.match(nat.clothing, /warme slaapzak/, 'koude nacht staat erbij')
  assert.match(nat.clothing, /Waterdichte schoenen/)
  assert.match(nat.wind, /Stevige wind \(6 Bft\)/)
  assert.match(nat.wind, /scheerlijnen/)

  const mild = weatherAdvice({ max: 21, min: 14, uv: 4, rainChance: 35, wind: 12 })
  assert.equal(mild.sun.level, 'let-op')
  assert.match(mild.sun.text, /Zonnebrand mee: UV 4/)
  assert.match(mild.rain, /Kans op buien \(35%\)/)
  assert.match(mild.clothing, /Regenjas mee voor de buien/, 'de tekening en het advies zeggen hetzelfde')

  const unknown = weatherAdvice({ max: 20 })
  assert.equal(unknown.sun, null, 'zonder UV geen zonnebrandadvies')
  assert.equal(unknown.rain, null, 'zonder neerslagkans geen regenadvies')
  assert.equal(unknown.wind, null)
  assert.match(unknown.clothing, /T-shirt en korte broek/)
  assert.equal(weatherAdvice(null), null)
})

test('wind wordt in Beaufort gegeven, en het weerbeeld uit de WMO-code', () => {
  assert.equal(beaufort(0), 0)
  assert.equal(beaufort(5), 1)
  assert.equal(beaufort(38), 5)
  assert.equal(beaufort(39), 6)
  assert.equal(beaufort(62), 8)
  assert.equal(beaufort(null), null)
  assert.equal(beaufort(-3), null)

  assert.deepEqual(weatherCodeText(0), { text: 'helder', icon: '☀️' })
  assert.equal(weatherCodeText(3).text, 'bewolkt')
  assert.equal(weatherCodeText(61).text, 'regen')
  assert.equal(weatherCodeText(95).text, 'onweer')
  assert.equal(weatherCodeText(42), null, 'een onbekende code levert geen weerbeeld')
  assert.equal(weatherCodeText(null), null)
})
