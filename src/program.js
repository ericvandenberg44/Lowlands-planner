// Pure logica voor het inlezen van de programmering en het berekenen van wijzigingen.
export const STAGES = [
  ['alpha', 'Alpha', 1, 'main'],
  ['bravo', 'Bravo', 2, 'main'],
  ['heineken', 'Heineken', 3, 'main'],
  ['lima', 'Lima', 4, 'tent'],
  ['india', 'India', 5, 'tent'],
  ['xray', 'X-Ray', 6, 'tent'],
  ['echo', 'Echo', 7, 'tent'],
  ['juliet', 'Juliet', 8, 'tent'],
  ['armadillow', 'ArmadiLLow', 9, 'tent'],
  ['hacienda', 'Hacienda', 10, 'tent'],
  ['adonis', 'Adonis', 11, 'club'],
]

export const DAY_LABEL = { 1: 'vr 20 aug', 2: 'za 21 aug', 3: 'zo 22 aug' }

const WEEKDAY = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za']
const MONTH = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec']

// Daglabels horen bij de editie: 2026 is vr 21 t/m zo 23 augustus, 2027 een jaar later.
export function dayLabels(festival) {
  const start = new Date(String((festival && festival.startDate) || '2027-08-20') + 'T12:00:00Z')
  if (Number.isNaN(start.getTime())) return DAY_LABEL
  const out = {}
  for (let day = 1; day <= 3; day++) {
    const date = new Date(start.getTime() + (day - 1) * 86400000)
    out[day] = `${WEEKDAY[date.getUTCDay()]} ${date.getUTCDate()} ${MONTH[date.getUTCMonth()]}`
  }
  return out
}
export const STAGE_NAME = Object.fromEntries(STAGES.map(([id, name]) => [id, name]))

export function parseProgram(text) {
  const raw = String(text || '').trim()
  const errors = []
  if (!raw) return { rows: [], errors: [{ line: 0, message: 'Leeg' }] }

  let records = []
  if (raw.startsWith('[') || raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw)
      records = Array.isArray(parsed) ? parsed : Array.isArray(parsed.acts) ? parsed.acts : []
    } catch (err) {
      return { rows: [], errors: [{ line: 0, message: 'JSON kon niet worden gelezen: ' + err.message }] }
    }
  } else {
    const lines = raw.split(/\r?\n/).filter((l) => l.trim())
    if (lines.length < 2) {
      return { rows: [], errors: [{ line: 0, message: 'CSV heeft een kopregel en minstens één dataregel nodig' }] }
    }
    const delim = pickDelimiter(lines[0])
    const header = splitCsvLine(lines[0], delim).map((h) => h.trim().toLowerCase())
    const map = buildHeaderMap(header)
    if (map.name == null) return { rows: [], errors: [{ line: 1, message: 'Kopregel mist een kolom "naam"' }] }

    lines.slice(1).forEach((line, index) => {
      const cells = splitCsvLine(line, delim)
      const rec = {}
      for (const [field, col] of Object.entries(map)) rec[field] = (cells[col] || '').trim()
      records.push({ ...rec, __line: index + 2 })
    })
  }

  const rows = []
  for (const rec of records) {
    const line = rec.__line || 0
    const name = String(rec.name || rec.naam || '').trim()
    if (!name) {
      errors.push({ line, message: 'Naam ontbreekt' })
      continue
    }
    const day = parseDay(rec.day ?? rec.dag)
    let start = parseTime(rec.start ?? rec.aanvang)
    let end = parseTime(rec.end ?? rec.eind)
    const stageId = parseStage(rec.stage ?? rec.podium)
    const status = parseStatus(rec.status)
    const source = String(rec.source ?? rec.bron ?? '').trim() || null

    if (!day && !start) {
      rows.push({
        name,
        genre: rec.genre || null,
        country: rec.country || rec.land || null,
        day: null,
        start: null,
        end: null,
        stageId,
        status: status || 'rumor',
        source,
      })
      continue
    }
    if (!day || !start) {
      errors.push({ line, message: `${name}: dag en starttijd zijn beide nodig` })
      continue
    }
    // Een set die na middernacht begint hoort bij de nacht van dezelfde festivaldag,
    // dus die telt door boven de 1440 minuten. Zo blijft de volgorde van de dag kloppen.
    if (start < 8 * 60) {
      start += 1440
      if (end != null) end += 1440
    }
    if (end != null && end <= start) end += 1440
    rows.push({
      name,
      genre: rec.genre || null,
      country: rec.country || rec.land || null,
      day,
      start,
      end: end || null,
      stageId,
      status: status || 'confirmed',
      source,
    })
  }

  return { rows, errors }
}

const HEADER_ALIASES = {
  name: ['naam', 'name', 'artiest', 'act'],
  day: ['dag', 'day', 'datum'],
  start: ['start', 'aanvang', 'van', 'begin'],
  end: ['eind', 'end', 'tot'],
  stage: ['podium', 'stage', 'tent'],
  status: ['status'],
  genre: ['genre'],
  country: ['land', 'country'],
  source: ['bron', 'source', 'link'],
}

function buildHeaderMap(header) {
  const map = {}
  for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
    const idx = header.findIndex((h) => aliases.includes(h))
    if (idx >= 0) map[field] = idx
  }
  return map
}

function pickDelimiter(line) {
  const counts = [',', ';', '\t'].map((d) => [d, line.split(d).length])
  counts.sort((a, b) => b[1] - a[1])
  return counts[0][1] > 1 ? counts[0][0] : ','
}

function splitCsvLine(line, delim) {
  const out = []
  let cur = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"'
          i++
        } else quoted = false
      } else cur += ch
    } else if (ch === '"') quoted = true
    else if (ch === delim) {
      out.push(cur)
      cur = ''
    } else cur += ch
  }
  out.push(cur)
  return out
}

function parseDay(value) {
  if (value == null || value === '') return null
  const s = String(value).toLowerCase().trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    if (s === '2027-08-20') return 1
    if (s === '2027-08-21') return 2
    if (s === '2027-08-22') return 3
    return null
  }
  if (/^\d{1,2}$/.test(s)) {
    const n = Number(s)
    if (n >= 1 && n <= 3) return n
    if (n === 20) return 1
    if (n === 21) return 2
    if (n === 22) return 3
  }
  if (/^(vr|vrij|vrijdag|fri|friday)/.test(s)) return 1
  if (/^(za|zat|zaterdag|sat|saturday)/.test(s)) return 2
  if (/^(zo|zon|zondag|sun|sunday)/.test(s)) return 3
  return null
}

function parseTime(value) {
  if (value == null || value === '') return null
  const s = String(value).trim()
  const m = s.match(/^(\d{1,2})[:.]?(\d{2})$/)
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  if (h > 23 || min > 59) return null
  return h * 60 + min
}

function parseStage(value) {
  if (value == null || value === '') return null
  const key = normalize(String(value))
  const found = STAGES.find(([id, name]) => normalize(id) === key || normalize(name) === key)
  return found ? found[0] : null
}

function parseStatus(value) {
  if (value == null || value === '') return null
  const s = normalize(String(value))
  if (['bevestigd', 'confirmed', 'confirm', 'ja', 'yes'].includes(s)) return 'confirmed'
  if (['gerucht', 'rumor', 'rumour', 'kandidaat'].includes(s)) return 'rumor'
  if (['speculatie', 'speculation', 'onbevestigd'].includes(s)) return 'speculation'
  if (['afgelast', 'cancelled', 'canceled'].includes(s)) return 'cancelled'
  return null
}

// mode 'merge' vult aan: wat niet in de import staat blijft staan. Zo werkt de eerste
// naam van een nieuwe editie niet meteen als schrapping van de rest.
// mode 'replace' is het volledige schema: wat ontbreekt is afgelast of geschrapt.
export function diffProgram(existing, rows, options = {}) {
  const labels = options.labels || DAY_LABEL
  const mode = options.mode === 'replace' ? 'replace' : 'merge'
  const byName = new Map()
  for (const act of existing) byName.set(normalize(act.name), act)

  const seen = new Set()
  const added = []
  const updated = []
  const changes = []

  for (const row of rows) {
    const key = normalize(row.name)
    const act = byName.get(key)

    if (!act) {
      added.push(row)
      changes.push({
        actId: null,
        actName: row.name,
        kind: 'new',
        detail: `Nieuw in het schema: ${row.name} — ${labels[row.day] || 'dag onbekend'} ${fmt(row.start)}${
          row.stageId ? ' · ' + (STAGE_NAME[row.stageId] || row.stageId) : ''
        }`,
      })
      continue
    }

    seen.add(act.id)
    const notes = []
    if (Number(act.day) !== Number(row.day)) notes.push(`dag: ${labels[act.day] || '—'} → ${labels[row.day] || '—'}`)
    if (Number(act.start_min) !== Number(row.start) || Number(act.end_min) !== Number(row.end)) {
      notes.push(`tijd: ${fmt(act.start_min)}–${fmt(act.end_min)} → ${fmt(row.start)}–${fmt(row.end)}`)
    }
    if ((act.stage_id || null) !== (row.stageId || null)) {
      notes.push(`podium: ${STAGE_NAME[act.stage_id] || '—'} → ${STAGE_NAME[row.stageId] || '—'}`)
    }
    if ((act.status || 'confirmed') !== row.status) {
      notes.push(`status: ${act.status || 'confirmed'} → ${row.status}`)
    }
    if (Number(act.cancelled) === 1) notes.push('stond als afgelast, nu weer in het schema')

    if (notes.length > 0) {
      updated.push({ act, row })
      changes.push({
        actId: act.id,
        actName: row.name,
        kind: notes.some((n) => n.startsWith('tijd')) ? 'time' : 'update',
        detail: `${row.name}: ${notes.join(' · ')}`,
      })
    }
  }

  const removed =
    mode === 'replace' ? existing.filter((act) => !seen.has(act.id) && Number(act.cancelled) !== 1 && !isSeed(act)) : []
  for (const act of removed) {
    changes.push({
      actId: act.id,
      actName: act.name,
      kind: 'cancel',
      detail: `${act.name} staat niet meer in de nieuwe programmering (afgelast of geschrapt)`,
    })
  }

  return { added, updated, removed, changes }
}

// Kandidaten met een vaste seed-id en zonder dag horen niet bij de programmering.
// "Vervangen" slaat ze daarom over: een forumwens mag nooit als "afgelast" in de
// lijst eindigen alleen omdat hij in een nieuwe import niet voorkomt.
const CANDIDATE_PREFIXES = ['rumor-', 'spec-']

function isSeed(act) {
  const id = String(act.id || '')
  return act.day == null && CANDIDATE_PREFIXES.some((prefix) => id.startsWith(prefix))
}

export function normalize(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '')
}

export function fmt(minutes) {
  if (minutes == null) return '—'
  // Sets na middernacht staan boven de 1440 minuten; toon ze weer als 00:30.
  const m = ((Number(minutes) % 1440) + 1440) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
