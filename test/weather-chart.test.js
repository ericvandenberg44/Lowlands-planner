import test from 'node:test'
import assert from 'node:assert/strict'
import { tempChartSvg, weatherGlyph } from '../public/weather-chart.js'
import { LOWLANDS_DAYS, weatherDays } from '../public/weather.js'

// Twee droge dagen en één natte: overdag 16 naar 23 graden, met regen om 14, 15
// en 16 uur. Genoeg om de lijn, de balken en de labels te controleren.
function payload() {
  const hourly = { time: [], temperature_2m: [], precipitation_probability: [], cloud_cover: [], wind_speed_10m: [], uv_index: [] }
  const daily = {
    time: LOWLANDS_DAYS,
    weather_code: [0, 61, 3],
    temperature_2m_max: [23, 23, 23],
    temperature_2m_min: [16, 16, 16],
    precipitation_probability_max: [0, 72, 0],
    precipitation_sum: [0, 4, 0],
    cloud_cover_mean: [10, 80, 60],
    wind_speed_10m_max: [10, 18, 14],
    wind_gusts_10m_max: [18, 30, 24],
    uv_index_max: [6, 2, 3],
    sunshine_duration: [40000, 12000, 24000],
  }
  LOWLANDS_DAYS.forEach((date, day) => {
    for (let hour = 0; hour < 24; hour += 1) {
      hourly.time.push(`${date}T${String(hour).padStart(2, '0')}:00`)
      hourly.temperature_2m.push(hour < 6 ? 16 : Math.min(23, 16 + (hour - 6)))
      hourly.precipitation_probability.push(day === 1 && hour >= 14 && hour <= 16 ? 72 : 0)
      hourly.cloud_cover.push(day === 1 ? 80 : 10)
      hourly.wind_speed_10m.push(12)
      hourly.uv_index.push(2)
    }
  })
  return { daily, hourly }
}

test('elk weerbeeld krijgt een eigen icoon', () => {
  assert.match(weatherGlyph(0), /weather-glyph/)
  assert.match(weatherGlyph(0), /<circle/, 'de zon is een cirkel met stralen')
  assert.match(weatherGlyph(3), /<path/, 'een wolk')
  assert.notEqual(weatherGlyph(0), weatherGlyph(3), 'zon en wolk zijn niet hetzelfde icoon')
  assert.notEqual(weatherGlyph(61), weatherGlyph(80), 'regen en buien verschillen')
  assert.match(weatherGlyph(95), /Z"/, 'onweer heeft een bliksem')
  assert.equal(weatherGlyph(null), '', 'zonder code geen icoon')
  assert.equal(weatherGlyph(42), '', 'een onbekende code levert niets op, geen verzonnen beeld')
})

test('de grafiek toont het temperatuurverloop met de neerslagkans eronder', () => {
  const days = weatherDays(payload(), LOWLANDS_DAYS)
  const svg = tempChartSvg(days[1])

  assert.match(svg, /class="weather-chart"/)
  assert.match(svg, /<polyline/, 'de temperatuurlijn')
  assert.match(svg, /role="img"/)
  assert.match(svg, /aria-label="Temperatuurverloop 16 tot 23 graden, hoogste neerslagkans 72%"/)
  assert.match(svg, />23°</, 'het maximum staat erbij')
  assert.match(svg, />16°</, 'het minimum staat erbij')
  assert.equal((svg.match(/<rect /g) || []).length, 3, 'de drie natte uren als balken')
  assert.match(svg, />00:00</)
  assert.match(svg, />23:00</, 'de uren onder de grafiek')
})

test('zonder uren geen grafiek, en een droge dag zonder balken', () => {
  assert.equal(tempChartSvg({}), '')
  assert.equal(tempChartSvg({ hours: [] }), '')
  assert.equal(tempChartSvg({ hours: [{ hour: 0, temp: 12 }] }), '', 'één punt is geen verloop')
  const days = weatherDays(payload(), LOWLANDS_DAYS)
  assert.doesNotMatch(tempChartSvg(days[0]), /<rect /, 'droog: geen neerslagbalken')
  assert.match(tempChartSvg(days[0]), /, droog"/, 'en dat zegt de beschrijving ook')
})
