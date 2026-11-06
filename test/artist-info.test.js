// Controle op public/artist-info.json: het bestand hoort alleen acts uit de
// oefenstand te bevatten en per blok een echte bron te hebben (Wikipedia-link,
// YouTube-id van 11 tekens, Spotify-id van 22 tekens). Zo merkt een test meteen
// dat een handmatige wijziging de vorm breekt.

import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { SEED_2026 } from '../src/seed-2026.js'

const info = JSON.parse(fs.readFileSync(new URL('../public/artist-info.json', import.meta.url), 'utf8'))
const entries = Object.entries(info.acts || {})

test('artist-info: alleen acts uit de oefenstand', () => {
  const ids = new Set(SEED_2026.map((act) => act.id))
  for (const id of Object.keys(info.acts)) assert.ok(ids.has(id), `onbekende act: ${id}`)
})

test('artist-info: elk blok heeft een bron met de juiste vorm', () => {
  for (const [id, item] of entries) {
    assert.ok(Object.keys(item).length > 0, `${id} is leeg`)
    if (item.bio) {
      assert.ok(item.bio.length > 80, `${id} heeft een te korte beschrijving`)
      assert.match(item.bioUrl, /^https:\/\/[a-z]+\.wikipedia\.org\//, `${id} heeft geen wikipedia-link`)
      assert.match(item.bioSource, /^Wikipedia/, `${id} noemt de bron niet`)
    }
    if (item.youtube) {
      assert.match(item.youtube.id, /^[A-Za-z0-9_-]{11}$/, `${id} heeft geen geldig youtube-id`)
      assert.ok(item.youtube.title, `${id} heeft geen videotitel`)
    }
    if (item.spotify) {
      assert.match(item.spotify.id, /^[A-Za-z0-9]{22}$/, `${id} heeft geen geldig spotify-id`)
      assert.equal(item.spotify.type, 'track', `${id} embed geen nummer`)
      assert.ok(item.spotify.name, `${id} heeft geen nummernaam`)
    }
  }
})

test('artist-info: de meeste acts hebben een video of een nummer', () => {
  const withMusic = entries.filter(([, item]) => item.youtube || item.spotify).length
  assert.ok(withMusic > SEED_2026.length * 0.4, `maar ${withMusic} van ${SEED_2026.length}`)
})
