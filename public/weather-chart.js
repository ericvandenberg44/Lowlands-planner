// Grafische kant van het weerbericht: een icoon per weerbeeld en een grafiek van
// de temperatuur door de dag, met de neerslagkans als balken eronder. Puur en
// zonder DOM, zodat de kaart hetzelfde tekent in de app en in de preview, en
// zodat de vormgeving los te testen is (test/weather-chart.test.js). Alles komt
// uit de cijfers van de weerdienst; ontbreekt een uur, dan blijft het gat leeg.
const SUN = '#f5c451'
const CLOUD = '#cfd8e3'
const RAIN = '#6aa9ff'
const SNOW = '#e9f0fb'
const LINE = '#f5a94b'
const MUTED = '#8b93a7'

function num(value) {
  return value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value)
}

function rays(cx, cy, inner, outer) {
  const lines = []
  for (let i = 0; i < 8; i += 1) {
    const angle = (Math.PI / 4) * i
    const x1 = cx + Math.cos(angle) * inner
    const y1 = cy + Math.sin(angle) * inner
    const x2 = cx + Math.cos(angle) * outer
    const y2 = cy + Math.sin(angle) * outer
    lines.push(
      `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${SUN}" stroke-width="2.2" stroke-linecap="round"/>`,
    )
  }
  return lines.join('')
}

function sun(cx, cy, r) {
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${SUN}"/>${rays(cx, cy, r + 2.5, r + 6)}`
}

const CLOUD_PATH =
  'M14 30 Q8 30 8 24.5 Q8 19 13.8 18.6 Q15.4 12 22.6 12 Q29.4 12 31.4 18 Q33.6 17 35.6 17 Q42 17 42 24 Q42 30 36 30 Z'

function cloud(offsetX = 0, offsetY = 0, opacity = 1) {
  return `<path d="${CLOUD_PATH}" transform="translate(${offsetX},${offsetY})" fill="${CLOUD}" opacity="${opacity}"/>`
}

function drops(xs, color = RAIN, length = 6) {
  return xs
    .map(
      (x) =>
        `<line x1="${x}" y1="33" x2="${x - 1.5}" y2="${33 + length}" stroke="${color}" stroke-width="2" stroke-linecap="round"/>`,
    )
    .join('')
}

// Eén icoon per WMO-code: zon, zon met wolk, wolk, mist, motregen, regen, sneeuw,
// buien en onweer. Onbekende codes leveren niets op — dan staat er geen icoon.
export function weatherGlyph(code) {
  const value = num(code)
  if (value === null) return ''
  let body = ''
  if (value === 0) body = sun(24, 24, 9)
  else if (value === 1 || value === 2) body = `${sun(18, 17, 7)}${cloud(3, 7)}`
  else if (value === 3) body = cloud()
  else if (value === 45 || value === 48)
    body = `${cloud()}${[16, 24, 32].map((x) => `<line x1="${x}" y1="34" x2="${x + 6}" y2="34" stroke="${CLOUD}" stroke-width="2" stroke-linecap="round" opacity="0.8"/>`).join('')}`
  else if (value >= 51 && value <= 57) body = `${cloud()}${drops([17, 24, 31], RAIN, 4)}`
  else if (value >= 61 && value <= 67) body = `${cloud()}${drops([17, 24, 31], RAIN, 7)}`
  else if (value >= 71 && value <= 77)
    body = `${cloud()}${[17, 24, 31].map((x) => `<text x="${x - 2.5}" y="39" font-size="8" fill="${SNOW}">✳</text>`).join('')}`
  else if (value >= 80 && value <= 82) body = `${sun(15, 15, 6)}${cloud(2, 6)}${drops([20, 27, 34], RAIN, 6)}`
  else if (value >= 95)
    body = `${cloud()}<path d="M24 30 L20 38 L24 38 L21 45 L29 35 L25 35 L28 30 Z" fill="${SUN}"/>`
  else return ''
  return `<svg class="weather-glyph" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">${body}</svg>`
}

function clock(hour) {
  return `${String(hour % 24).padStart(2, '0')}:00`
}

// De grafiek met de legenda eronder. De legenda hoort bij de grafiek, dus staat
// hij hier en niet in de kaart: één plek die weet wat de lijn en de balken zijn.
export function weatherChartHtml(day) {
  const svg = tempChartSvg(day)
  if (!svg) return ''
  return `${svg}<p class="weather-legend">lijn: temperatuur · balken: neerslagkans · <span>de uren van de weerdienst</span></p>`
}

// De temperatuur door de dag als lijn, met de neerslagkans als balken onder de
// nullijn. De punten volgen de uren van de weerdienst; een ontbrekend uur wordt
// overgeslagen in plaats van ingevuld. Zonder twee temperaturen is er geen
// grafiek — dan blijft hij weg.
export function tempChartSvg(day) {
  const hours = Array.isArray(day && day.hours) ? day.hours : []
  const known = hours.filter((hour) => num(hour.temp) !== null)
  if (hours.length < 2 || known.length < 2) return ''

  const width = 320
  const height = 104
  const left = 10
  const right = 10
  const top = 22
  const bottom = 30
  const plot = height - top - bottom
  const values = known.map((hour) => num(hour.temp))
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = Math.max(1, max - min)
  const step = (width - left - right) / (hours.length - 1)
  const xAt = (index) => left + index * step
  const yAt = (temp) => top + ((max - temp) / span) * plot

  const points = hours.map((hour, index) => (num(hour.temp) === null ? null : [xAt(index), yAt(num(hour.temp))]))

  // De lijn en het vlak eronder, per aaneengesloten stuk: een gat blijft een gat.
  const areas = []
  const lines = []
  let run = []
  const flush = () => {
    if (run.length >= 2) {
      const line = run.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
      lines.push(`<polyline points="${line}" fill="none" stroke="${LINE}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`)
      const base = (height - bottom).toFixed(1)
      const area = `M${run[0][0].toFixed(1)},${base} L${line.split(' ').join(' L')} L${run[run.length - 1][0].toFixed(1)},${base} Z`
      areas.push(`<path d="${area}" fill="${LINE}" opacity="0.14"/>`)
    }
    run = []
  }
  points.forEach((point) => {
    if (point) run.push(point)
    else flush()
  })
  flush()

  // Neerslagkans per uur: hoe hoger de balk, hoe groter de kans.
  const barWidth = Math.max(2, Math.min(6, step * 0.62))
  const bars = hours
    .map((hour, index) => {
      // Onder de 10% zijn de balken niet van de nullijn te onderscheiden; die
      // laten we weg in plaats van een stippellijn van ruis te tekenen.
      const rain = num(hour.rain)
      if (rain === null || rain < 10) return ''
      const barHeight = Math.max(2, (rain / 100) * 20)
      const y = height - bottom - barHeight
      return `<rect x="${(xAt(index) - barWidth / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${barWidth.toFixed(1)}" height="${barHeight.toFixed(1)}" rx="1.5" fill="${RAIN}" opacity="0.55"/>`
    })
    .join('')

  // Uurpunten onder de grafiek en de hoogste en laagste temperatuur erbij.
  const labels = [0, 6, 12, 18, 23]
    .filter((hour) => hour < hours.length)
    .map(
      (hour) =>
        `<text x="${xAt(hour).toFixed(1)}" y="${height - 8}" font-size="8.5" fill="${MUTED}" text-anchor="middle">${clock(hour)}</text>`,
    )
    .join('')

  const maxPoint = points[hours.findIndex((hour) => num(hour.temp) === max)] || null
  const minPoint = points[hours.findIndex((hour) => num(hour.temp) === min)] || null
  const marks = [
    maxPoint
      ? `<circle cx="${maxPoint[0].toFixed(1)}" cy="${maxPoint[1].toFixed(1)}" r="2.6" fill="${LINE}"/><text x="${maxPoint[0].toFixed(1)}" y="${(maxPoint[1] - 6).toFixed(1)}" font-size="9" fill="${LINE}" text-anchor="middle" font-weight="700">${Math.round(max)}°</text>`
      : '',
    minPoint
      ? `<circle cx="${minPoint[0].toFixed(1)}" cy="${minPoint[1].toFixed(1)}" r="2.6" fill="${LINE}"/><text x="${minPoint[0].toFixed(1)}" y="${(minPoint[1] + 12).toFixed(1)}" font-size="9" fill="${MUTED}" text-anchor="middle">${Math.round(min)}°</text>`
      : '',
  ].join('')

  const peakRain = hours.reduce((top, hour) => Math.max(top, num(hour.rain) || 0), 0)
  const label = `Temperatuurverloop ${Math.round(min)} tot ${Math.round(max)} graden${
    peakRain > 0 ? `, hoogste neerslagkans ${Math.round(peakRain)}%` : ', droog'
  }`
  const grid = `<line x1="${left}" y1="${(height - bottom).toFixed(1)}" x2="${width - right}" y2="${(height - bottom).toFixed(1)}" stroke="#3a4150" stroke-width="1"/>`

  return `<svg class="weather-chart" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${label}">${grid}${areas.join('')}${bars}${lines.join('')}${marks}${labels}</svg>`
}
