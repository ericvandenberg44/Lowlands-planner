// Smaakprofiel en voorstellen. Draait in de Worker (die heeft alle edities en
// genres bij de hand) en is puur, zodat het te testen is (test/taste.test.js).
//
// De voorkeur komt uit twee dingen die je zelf hebt gedaan: je wensen (zwaar) en
// je beoordelingen (4 en 5 omhoog, 1 en 2 omlaag). Elk genre wordt in een brede
// familie gevat — "postpunk" en "indie rock" zijn samen rock — en per familie
// telt het gewicht. Een artiest wordt voorgesteld als hij in een familie valt
// waar jullie positief op scoren; de reden noemt de wens of beoordeling waar hij
// bij past. Er wordt niets verzonnen: elk voorstel komt uit de line-up of de
// kandidatenlijst van de app, met zijn eigen bron.

import { normalizeArtistName } from '../public/wishes.js'

const WISH_WEIGHT = 3
const RATING_WEIGHT = { 5: 3, 4: 2, 3: 0, 2: -1, 1: -2 }

// De eerste familie die past wint, dus de volgorde is de prioriteit:
// 'electropop' is elektronisch, 'indiepop' is pop, 'postpunk' is rock.
export const TASTE_FAMILIES = [
  { key: 'hiphop', label: 'hiphop & rap', words: ['hiphop', 'hip hop', 'rap', 'nederhop', 'trap', 'grime', 'drill'] },
  { key: 'soul', label: 'soul, funk & r&b', words: ['soul', 'r&b', 'rnb', 'funk', 'boogie'] },
  {
    key: 'folk',
    label: 'folk & singer-songwriter',
    words: ['folk', 'singer', 'songwriter', 'americana', 'country', 'acoustic', 'kleinkunst'],
  },
  {
    key: 'jazz',
    label: 'jazz, wereld & reggae',
    words: ['jazz', 'wereld', 'world', 'afro', 'brazil', 'indones', 'latin', 'reggae', 'ska', 'amapiano'],
  },
  {
    key: 'electronic',
    label: 'elektronisch',
    words: [
      'techno',
      'house',
      'electro',
      'electronic',
      'elektronisch',
      'dance',
      'edm',
      'trance',
      'drum',
      'bass',
      'jungle',
      'garage',
      'ambient',
      'idm',
      'breakbeat',
      'hardstyle',
      'disco',
    ],
  },
  { key: 'rock', label: 'rock & punk', words: ['rock', 'punk', 'metal', 'hardcore', 'grunge', 'noise', 'shoegaze', 'emo'] },
  { key: 'pop', label: 'pop', words: ['pop', 'synthpop', 'k-pop', 'indiepop'] },
]

// De korte lijst die de app aanbiedt als het genre van een artiest niet bekend
// is. De sleutel is meteen de familie, zodat een zelf gekozen genre altijd in
// het profiel valt.
export const TASTE_GENRES = TASTE_FAMILIES.map(({ key, label }) => ({ key, label }))
const TASTE_GENRE_KEYS = new Set(TASTE_GENRES.map((entry) => entry.key))

// Een zelf gekozen genre: alleen de sleutels uit de lijst tellen, zodat een
// typefout niet als familie wordt gelezen. Leeg betekent: geen keuze.
export function tasteGenre(value) {
  const key = String(value || '').trim().toLowerCase()
  return TASTE_GENRE_KEYS.has(key) ? key : ''
}

// Het genre van een act: wat de bron zegt gaat voor, en anders je eigen keuze.
// Juist als de bron het genre niet noemt, is die keuze het enige dat we hebben.
export function actGenre(act) {
  if (!act) return ''
  return String(act.genre || act.genre_chosen || '').trim()
}

// "techno / bass" en "r&b, pop" zijn twee smaken; "indie folk" is er één. De & in
// r&b blijft staan, want die hoort bij de naam van het genre.
function genreTokens(genre) {
  return String(genre || '')
    .toLowerCase()
    .split(/[/,·+]|\sen\s/)
    .map((token) => token.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
}

// De brede families waarin een genre valt; leeg als het genre onbekend is.
export function genreFamilies(genre) {
  const keys = new Set()
  for (const token of genreTokens(genre)) {
    const family = TASTE_FAMILIES.find((entry) => entry.words.some((word) => token.includes(word)))
    if (family) keys.add(family.key)
  }
  return keys
}

// Het profiel: per familie het gewicht, wie eraan bijdroeg en een paar namen als
// voorbeeld. Alleen families waar jullie positief op scoren blijven over.
export function tasteProfile({ wishes = [], ratings = [], acts = [] } = {}) {
  const byId = new Map((acts || []).map((act) => [act.id, act]))
  const byName = new Map((acts || []).map((act) => [normalizeArtistName(act.name), act]))
  const families = new Map(
    TASTE_FAMILIES.map((entry) => [entry.key, { key: entry.key, label: entry.label, weight: 0, people: {}, examples: [] }]),
  )
  const round = (value) => Math.round(value * 10) / 10

  const bump = (genre, weight, userId, example) => {
    if (!genre || !weight) return
    for (const key of genreFamilies(genre)) {
      const family = families.get(key)
      if (!family) continue
      family.weight = round(family.weight + weight)
      if (userId) family.people[userId] = round((family.people[userId] || 0) + weight)
      if (example && weight > 0 && family.examples.length < 3 && !family.examples.includes(example)) {
        family.examples.push(example)
      }
    }
  }

  for (const wish of wishes || []) {
    const act = byName.get(normalizeArtistName(wish.name))
    bump(actGenre(act) || tasteGenre(wish.genre), WISH_WEIGHT, wish.user_id, String(wish.name || '').trim())
  }
  for (const rating of ratings || []) {
    const weight = RATING_WEIGHT[Number(rating.score)] || 0
    const act = byId.get(rating.act_id)
    if (!weight || !act) continue
    bump(actGenre(act), weight, rating.user_id, weight > 0 ? act.name : null)
  }

  const list = [...families.values()]
    .filter((family) => family.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.label.localeCompare(b.label, 'nl'))
  return { families: list, total: round(list.reduce((sum, family) => sum + family.weight, 0)) }
}

// Namen die bij het profiel passen, uit wat de app al kent: kandidaten voor de
// komende editie eerst, en anders artiesten van de vorige editie als luistertip.
// Wat je al beoordeelde of al wenste slaan we over.
export function tasteSuggestions({ profile, acts = [], ratings = [], wishes = [], edition = '', limit = 6 } = {}) {
  const families = new Map(((profile && profile.families) || []).map((family) => [family.key, family]))
  if (!families.size) return []
  const rated = new Set((ratings || []).map((rating) => rating.act_id))
  const wished = new Set((wishes || []).map((wish) => normalizeArtistName(wish.name)))

  const rows = []
  // Dezelfde naam in twee edities is één voorstel; de actieve editie staat
  // door de sortering vooraan.
  const seen = new Set()
  for (const act of acts || []) {
    if (!act || act.cancelled || Number(act.hidden)) continue
    const name = normalizeArtistName(act.name)
    if (!name || seen.has(name)) continue
    if (rated.has(act.id) || wished.has(name)) continue
    seen.add(name)
    const own = [...genreFamilies(actGenre(act))]
    const positive = own.map((key) => families.get(key)).filter((family) => family && family.weight > 0)
    if (!positive.length) continue
    const score = own.reduce((sum, key) => sum + ((families.get(key) || {}).weight || 0), 0)
    if (score <= 0) continue
    const anchor = positive.sort((a, b) => b.weight - a.weight)[0]
    rows.push({ act, score, anchor })
  }

  rows.sort(
    (a, b) =>
      b.score - a.score ||
      (a.act.edition === edition ? 0 : 1) - (b.act.edition === edition ? 0 : 1) ||
      String(a.act.name).localeCompare(String(b.act.name), 'nl'),
  )

  return rows.slice(0, limit).map(({ act, anchor }) => ({
    id: act.id,
    name: act.name,
    genre: actGenre(act),
    edition: act.edition || '',
    status: act.status || '',
    day: act.day == null ? null : Number(act.day),
    source_url: act.source_url || null,
    source_name: act.source_name || null,
    source_date: act.source_date || null,
    family: anchor.label,
    like: anchor.examples[0] || '',
  }))
}
