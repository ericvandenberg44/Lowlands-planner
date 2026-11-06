// Haalt het Lowlands-programma per categorie op van lowlands.nl/acts (editie 2026).
//
// Bron: https://lowlands.nl/acts/ — de categorieën en de acts die de site zelf
// noemt. Per act lezen we de dag, de begintijd, de eindtijd en het podium van de
// actpagina. Wat de site niet noemt, laten we leeg; we verzinnen niets.
//
// Gebruik: node scripts/build-lowlands-program.mjs [--only=comedie,wetenschap]

import { writeFileSync } from 'node:fs'
import { SEED_2026 } from '../src/seed-2026.js'

const BASE = 'https://lowlands.nl'
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36'

// De labels zoals de site ze in het categoriefilter zet, naar onze waarden.
const KIND_BY_LABEL = {
  Comedy: 'comedie',
  Wetenschap: 'wetenschap',
  'Theater & Dans': 'theater-dans',
  Literatuur: 'literatuur',
  Talk: 'talks',
  Film: 'film',
  Kunst: 'kunst',
  Specials: 'specials',
}

const STAGES = {
  alpha: 'alpha',
  bravo: 'bravo',
  heineken: 'heineken',
  lima: 'lima',
  india: 'india',
  'x-ray': 'xray',
  xray: 'xray',
  hacienda: 'hacienda',
  juliet: 'juliet',
  echo: 'echo',
  adonis: 'adonis',
}

const DAY_BY_NAME = { vrijdag: 1, zaterdag: 2, zondag: 3 }

const only = process.argv
  .find((a) => a.startsWith('--only='))
  ?.slice(7)
  .split(',')
  .filter(Boolean)

const get = async (path) => {
  const res = await fetch(BASE + path, { headers: { 'user-agent': UA, 'accept-language': 'nl' } })
  if (!res.ok) throw new Error(`${path} → ${res.status}`)
  return await res.text()
}

const text = (html) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<style[\s\S]*?<\/style>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim()

const slugify = (name) =>
  name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

// Alle categorieën uit het filter op de actspagina.
async function readCategories() {
  const html = await get('/acts/')
  const out = []
  const re = /<option value="(\d+)"[^>]*>([^<]+)<\/option>/g
  let m
  while ((m = re.exec(html))) {
    const label = m[2].replace(/&amp;/g, '&').trim()
    if (!KIND_BY_LABEL[label]) continue
    out.push({ id: m[1], label, kind: KIND_BY_LABEL[label] })
  }
  return out
}

// De lijstpagina van een categorie: slugs met de naam uit de link zelf.
async function readActLinks(categoryId) {
  const html = await get(`/acts/?category=${categoryId}&view=list`)
  const out = []
  const seen = new Set()
  const re = /href="\/acts\/([a-z0-9-]+)\/?"[^>]*>([\s\S]*?)<\/a>/g
  let m
  while ((m = re.exec(html))) {
    const slug = m[1]
    const name = text(m[2])
    if (!name || name.length < 2 || seen.has(slug)) continue
    seen.add(slug)
    out.push({ slug, name })
  }
  return out
}

async function readAct({ slug, name }, kind) {
  const html = await get(`/acts/${slug}/`)
  const page = text(html)
  // "Zaterdag 16:30 - 17:00 / Adonis" — alleen dit patroon, en het podium moet
  // een podiumnaam zijn; anders laten we dag en tijd leeg.
  const when = page.match(
    /(Vrijdag|Zaterdag|Zondag)\s+(\d{1,2})[:.](\d{2})\s*-\s*(\d{1,2})[:.](\d{2})\s*\/\s*(Alpha|Bravo|Heineken|Lima|India|X-Ray|Hacienda|Juliet|Echo|Adonis)/i,
  )
  const base = { name, slug: slugify(name) || slug, kind, source: `${BASE}/acts/${slug}/` }
  if (!when) return { ...base, day: null, start: null, end: null, stageId: null }
  return {
    ...base,
    day: DAY_BY_NAME[when[1].toLowerCase()],
    start: `${when[2].padStart(2, '0')}:${when[3]}`,
    end: `${when[4].padStart(2, '0')}:${when[5]}`,
    stageId: STAGES[when[6].toLowerCase()] || null,
  }
}

const existing = new Set(SEED_2026.map((a) => a.name.toLowerCase()))
const categories = (await readCategories()).filter((c) => !only || only.includes(c.kind))
console.log('categorieën:', categories.map((c) => `${c.label}=${c.id}`).join(', '))

const found = []
const seen = new Set()
for (const category of categories) {
  const links = await readActLinks(category.id)
  console.log(`${category.label}: ${links.length} acts`)
  for (const link of links) {
    const key = link.name.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    const act = await readAct(link, category.kind).catch((err) => {
      console.warn('  overgeslagen:', link.slug, err.message)
      return null
    })
    if (!act) continue
    act.duplicateOfSeed = existing.has(key)
    found.push(act)
    await new Promise((r) => setTimeout(r, 120))
  }
}

const fresh = found.filter((a) => !a.duplicateOfSeed)
const known = found.length - fresh.length
console.log(`gevonden: ${found.length} | al in de oefendata: ${known} | nieuw: ${fresh.length}`)
console.log('zonder dag/tijd:', fresh.filter((a) => a.day == null).length)
if (known) console.log('dubbel met oefendata:', found.filter((a) => a.duplicateOfSeed).map((a) => a.name).join(', '))

const body = fresh
  .sort(
    (a, b) =>
      (a.day ?? 9) - (b.day ?? 9) ||
      String(a.start).localeCompare(String(b.start)) ||
      a.name.localeCompare(b.name),
  )
  .map(
    (a) =>
      `  {\n    name: ${JSON.stringify(a.name)},\n    slug: ${JSON.stringify(a.slug)},\n    kind: ${JSON.stringify(a.kind)},\n    day: ${a.day == null ? 'null' : a.day},\n    start: ${a.start ? JSON.stringify(a.start) : 'null'},\n    end: ${a.end ? JSON.stringify(a.end) : 'null'},\n    stageId: ${a.stageId ? JSON.stringify(a.stageId) : 'null'},\n    source: ${JSON.stringify(a.source)},\n  },`,
  )
  .join('\n')

const out = `// Automatisch gegenereerd uit https://lowlands.nl/acts/ (editie 2026) op ${new Date()
  .toISOString()
  .slice(0, 10)}.
// Per act de dag, tijd en het podium zoals Lowlands ze zelf op de actpagina zet.
// Ontbreekt een gegeven op de site, dan blijft het leeg; er is niets verzonnen.
export const EXTRA_2026 = [
${body}
]
`

writeFileSync('src/seed-2026-extra.js', out)
console.log('geschreven: src/seed-2026-extra.js')
