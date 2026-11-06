#!/usr/bin/env node
// Berekent de loopafstanden tussen alle podia uit hun posities op de officiële
// plattegrond van Lowlands 2026. De kaart is op schaal, dus een paar bekende
// afstanden (van Bravo naar de andere podia) is genoeg om pixels naar meters om
// te rekenen. Zonder zo'n ijkpunt weigert dit script: het verzint geen afstanden.
//
//   node scripts/walk-distances.mjs --calibration=alpha:250,echo:180,india:300
//   node scripts/walk-distances.mjs --scale=0.42 --table      (handmatige schaal)
//   node scripts/walk-distances.mjs --calibration=... --json   (als JSON)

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

const ANCHOR = 'bravo'

function distPx(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function arg(name) {
  const hit = process.argv.slice(2).find((a) => a.startsWith(`--${name}=`))
  return hit ? hit.slice(name.length + 3) : null
}

// Vlag zonder waarde, bijvoorbeeld --json.
function flag(name) {
  return process.argv.slice(2).includes(`--${name}`)
}

// Schaal (meter per pixel) uit bekende afstanden: kleinste kwadraten door de
// oorsprong, dus scale = Σ(meters × pixels) / Σ(pixels²).
function fitScale(pairs) {
  let num = 0
  let den = 0
  const used = []
  for (const [to, meters] of pairs) {
    const px = distPx(STAGE_PX[ANCHOR], STAGE_PX[to])
    if (!px) throw new Error(`Onbekend podium: ${to}`)
    num += meters * px
    den += px * px
    used.push({ to, meters, px, fitted: 0 })
  }
  const scale = num / den
  for (const u of used) u.fitted = Math.round(u.px * scale)
  return { scale, used }
}

const calibration = arg('calibration')
const fixedScale = Number(arg('scale'))
let scale = null
let report = []

if (calibration) {
  const pairs = calibration
    .split(',')
    .map((part) => part.split(':'))
    .map(([to, meters]) => [String(to).trim().toLowerCase(), Number(meters)])
  for (const [to, meters] of pairs) {
    if (!STAGE_PX[to]) throw new Error(`Onbekend podium in calibratie: ${to}`)
    if (!(meters > 0)) throw new Error(`Ongeldige afstand voor ${to}: ${meters}`)
  }
  const fit = fitScale(pairs)
  scale = fit.scale
  report = fit.used
} else if (Number.isFinite(fixedScale) && fixedScale > 0) {
  scale = fixedScale
} else {
  console.error('Geef een ijkpunt op: --calibration=alpha:250,echo:180 (of --scale=0.42)')
  process.exit(1)
}

const round10 = (m) => Math.max(10, Math.round(m / 10) * 10)
const walkMinutes = (meters) => Math.max(1, Math.round(meters / METERS_PER_MINUTE))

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
  console.log('IJking vanaf Bravo:')
  for (const r of report) {
    console.log(`  Bravo → ${STAGE_PX[r.to].name}: ingevuld ${r.meters} m, kaart zegt ${r.fitted} m (${r.px.toFixed(0)} px)`)
  }
}
console.log(`\n${rows.length} overstappen:`)
for (const r of rows) console.log(`  ${r.label.padEnd(26)} ${String(r.meters).padStart(5)} m · ${r.minutes} min`)
