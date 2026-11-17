// Lowlands 2027 Planner — gedeelde festivalplanner voor twee personen.
// Cloudflare Worker + D1 + Sign in with Freebuff.
import { createFreebuffAuth, isSameOriginRequest } from '@freebuff/auth'

import { STAGES, dayLabels, diffProgram, parseProgram } from './program.js'
import { SEED_2026, SEED_2026_VERSION } from './seed-2026.js'
import { SEED_ROUTES, SEED_ROUTES_VERSION } from './seed-routes.js'
import { SEED_CANDIDATES, SEED_CANDIDATES_VERSION, FORUM_THREAD } from './seed-candidates.js'
// De paklijst staat bij de app, zodat dezelfde lijst en functies aan beide kanten gelden.
import { PACKING_VERSION, packingFlat } from '../public/packing.js'
import { BASE_POSITIONS, distanceBetween, positionsWith, seedMeters, solvePosition } from './map-geometry.js'
import { SEED_NEWS, SEED_NEWS_VERSION } from './seed-news.js'
import { measureSource, medianMeters } from './route-stats.js'
// Dezelfde lijst als de app gebruikt voor de tabbladen Bevestigd/Geruchten.
import { UNCONFIRMED_STATUS_SQL, isUnconfirmedStatus } from '../public/act-status.js'
import {
  SOURCES,
  aboutPastEdition,
  dutchDate,
  feedItems,
  lowlandsItems,
  newsIdFor,
  rumorTitle,
  sitemapItems,
  sourceLine,
  officialSaleFromNews,
  ticketSaleNews,
  ticketSaleUrl,
  ticketmasterItems,
  updateItems,
} from './news-feed.js'
// Plekken op de kaart: dezelfde soorten, grenzen en schaal als de app gebruikt.
import { MAP_HEIGHT, MAP_WIDTH, METERS_PER_PIXEL, insideMap, spotKind } from '../public/spots.js'
// Plekken zonder podium (camping, tent, ingang), met dezelfde ids als de app.
import { EXTRA_PLACE_IDS } from '../public/places.js'
// Waar de podia in kaartpixels staan, zodat een getikte plek dezelfde schaal gebruikt.
import { STAGE_PIXELS } from './map-places.js'
// De editie waar de kaartverkoop over gaat: dezelfde constante als de app.
import { TICKET_EDITION_YEAR } from '../public/tickets.js'

// De planner kan zelf ook bellen. Meldingen van de planner hebben deze id in
// plaats van een account, zodat beide bellers hem zien.
const PLANNER_ALERT_USER = 'planner'

// Twee edities in dezelfde omgeving: 2026 om mee te oefenen, 2027 voor het echte werk.
const EDITIONS = {
  '2026': {
    id: 'll2026',
    edition: '2026',
    name: 'Lowlands 2026',
    startDate: '2026-08-21',
    endDate: '2026-08-23',
    location: 'Biddinghuizen',
  },
  '2027': {
    id: 'll2027',
    edition: '2027',
    name: 'Lowlands 2027',
    startDate: '2027-08-20',
    endDate: '2027-08-22',
    location: 'Biddinghuizen',
  },
}

const DEFAULT_EDITION = '2026'

// Huiscode: houdt vreemde bezoekers buiten. Eenmalig per account nodig.
const JOIN_CODE = 'biddinghuizen2027'

// De vaste plekken (camping, tent, ingang) zijn geen podium maar wel plekken
// waar je kunt staan; hun afstanden horen in dezelfde routes-tabel.
// Zie public/places.js: de app gebruikt dezelfde ids en namen.

let auth
let app
let schemaReady

function setup(env) {
  // Alleen voor lokale ontwikkeling op loopback; nooit voor de deployed origin.
  const isLoopback = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(env.APP_ORIGIN || '')
  auth ??= createFreebuffAuth({
    clientId: env.FREEBUFF_CLIENT_ID,
    issuer: env.FREEBUFF_ISSUER,
    baseUrl: env.APP_ORIGIN,
    ...(isLoopback ? { allowInsecureLocalhost: true } : {}),
  })
  const signedIn = auth
  app ??= signedIn.wrap(async (request, env) => {
    const url = new URL(request.url)
    if (url.pathname.startsWith('/api/')) return handleApi(request, env, url, signedIn)
    return env.ASSETS.fetch(request)
  })
  return app
}

export default {
  fetch(request, env) {
    return setup(env)(request, env)
  },
}

/* ---------------------------------- schema --------------------------------- */

function ensureSchema(env) {
  schemaReady ??= (async () => {
    const ddl = [
      `CREATE TABLE IF NOT EXISTS festival (id TEXT PRIMARY KEY, name TEXT, start_date TEXT, end_date TEXT)`,
      `CREATE TABLE IF NOT EXISTS stages (id TEXT PRIMARY KEY, name TEXT, sort INTEGER, kind TEXT)`,
      `CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT, joined_at TEXT, last_seen_change INTEGER DEFAULT 0)`,
      `CREATE TABLE IF NOT EXISTS acts (id TEXT PRIMARY KEY, name TEXT, genre TEXT, country TEXT, day INTEGER, start_min INTEGER, end_min INTEGER, stage_id TEXT, status TEXT, source_url TEXT, cancelled INTEGER DEFAULT 0, updated_at TEXT)`,
      `CREATE TABLE IF NOT EXISTS ratings (user_id TEXT, act_id TEXT, score INTEGER, note TEXT, updated_at TEXT, PRIMARY KEY (user_id, act_id))`,
      `CREATE TABLE IF NOT EXISTS changes (id INTEGER PRIMARY KEY AUTOINCREMENT, act_id TEXT, act_name TEXT, kind TEXT, detail TEXT, created_at TEXT)`,
      `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)`,
      `CREATE TABLE IF NOT EXISTS news (id TEXT PRIMARY KEY, title TEXT, summary TEXT, kind TEXT, published_at TEXT, source_url TEXT, source_label TEXT, edition TEXT, links TEXT, important INTEGER DEFAULT 0, flagged_by TEXT, flagged_at TEXT, added_by TEXT, created_at TEXT)`,
      `CREATE TABLE IF NOT EXISTS news_alerts (id INTEGER PRIMARY KEY AUTOINCREMENT, news_id TEXT, user_id TEXT, created_at TEXT)`,
      `CREATE INDEX IF NOT EXISTS idx_acts_day ON acts (day, start_min)`,
      `CREATE INDEX IF NOT EXISTS idx_news_date ON news (published_at)`,
      `CREATE TABLE IF NOT EXISTS choices (act_id TEXT PRIMARY KEY, status TEXT, updated_by TEXT, updated_at TEXT)`,
      `CREATE TABLE IF NOT EXISTS notes (user_id TEXT, act_id TEXT, note TEXT, updated_at TEXT, PRIMARY KEY (user_id, act_id))`,
      `CREATE TABLE IF NOT EXISTS routes (id TEXT PRIMARY KEY, from_stage TEXT, to_stage TEXT, minutes INTEGER, meters INTEGER, updated_at TEXT)`,
      // Elke meting van een stuk apart, met het tijdstip: meerdere keren meten
      // mag, en de mediaan bepaalt wat de overstap uiteindelijk is.
      `CREATE TABLE IF NOT EXISTS route_measures (id INTEGER PRIMARY KEY AUTOINCREMENT, pair TEXT, from_stage TEXT, to_stage TEXT, meters INTEGER, minutes INTEGER, source TEXT, measured_at TEXT, user_id TEXT)`,
      `CREATE INDEX IF NOT EXISTS idx_route_measures_pair ON route_measures (pair, measured_at)`,
      `CREATE INDEX IF NOT EXISTS idx_route_measures_user ON route_measures (user_id)`,
      `CREATE TABLE IF NOT EXISTS tips (id INTEGER PRIMARY KEY AUTOINCREMENT, from_user TEXT, to_user TEXT, act_id TEXT, message TEXT, created_at TEXT, read_at TEXT)`,
      // Plekken op de kaart die je zelf tikt: wc, ehbo, eten, kraam, afspreekplek.
      `CREATE TABLE IF NOT EXISTS spots (id TEXT PRIMARY KEY, name TEXT, kind TEXT, x REAL, y REAL, created_by TEXT, created_at TEXT)`,
      `CREATE INDEX IF NOT EXISTS idx_spots_kind ON spots (kind)`,
      // Gelopen wandelingen uit een gps-bestand: tijd en afstand, niet het spoor.
      `CREATE TABLE IF NOT EXISTS walks (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, from_stage TEXT, to_stage TEXT, meters INTEGER, seconds INTEGER, started_at TEXT, created_at TEXT, fingerprint TEXT)`,
      `CREATE INDEX IF NOT EXISTS idx_walks_user ON walks (user_id, started_at)`,
      // Paklijst: één rij per item, met wie het afvinkte.
      `CREATE TABLE IF NOT EXISTS packing (id TEXT PRIMARY KEY, edition TEXT, group_label TEXT, label TEXT, sort INTEGER, checked INTEGER DEFAULT 0, checked_by TEXT, checked_at TEXT)`,
      `CREATE INDEX IF NOT EXISTS idx_tips_act ON tips (act_id)`,
    ]
    for (const sql of ddl) await env.DB.prepare(sql).run()

    // Migraties voor bestaande databases: elke act en melding hoort bij een editie.
    for (const sql of [
      'ALTER TABLE acts ADD COLUMN edition TEXT',
      'ALTER TABLE acts ADD COLUMN kind TEXT',
      // Verborgen kandidaten: uit de lijsten, maar niet weg (en niet "afgelast").
      'ALTER TABLE acts ADD COLUMN hidden INTEGER DEFAULT 0',
      'ALTER TABLE changes ADD COLUMN edition TEXT',
      'ALTER TABLE users ADD COLUMN last_seen_alert INTEGER DEFAULT 0',
      'ALTER TABLE routes ADD COLUMN meters INTEGER',
      'ALTER TABLE routes ADD COLUMN source TEXT',
      'ALTER TABLE routes ADD COLUMN measures INTEGER DEFAULT 0',
      'ALTER TABLE walks ADD COLUMN fingerprint TEXT',
      // Waar iemand staat (podium of camping), per account; leeg = nog niet gekozen.
      'ALTER TABLE users ADD COLUMN here TEXT',
      // De hrefs uit een officiële update-kaart: daar kan de directe verkooplink in staan.
      'ALTER TABLE news ADD COLUMN links TEXT',
    ]) {
      try {
        await env.DB.prepare(sql).run()
      } catch {
        // kolom bestaat al
      }
    }
    await env.DB.prepare(`UPDATE acts SET edition = '2027' WHERE edition IS NULL`).run()
    await env.DB.prepare(`UPDATE changes SET edition = '2027' WHERE edition IS NULL`).run()
    // Looptijden van vóór de afstand-invoer omrekenen naar meters (3 km/u).
    try {
      await env.DB.prepare('UPDATE routes SET meters = minutes * 50 WHERE meters IS NULL').run()
    } catch {
      // geen routes-tabel in deze omgeving
    }
    await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_acts_edition ON acts (edition, day, start_min)').run()
    // Metingen van vóór de geschiedenis: de zelf gemeten overstap die er al
    // stond wordt de eerste meting van dat stuk, met de datum van die meting.
    // Alleen als er nog geen geschiedenis is, zodat dit niet elke start bijvult.
    try {
      await env.DB.prepare(
        `INSERT INTO route_measures (pair, from_stage, to_stage, meters, minutes, source, measured_at, user_id)
         SELECT r.id, r.from_stage, r.to_stage, COALESCE(r.meters, r.minutes * 50), r.minutes, COALESCE(r.source, 'zelf'),
                COALESCE(r.updated_at, ?)
           FROM routes r
          WHERE r.source IS NOT NULL AND r.source != 'kaart'
            AND NOT EXISTS (SELECT 1 FROM route_measures m WHERE m.pair = r.id)`,
      )
        .bind(now())
        .run()
      // Geïmporteerde wandelingen van vóór de geschiedenis worden ook metingen.
      await env.DB.prepare(
        `INSERT INTO route_measures (pair, from_stage, to_stage, meters, minutes, source, measured_at, user_id)
         SELECT CASE WHEN w.from_stage < w.to_stage THEN w.from_stage || '|' || w.to_stage ELSE w.to_stage || '|' || w.from_stage END,
                w.from_stage, w.to_stage, MAX(1, CAST(ROUND(w.seconds / 60.0) AS INTEGER)) * 50,
                MAX(1, CAST(ROUND(w.seconds / 60.0) AS INTEGER)), 'gpx', w.started_at, w.user_id
           FROM walks w
          WHERE NOT EXISTS (SELECT 1 FROM route_measures m
                             WHERE m.pair = CASE WHEN w.from_stage < w.to_stage THEN w.from_stage || '|' || w.to_stage ELSE w.to_stage || '|' || w.from_stage END
                               AND m.source = 'gpx' AND m.measured_at = w.started_at)`,
      ).run()
      await env.DB.prepare(
        'UPDATE routes SET measures = (SELECT COUNT(*) FROM route_measures m WHERE m.pair = routes.id)',
      ).run()
    } catch {
      // geen routes-tabel in deze omgeving
    }
    // Hetzelfde bestand twee keer importeren mag niet dubbel tellen.
    try {
      await env.DB.prepare(
        'CREATE UNIQUE INDEX IF NOT EXISTS idx_walks_unique ON walks (user_id, fingerprint)',
      ).run()
    } catch {
      // oude rijen zonder fingerprint hebben een lege waarde; die botsen niet
    }

    for (const edition of Object.values(EDITIONS)) {
      await env.DB.prepare('INSERT OR IGNORE INTO festival (id, name, start_date, end_date) VALUES (?, ?, ?, ?)')
        .bind(edition.id, edition.name, edition.startDate, edition.endDate)
        .run()
    }

    await env.DB.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)')
      .bind('active_edition', DEFAULT_EDITION)
      .run()

    for (const [id, name, sort, kind] of STAGES) {
      await env.DB.prepare('INSERT OR IGNORE INTO stages (id, name, sort, kind) VALUES (?, ?, ?, ?)')
        .bind(id, name, sort, kind)
        .run()
    }

    // Loopafstanden uit de plattegrond van 2026 (zie seed-routes.js). Alleen
    // toevoegen als die overstap nog leeg is: een zelf ingevulde afstand wint.
    const routeSeedVersion = await setting(env, 'seed_routes_version')
    if (routeSeedVersion !== SEED_ROUTES_VERSION) {
      const stamp = now()
      const statements = SEED_ROUTES.flatMap(([id, from, to, meters, minutes]) => [
        env.DB.prepare(
          `INSERT OR IGNORE INTO routes (id, from_stage, to_stage, minutes, meters, updated_at, source)
           VALUES (?, ?, ?, ?, ?, ?, 'kaart')`,
        ).bind(id, from, to, minutes, meters, stamp),
        // Rijen van vóór de kolom herkennen we aan hun waarde: alleen een rij die
        // precies de berekende afstand heeft is van de kaart, de rest is zelf gemeten.
        env.DB.prepare(`UPDATE routes SET source = 'kaart' WHERE id = ? AND source IS NULL AND meters = ?`).bind(
          id,
          meters,
        ),
      ])
      for (let i = 0; i < statements.length; i += 50) await env.DB.batch(statements.slice(i, i + 50))
      await setSetting(env, 'seed_routes_version', SEED_ROUTES_VERSION)
    }

    // Kandidaten voor 2027, één keer per versie (zoals de oefenstand en de
    // routes). Daarna zijn het gewone rijen: wat jullie weghalen komt niet terug,
    // en een nieuwe kandidaat vraagt een nieuwe SEED_CANDIDATES_VERSION.
    const candidateVersion = await setting(env, 'seed_candidates_version')
    if (candidateVersion !== SEED_CANDIDATES_VERSION) {
      for (const act of SEED_CANDIDATES) {
        await env.DB.prepare(
          `INSERT OR IGNORE INTO acts (id, name, genre, kind, country, day, start_min, end_min, stage_id, status, source_url, cancelled, updated_at, edition)
           VALUES (?, ?, ?, 'muziek', ?, NULL, NULL, NULL, NULL, ?, ?, 0, ?, '2027')`,
        )
          .bind(act.id, act.name, act.genre, act.country, act.status, act.source, now())
          .run()
        // Stond er nog het hele topic als bron, dan komt nu de post waar de naam
        // staat. Een zelf aangepaste bron blijft staan.
        await env.DB.prepare('UPDATE acts SET source_url = ? WHERE id = ? AND source_url = ?')
          .bind(act.source, act.id, FORUM_THREAD)
          .run()
      }
      await setSetting(env, 'seed_candidates_version', SEED_CANDIDATES_VERSION)
    }

    // Paklijst: ook één keer per versie. INSERT OR IGNORE, zodat een nieuwe versie
    // de vakjes die jullie al afvinkten met rust laat.
    const packingVersion = await setting(env, 'seed_packing_version')
    if (packingVersion !== PACKING_VERSION) {
      const statements = packingFlat().map((item) =>
        env.DB.prepare(
          `INSERT OR IGNORE INTO packing (id, edition, group_label, label, sort, checked)
           VALUES (?, '2027', ?, ?, ?, 0)`,
        ).bind(item.id, item.group, item.label, item.sort),
      )
      for (let i = 0; i < statements.length; i += 50) await env.DB.batch(statements.slice(i, i + 50))
      await setSetting(env, 'seed_packing_version', PACKING_VERSION)
    }

    // Oefenstand: de volledige programmering van Lowlands 2026 (bron in seed-2026.js).
    // Op id bijwerken, zodat een correctie in de seed bestaande rijen repareert zonder
    // beoordelingen te verliezen.
    const seedVersion = await setting(env, 'seed_2026_version')
    if (seedVersion !== SEED_2026_VERSION) {
      const stamp = now()
      const statements = SEED_2026.map((act) =>
        env.DB.prepare(
          `INSERT INTO acts (id, name, genre, kind, country, day, start_min, end_min, stage_id, status, source_url, cancelled, updated_at, edition)
           VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, 0, ?, '2026')
           ON CONFLICT (id) DO UPDATE SET name = excluded.name, day = excluded.day, start_min = excluded.start_min,
             end_min = excluded.end_min, stage_id = excluded.stage_id, status = excluded.status,
             source_url = excluded.source_url, kind = COALESCE(acts.kind, excluded.kind),
             genre = COALESCE(acts.genre, excluded.genre), cancelled = 0, updated_at = excluded.updated_at`,
        ).bind(act.id, act.name, act.genre, act.kind, act.day, act.start, act.end, act.stageId, act.status, act.source, stamp),
      )
      for (let i = 0; i < statements.length; i += 50) await env.DB.batch(statements.slice(i, i + 50))
      await setSetting(env, 'seed_2026_version', SEED_2026_VERSION)
    }

    // Categorieën zoals Lowlands ze zelf op lowlands.nl/acts gebruikt. Oude waarden
    // uit eerdere versies worden eenmalig omgezet, zodat oude data blijft werken.
    for (const [from, to] of [
      ['dj', 'muziek'],
      ['cabaret', 'comedie'],
      ['stand-up', 'comedie'],
      ['theater', 'theater-dans'],
      ['dans', 'theater-dans'],
      ['overig', 'specials'],
    ]) {
      await env.DB.prepare('UPDATE acts SET kind = ? WHERE kind = ?').bind(to, from).run()
    }

    // Acts zonder geldig soort (bijvoorbeeld uit een oude import) blijven eerlijk
    // "onbekend": de app vult niets in wat niet uit een bron komt.
    await env.DB.prepare(
      `UPDATE acts SET kind = 'onbekend' WHERE kind IS NULL OR kind NOT IN ('muziek', 'comedie', 'wetenschap', 'theater-dans', 'film', 'kunst', 'specials', 'talks', 'literatuur', 'onbekend')`,
    ).run()

  })().catch((err) => {
    schemaReady = undefined
    throw err
  })
  return schemaReady
}

// Nieuws en geruchten met bron en publicatiedatum. Dit staat bewust niet in
// ensureSchema: dat draait maar één keer per Worker-isolate, waardoor een
// nieuwe deploy op een warme isolate pas laat zichtbaar werd. Eén settings-
// lezing per staat-aanvraag is goedkoop genoeg om altijd bij te werken.
// Bijwerken op id, zodat een correctie de vlag "belangrijk" niet wist.
async function syncNewsSeed(env) {
  const version = await setting(env, 'seed_news_version')
  if (version === SEED_NEWS_VERSION) return
  const stamp = now()
  const statements = SEED_NEWS.map((item) =>
    env.DB.prepare(
      `INSERT INTO news (id, title, summary, kind, published_at, source_url, source_label, edition, important, flagged_by, flagged_at, added_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, NULL, NULL, ?)
       ON CONFLICT (id) DO UPDATE SET title = excluded.title, summary = excluded.summary, kind = excluded.kind,
         published_at = excluded.published_at, source_url = excluded.source_url, source_label = excluded.source_label,
         edition = excluded.edition`,
    ).bind(
      item.id,
      item.title,
      item.summary,
      item.kind,
      item.publishedAt,
      item.sourceUrl,
      item.sourceLabel || null,
      item.edition || null,
      stamp,
    ),
  )
  await env.DB.batch(statements)
  await setSetting(env, 'seed_news_version', SEED_NEWS_VERSION)
}

/* ---------------------------------- api ----------------------------------- */

async function handleApi(request, env, url, signedIn) {
  await ensureSchema(env)

  const user = await signedIn.getUser(request)
  if (!user) return json({ error: 'Sign in required' }, 401)

  const mutating = request.method !== 'GET' && request.method !== 'HEAD'
  if (mutating && !isSameOriginRequest(request, env.APP_ORIGIN)) {
    return new Response('Forbidden', { status: 403 })
  }

  const path = url.pathname

  try {
    if (path === '/api/state' && request.method === 'GET') return await getState(env, user)
    if (path === '/api/join' && request.method === 'POST') return await join(env, user, await body(request))
    if (path === '/api/profile' && request.method === 'POST') return await profile(env, user, await body(request))
    if (path === '/api/here' && request.method === 'POST') return await setHere(env, user, await body(request))
    if (path === '/api/spots' && request.method === 'POST') return await addSpot(env, user, await body(request))
    if (path === '/api/spots/remove' && request.method === 'POST') return await removeSpot(env, user, await body(request))
    if (path === '/api/tent' && request.method === 'POST') return await setTent(env, user, await body(request))
    if (path === '/api/rating' && request.method === 'POST') return await rate(env, user, await body(request))
    if (path === '/api/note' && request.method === 'POST') return await setNote(env, user, await body(request))
    if (path === '/api/choice' && request.method === 'POST') return await setChoice(env, user, await body(request))
    if (path === '/api/route' && request.method === 'POST') return await setRoute(env, user, await body(request))
    if (path === '/api/walks' && request.method === 'POST') return await addWalk(env, user, await body(request))
    if (path === '/api/walks/claim' && request.method === 'POST') return await claimWalks(env, user)
    if (path === '/api/walks/remove' && request.method === 'POST') return await removeWalk(env, user, await body(request))
    if (path === '/api/routes/check' && request.method === 'GET') return await checkRoutes(env, user)
    if (path === '/api/routes/calibrate' && request.method === 'POST') return await calibrateRoutes(env, user)
    if (path === '/api/routes/position' && request.method === 'POST') return await calibratePosition(env, user, await body(request))
    if (path === '/api/tip' && request.method === 'POST') return await sendTip(env, user, await body(request))
    if (path === '/api/tip/read' && request.method === 'POST') return await readTips(env, user, await body(request))
    if (path === '/api/act-kind' && request.method === 'POST') return await setActKind(env, user, await body(request))
    if (path === '/api/candidate/hide' && request.method === 'POST') return await hideCandidate(env, user, await body(request))
    if (path === '/api/packing/check' && request.method === 'POST') return await setPacking(env, user, await body(request))
    if (path === '/api/program/preview' && request.method === 'POST') return await previewProgram(env, await body(request))
    if (path === '/api/program/apply' && request.method === 'POST') return await applyProgram(env, await body(request))
    if (path === '/api/changes/seen' && request.method === 'POST') return await markSeen(env, user, await body(request))
    if (path === '/api/edition' && request.method === 'POST') return await switchEdition(env, user, await body(request))
    if (path === '/api/news' && request.method === 'POST') return await addNews(env, user, await body(request))
    if (path === '/api/news/important' && request.method === 'POST') return await flagNews(env, user, await body(request))
    if (path === '/api/news/seen' && request.method === 'POST') return await markNewsSeen(env, user, await body(request))
    if (path === '/api/news/refresh' && request.method === 'POST') return await refreshNews(env)
    if (path === '/api/export' && request.method === 'GET') return await exportAll(env)
    return json({ error: 'Not found' }, 404)
  } catch (err) {
    // Geen cookies, tokens of headers loggen.
    console.error('api error', path, err && err.message)
    return json({ error: 'Server error' }, 500)
  }
}

async function getState(env, user) {
  await syncNewsSeed(env)
  const me = await env.DB.prepare('SELECT id, name, here, last_seen_change, last_seen_alert FROM users WHERE id = ?')
    .bind(user.sub)
    .first()
  const active = await activeEdition(env)
  const festival = EDITIONS[active]
  const stages = await env.DB.prepare('SELECT * FROM stages ORDER BY sort').all()
  const acts = await env.DB.prepare(
    'SELECT * FROM acts WHERE edition = ? AND COALESCE(hidden, 0) = 0 ORDER BY CASE WHEN day IS NULL THEN 1 ELSE 0 END, day, start_min, name',
  )
    .bind(active)
    .all()
  const packing = await env.DB.prepare(
    `SELECT id, group_label, label, sort, checked, checked_by FROM packing WHERE edition = '2027' ORDER BY sort`,
  ).all()
  // Wat je hebt verborgen blijft bestaan: het telt nergens mee, maar je kunt het
  // terugzetten. Daarom komt het als aparte lijst mee in de stand.
  const hiddenCandidates = await env.DB.prepare(
    'SELECT id, name, genre, country, status, source_url FROM acts WHERE edition = ? AND COALESCE(hidden, 0) = 1 ORDER BY name',
  )
    .bind(active)
    .all()
  const users = await env.DB.prepare('SELECT id, name FROM users ORDER BY joined_at').all()
  const ratings = await env.DB.prepare('SELECT user_id, act_id, score, note, updated_at FROM ratings').all()
  const lastSeen = me ? Number(me.last_seen_change || 0) : 0
  const changes = await env.DB.prepare('SELECT * FROM changes WHERE edition = ? ORDER BY id DESC LIMIT 60')
    .bind(active)
    .all()
  const news = await env.DB.prepare(
    'SELECT * FROM news ORDER BY COALESCE(published_at, substr(created_at, 1, 10)) DESC, created_at DESC, title',
  ).all()
  // Een bericht over een editie die al geweest is hoort niet in de planning,
  // ook niet als het al in de lijst stond: de recensies van OOR en 3voor12 over
  // Lowlands 2026 noemen vaak geen jaartal in de titel. De officiële
  // verkoopdatum komt uit precies deze lijst, dus geen twee definities van
  // "wat er in de app staat".
  // De bronregel onder Nieuws: namen uit de configuratie, foutredenen uit het
  // logboek van de laatste verversing. Zo klopt de regel meteen als er een bron
  // bij komt of weggaat, en vult het logboek alleen de redenen in.
  const newsSourcesState = sourceLine(newsSources(env), await setting(env, 'news_sources_state'))
  const visibleNews = (news.results || [])
    .filter((row) => !aboutPastEdition({ title: row.title, summary: row.summary, publishedAt: row.published_at }))
    .map((row) => ({ ...row, important: Number(row.important) ? 1 : 0 }))

  // De kaart springt van GESCHAT naar BEVESTIGD op het moment dat hier een
  // datum uit het officiële bericht komt. Die bel zet de planner hier, vóór de
  // meldingen gelezen worden, zodat hij meteen in deze stand staat — één query
  // in plaats van lezen, schrijven en opnieuw lezen.
  const sale = officialSaleFromNews(visibleNews)
  await alertSaleConfirmed(env, sale)
  // De directe link naar de verkoop: een Ticketmaster-event van deze editie als
  // dat er is, anders de ticketpagina uit het officiële bericht. Nooit een
  // zelfgemaakte URL, dus leeg als geen van beide er is.
  const ticketUrl = ticketSaleUrl(visibleNews)
  const alerts = await env.DB.prepare('SELECT * FROM news_alerts ORDER BY id DESC LIMIT 60').all()
  const lastSeenAlert = me ? Number(me.last_seen_alert || 0) : 0
  const choices = await env.DB.prepare('SELECT * FROM choices').all()
  const notes = await env.DB.prepare('SELECT * FROM notes').all()
  const routes = await env.DB.prepare('SELECT * FROM routes').all()
  const routeMeasures = await env.DB.prepare('SELECT * FROM route_measures ORDER BY measured_at DESC, id DESC').all()
  const spots = await env.DB.prepare('SELECT * FROM spots ORDER BY created_at, id').all()
  const mapScale = Number(await setting(env, 'map_scale')) || 1
  const tentRaw = await setting(env, 'tent')
  let tent = null
  try {
    tent = tentRaw ? JSON.parse(tentRaw) : null
  } catch {
    tent = null
  }
  const tips = await env.DB.prepare('SELECT * FROM tips ORDER BY id DESC LIMIT 200').all()
  // Wandelingen zijn van degene die ze importeerde; de ander ziet ze niet.
  const walks = await env.DB.prepare('SELECT * FROM walks WHERE user_id = ? ORDER BY started_at DESC LIMIT 60')
    .bind(user.sub)
    .all()
  const importOwner = await walksOwner(env)

  const options = []
  for (const edition of Object.values(EDITIONS)) {
    // Dezelfde lijst als in de app (public/act-status.js): gerucht en speculatie
    // tellen apart, al het andere (ook zonder dag of tijd) is bevestigd.
    const counts = await env.DB.prepare(
      `SELECT
         SUM(CASE WHEN cancelled = 0 AND LOWER(COALESCE(status, '')) IN (${UNCONFIRMED_STATUS_SQL}) THEN 1 ELSE 0 END) AS rumors,
         SUM(CASE WHEN cancelled = 0 AND LOWER(COALESCE(status, '')) NOT IN (${UNCONFIRMED_STATUS_SQL}) THEN 1 ELSE 0 END) AS confirmed
       FROM acts WHERE edition = ? AND COALESCE(hidden, 0) = 0`,
    )
      .bind(edition.edition)
      .first()
    const confirmedCount = Number((counts && counts.confirmed) || 0)
    const rumorCount = Number((counts && counts.rumors) || 0)
    options.push({
      id: edition.edition,
      name: edition.name,
      startDate: edition.startDate,
      endDate: edition.endDate,
      acts: confirmedCount + rumorCount,
      confirmed: confirmedCount,
      rumors: rumorCount,
    })
  }


  return json(
    {
      festival,
      edition: { active, options, pendingSwitch: await pendingSwitchInfo(env, active) },
      me: me ? { id: me.id, name: me.name, here: me.here || null, lastSeenChange: lastSeen, lastSeenAlert } : null,
      users: users.results || [],
      stages: (stages.results || []).map((stage) => ({ ...stage, ...(STAGE_PIXELS[stage.id] || {}) })),
      // Plekken die je zelf op de kaart hebt gezet, en de schaal waarmee de app
      // de afstand ernaartoe rekent — dezelfde als die van de podia.
      spots: spots.results || [],
      map: {
        width: MAP_WIDTH,
        height: MAP_HEIGHT,
        scale: mapScale,
        metersPerPixel: Number((METERS_PER_PIXEL * mapScale).toFixed(6)),
        stages: STAGE_PIXELS,
      },
      acts: acts.results || [],
      // De paklijst met wat er al afgevinkt is.
      packing: packing.results || [],
      // Kandidaten die je hebt verborgen, zodat je ze terug kunt zetten.
      hiddenCandidates: hiddenCandidates.results || [],
      ratings: ratings.results || [],
      choices: choices.results || [],
      notes: notes.results || [],
      routes: routes.results || [],
      routeMeasures: routeMeasures.results || [],
      walks: walks.results || [],
      // Wie de Strava-import mag gebruiken: één account, vastgelegd als id.
      canImportWalks: Boolean(importOwner) && importOwner === user.sub,
      tips: tips.results || [],
      changes: (changes.results || []).map((c) => ({ ...c, isNew: Number(c.id) > lastSeen })),
      // Een bericht over een editie die al geweest is hoort niet in de planning,
      // ook niet als het al in de lijst stond: de recensies van OOR en 3voor12
      // over Lowlands 2026 noemen vaak geen jaartal in de titel.
      news: visibleNews,
      newsSources: newsSourcesState,
      // De officiële verkoopdatum uit het nieuws van lowlands.nl zelf, zodat de
      // kaart vanzelf van "geschat" naar "bevestigd" gaat. null = nog niets.
      sale,
      ticketUrl,
      newsAlerts: (alerts.results || []).map((a) => ({ ...a, isNew: Number(a.id) > lastSeenAlert })),
      joinCode: JOIN_CODE,
      // De tent: één punt voor jullie samen, of null als hij nog niet is vastgelegd.
      tent,
      mapCalibration: await mapCalibration(env),
      serverTime: now(),
    },
    200,
  )
}

// De sprong van GESCHAT naar BEVESTIGD is één bel: dezelfde planner-bel als bij
// kaartverkoopnieuws, maar gekoppeld aan het officiële bericht waar de datum uit
// komt. `sale_confirmed_alert` onthoudt dat de bel geweest is, zodat een
// volgende stand of verversing stil blijft. Heeft dat bericht al een bel (omdat
// het ook als kaartverkoopnieuws binnenkwam), dan komt er geen tweede.
async function alertSaleConfirmed(env, sale) {
  if (!sale || !sale.date || !sale.link) return
  if (await setting(env, 'sale_confirmed_alert')) return
  const row = await env.DB.prepare('SELECT id FROM news WHERE source_url = ?').bind(sale.link).first()
  if (!row) return
  await env.DB.prepare(
    `INSERT INTO news_alerts (news_id, user_id, created_at)
     SELECT ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM news_alerts WHERE news_id = ? AND user_id = ?)`,
  )
    .bind(row.id, PLANNER_ALERT_USER, now(), row.id, PLANNER_ALERT_USER)
    .run()
  await setSetting(env, 'sale_confirmed_alert', String(row.id))
}

async function join(env, user, data) {
  const code = String(data.code || '').trim().toLowerCase()
  if (code !== JOIN_CODE) return json({ error: 'Onjuiste huiscode' }, 403)
  const name = cleanName(data.name)
  if (!name) return json({ error: 'Vul je naam in' }, 400)

  const existing = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(user.sub).first()
  if (existing) {
    await env.DB.prepare('UPDATE users SET name = ? WHERE id = ?').bind(name, user.sub).run()
  } else {
    await env.DB.prepare('INSERT INTO users (id, name, joined_at, last_seen_change) VALUES (?, ?, ?, 0)')
      .bind(user.sub, name, now())
      .run()
  }
  return json({ ok: true, name })
}

async function profile(env, user, data) {
  const me = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(user.sub).first()
  if (!me) return json({ error: 'Join required' }, 403)
  const name = cleanName(data.name)
  if (!name) return json({ error: 'Vul je naam in' }, 400)
  await env.DB.prepare('UPDATE users SET name = ? WHERE id = ?').bind(name, user.sub).run()
  return json({ ok: true, name })
}

// Waar je staat: bij een podium of op de camping. Hiermee heeft het
// vertrekadvies ook bij het eerste optreden van de dag een vertrekpunt, in
// plaats van te moeten raden. Per account, want jullie staan niet altijd samen.
// Een plek op de kaart zetten: wc, ehbo, eten, kraam of afspreekplek. De tik
// komt als kaartpixel binnen, in dezelfde wereld als de podia, zodat de afstand
// met dezelfde schaal en 3 km/u gaat. De id mag van de app komen (dan kan een
// plek die offline is gezet dezelfde id houden); anders maken we er een.
async function addSpot(env, user, data) {
  const me = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(user.sub).first()
  if (!me) return json({ error: 'Join required' }, 403)

  const kind = spotKind(data && data.kind)
  if (!kind) return json({ error: 'Onbekend soort plek' }, 400)
  const x = Number(data.x)
  const y = Number(data.y)
  if (!insideMap(x, y)) return json({ error: 'Die plek ligt buiten de kaart' }, 400)

  const name = String(data.name || '').trim().slice(0, 40) || kind.label
  const given = String(data.id || '')
  const id = /^spot-[0-9a-z-]{8,}$/i.test(given) ? given : `spot-${crypto.randomUUID()}`
  const stamp = now()

  try {
    await env.DB.prepare('INSERT INTO spots (id, name, kind, x, y, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(id, name, kind.id, Math.round(x), Math.round(y), user.sub, stamp)
      .run()
  } catch {
    // Dezelfde plek nog eens versturen (bijvoorbeeld uit de wachtrij): geen tweede rij.
    return json({ ok: true, duplicate: true, id })
  }
  return json({ ok: true, spot: { id, name, kind: kind.id, x: Math.round(x), y: Math.round(y), created_at: stamp } })
}

// Een plek weghalen. Iedereen mag dat: het is gedeelde kaart, net als de afstanden.
async function removeSpot(env, user, data) {
  const me = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(user.sub).first()
  if (!me) return json({ error: 'Join required' }, 403)

  const id = String((data && data.id) || '')
  if (!id) return json({ error: 'Onbekende plek' }, 400)
  const row = await env.DB.prepare('SELECT id FROM spots WHERE id = ?').bind(id).first()
  if (!row) return json({ error: 'Plek niet gevonden' }, 404)
  await env.DB.prepare('DELETE FROM spots WHERE id = ?').bind(id).run()
  return json({ ok: true })
}

async function setHere(env, user, data) {
  const me = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(user.sub).first()
  if (!me) return json({ error: 'Join required' }, 403)

  const raw = String(data.here == null ? '' : data.here).trim()
  // Een podium of een van de vaste plekken; verder niets.
  if (raw && !EXTRA_PLACE_IDS.includes(raw)) {
    const stage = await env.DB.prepare('SELECT id FROM stages WHERE id = ?').bind(raw).first()
    if (!stage) return json({ error: 'Onbekende plek' }, 404)
  }
  await env.DB.prepare('UPDATE users SET here = ? WHERE id = ?').bind(raw || null, user.sub).run()
  return json({ ok: true, here: raw || null })
}

// De tent: één gedeeld punt op de camping, vastgelegd met een gps-meting. Jullie
// slapen in dezelfde tent, dus één punt voor allebei; de laatste vastlegging
// wint. De nauwkeurigheid gaat mee naar de app, zodat die eerlijk kan zijn over
// "binnen 5 meter" in plaats van te doen alsof een meting van 40 m exact is.
async function setTent(env, user, data) {
  const me = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(user.sub).first()
  if (!me) return json({ error: 'Join required' }, 403)

  if (data && data.remove) {
    await setSetting(env, 'tent', '')
    return json({ ok: true, tent: null })
  }

  const lat = Number(data.lat)
  const lon = Number(data.lon)
  const accuracy = Number(data.accuracy)
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) return json({ error: 'Onbekende plek' }, 400)
  if (!Number.isFinite(lon) || lon < -180 || lon > 180) return json({ error: 'Onbekende plek' }, 400)
  if (!Number.isFinite(accuracy) || accuracy <= 0 || accuracy > 200) {
    return json({ error: 'De gps-meting is te onnauwkeurig om de tent vast te leggen' }, 400)
  }

  const tent = { lat, lon, accuracy: Math.ceil(accuracy), by: user.sub, updated_at: now() }
  await setSetting(env, 'tent', JSON.stringify(tent))
  return json({ ok: true, tent })
}

async function rate(env, user, data) {
  const me = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(user.sub).first()
  if (!me) return json({ error: 'Join required' }, 403)

  const actId = String(data.actId || '')
  const score = Number(data.score)
  if (!actId) return json({ error: 'actId ontbreekt' }, 400)
  if (!Number.isInteger(score) || score < 0 || score > 5) return json({ error: 'Ongeldige score' }, 400)

  const act = await env.DB.prepare('SELECT id FROM acts WHERE id = ?').bind(actId).first()
  if (!act) return json({ error: 'Onbekende act' }, 404)

  const note = typeof data.note === 'string' ? data.note.slice(0, 280) : null

  if (score === 0) {
    await env.DB.prepare('DELETE FROM ratings WHERE user_id = ? AND act_id = ?').bind(user.sub, actId).run()
  } else {
    await env.DB.prepare(
      `INSERT INTO ratings (user_id, act_id, score, note, updated_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (user_id, act_id) DO UPDATE SET score = excluded.score, note = excluded.note, updated_at = excluded.updated_at`,
    )
      .bind(user.sub, actId, score, note, now())
      .run()
  }
  return json({ ok: true })
}

// Notitie per gebruiker per act. Los van de beoordeling, zodat een notitie
// blijft staan als iemand zijn score nog niet heeft gezet of weer wist.
async function setNote(env, user, data) {
  const me = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(user.sub).first()
  if (!me) return json({ error: 'Join required' }, 403)

  const actId = String(data.actId || '')
  const act = await env.DB.prepare('SELECT id FROM acts WHERE id = ?').bind(actId).first()
  if (!act) return json({ error: 'Onbekende act' }, 404)

  const note = String(data.note || '').trim().slice(0, 280)
  if (!note) {
    await env.DB.prepare('DELETE FROM notes WHERE user_id = ? AND act_id = ?').bind(user.sub, actId).run()
  } else {
    await env.DB.prepare(
      `INSERT INTO notes (user_id, act_id, note, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (user_id, act_id) DO UPDATE SET note = excluded.note, updated_at = excluded.updated_at`,
    )
      .bind(user.sub, actId, note, now())
      .run()
  }
  return json({ ok: true, note })
}

// Gedeelde keuze per optreden: samen, een van beiden alleen, apart of overslaan.
const CHOICE_STATUS = new Set(['', 'samen', 'eric', 'guusje', 'apart', 'overslaan'])

async function setChoice(env, user, data) {
  const me = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(user.sub).first()
  if (!me) return json({ error: 'Join required' }, 403)

  const actId = String(data.actId || '')
  const status = String(data.status || '')
  if (!CHOICE_STATUS.has(status)) return json({ error: 'Onbekende keuze' }, 400)

  const act = await env.DB.prepare('SELECT id FROM acts WHERE id = ?').bind(actId).first()
  if (!act) return json({ error: 'Onbekende act' }, 404)

  if (!status) {
    await env.DB.prepare('DELETE FROM choices WHERE act_id = ?').bind(actId).run()
  } else {
    await env.DB.prepare(
      `INSERT INTO choices (act_id, status, updated_by, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (act_id) DO UPDATE SET status = excluded.status, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
    )
      .bind(actId, status, user.sub, now())
      .run()
  }
  return json({ ok: true, status })
}

// Looptijd tussen twee podia, door de gebruikers zelf ingesteld. Zonder 
// ingevulde tijd blijft de app eerlijk: dan is de overstap onbekend.
async function setRoute(env, user, data) {
  const me = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(user.sub).first()
  if (!me) return json({ error: 'Join required' }, 403)

  const from = String(data.from || '')
  const to = String(data.to || '')
  // De invoer is de afstand; de looptijd volgt uit 3 km/u, dus 50 meter per minuut.
  const givenMeters = Number(data.meters)
  const givenMinutes = Number(data.minutes)
  let meters
  if (Number.isFinite(givenMeters) && givenMeters > 0) meters = Math.round(givenMeters / 10) * 10
  else if (Number.isFinite(givenMinutes) && givenMinutes > 0) meters = Math.round(givenMinutes * 50)
  if (!from || !to || from === to) return json({ error: 'Kies twee verschillende podia' }, 400)
  if (!Number.isInteger(meters) || meters < 10 || meters > 3000) return json({ error: 'Afstand moet tussen 10 en 3000 meter zijn' }, 400)
  const minutes = Math.max(1, Math.round(meters / 50))
  // 'klok' betekent: op het terrein gemeten met de loopklok. Zulke metingen
  // tellen net als zelf ingevulde afstanden, maar blijven herkenbaar.
  const source = data.source === 'klok' ? 'klok' : 'zelf'

  // De vaste plekken (camping, tent, ingang) doen mee als plek: van de tent naar
  // de ingang is ook een afstand die je zelf meet, en het vertrekadvies telt die
  // stukken op. Alleen wat geen podium en geen vaste plek is, is fout.
  const stages = [from, to].filter((place) => !EXTRA_PLACE_IDS.includes(place))
  const known = stages.length
    ? await env.DB.prepare(`SELECT id FROM stages WHERE id IN (${stages.map(() => '?').join(', ')})`)
        .bind(...stages)
        .all()
    : { results: [] }
  if ((known.results || []).length !== stages.length) return json({ error: 'Onbekend podium' }, 404)

  const [a, b] = [from, to].sort()
  const id = `${a}|${b}`
  // Het tijdstip van de meting (toen de klok liep), niet per se het moment van
  // opslaan: zonder bereik kan dat uren later zijn.
  const stamp = data.measuredAt && !Number.isNaN(Date.parse(data.measuredAt)) ? new Date(data.measuredAt).toISOString() : now()
  const summary = await recordMeasure(env, from, to, meters, source, stamp, user.sub)
  return json({ ok: true, id, ...summary })
}

// Elke meting apart bewaren en daarna de mediaan van alle metingen van dat stuk
// als geldende afstand zetten. Eén misklik verandert de mediaan nauwelijks, en
// met een nieuwe meting erbij zet je hem weer recht.
async function recordMeasure(env, from, to, meters, source, measuredAt, userId) {
  const [a, b] = [from, to].sort()
  const pair = `${a}|${b}`
  await env.DB.prepare(
    `INSERT INTO route_measures (pair, from_stage, to_stage, meters, minutes, source, measured_at, user_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(pair, a, b, meters, Math.max(1, Math.round(meters / 50)), source, measuredAt, userId || null)
    .run()
  return await recomputeRoute(env, a, b)
}

// De mediaan van alle metingen van een stuk, of null als er geen metingen zijn.
// De rijen die de app leest (routes) blijven hetzelfde, met `measures` erbij
// zodat de app kan zeggen hoeveel metingen erachter zitten.
async function recomputeRoute(env, from, to) {
  const [a, b] = [from, to].sort()
  const pair = `${a}|${b}`
  const rows = await env.DB.prepare('SELECT meters, source FROM route_measures WHERE pair = ?').bind(pair).all()
  const list = rows.results || []
  const meters = medianMeters(list.map((row) => row.meters))
  if (meters == null) return null
  const minutes = Math.max(1, Math.round(meters / 50))
  const source = measureSource(list.map((row) => row.source))
  await upsertRoute(env, a, b, minutes, meters, source, list.length)
  return { meters, minutes, measures: list.length, source }
}

// Wie mag wandelingen importeren? Dat staat vast in de database als account-id,
// niet als naam: een naam kun je wijzigen, een account-id niet. De eerste die
// claimt is de eigenaar; daarna kan alleen dat account importeren, ook als een
// ander de knop zou vinden.
async function walksOwner(env) {
  const stored = await setting(env, 'walks_owner')
  if (stored) return stored
  // Nog niemand geclaimd: de eigenaar is het account dat als eerste bij het huis
  // kwam, en dat leggen we meteen vast. Een account-id verandert niet; een naam
  // kan iedereen aanpassen. Wie later binnenkomt, kan het niet overnemen.
  const first = await env.DB.prepare('SELECT id FROM users ORDER BY joined_at, id LIMIT 1').first()
  if (!first || !first.id) return null
  await setSetting(env, 'walks_owner', first.id)
  return first.id
}

async function claimWalks(env, user) {
  const me = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(user.sub).first()
  if (!me) return json({ error: 'Join required' }, 403)
  const current = await walksOwner(env)
  if (current && current !== user.sub) return json({ error: 'De import hoort al bij een ander account' }, 403)
  await setSetting(env, 'walks_owner', user.sub)
  return json({ ok: true, owner: user.sub })
}

// Een gelopen wandeling uit een gps-bestand (Strava of een andere app). De app
// leest thuis tijd en afstand uit de GPX; hier komt alleen de samenvatting
// binnen. De tijd gaat als eigen meting de overstap in, net als de loopklok, en
// de afstand blijft staan voor het gelopen-totaal van die persoon.
async function addWalk(env, user, data) {
  const me = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(user.sub).first()
  if (!me) return json({ error: 'Join required' }, 403)
  if ((await walksOwner(env)) !== user.sub) return json({ error: 'De import hoort bij een ander account' }, 403)

  const from = String(data.from || '')
  const to = String(data.to || '')
  if (!from || !to || from === to) return json({ error: 'Kies twee verschillende podia' }, 400)

  const seconds = Math.round(Number(data.seconds))
  const meters = Math.round(Number(data.meters))
  const rawStart = String(data.startedAt || '')
  if (!Number.isFinite(seconds) || seconds < 15 || seconds > 6 * 3600) {
    return json({ error: 'Looptijd moet tussen 15 seconden en 6 uur zijn' }, 400)
  }
  if (!Number.isFinite(meters) || meters < 10 || meters > 12000) {
    return json({ error: 'Afstand moet tussen 10 meter en 12 kilometer zijn' }, 400)
  }
  if (Number.isNaN(Date.parse(rawStart))) return json({ error: 'Onbekende starttijd' }, 400)
  // Eén vorm voor het tijdstip, zodat de wandeling en haar meting dezelfde
  // sleutel houden als je hem later weghaalt.
  const startedAt = new Date(rawStart).toISOString()

  const known = await env.DB.prepare('SELECT id FROM stages WHERE id IN (?, ?)').bind(from, to).all()
  if ((known.results || []).length !== 2) return json({ error: 'Onbekend podium' }, 404)

  // Hetzelfde bestand nog eens importeren is dezelfde wandeling: niets dubbel
  // tellen en de overstap niet opnieuw overschrijven.
  const fingerprint = `${startedAt}|${seconds}|${meters}`
  const existing = await env.DB.prepare('SELECT id FROM walks WHERE user_id = ? AND fingerprint = ?')
    .bind(user.sub, fingerprint)
    .first()
  if (existing) return json({ ok: true, duplicate: true, id: existing.id })

  const minutes = Math.max(1, Math.round(seconds / 60))
  try {
    await env.DB.prepare(
      'INSERT INTO walks (user_id, from_stage, to_stage, meters, seconds, started_at, created_at, fingerprint) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(user.sub, from, to, meters, seconds, startedAt, now(), fingerprint)
      .run()
  } catch {
    // Twee keer tegelijk geïmporteerd: de unieke index vangt het alsnog af.
    return json({ ok: true, duplicate: true })
  }

  // De overstap zelf rekent met de gemeten tijd; de afstand die daarbij hoort
  // is die van 3 km/u, zodat het vertrekadvies dezelfde minuten geeft.
  await recordMeasure(env, from, to, minutes * 50, 'gpx', new Date(startedAt).toISOString(), user.sub)

  return json({ ok: true, minutes, meters, seconds, from, to })
}

async function upsertRoute(env, from, to, minutes, meters, source, measures = 0) {
  const [a, b] = [from, to].sort()
  await env.DB.prepare(
    `INSERT INTO routes (id, from_stage, to_stage, minutes, meters, updated_at, source, measures) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET minutes = excluded.minutes, meters = excluded.meters, source = excluded.source, updated_at = excluded.updated_at, measures = excluded.measures`,
  )
    .bind(`${a}|${b}`, a, b, minutes, meters, now(), source, measures)
    .run()
}

// Een verkeerd geïmporteerde wandeling weghalen. De overstap gaat terug naar
// wat er nog is: een andere wandeling voor hetzelfde stuk, anders de afstand van
// de kaart, en anders helemaal geen meting — geen verzonnen tijd.
async function removeWalk(env, user, data) {
  const me = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(user.sub).first()
  if (!me) return json({ error: 'Join required' }, 403)
  if ((await walksOwner(env)) !== user.sub) return json({ error: 'De import hoort bij een ander account' }, 403)

  const id = Number(data.id)
  if (!Number.isInteger(id) || id <= 0) return json({ error: 'Onbekende wandeling' }, 400)

  const walk = await env.DB.prepare('SELECT * FROM walks WHERE id = ? AND user_id = ?').bind(id, user.sub).first()
  if (!walk) return json({ error: 'Wandeling niet gevonden' }, 404)
  await env.DB.prepare('DELETE FROM walks WHERE id = ?').bind(id).run()

  const [a, b] = [walk.from_stage, walk.to_stage].sort()
  // De meting van deze wandeling weghalen en de mediaan van de rest opnieuw
  // bepalen: één verkeerde import mag de overstap niet blijven bepalen.
  await env.DB.prepare('DELETE FROM route_measures WHERE pair = ? AND source = ? AND measured_at = ?')
    .bind(`${a}|${b}`, 'gpx', walk.started_at)
    .run()
  const summary = await recomputeRoute(env, a, b)
  const seed = SEED_ROUTES.find(([routeId]) => routeId === `${a}|${b}`)

  if (summary) {
    return json({ ok: true, route: summary.source, minutes: summary.minutes, measures: summary.measures })
  }
  if (seed) {
    await upsertRoute(env, a, b, seed[4], seed[3], 'kaart')
    return json({ ok: true, route: 'kaart' })
  }
  await env.DB.prepare('DELETE FROM routes WHERE id = ?').bind(`${a}|${b}`).run()
  return json({ ok: true, route: null })
}

// Vergelijkt de afstanden die jullie zelf hebben ingevuld met de berekende
// waarden uit de plattegrond, zodat je ziet waar de kaart niet klopt.
async function checkRoutes(env, user) {
  const me = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(user.sub).first()
  if (!me) return json({ error: 'Join required' }, 403)

  const rows = await env.DB.prepare('SELECT * FROM routes').all()
  const scale = Number(await setting(env, 'map_scale')) || 1
  const positions = positionsWith(await mapOffsets(env))
  const map = new Map(
    SEED_ROUTES.map(([id, from, to]) => [id, { from, to, meters: mapMetersFor(positions, scale, from, to) }]),
  )
  const out = (rows.results || [])
    .filter((r) => map.has(r.id) && r.meters != null && r.source !== 'kaart')
    .map((r) => {
      const m = map.get(r.id)
      const userMeters = Number(r.meters)
      const diff = userMeters - m.meters
      return {
        id: r.id,
        from: m.from,
        to: m.to,
        userMeters,
        mapMeters: m.meters,
        diff,
        pct: m.meters ? Math.round((diff / m.meters) * 100) : 0,
      }
    })
    .sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct))

  return json({ rows: out, checked: out.length })
}

// Herijkt de schaal van de kaart met álle zelf gemeten afstanden samen: één
// kleinste-kwadratenfactor die de metingen zo goed mogelijk volgt. De podia
// blijven staan waar de kaart ze tekent; alleen de meters per pixel schuiven.
async function calibrateRoutes(env, user) {
  const me = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(user.sub).first()
  if (!me) return json({ error: 'Join required' }, 403)

  const rows = await env.DB.prepare('SELECT * FROM routes').all()
  const seed = new Map(SEED_ROUTES.map(([id, from, to, meters]) => [id, { from, to, meters }]))
  const measured = (rows.results || []).filter((r) => seed.has(r.id) && r.meters != null && r.source !== 'kaart')
  if (measured.length < 3) {
    return json({ error: 'Er zijn minstens drie zelf gemeten afstanden nodig om te herijken' }, 400)
  }

  // Zoek de schaal die zoveel mogelijk metingen tegelijk verklaart. Eén typefout
  // (290 in plaats van 2900 meter) mag de rest niet scheeftrekken, en met weinig
  // metingen is een mediaan daar te zwak voor: elke meting is een kandidaat en
  // degene met de meeste medestanders wint.
  const round4 = (value) => Math.round(value * 10000) / 10000
  const inliersAt = (candidate) =>
    measured.filter((r) => {
      const expected = seed.get(r.id).meters * candidate
      return Math.abs(Number(r.meters) - expected) <= Math.max(0.4 * expected, 50)
    })
  let best = []
  for (const r of measured) {
    const inliers = inliersAt(Number(r.meters) / seed.get(r.id).meters)
    if (inliers.length > best.length) best = inliers
  }
  // Met minder dan drie medestanders valt er niets meer te fitten: dan wegen
  // alle metingen mee en beslist de grens hieronder of het antwoord zin heeft.
  const used = best.length >= 3 ? best : measured
  const excluded = measured.filter((r) => !used.includes(r))

  const leastSquares = (list) => {
    let sumUserTimesMap = 0
    let sumMapSquared = 0
    for (const r of list) {
      const m = seed.get(r.id).meters
      sumUserTimesMap += Number(r.meters) * m
      sumMapSquared += m * m
    }
    return round4(sumUserTimesMap / sumMapSquared)
  }

  const scale = leastSquares(used)
  if (!(scale >= 0.6 && scale <= 1.6)) {
    return json({ error: 'De metingen spreken elkaar te veel tegen om één schaal te kiezen' }, 400)
  }

  const oldScale = Number(await setting(env, 'map_scale')) || 1
  const positions = positionsWith(await mapOffsets(env))
  const pct = (userMeters, mapMeters) => (mapMeters ? Math.round(((userMeters - mapMeters) / mapMeters) * 100) : 0)
  const pairs = used.map((r) => {
    const s = seed.get(r.id)
    const userMeters = Number(r.meters)
    const mapBefore = Math.round(s.meters * oldScale)
    const mapAfter = Math.round(s.meters * scale)
    return {
      id: r.id,
      from: s.from,
      to: s.to,
      userMeters,
      mapBefore,
      mapAfter,
      pctBefore: pct(userMeters, mapBefore),
      pctAfter: pct(userMeters, mapAfter),
    }
  })

  // Alleen overstappen die uit de kaart komen schuiven mee; eigen meters blijven staan.
  const statements = (rows.results || [])
    .filter((r) => r.source === 'kaart' && seed.has(r.id) && r.meters != null)
    .map((r) => {
      const meters = mapMetersFor(positions, scale, seed.get(r.id).from, seed.get(r.id).to)
      return env.DB.prepare('UPDATE routes SET meters = ?, minutes = ? WHERE id = ?').bind(
        meters,
        Math.max(1, Math.round(meters / 50)),
        r.id,
      )
    })
  for (let i = 0; i < statements.length; i += 50) await env.DB.batch(statements.slice(i, i + 50))
  await setSetting(env, 'map_scale', String(scale))

  const meanAbs = (key) => Math.round(pairs.reduce((sum, p) => sum + Math.abs(p[key]), 0) / pairs.length)
  const maxAbs = (key) => pairs.reduce((max, p) => Math.max(max, Math.abs(p[key])), 0)

  // Alleen een echte wijziging wordt bewaard: herijken met dezelfde metingen
  // hoort de "laatst herijkt"-regel niet opnieuw te zetten.
  const changed = Math.abs(scale - oldScale) >= 0.005
  if (changed) {
    const history = await mapCalibration(env)
    history.scale = {
      at: now(),
      used: used.length,
      value: scale,
      meanAbsAfter: meanAbs('pctAfter'),
      changed,
    }
    await setSetting(env, 'map_calibration', JSON.stringify(history))
  }

  return json({
    ok: true,
    scale,
    before: oldScale,
    changed: Math.abs(scale - oldScale) >= 0.005,
    used: used.length,
    excluded: excluded.map((r) => {
      const s = seed.get(r.id)
      return {
        id: r.id,
        from: s.from,
        to: s.to,
        userMeters: Number(r.meters),
        mapMeters: Math.round(s.meters * scale),
      }
    }),
    updated: statements.length,
    pairs: pairs.sort((a, b) => Math.abs(b.pctAfter) - Math.abs(a.pctAfter)),
    meanAbsBefore: meanAbs('pctBefore'),
    meanAbsAfter: meanAbs('pctAfter'),
    maxAbsBefore: maxAbs('pctBefore'),
    maxAbsAfter: maxAbs('pctAfter'),
  })
}

// Herijkt de positie van één podium met de metingen van dat podium tegen de
// andere. De schaal blijft staan; alleen dit podium schuift, en niet verder dan
// de kaart toelaat.
async function calibratePosition(env, user, data) {
  const me = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(user.sub).first()
  if (!me) return json({ error: 'Join required' }, 403)

  const stage = String(data.stage || '')
  if (!BASE_POSITIONS.has(stage)) return json({ error: 'Onbekend podium' }, 404)

  const rows = await env.DB.prepare('SELECT * FROM routes').all()
  const scale = Number(await setting(env, 'map_scale')) || 1
  const offsets = await mapOffsets(env)
  const positions = positionsWith(offsets)
  const current = positions.get(stage)

  const measured = (rows.results || []).filter((r) => {
    if (r.meters == null || r.source === 'kaart') return false
    const [a, b] = String(r.id).split('|')
    return (a === stage || b === stage) && BASE_POSITIONS.has(a) && BASE_POSITIONS.has(b)
  })
  if (measured.length < 3) {
    return json({ error: 'Er zijn minstens drie eigen metingen vanaf dit podium nodig' }, 400)
  }

  // De metingen zijn echte meters; de meetkunde staat in kaartmeters.
  const targets = measured.map((r) => {
    const [a, b] = String(r.id).split('|')
    const other = a === stage ? b : a
    const pos = positions.get(other)
    return { row: r, other, x: pos.x, y: pos.y, distance: Number(r.meters) / scale, meters: Number(r.meters) }
  })

  const fit = (list) => solvePosition(current, list.map((t) => ({ x: t.x, y: t.y, distance: t.distance })))
  const residual = (position, t) => Math.hypot(position.x - t.x, position.y - t.y) - t.distance
  const tolerance = (t) => Math.max(0.4 * t.distance, 50 / scale)

  let position = fit(targets)
  if (!position) return json({ error: 'De metingen zijn te onvolledig om een positie te bepalen' }, 400)

  // Zelfde bescherming als bij de schaal: één typefout mag de rest niet
  // meeslepen, en wat overblijft moet nog steeds drie metingen zijn.
  const kept = targets.filter((t) => Math.abs(residual(position, t)) <= tolerance(t))
  let used = targets
  let excluded = []
  if (kept.length >= 3 && kept.length < targets.length) {
    const refit = fit(kept)
    if (refit) {
      position = refit
      used = kept
      excluded = targets.filter((t) => !kept.includes(t))
    }
  }

  const moved = Math.hypot(position.x - current.x, position.y - current.y)
  if (!(moved <= 250)) {
    return json({ error: 'De metingen wijzen te ver buiten de kaart om dit podium te verplaatsen' }, 400)
  }

  const pct = (userMeters, mapMeters) => (mapMeters ? Math.round(((userMeters - mapMeters) / mapMeters) * 100) : 0)
  const pairs = used.map((t) => {
    const mapBefore = Math.round(Math.hypot(current.x - t.x, current.y - t.y) * scale)
    const mapAfter = Math.round(Math.hypot(position.x - t.x, position.y - t.y) * scale)
    return {
      id: t.row.id,
      from: stage,
      to: t.other,
      userMeters: t.meters,
      mapBefore,
      mapAfter,
      pctBefore: pct(t.meters, mapBefore),
      pctAfter: pct(t.meters, mapAfter),
    }
  })

  const base = BASE_POSITIONS.get(stage)
  const nextOffsets = {
    ...offsets,
    [stage]: [Math.round((position.x - base.x) * 100) / 100, Math.round((position.y - base.y) * 100) / 100],
  }
  await setSetting(env, 'map_positions', JSON.stringify(nextOffsets))

  // Alle kaartafstanden die dit podium raken opnieuw doorrekenen; de rest blijft.
  const nextPositions = positionsWith(nextOffsets)
  const statements = (rows.results || [])
    .filter((r) => r.source === 'kaart' && String(r.id).split('|').includes(stage))
    .map((r) => {
      const [a, b] = String(r.id).split('|')
      const meters = mapMetersFor(nextPositions, scale, a, b)
      return env.DB.prepare('UPDATE routes SET meters = ?, minutes = ? WHERE id = ?').bind(
        meters,
        Math.max(1, Math.round(meters / 50)),
        r.id,
      )
    })
  for (let i = 0; i < statements.length; i += 50) await env.DB.batch(statements.slice(i, i + 50))

  const meanAbs = (key) => Math.round(pairs.reduce((sum, p) => sum + Math.abs(p[key]), 0) / pairs.length)
  const maxAbs = (key) => pairs.reduce((max, p) => Math.max(max, Math.abs(p[key])), 0)

  if (moved >= 1) {
    const history = await mapCalibration(env)
    history.positions = { ...(history.positions || {}) }
    history.positions[stage] = {
      at: now(),
      used: used.length,
      movedMeters: Math.round(moved),
      changed: true,
    }
    await setSetting(env, 'map_calibration', JSON.stringify(history))
  }

  return json({
    ok: true,
    stage,
    movedMeters: Math.round(moved),
    changed: moved >= 1,
    used: used.length,
    excluded: excluded.map((t) => ({
      id: t.row.id,
      from: stage,
      to: t.other,
      userMeters: t.meters,
      mapMeters: Math.round(Math.hypot(position.x - t.x, position.y - t.y) * scale),
    })),
    updated: statements.length,
    pairs: pairs.sort((a, b) => Math.abs(b.pctAfter) - Math.abs(a.pctAfter)),
    meanAbsBefore: meanAbs('pctBefore'),
    meanAbsAfter: meanAbs('pctAfter'),
    maxAbsBefore: maxAbs('pctBefore'),
    maxAbsAfter: maxAbs('pctAfter'),
  })
}

// Soort optreden. Staat op de act zelf, dus jullie zien en wijzigen hetzelfde.
const ACT_KINDS = new Set([
  'muziek',
  'comedie',
  'wetenschap',
  'theater-dans',
  'film',
  'kunst',
  'specials',
  'talks',
  'literatuur',
  'onbekend',
])

async function setActKind(env, user, data) {
  const me = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(user.sub).first()
  if (!me) return json({ error: 'Join required' }, 403)

  const actId = String(data.actId || '')
  const kind = String(data.kind || '')
  if (!ACT_KINDS.has(kind)) return json({ error: 'Onbekend soort optreden' }, 400)

  const act = await env.DB.prepare('SELECT id FROM acts WHERE id = ?').bind(actId).first()
  if (!act) return json({ error: 'Onbekende act' }, 404)

  await env.DB.prepare('UPDATE acts SET kind = ?, updated_at = ? WHERE id = ?').bind(kind, now(), actId).run()
  return json({ ok: true, kind })
}

// Een tip is een kort bericht van jou aan je maatje over één act. Er is één
// ontvanger: de app is voor jullie tweeën.
async function sendTip(env, user, data) {
  const me = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(user.sub).first()
  if (!me) return json({ error: 'Join required' }, 403)

  const actId = String(data.actId || '')
  const act = await env.DB.prepare('SELECT id, name FROM acts WHERE id = ?').bind(actId).first()
  if (!act) return json({ error: 'Onbekende act' }, 404)

  const other = await env.DB.prepare('SELECT id FROM users WHERE id <> ? ORDER BY joined_at LIMIT 1')
    .bind(user.sub)
    .first()
  if (!other) return json({ error: 'Guusje doet nog niet mee' }, 400)

  const message = String(data.message || '').trim().slice(0, 200)
  if (!message) return json({ error: 'Schrijf eerst een tip' }, 400)

  await env.DB.prepare('INSERT INTO tips (from_user, to_user, act_id, message, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(user.sub, other.id, actId, message, now())
    .run()
  return json({ ok: true })
}

// Gelezen markeren: per act (als je het detailpaneel opent) of alles in één keer.
async function readTips(env, user, data) {
  const actId = String(data.actId || '')
  const stamp = now()
  if (actId) {
    await env.DB.prepare('UPDATE tips SET read_at = ? WHERE to_user = ? AND act_id = ? AND read_at IS NULL')
      .bind(stamp, user.sub, actId)
      .run()
  } else {
    await env.DB.prepare('UPDATE tips SET read_at = ? WHERE to_user = ? AND read_at IS NULL')
      .bind(stamp, user.sub)
      .run()
  }
  return json({ ok: true })
}

async function markSeen(env, user, data) {
  const upTo = Number(data.upTo)
  if (!Number.isInteger(upTo) || upTo < 0) return json({ error: 'Ongeldige waarde' }, 400)
  await env.DB.prepare('UPDATE users SET last_seen_change = MAX(last_seen_change, ?) WHERE id = ?')
    .bind(upTo, user.sub)
    .run()
  return json({ ok: true })
}

async function exportAll(env) {
  const [festival, stages, users, acts, ratings, notes, choices, routes, changes, news, newsAlerts, tips] = await Promise.all([
    env.DB.prepare('SELECT * FROM festival').all(),
    env.DB.prepare('SELECT * FROM stages ORDER BY sort').all(),
    env.DB.prepare('SELECT id, name FROM users').all(),
    env.DB.prepare('SELECT * FROM acts ORDER BY day, start_min').all(),
    env.DB.prepare('SELECT * FROM ratings').all(),
    env.DB.prepare('SELECT * FROM notes ORDER BY updated_at').all(),
    env.DB.prepare('SELECT * FROM choices ORDER BY updated_at').all(),
    env.DB.prepare('SELECT * FROM routes ORDER BY minutes').all(),
    env.DB.prepare('SELECT * FROM changes ORDER BY id').all(),
    env.DB.prepare('SELECT * FROM news ORDER BY published_at DESC, created_at DESC').all(),
    env.DB.prepare('SELECT * FROM news_alerts ORDER BY id').all(),
    env.DB.prepare('SELECT * FROM tips ORDER BY id').all(),
  ])
  return json({
    exportedAt: now(),
    festival: festival.results,
    stages: stages.results,
    users: users.results,
    acts: acts.results,
    ratings: ratings.results,
    notes: notes.results,
    choices: choices.results,
    routes: routes.results,
    changes: changes.results,
    news: news.results,
    newsAlerts: newsAlerts.results,
    tips: tips.results,
  })
}

/* ------------------------------ nieuws & geruchten ------------------------- */

// Nieuwe berichten ophalen bij alle bronnen (officieel lowlands.nl, Festileaks,
// 3voor12, OOR, Festivalinfo) en alleen wat over Lowlands gaat bewaren, met de
// echte publicatiedatum, link en bronnaam. Zo doet de knop Ververs echt iets:
// hij laadt niet dezelfde lijst opnieuw, maar kijkt of er iets bij is.
//
// NEWS_FEED_URL en NEWS_SOURCES zijn testhaken: daarmee wijst een test de
// verversing naar een eigen feed of pagina in plaats van het echte internet.
function newsSources(env) {
  if (env.NEWS_SOURCES) {
    try {
      const list = JSON.parse(String(env.NEWS_SOURCES))
      if (Array.isArray(list) && list.length) {
        return list
          .map((source) => ({
            name: String(source.name || 'Bron').slice(0, 40),
            type: source.type === 'html' || source.type === 'ticketmaster' ? source.type : 'rss',
            official: Boolean(source.official),
            urls: (Array.isArray(source.urls) ? source.urls : [source.url]).filter(Boolean).map(String),
            sitemap: source.sitemap ? String(source.sitemap) : null,
          }))
          .filter((source) => source.urls.length)
      }
    } catch {
      // Ongeldige testhaak: gewoon de echte bronnen gebruiken.
    }
  }
  if (env.NEWS_FEED_URL) {
    return [{ name: 'Festileaks', type: 'rss', official: false, urls: [String(env.NEWS_FEED_URL)] }]
  }
  return SOURCES
}

async function refreshNews(env) {
  await syncNewsSeed(env)
  const today = now().slice(0, 10)
  const perSource = []
  let items = []
  let checked = 0
  let reached = false

  for (const source of newsSources(env)) {
    let found = []
    // Waarom een bron niets opleverde, als dat geen "niets nieuws" was. Elke
    // bron gebruikt dezelfde regel, zodat een dichte deur nooit als lege bron
    // doorgaat en de melding bij Ververs altijd dezelfde vorm heeft.
    let sourceError = null
    const fail = (reason) => {
      sourceError = `${source.name}: ${reason}`
    }
    // De officiële updates staan in HTML; de andere bronnen leveren RSS.
    if (source.type === 'html') {
      let reason = null
      try {
        const res = await fetch(source.urls[0], { headers: { accept: 'text/html' } })
        if (res.ok) {
          reached = true
          const cards = updateItems(await res.text(), today)
          checked += cards.length
          found = cards.slice(0, 6)
        } else {
          reason = `HTTP ${res.status}`
        }
      } catch {
        reason = 'niet bereikbaar'
      }
      // Terugval: levert de pagina geen enkel bericht meer op (bijvoorbeeld na
      // een restyling), dan komen de updates uit de sitemap, met de echte
      // lastmod-datums. Alleen dan — anders blijft de pagina de bron. Komt de
      // sitemap wel, dan is de bron gehoord en hoeft de fout van de pagina er
      // niet meer bij.
      if (!found.length && source.sitemap) {
        try {
          const res = await fetch(source.sitemap, { headers: { accept: 'application/xml, text/xml;q=0.9' } })
          if (res.ok) {
            reached = true
            const items = sitemapItems(await res.text())
            checked += items.length
            found = items
            reason = null
          }
        } catch {
          // Geen sitemap: dan blijft het bij wat de pagina opleverde.
        }
      }
      if (reason) fail(reason)
    } else if (source.type === 'ticketmaster') {
      // De concertenlijst achter de artiestpagina. Een 2027-event is nieuws,
      // ook als lowlands.nl nog niets zegt: daarom wordt zo'n bericht belangrijk
      // en belt de planner.
      try {
        const res = await fetch(source.urls[0], { headers: { accept: 'application/json' } })
        if (!res.ok) {
          fail(`HTTP ${res.status}`)
        } else {
          reached = true
          // `null` = geen leesbare JSON: een blokkade- of foutpagina.
          const events = ticketmasterItems(await res.text(), today)
          if (events === null) {
            fail('geen leesbare JSON')
          } else {
            checked += events.length
            found = events.slice(0, 4)
          }
        }
      } catch {
        fail('niet bereikbaar')
      }
    } else {
      // Eerst de eigen tagpagina van een bron, dan de brede feed als terugval.
      // Antwoordt er één, dan is de bron gehoord; mislukken ze allemaal, dan
      // komt de laatste reden bij de bron te staan.
      let reason = null
      let answered = false
      for (const url of source.urls) {
        try {
          const res = await fetch(url, { headers: { accept: 'application/rss+xml, application/xml;q=0.9, text/xml;q=0.8' } })
          if (!res.ok) {
            reason = `HTTP ${res.status}`
            continue
          }
          answered = true
          const xml = await res.text()
          reached = true
          checked += feedItems(xml).length
          found = lowlandsItems(xml, 8)
          if (found.length) break
        } catch {
          reason = 'niet bereikbaar'
        }
      }
      if (!answered) fail(reason || 'niet bereikbaar')
    }
    perSource.push({ name: source.name, found: found.length, ...(sourceError ? { error: sourceError } : {}) })
    items = items.concat(found.map((item) => ({ ...item, name: source.name, official: source.official })))
  }

  // Onthouden welke bronnen deze verversing werkelijk langsging, met de foutreden
  // erbij. De bronregel onder Nieuws leest dit, zodat hij niet kan afwijken van de
  // bronnen die de app kent.
  // Alleen de tijd en de foutredenen: de namen komen bij het lezen uit de
  // configuratie, dus die hoeven hier niet in.
  await setSetting(
    env,
    'news_sources_state',
    JSON.stringify({
      at: now(),
      sources: perSource.filter((source) => source.error).map((source) => ({ name: source.name, error: source.error })),
    }),
  )

  const error = reached ? null : 'De nieuwsbron is niet bereikbaar'

  // Nieuwste eerst over alle bronnen heen, en per verversing een bovengrens zodat
  // één lange feed niet in tientallen rijen verandert.
  items.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
  items = items.slice(0, 20)

  const existing = await env.DB.prepare('SELECT id, source_url FROM news').all()
  const known = new Set()
  for (const row of existing.results || []) {
    if (row.id) known.add(row.id)
    if (row.source_url) known.add(row.source_url)
  }

  const stamp = now()
  let added = 0
  let ticketAlerts = 0
  // Eén bel per onderwerp: de eerste keer dat er nieuws over de kaartverkoop
  // binnenkomt belt de planner. Later nieuws blijft belangrijk, maar belt niet
  // opnieuw — anders rinkelt de telefoon bij elke bron die hetzelfde meldt.
  let ticketAlerted = Boolean(await setting(env, 'ticket_sale_alert'))

  for (const item of items) {
    const id = newsIdFor(item.link)
    if (known.has(id) || known.has(item.link)) continue
    // Wat lowlands.nl zelf plaatst is nieuws; bij de andere bronnen bepaalt de
    // titel of het een gerucht is.
    const kind =
      item.kind === 'gerucht' || item.kind === 'nieuws'
        ? item.kind
        : item.official
          ? 'nieuws'
          : rumorTitle(item.title)
            ? 'gerucht'
            : 'nieuws'
    const ticket = item.sale === true || ticketSaleNews(item, { official: item.official })
    // De hrefs uit een update-kaart mee, zodat de verkooplink later niet
    // opnieuw uit de pagina gehaald hoeft te worden.
    const links = Array.isArray(item.links) && item.links.length ? JSON.stringify(item.links.slice(0, 8)) : null
    await env.DB.prepare(
      `INSERT INTO news (id, title, summary, kind, published_at, source_url, source_label, edition, links, important, flagged_by, flagged_at, added_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, 'feed', ?)`,
    )
      .bind(
        id,
        item.title.slice(0, 160),
        item.summary || null,
        kind,
        item.publishedAt,
        item.link,
        `${item.name}, ${dutchDate(item.publishedAt)}`,
        links,
        ticket ? 1 : 0,
        ticket ? PLANNER_ALERT_USER : null,
        ticket ? stamp : null,
        stamp,
      )
      .run()
    known.add(id)
    known.add(item.link)
    added += 1

    if (ticket && !ticketAlerted) {
      await env.DB.prepare('INSERT INTO news_alerts (news_id, user_id, created_at) VALUES (?, ?, ?)')
        .bind(id, PLANNER_ALERT_USER, stamp)
        .run()
      await setSetting(env, 'ticket_sale_alert', id)
      ticketAlerted = true
      ticketAlerts += 1
    }
  }

  return json({ ok: true, checked, added, ticketAlerts, error, sources: perSource })
}

// Nieuws toevoegen: titel is verplicht, een bron mag leeg zijn maar wordt dan ook
// niet als link getoond. Alleen http(s)-links, zodat er geen javascript: in de app komt.
async function addNews(env, user, data) {
  const me = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(user.sub).first()
  if (!me) return json({ error: 'Join required' }, 403)

  const title = String(data.title || '').trim().slice(0, 120)
  if (!title) return json({ error: 'Vul een titel in' }, 400)

  const kind = data.kind === 'gerucht' ? 'gerucht' : 'nieuws'
  const publishedAt = dateOnly(data.publishedAt) || now().slice(0, 10)
  const edition = EDITIONS[String(data.edition || '')] ? String(data.edition) : null
  const sourceUrl = safeUrl(data.sourceUrl)
  const summary = String(data.summary || '').trim().slice(0, 800) || null
  const id = 'news-' + crypto.randomUUID()
  const stamp = now()

  await env.DB.prepare(
    `INSERT INTO news (id, title, summary, kind, published_at, source_url, source_label, edition, important, flagged_by, flagged_at, added_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, NULL, ?, ?)`,
  )
    .bind(id, title, summary, kind, publishedAt, sourceUrl, sourceName(data.sourceLabel, sourceUrl), edition, user.sub, stamp)
    .run()

  if (data.important) await setImportant(env, user, id, true)
  return json({ ok: true, id })
}

// "Waarschuw je maatje": de vlag zet een melding klaar bij de ander. Alleen bij een
// overgang van uit naar aan, zodat opnieuw opslaan geen tweede bel oplevert.
async function flagNews(env, user, data) {
  const me = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(user.sub).first()
  if (!me) return json({ error: 'Join required' }, 403)

  const id = String(data.id || '')
  const row = await env.DB.prepare('SELECT id, important FROM news WHERE id = ?').bind(id).first()
  if (!row) return json({ error: 'Onbekend nieuwsbericht' }, 404)

  const important = Boolean(data.important)
  if (Boolean(Number(row.important)) !== important) await setImportant(env, user, id, important)
  return json({ ok: true, important })
}

async function setImportant(env, user, id, important) {
  await env.DB.prepare('UPDATE news SET important = ?, flagged_by = ?, flagged_at = ? WHERE id = ?')
    .bind(important ? 1 : 0, important ? user.sub : null, important ? now() : null, id)
    .run()
  if (important) {
    await env.DB.prepare('INSERT INTO news_alerts (news_id, user_id, created_at) VALUES (?, ?, ?)')
      .bind(id, user.sub, now())
      .run()
  } else {
    // Bel eraf: dan mag de melding ook niet meer in de balk staan.
    await env.DB.prepare('DELETE FROM news_alerts WHERE news_id = ?').bind(id).run()
  }
}

async function markNewsSeen(env, user, data) {
  const upTo = Number(data.upTo)
  if (!Number.isInteger(upTo) || upTo < 0) return json({ error: 'Ongeldige waarde' }, 400)
  await env.DB.prepare('UPDATE users SET last_seen_alert = MAX(COALESCE(last_seen_alert, 0), ?) WHERE id = ?')
    .bind(upTo, user.sub)
    .run()
  return json({ ok: true })
}

/* ----------------------------- programma-import ---------------------------- */

async function previewProgram(env, data) {
  const edition = await resolveEdition(env, data.edition)
  const parsed = parseProgram(data.text)
  const existing = await env.DB.prepare('SELECT * FROM acts WHERE edition = ?').bind(edition).all()
  const diff = diffProgram(existing.results || [], parsed.rows, {
    labels: dayLabels(EDITIONS[edition]),
    mode: importMode(data),
  })
  return json({ ok: true, edition, mode: importMode(data), ...summarize(diff), errors: parsed.errors })
}

async function applyProgram(env, data) {
  const edition = await resolveEdition(env, data.edition)
  const parsed = parseProgram(data.text)
  if (parsed.rows.length === 0) return json({ error: 'Geen geldige regels gevonden', errors: parsed.errors }, 400)

  const existing = await env.DB.prepare('SELECT * FROM acts WHERE edition = ?').bind(edition).all()
  const diff = diffProgram(existing.results || [], parsed.rows, {
    labels: dayLabels(EDITIONS[edition]),
    mode: importMode(data),
  })
  const stamp = now()
  const statements = []

  for (const row of diff.added) {
    statements.push(
      env.DB.prepare(
        `INSERT INTO acts (id, name, genre, country, day, start_min, end_min, stage_id, status, source_url, cancelled, updated_at, edition, kind)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 'onbekend')`,
      ).bind(
        crypto.randomUUID(),
        row.name,
        row.genre,
        row.country,
        row.day,
        row.start,
        row.end,
        row.stageId,
        row.status,
        row.source,
        stamp,
        edition,
      ),
    )
  }

  for (const upd of diff.updated) {
    statements.push(
      env.DB.prepare(
        `UPDATE acts SET name = ?, genre = ?, country = ?, day = ?, start_min = ?, end_min = ?, stage_id = ?, status = ?, source_url = ?, cancelled = 0, updated_at = ? WHERE id = ?`,
      ).bind(
        upd.row.name,
        upd.row.genre,
        upd.row.country,
        upd.row.day,
        upd.row.start,
        upd.row.end,
        upd.row.stageId,
        upd.row.status,
        upd.row.source,
        stamp,
        upd.act.id,
      ),
    )
  }

  for (const gone of diff.removed) {
    statements.push(env.DB.prepare('UPDATE acts SET cancelled = 1, updated_at = ? WHERE id = ?').bind(stamp, gone.id))
  }

  for (const change of diff.changes) {
    statements.push(
      env.DB.prepare('INSERT INTO changes (act_id, act_name, kind, detail, created_at, edition) VALUES (?, ?, ?, ?, ?, ?)').bind(
        change.actId,
        change.actName,
        change.kind,
        change.detail,
        stamp,
        edition,
      ),
    )
  }

  if (statements.length === 0) return json({ ok: true, ...summarize(diff), applied: 0 })

  await env.DB.batch(statements)
  // Bevestigt de organisatie een naam die je had verborgen, dan is het geen
  // verwachting meer maar programmering: hij komt terug in de lijst.
  await env.DB.prepare(
    `UPDATE acts SET hidden = 0 WHERE edition = ? AND COALESCE(hidden, 0) = 1 AND LOWER(COALESCE(status, '')) NOT IN (${UNCONFIRMED_STATUS_SQL})`,
  )
    .bind(edition)
    .run()
  return json({ ok: true, edition, mode: importMode(data), ...summarize(diff), applied: statements.length })
}

// Standaard aanvullen: een gedeeltelijke mededeling van de organisatie mag nooit
// de rest van het schema afgelasten.
function importMode(data) {
  return data.mode === 'replace' ? 'replace' : 'merge'
}

// Een kandidaat verbergen die je niet meer verwacht. Het is geen "afgelast" —
// de organisatie heeft niets gezegd — dus de rij blijft bestaan met haar
// beoordelingen en notities, telt nergens meer mee, en komt door de versie-seed
// niet bij een herstart terug. Terugzetten kan altijd.
async function hideCandidate(env, user, data) {
  const me = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(user.sub).first()
  if (!me) return json({ error: 'Join required' }, 403)

  const actId = String(data.actId || '').trim()
  if (!actId) return json({ error: 'Onbekende artiest' }, 400)
  const act = await env.DB.prepare('SELECT id, name, status, day FROM acts WHERE id = ?').bind(actId).first()
  if (!act) return json({ error: 'Onbekende artiest' }, 404)
  // Een bevestigd optreden verberg je niet: dat is programmering, geen verwachting.
  if (!isUnconfirmedStatus(act.status) || act.day != null) {
    return json({ error: 'Alleen een kandidaat zonder dag kun je verbergen' }, 400)
  }

  const hidden = data.hidden === false ? 0 : 1
  await env.DB.prepare('UPDATE acts SET hidden = ?, updated_at = ? WHERE id = ?').bind(hidden, now(), actId).run()
  return json({ ok: true, actId, name: act.name, hidden: Boolean(hidden) })
}

// Een vakje in de paklijst afvinken of terugzetten. Jullie delen de lijst, dus de
// naam van wie het laatst afvinkte komt erbij te staan: handig als je elkaars
// spullen meeneemt.
async function setPacking(env, user, data) {
  const me = await env.DB.prepare('SELECT id, name FROM users WHERE id = ?').bind(user.sub).first()
  if (!me) return json({ error: 'Join required' }, 403)

  const id = String(data.id || '').trim()
  if (!id) return json({ error: 'Onbekend item' }, 400)
  const row = await env.DB.prepare(`SELECT id FROM packing WHERE id = ? AND edition = '2027'`).bind(id).first()
  if (!row) return json({ error: 'Onbekend item' }, 404)

  const checked = data.checked === false ? 0 : 1
  await env.DB.prepare('UPDATE packing SET checked = ?, checked_by = ?, checked_at = ? WHERE id = ?')
    .bind(checked, checked ? me.name : null, checked ? now() : null, id)
    .run()
  return json({ ok: true, id, checked: Boolean(checked) })
}

/* --------------------------------- edities -------------------------------- */

async function switchEdition(env, user, data) {
  const me = await env.DB.prepare('SELECT id FROM users WHERE id = ?').bind(user.sub).first()
  if (!me) return json({ error: 'Join required' }, 403)

  // "Nog even bij 2026 blijven": de vraag komt terug zodra er méér namen zijn.
  if (data.dismissSwitch) {
    const row = await env.DB.prepare(
      `SELECT COUNT(*) AS n FROM acts WHERE edition = '2027' AND status = 'confirmed' AND day IS NOT NULL AND cancelled = 0`,
    ).first()
    await setSetting(env, 'dismissed_switch', String(Number((row && row.n) || 0)))
    return json({ ok: true, dismissed: true })
  }

  const id = String(data.edition || '')
  if (!EDITIONS[id]) return json({ error: 'Onbekende editie' }, 400)
  await setSetting(env, 'active_edition', id)
  return json({ ok: true, active: id })
}

async function pendingSwitchInfo(env, active) {
  if (active !== '2026') return null
  const row = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM acts WHERE edition = '2027' AND status = 'confirmed' AND day IS NOT NULL AND cancelled = 0`,
  ).first()
  const count = Number((row && row.n) || 0)
  if (!count) return null
  const dismissed = Number((await setting(env, 'dismissed_switch')) || 0)
  if (count <= dismissed) return null

  const first = await env.DB.prepare(
    `SELECT name, day, start_min FROM acts WHERE edition = '2027' AND status = 'confirmed' AND day IS NOT NULL AND cancelled = 0
     ORDER BY day, start_min, name LIMIT 8`,
  ).all()
  return { edition: '2027', count, names: (first.results || []).map((r) => r.name) }
}

async function activeEdition(env) {
  const value = await setting(env, 'active_edition')
  return EDITIONS[value] ? value : DEFAULT_EDITION
}

async function resolveEdition(env, value) {
  const id = String(value || '')
  return EDITIONS[id] ? id : await activeEdition(env)
}

// Wanneer en met hoeveel metingen de kaart voor het laatst is herijkt. Blijft
// bewaard in de database, zodat de uitleg ook na een herstart klopt.
async function mapCalibration(env) {
  try {
    const parsed = JSON.parse((await setting(env, 'map_calibration')) || '{}')
    return {
      scale: parsed && parsed.scale ? parsed.scale : null,
      positions: parsed && parsed.positions && typeof parsed.positions === 'object' ? parsed.positions : {},
    }
  } catch {
    return { scale: null, positions: {} }
  }
}

// Verschoven podia die de app heeft opgeslagen (settings-sleutel map_positions).
async function mapOffsets(env) {
  try {
    const parsed = JSON.parse((await setting(env, 'map_positions')) || '{}')
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

// Kaartafstand uit de posities, met de seed als terugval voor overstappen die
// niet op de kaart staan (zoals die van en naar Adonis).
function mapMetersFor(positions, scale, from, to) {
  const distance = distanceBetween(positions, from, to)
  if (distance != null) return Math.round(distance * scale)
  const seed = seedMeters(from, to)
  return seed == null ? null : Math.round(seed * scale)
}

async function setting(env, key) {
  const row = await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first()
  return row ? row.value : null
}

async function setSetting(env, key, value) {
  await env.DB.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value')
    .bind(key, value)
    .run()
}

function summarize(diff) {
  // Alleen echte wijzigingen aan bestaande acts; nieuwe en geschrapte acts hebben
  // een eigen lijst en tellen niet als "gewijzigd".
  const updates = diff.changes.filter((c) => c.kind !== 'new' && c.kind !== 'cancel')
  return {
    preview: {
      added: diff.added.map((r) => ({ name: r.name, day: r.day, start: r.start, stage: r.stageId })),
      changed: updates.map((c) => ({ name: c.actName, kind: c.kind, detail: c.detail })),
      removed: diff.removed.map((r) => ({ name: r.name })),
    },
    counts: {
      added: diff.added.length,
      changed: diff.updated.length,
      removed: diff.removed.length,
    },
  }
}

/* --------------------------------- helpers -------------------------------- */

function cleanName(value) {
  return String(value || '').trim().slice(0, 40)
}

function dateOnly(value) {
  const text = String(value || '').trim()
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null
}

function safeUrl(value) {
  const text = String(value || '').trim().slice(0, 500)
  if (!text) return null
  try {
    const url = new URL(text)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null
  } catch {
    return null
  }
}

function sourceName(label, url) {
  const text = String(label || '').trim().slice(0, 80)
  if (text) return text
  if (!url) return null
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return null
  }
}

function now() {
  return new Date().toISOString()
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'private, no-store',
    },
  })
}

async function body(request) {
  try {
    return await request.json()
  } catch {
    return {}
  }
}
