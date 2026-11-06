#!/usr/bin/env node
// Berekent de loopafstanden tussen alle podia uit hun posities op de officiële
// plattegrond van Lowlands 2026. De kaart is op schaal, dus één echte afstand is
// genoeg om pixels naar meters om te rekenen; meer metingen geven een gemiddelde.
//
//   node scripts/walk-distances.mjs --calibration=heineken-alpha:602
//   node scripts/walk-distances.mjs --calibration=heineken-alpha:602,bravo-alpha:470
//   node scripts/walk-distances.mjs --calibration=... --json
//
// Zonder ijkpunt weigert het script: het verzint geen afstanden.

const WALK_KMH = 3
const METERS_PER_MINUTE = (WALK_KMH * 1000) / 60

// Middelpunten van de podiumlabels op de plattegrond van 2026 (2560 × 2560 px).
// Adonis staat niet op deze kaart; die moet je zelf meten.
const STAGE_PX = {
  alpha: { name: 'Alpha', x: 2068, y: 1122 },
  bravo: { name: 'Bravo', x: 1218, y: 1882 },
  heineken: { name: 'Heineken', x: 734, y: 580 },
  lima: { name: 'Lima', x: 1332, y: 433 },
  india: { name: 'India', x: 1414, y: 1559 },
  xray: { name: 'X-Ray', x: 1376, y: 1228 },
  echo: { name: 'Echo', x: 1357, y: 770 },
  juliet: { name: 'Juliet', x: 1563, y: 861 },
  armadillow: { name: 'ArmadiLLow', x: 1189, y: 1454 },
  hacienda: { name: 'Hacienda', x: 1055, y: 1289 },
}

const distPx = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const round10 = (m) => Math.max(10, Math.round(m / 10) * 10)
const walkMinutes = (meters) => Math.max(1, Math.round(meters / METERS_PER_MINUTE))

function arg(name) {
  const hit = process.argv.slice(2).find((a) => a.startsWith(`--${name}=`))
  return hit ? hit.slice(name.length + 3) : null
}

// Vlag zonder waarde, bijvoorbeeld --json.
function flag(name) {
  return process.argv.slice(2).includes(`--${name}`)
}

// "heineken-alpha:602" → { from: 'heineken', to: 'alpha', meters: 602 }
function parsePair(spec) {
  const [pair, metersRaw] = spec.split(':')
  const [from, to] = String(pair).split('-').map((s) => s.trim().toLowerCase())
  const meters = Number(metersRaw)
  if (!STAGE_PX[from] || !STAGE_PX[to]) throw new Error(`Onbekend podium in "${spec}"`)
  if (from === to) throw new Error(`Zelfde podium in "${spec}"`)
  if (!(meters > 0)) throw new Error(`Ongeldige afstand in "${spec}"`)
  return { from, to, meters }
}

// Kleinste kwadraten door de oorsprong: scale = Σ(meters × pixels) / Σ(pixels²).
function fitScale(pairs) {
  let num = 0
  let den = 0
  for (const p of pairs) {
    const px = distPx(STAGE_PX[p.from], STAGE_PX[p.to])
    num += p.meters * px
    den += px * px
  }
  return num / den
}

const calibration = arg('calibration')
const fixedScale = Number(arg('scale'))
let scale = null
let report = []

if (calibration) {
  const pairs = calibration.split(',').map(parsePair)
  scale = fitScale(pairs)
  report = pairs.map((p) => {
    const px = distPx(STAGE_PX[p.from], STAGE_PX[p.to])
    const fitted = Math.round(px * scale)
    return { ...p, px, fitted, deviation: Math.round(((fitted - p.meters) / p.meters) * 100) }
  })
} else if (Number.isFinite(fixedScale) && fixedScale > 0) {
  scale = fixedScale
} else {
  console.error('Geef een ijkpunt op: --calibration=heineken-alpha:602 (of --scale=0.4157)')
  process.exit(1)
}

const ids = Object.keys(STAGE_PX).sort((a, b) => STAGE_PX[a].name.localeCompare(STAGE_PX[b].name))
const rows = []
for (let i = 0; i < ids.length; i++) {
  for (let j = i + 1; j < ids.length; j++) {
    const meters = round10(distPx(STAGE_PX[ids[i]], STAGE_PX[ids[j]]) * scale)
    rows.push({
      id: `${ids[i]}|${ids[j]}`,
      from: ids[i],
      to: ids[j],
      meters,
      minutes: walkMinutes(meters),
      label: `${STAGE_PX[ids[i]].name} ↔ ${STAGE_PX[ids[j]].name}`,
    })
  }
}
rows.sort((a, b) => a.meters - b.meters)

if (flag('json')) {
  console.log(JSON.stringify(rows, null, 2))
  process.exit(0)
}

console.log(`Schaal: ${scale.toFixed(4)} meter per pixel (3 km/u = ${METERS_PER_MINUTE} meter per minuut)`)
if (report.length) {
  console.log('IJking:')
  for (const r of report) {
    const sign = r.deviation > 0 ? '+' : ''
    console.log(
      `  ${r.from} ↔ ${r.to}: ingevuld ${r.meters} m, kaart zegt ${r.fitted} m (${r.px.toFixed(0)} px, ${sign}${r.deviation}%)`,
    )
  }
}
console.log(`\n${rows.length} overstappen:`)
for (const r of rows) console.log(`  ${r.label.padEnd(26)} ${String(r.meters).padStart(5)} m · ${r.minutes} min`)
