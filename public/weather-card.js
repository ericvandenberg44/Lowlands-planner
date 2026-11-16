// De weerkaart van het dashboard als losse HTML-bouwer. Puur: geen DOM en geen
// app-state, alleen de status en de dagen die je meegeeft. Daardoor kan
// weather-preview.html met verzonnen cijfers precies dezelfde kaart tonen als de
// app zelf — een voorbeeld dat er anders uitziet dan het echte werk heeft geen
// zin.
import { LOWLANDS_DAYS, WEATHER_PLACE, WEATHER_SOURCE, beaufort, weatherAdvice, weatherCodeText } from './weather.js'
import { saleDayLabel } from './tickets.js'
import { weatherOutfitHtml } from './weather-outfit.js'
import { tempChartSvg, weatherGlyph } from './weather-chart.js'

function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function weatherTemp(value) {
  return value == null ? '–' : `${Math.round(value)}°`
}

function weatherDecimal(value) {
  return String(Math.round(value * 10) / 10).replace('.', ',')
}

export function weatherDayHtml(day) {
  const advice = weatherAdvice(day)
  const code = weatherCodeText(day.code)
  const facts = []
  if (day.rainChance != null) {
    facts.push(`neerslag ${Math.round(day.rainChance)}%${day.rainMm == null ? '' : ` (${weatherDecimal(day.rainMm)} mm)`}`)
  }
  if (day.cloud != null) facts.push(`bewolking ${Math.round(day.cloud)}%`)
  if (day.wind != null) {
    facts.push(
      `wind ${beaufort(day.wind)} Bft (${Math.round(day.wind)} km/u)${day.gusts == null ? '' : `, vlagen ${Math.round(day.gusts)}`}`,
    )
  }
  if (day.uv != null) facts.push(`UV ${weatherDecimal(day.uv)}`)
  const glyph = weatherGlyph(day.code)
  const chart = tempChartSvg(day)
  const slots = (day.slots || [])
    .map((slot) => `<span class="weather-slot"><b>${weatherTemp(slot.temp)}</b>${esc(slot.key)}</span>`)
    .join('')
  const lines = []
  if (advice && advice.sun) {
    const alert = advice.sun.level === 'alert' ? ' <span class="tag important">ZONNEBRAND</span>' : ''
    lines.push(`☀️ ${esc(advice.sun.text)}${alert}`)
  }
  // De uren waarop het nat wordt staan in dezelfde regel als het regenadvies,
  // zodat er niet twee regenregels boven elkaar staan.
  const windows = day.rainWindows || []
  const peak = windows.reduce((top, window) => Math.max(top, window.peak), 0)
  const when = windows.length
    ? ` Regenuren: ${windows.map((window) => `${window.from}–${window.to}`).join(' · ')} (hoogste kans ${peak}%).`
    : ''
  if (advice && advice.rain) lines.push(`🌧️ ${esc(advice.rain + when)}`)
  if (advice && advice.clothing) lines.push(`🧥 ${esc(advice.clothing)}`)
  if (advice && advice.wind) lines.push(`💨 ${esc(advice.wind)}`)
  const weatherText = code ? esc(code.text) : ''
  const tempText = `${day.max == null ? '' : `max ${weatherTemp(day.max)}`}${
    day.min == null ? '' : `${day.max == null ? '' : ' · '}min ${weatherTemp(day.min)}`
  }`
  return `<div class="weather-day">
    <div class="weather-head">
      <span class="weather-head-date">${glyph}<b>${esc(saleDayLabel(day.date, 'short'))}</b></span>
      <span class="hint">${[weatherText, tempText].filter(Boolean).join(' · ')}</span>
    </div>
    ${
      chart
        ? `${chart}<p class="weather-legend">lijn: temperatuur · balken: neerslagkans · <span>de uren van de weerdienst</span></p>`
        : ''
    }
    <div class="weather-slots">${slots}</div>
    ${facts.length ? `<p class="weather-facts">${esc(facts.join(' · '))}</p>` : ''}
    ${lines.map((line) => `<p class="weather-line">${line}</p>`).join('')}
    ${weatherOutfitHtml(day)}
  </div>`
}

// `status` komt uit forecastStatus(): nog te vroeg, geweest of een verwachting.
// Zonder dagen zegt de kaart eerlijk waarom er niets te zien is.
export function weatherCardHtml({ status, days = [], at = 0, error = null }) {
  const label = days.length ? 'verwachting' : status.state === 'past' ? 'geweest' : 'nog te vroeg'
  let body = ''
  if (status.state === 'past') {
    body = '<p class="hint" style="margin:8px 0 0">Deze festivaldagen zijn geweest; er is geen voorspelling meer om te tonen.</p>'
  } else if (status.state !== 'forecast') {
    const opens = status.opensOn ? `vanaf ${saleDayLabel(status.opensOn, 'short')}` : 'ongeveer twee weken voor de eerste dag'
    body = `<p class="hint" style="margin:8px 0 0">Nog geen verwachting: een bruikbaar weerbericht gaat ongeveer twee weken vooruit. ${esc(
      opens.charAt(0).toUpperCase() + opens.slice(1),
    )} komt hier het weer voor de drie dagen${status.daysUntil == null ? '' : ` — nog ${status.daysUntil} dagen`}.</p>`
  } else if (!days.length) {
    body = error
      ? `<p class="hint" style="margin:8px 0 0">Het weer kon niet opgehaald worden (${esc(error)}).${
          at ? ` De laatste versie is van ${esc(new Date(at).toLocaleString('nl-NL'))}.` : ''
        }</p>`
      : '<p class="hint" style="margin:8px 0 0">Weer ophalen…</p>'
  } else {
    const fetched = at ? new Date(at).toLocaleString('nl-NL') : ''
    body = `${days.map(weatherDayHtml).join('')}
      <p class="hint" style="margin:10px 0 0">Verwachting, geen garantie · opgehaald ${esc(fetched)}${
        error ? ' · verversen mislukte, dit is de laatste versie' : ''
      } · <a href="${WEATHER_SOURCE}" target="_blank" rel="noopener noreferrer">Open-Meteo</a> · <button class="btn ghost" data-act="weather-refresh">Opnieuw</button></p>`
  }
  return `<div class="card weather-card" style="margin-top:12px">
    <div class="ticket-top">
      <span class="label" style="margin-top:0">Weer op Lowlands 2027</span>
      <span class="ticket-badge">${esc(label)}</span>
    </div>
    <p class="hint" style="margin:2px 0 0">${esc(WEATHER_PLACE.detail)}, ${esc(WEATHER_PLACE.name)} · ${esc(
      saleDayLabel(LOWLANDS_DAYS[0], 'short'),
    )} t/m ${esc(saleDayLabel(LOWLANDS_DAYS[2], 'short'))}</p>
    ${body}
  </div>`
}
