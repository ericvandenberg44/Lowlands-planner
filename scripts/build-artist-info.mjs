// Bouwt public/artist-info.json: per act één blok met een korte beschrijving
// (Wikipedia), een geverifieerde YouTube-video en één Spotify-nummer.
//
// Alles komt uit openbare bronnen, zonder API-sleutels:
//   - Deezer        zoeken van de artiest + populairste nummer (controle op de naam)
//   - Wikipedia     inleiding van het artikel (nl, anders en), met wikibase-id
//   - Wikidata      claim P1902 = Spotify-artiest-id
//   - Spotify       de embed-pagina van die artiest bevat de id's van de topnummers
//   - YouTube       zoekresultaten (ytInitialData) + oEmbed-controle of de video bestaat
//
// Er wordt niets verzonnen: lukt een bron niet, dan blijft dat veld leeg en ziet de
// app alleen de linkknoppen. Het script is herstartbaar via scripts/.cache/artists.json.

import fs from 'node:fs/promises'
import path from 'node:path'
import { SEED_2026 } from '../src/seed-2026.js'

const ROOT = path.resolve(import.meta.dirname, '..')
const CACHE_DIR = path.join(ROOT, 'scripts', '.cache')
const CACHE_FILE = path.join(CACHE_DIR, 'artists.json')
const OUT_FILE = path.join(ROOT, 'public', 'artist-info.json')
const UA = 'LowlandsPlanner/1.0 (persoonlijke oefenapp)'

const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null)
const only = arg('--only')
const limit = Number(arg('--limit') || Infinity)
const refresh = process.argv.includes('--refresh')

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function get(url, { as = 'json', timeout = 25000 } = {}) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'user-agent': UA, 'accept-language': 'nl,en;q=0.8' },
        signal: AbortSignal.timeout(timeout),
        redirect: 'follow',
      })
      if (res.status === 429 || res.status === 503) {
        await sleep(3000 * (attempt + 1))
        continue
      }
      if (!res.ok) return null
      return as === 'json' ? await res.json() : await res.text()
    } catch {
      await sleep(1200 * (attempt + 1))
    }
  }
  return null
}

function norm(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

// "Parcels (band)" en "Parcels" zijn dezelfde artiest; "Parcels Tribute Night" niet.
function coreName(name) {
  return norm(
    String(name)
      .replace(/\s*\(.*?\)\s*/g, ' ')
      .replace(/\s+(live band|live|dj set)\s*$/i, ' ')
      .trim(),
  )
}

// Artiesten met twee namen in één blok ("Skream & Benga") zoeken we als geheel.
function nameVariants(name) {
  const base = String(name).replace(/\s*\(.*?\)\s*/g, ' ').trim()
  const out = [base]
  const split = base.split(/\s*(?:,|&|\/|\bx\b|\bvs\b)\s*/i).filter((part) => part.length > 2)
  if (split.length > 1) out.push(split[0])
  return [...new Set(out)]
}

const ARTIST_HINT =
  /(band|groep|zanger|zangeres|artiest|rapper|rappen|dj\b|producer|muzikant|muziekproducent|duo|trio|collectief|songwriter|componist|singer|musician|rapper|musical group|record producer|composer|electronic music|dj duo)/i

// Een artikel over een film, genre of album is geen artiest.
const NOT_ARTIST =
  /(film|documentaire|muziekstijl|aanduiding|stroming|genrename|televisieserie|album van|single van|studio album|debut album|is een album|is an album|soundtrack|ep van|mixtape|nummer van|lied van|kan verwijzen naar|doorverwijspagina|may refer to)/i

/* --------------------------------- Deezer -------------------------------- */

async function deezer(act) {
  for (const variant of nameVariants(act)) {
    const found = await get(`https://api.deezer.com/search/artist?q=${encodeURIComponent(variant)}&limit=8`)
    const list = (found && found.data) || []
    const hit = list.find((a) => coreName(a.name) === coreName(variant))
    if (!hit) continue
    const top = await get(`https://api.deezer.com/artist/${hit.id}/top?limit=5`)
    const tracks = ((top && top.data) || []).filter((t) => t.preview)
    const track = tracks[0] || ((top && top.data) || [])[0] || null
    return {
      id: String(hit.id),
      name: hit.name,
      link: hit.link,
      fans: hit.nb_fan || 0,
      albums: hit.nb_album || 0,
      picture: hit.picture_big || hit.picture_medium || null,
      topTrack: track ? { title: track.title, link: track.link } : null,
    }
  }
  return null
}

/* ------------------------------- Wikipedia ------------------------------- */

function acceptWikiPage(page, lang, target) {
  if (!page || !page.extract || page.extract.length < 120) return null
  // Alleen een artikel dat precies over deze artiest gaat.
  if (coreName(page.title) !== target) return null
  // "Parcels (album)" of "Kneecap (film)" is een werk, niet de artiest.
  if (/\((album|film|single|nummer|lied|soundtrack|ep|mixtape|episode)\)/i.test(page.title)) return null
  const opening = page.extract.slice(0, 240)
  if (NOT_ARTIST.test(opening)) return null
  if (!ARTIST_HINT.test(opening)) return null
  return {
    lang,
    title: page.title,
    extract: page.extract.replace(/\s+/g, ' ').trim(),
    url: page.fullurl || `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`,
    wikibase: (page.pageprops && page.pageprops.wikibase_item) || null,
    image: (page.thumbnail && page.thumbnail.source) || null,
  }
}

async function wikipedia(act) {
  const target = coreName(act)
  const PROPS = '&prop=extracts|pageimages|pageprops&exintro=1&explaintext=1&piprop=thumbnail&pithumbsize=640'
  for (const lang of ['nl', 'en']) {
    // Eerst de voor de hand liggende paginatitels opvragen: zoeken op naam levert
    // soms het album of de film op, en dan mist de artiest zijn beschrijving.
    const titles = [
      ...new Set(
        nameVariants(act).flatMap((v) => [v, `${v} (band)`, `${v} (artiest)`, `${v} (muziekgroep)`, `${v} (musician)`, `${v} (band)`]),
      ),
    ].slice(0, 20)
    const direct = await get(
      `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1${PROPS}` +
        `&titles=${encodeURIComponent(titles.join('|'))}`,
    )
    for (const page of ((direct && direct.query && direct.query.pages) || [])) {
      const hit = acceptWikiPage(page, lang, target)
      if (hit) return hit
    }
    for (const variant of nameVariants(act)) {
      const data = await get(
        `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&formatversion=2` +
          `&generator=search&gsrsearch=${encodeURIComponent(variant)}&gsrlimit=6&gsrnamespace=0&redirects=1${PROPS}`,
      )
      for (const page of ((data && data.query && data.query.pages) || [])) {
        const hit = acceptWikiPage(page, lang, target)
        if (hit) return hit
      }
    }
  }
  return null
}

/* -------------------------------- Wikidata ------------------------------- */

async function spotifyArtistId(wikibase) {
  if (!wikibase) return null
  const data = await get(`https://www.wikidata.org/wiki/Special:EntityData/${wikibase}.json`)
  const entity = data && data.entities && data.entities[wikibase]
  const claims = entity && entity.claims && entity.claims.P1902
  const first = claims && claims[0] && claims[0].mainsnak && claims[0].mainsnak.datavalue
  const value = first && first.value
  return typeof value === 'string' ? value : null
}

// Terugval voor artiesten zonder Wikipedia-artikel: zoek de artiest zelf in Wikidata
// en lees daar P1902 (Spotify-id) uit. Alleen items die zichzelf als muzikant, band,
// zanger of dj beschrijven tellen mee.
async function wikidataSpotify(name) {
  const search = await get(
    `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(name)}&language=en&format=json&limit=6&type=item`,
  )
  for (const hit of (search && search.search) || []) {
    if (coreName(hit.label) !== coreName(name)) continue
    const desc = String(hit.description || '').toLowerCase()
    if (!/(band|musician|singer|rapper|dj|producer|musical|composer|duo|group|muziek|zanger|artiest)/.test(desc)) continue
    const data = await get(`https://www.wikidata.org/wiki/Special:EntityData/${hit.id}.json`)
    const claims = data && data.entities && data.entities[hit.id] && data.entities[hit.id].claims
    const first = claims && claims.P1902 && claims.P1902[0] && claims.P1902[0].mainsnak && claims.P1902[0].mainsnak.datavalue
    if (first && typeof first.value === 'string') return first.value
  }
  return null
}

// Tweede terugval: MusicBrainz bewaart bij sommige artiesten een Spotify-link.
// MusicBrainz staat één verzoek per seconde toe.
async function musicbrainzSpotify(name) {
  await sleep(1200)
  const query = encodeURIComponent(`artist:"${name}"`)
  const data = await get(`https://musicbrainz.org/ws/2/artist/?query=${query}&fmt=json&limit=3&inc=url-rels`)
  const artists = (data && data.artists) || []
  const target = coreName(name)
  for (const artist of artists) {
    if (coreName(artist.name) !== target) continue
    for (const rel of artist.relations || []) {
      const url = (rel.url && rel.url.resource) || ''
      const hit = url.match(/open\.spotify\.com\/artist\/([A-Za-z0-9]{22})/)
      if (hit) return hit[1]
    }
  }
  return null
}

/* --------------------------------- Spotify ------------------------------- */

function findTrackList(node, depth = 0) {
  if (!node || typeof node !== 'object' || depth > 12) return null
  if (Array.isArray(node)) {
    if (node.length && node[0] && typeof node[0].uri === 'string' && node[0].uri.startsWith('spotify:track:')) return node
    for (const item of node) {
      const found = findTrackList(item, depth + 1)
      if (found) return found
    }
    return null
  }
  for (const value of Object.values(node)) {
    const found = findTrackList(value, depth + 1)
    if (found) return found
  }
  return null
}

async function spotify(artistId) {
  if (!artistId) return null
  const html = await get(`https://open.spotify.com/embed/artist/${artistId}`, { as: 'text' })
  if (!html) return null
  const raw = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/)
  if (!raw) return null
  let data
  try {
    data = JSON.parse(raw[1])
  } catch {
    return null
  }
  const list = findTrackList(data)
  const track = list && list[0]
  if (!track || !track.title) return null
  return {
    type: 'track',
    id: String(track.uri).split(':')[2],
    name: track.title,
    subtitle: track.subtitle || '',
    artistId,
  }
}

/* -------------------------------- YouTube -------------------------------- */

function collectVideos(node, out = []) {
  if (!node || typeof node !== 'object') return out
  if (Array.isArray(node)) {
    for (const item of node) collectVideos(item, out)
    return out
  }
  if (node.videoRenderer && node.videoRenderer.videoId) {
    const vr = node.videoRenderer
    out.push({
      id: vr.videoId,
      title: (vr.title && vr.title.runs && vr.title.runs[0] && vr.title.runs[0].text) || (vr.title && vr.title.simpleText) || '',
      channel: (vr.ownerText && vr.ownerText.runs && vr.ownerText.runs[0] && vr.ownerText.runs[0].text) || '',
      seconds: (() => {
        const t = (vr.lengthText && vr.lengthText.simpleText) || ''
        const parts = t.split(':').map(Number)
        if (!parts.length || parts.some(Number.isNaN)) return 0
        return parts.reduce((acc, n) => acc * 60 + n, 0)
      })(),
    })
  }
  for (const value of Object.values(node)) collectVideos(value, out)
  return out
}

async function youtube(artist, trackTitle) {
  const queries = [trackTitle ? `${artist} ${trackTitle}` : null, artist, `${artist} live`].filter(Boolean)
  for (const query of queries) {
    const html = await get(`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&hl=nl`, { as: 'text' })
    if (!html) continue
    const match = html.match(/var ytInitialData = (\{.*?\});<\/script>/s)
    if (!match) continue
    let data
    try {
      data = JSON.parse(match[1])
    } catch {
      continue
    }
    const target = coreName(artist)
    const ranked = collectVideos(data)
      .filter((v) => v.seconds === 0 || v.seconds >= 60)
      .map((v) => {
        const channel = coreName(v.channel)
        const title = coreName(v.title)
        let score = 0
        if (channel === target) score += 4
        else if (channel.includes(target) || title.includes(target)) score += 2
        if (/topic$/.test(norm(v.channel))) score += 2
        if (/vevo|official/i.test(v.channel)) score += 1
        if (/official|video|audio|lyrics?/i.test(v.title)) score += 1
        if (v.seconds > 30 && v.seconds < 1200) score += 1
        return { ...v, score }
      })
      // Het kanaal moet de artiest zelf zijn: een titel die toevallig "New Wave"
      // heet is meestal een nummer van iemand anders.
      .filter((v) => v.score >= 3 && coreName(v.channel).includes(target))
      .sort((a, b) => b.score - a.score)
    for (const candidate of ranked.slice(0, 3)) {
      const check = await get(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${candidate.id}`)}&format=json`,
      )
      if (check && check.title) {
        return { id: candidate.id, title: check.title, channel: check.author_name || candidate.channel }
      }
    }
    await sleep(400)
  }
  return null
}

/* ---------------------------------- main --------------------------------- */

async function loadCache() {
  try {
    return JSON.parse(await fs.readFile(CACHE_FILE, 'utf8'))
  } catch {
    return {}
  }
}

async function main() {
  await fs.mkdir(CACHE_DIR, { recursive: true })
  const cache = await loadCache()
  const names = [...new Set(SEED_2026.map((a) => a.name))]
  const todo = names.filter((n) => refresh || !cache[n] || cache[n].partial)
  // --repair pakt alleen de artiesten waar iets ontbreekt of waar de video van een
  // ander kanaal kwam; de rest blijft staan.
  const repair = process.argv.includes('--repair')
  // --fill-spotify doet alleen de aanvulling hieronder, niet de hele ronde opnieuw.
  const fillOnly = process.argv.includes('--fill-spotify')
  const repairTargets = names.filter((n) => {
    const entry = cache[n]
    if (!entry) return false
    const anchor = (entry.deezer && entry.deezer.name) || (entry.wiki && entry.wiki.title) || n
    const youtubeOk = !entry.youtube || coreName(entry.youtube.channel).includes(coreName(anchor))
    return !entry.wiki || !youtubeOk
  })
  const selected = fillOnly
    ? []
    : repair
      ? repairTargets
      : only
        ? todo.filter((n) => norm(n).includes(norm(only)))
        : todo.slice(0, limit)
  console.log(`${names.length} artiesten, ${todo.length} nog te doen, nu ${selected.length}.`)

  let done = 0
  for (const name of selected) {
    // --refresh en --repair betekenen echt opnieuw ophalen, niet alleen opnieuw proberen.
    const entry = refresh || repair ? {} : cache[name] || {}
    if (!entry.deezer) entry.deezer = await deezer(name)
    if (!entry.wiki) entry.wiki = await wikipedia(name)
    if (!entry.spotify && entry.wiki) {
      entry.spotifyArtistId = entry.spotifyArtistId || (await spotifyArtistId(entry.wiki.wikibase))
      entry.spotify = await spotify(entry.spotifyArtistId)
    }
    // YouTube pas zoeken als de artiest echt geïdentificeerd is, anders krijg je
    // een video van iemand met dezelfde naam.
    const anchor = (entry.deezer && entry.deezer.name) || (entry.wiki && entry.wiki.title) || null
    if (!entry.youtube && anchor) {
      entry.youtube = await youtube(anchor, entry.deezer && entry.deezer.topTrack ? entry.deezer.topTrack.title : '')
    }
    entry.partial = !(entry.wiki && entry.youtube && entry.spotify)
    cache[name] = entry
    done++
    console.log(
      `${done}/${selected.length} ${name} | wiki ${entry.wiki ? entry.wiki.title : '-'} | yt ${entry.youtube ? 'ja' : '-'} | spotify ${entry.spotify ? 'ja' : '-'}`,
    )
    if (done % 5 === 0) await fs.writeFile(CACHE_FILE, JSON.stringify(cache, null, 2))
    await sleep(250)
  }
  if (process.argv.includes('--fill-spotify')) {
    const missing = names.filter((n) => cache[n] && !cache[n].spotify)
    console.log(`\nSpotify ontbreekt bij ${missing.length} artiesten; MusicBrainz proberen.`)
    let filled = 0
    for (const name of missing) {
      const entry = cache[name]
      const plain = (entry.deezer && entry.deezer.name) || (entry.wiki && entry.wiki.title) || name
      const artistId = entry.spotifyArtistId || (await wikidataSpotify(plain)) || (await musicbrainzSpotify(plain))
      if (artistId) {
        entry.spotifyArtistId = artistId
        entry.spotify = await spotify(artistId)
        if (entry.spotify) filled++
      }
      entry.partial = !(entry.wiki && entry.youtube && entry.spotify)
      if ((missing.indexOf(name) + 1) % 10 === 0) {
        await fs.writeFile(CACHE_FILE, JSON.stringify(cache, null, 2))
        console.log(`  ${missing.indexOf(name) + 1}/${missing.length} — ${filled} gevuld`)
      }
    }
    console.log(`MusicBrainz leverde ${filled} extra Spotify-nummers.`)
  }

  await fs.writeFile(CACHE_FILE, JSON.stringify(cache, null, 2))
  await writeOutput(cache)
}

async function writeOutput(cache) {
  const acts = {}
  for (const act of SEED_2026) {
    const entry = cache[act.name]
    if (!entry) continue
    const item = {}
    if (entry.wiki && entry.wiki.extract) {
      item.bio = entry.wiki.extract
      item.bioSource = `Wikipedia (${entry.wiki.lang === 'nl' ? 'Nederlands' : 'Engels'})`
      item.bioUrl = entry.wiki.url
    }
    if (entry.deezer && entry.deezer.topTrack) item.topTrack = entry.deezer.topTrack
    if (entry.youtube) item.youtube = entry.youtube
    if (entry.spotify) item.spotify = entry.spotify
    if (Object.keys(item).length) acts[act.id] = item
  }
  const payload = {
    generatedAt: new Date().toISOString().slice(0, 10),
    about:
      'Beschrijvingen uit Wikipedia, muziek uit de openbare embed van YouTube en Spotify. ' +
      'Ontbreekt een bron, dan blijft het veld leeg; er is niets aangevuld of verzonnen.',
    acts,
  }
  await fs.writeFile(OUT_FILE, JSON.stringify(payload) + '\n')
  const total = Object.keys(acts).length
  const withBio = Object.values(acts).filter((a) => a.bio).length
  const withYt = Object.values(acts).filter((a) => a.youtube).length
  const withSp = Object.values(acts).filter((a) => a.spotify).length
  console.log(`\nGeschreven: ${OUT_FILE}`)
  console.log(`${total}/${SEED_2026.length} acts met info | bio ${withBio} | youtube ${withYt} | spotify ${withSp}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
