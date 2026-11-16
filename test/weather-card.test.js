import test from 'node:test'
import assert from 'node:assert/strict'
import { weatherCardHtml } from '../public/weather-card.js'
import { LOWLANDS_DAYS, weatherDays } from '../public/weather.js'

// Eén warme dag en één natte dag, net genoeg om de kaart te vullen.
function payload() {
  const hourly = { time: [], temperature_2m: [], precipitation_probability: [], cloud_cover: [], wind_speed_10m: [], uv_index: [] }
  const daily = {
    time: LOWLANDS_DAYS,
    weather_code: [1, 80, 3],
    temperature_2m_max: [27, 23, 21],
    temperature_2m_min: [15, 16, 14],
    precipitation_probability_max: [10, 78, 35],
    precipitation_sum: [0, 6.4, 0.8],
    cloud_cover_mean: [22, 78, 64],
    wind_speed_10m_max: [14, 22, 26],
    wind_gusts_10m_max: [26, 41, 48],
    uv_index_max: [6.4, 3.1, 2.4],
    sunshine_duration: [40320, 14400, 21600],
  }
  LOWLANDS_DAYS.forEach((date, day) => {
    for (let hour = 0; hour < 24; hour += 1) {
      hourly.time.push(`${date}T${String(hour).padStart(2, '0')}:00`)
      const rain = day === 1 && hour >= 14 && hour <= 16 ? 72 : day === 2 ? 35 : 5
      hourly.temperature_2m.push(day === 0 ? 20 : 18)
      hourly.precipitation_probability.push(rain)
      hourly.cloud_cover.push(day === 0 ? 20 : 70)
      hourly.wind_speed_10m.push(day === 0 ? 12 : 24)
      hourly.uv_index.push(day === 0 ? 6.4 : 2.4)
    }
  })
  return { daily, hourly }
}

test('de weerkaart zet de cijfers, de regenuren en het advies in de kaart', () => {
  const days = weatherDays(payload(), LOWLANDS_DAYS)
  const html = weatherCardHtml({ status: { state: 'forecast', daysUntil: 277, opensOn: '' }, days, at: 0 })

  assert.match(html, /Weer op Lowlands 2027/)
  assert.match(html, /verwachting/, 'met dagen heet de kaart een verwachting')
  assert.match(html, /Zonnebrandalarm: UV 6,4/, 'UV boven 6 geeft het zonnebrandalarm')
  assert.match(html, /ZONNEBRAND/)
  assert.match(html, /Regen waarschijnlijk \(78%\)/)
  assert.match(html, /Regenuren: 14:00–17:00 \(hoogste kans 72%\)/, 'de regenuren komen uit de uurlijkse reeks')
  assert.match(html, /wind 4 Bft \(22 km\/u\), vlagen 41/)
  assert.equal((html.match(/class="weather-day"/g) || []).length, 3, 'één blok per festivaldag')
})

test('zonder verwachting zegt de kaart waarom, en niets anders', () => {
  const early = weatherCardHtml({ status: { state: 'too-early', daysUntil: 277, opensOn: '2027-08-04' }, days: [] })
  assert.match(early, /nog te vroeg/)
  assert.match(early, /Nog geen verwachting/)
  assert.match(early, /— nog 277 dagen/)
  assert.doesNotMatch(early, /weather-day/, 'geen verzonnen dagblokken')

  const past = weatherCardHtml({ status: { state: 'past', daysUntil: -2, opensOn: '2027-08-04' }, days: [] })
  assert.match(past, /Deze festivaldagen zijn geweest/)

  const failed = weatherCardHtml({ status: { state: 'forecast', daysUntil: 3, opensOn: '' }, days: [], error: '<geen netwerk>' })
  assert.match(failed, /Het weer kon niet opgehaald worden/)
  assert.match(failed, /&lt;geen netwerk&gt;/, 'de foutmelding wordt geëscaped')
})
