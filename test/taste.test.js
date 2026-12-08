import test from 'node:test'
import assert from 'node:assert/strict'
import { actGenre, genreFamilies, TASTE_GENRES, tasteProfile, tasteSuggestions } from '../src/taste.js'

const act = (id, name, genre, extra = {}) => ({ id, name, genre, edition: '2027', status: 'speculation', cancelled: 0, hidden: 0, ...extra })

test('genres vallen in brede families', () => {
  assert.deepEqual([...genreFamilies('postpunk')], ['rock'])
  assert.deepEqual([...genreFamilies('techno / bass')], ['electronic'])
  assert.deepEqual([...genreFamilies('nederpop')], ['pop'])
  assert.deepEqual([...genreFamilies('indie folk')], ['folk'])
  assert.deepEqual([...genreFamilies('r&b, pop')].sort(), ['pop', 'soul'])
  assert.deepEqual([...genreFamilies('')], [])
  assert.deepEqual([...genreFamilies(null)], [])
})

test('een wens weegt zwaar en noemt zichzelf als voorbeeld', () => {
  const profile = tasteProfile({
    acts: [act('a1', 'Froukje', 'nederpop')],
    wishes: [{ id: 'w1', user_id: 'u1', name: 'Froukje' }],
  })
  assert.equal(profile.families.length, 1)
  assert.equal(profile.families[0].key, 'pop')
  assert.equal(profile.families[0].weight, 3)
  assert.deepEqual(profile.families[0].examples, ['Froukje'])
  assert.equal(profile.families[0].people.u1, 3)
})

test('beoordelingen tellen mee: hoog omhoog, laag omlaag', () => {
  const acts = [act('a1', 'Rockband', 'indie rock'), act('a2', 'Techno', 'techno')]
  const profile = tasteProfile({
    acts,
    ratings: [
      { user_id: 'u1', act_id: 'a1', score: 5 },
      { user_id: 'u1', act_id: 'a2', score: 1 },
    ],
  })
  assert.deepEqual(profile.families.map((family) => [family.key, family.weight]), [['rock', 3]])
  assert.equal(profile.families[0].examples[0], 'Rockband')
})

test('zonder wensen of beoordelingen is er geen profiel', () => {
  assert.deepEqual(tasteProfile({ acts: [act('a1', 'Froukje', 'pop')] }).families, [])
  assert.deepEqual(tasteSuggestions({ profile: { families: [] }, acts: [] }), [])
})

test('voorstellen komen uit dezelfde familie, zonder wat je al kent', () => {
  const acts = [
    act('a1', 'Froukje', 'nederpop'),
    act('a2', 'KATSEYE', 'pop', { status: 'rumor', source_url: 'https://example.com/katseye', source_name: 'Festileaks' }),
    act('a3', 'BICEP', 'elektronisch'),
    act('a4', 'Al Bekeken', 'pop', { status: 'confirmed' }),
  ]
  const profile = tasteProfile({ acts, wishes: [{ id: 'w1', user_id: 'u1', name: 'Froukje' }] })
  const suggestions = tasteSuggestions({
    profile,
    acts,
    ratings: [{ user_id: 'u1', act_id: 'a4', score: 4 }],
    wishes: [{ id: 'w1', user_id: 'u1', name: 'Froukje' }],
    edition: '2027',
  })
  assert.deepEqual(suggestions.map((item) => item.name), ['KATSEYE'], 'electro valt buiten de smaak, de rest is al bekend')
  assert.equal(suggestions[0].family, 'pop')
  assert.equal(suggestions[0].like, 'Froukje')
  assert.equal(suggestions[0].source_url, 'https://example.com/katseye')
})

test('de korte genrelijst valt elk in zijn eigen familie', () => {
  assert.equal(TASTE_GENRES.length, 7)
  for (const entry of TASTE_GENRES) assert.deepEqual([...genreFamilies(entry.key)], [entry.key])
})

test('een zelf gekozen genre werkt ook zonder act in de app', () => {
  const profile = tasteProfile({
    wishes: [{ id: 'w1', user_id: 'u1', name: 'Zelfgekozen Band', genre: 'rock' }],
  })
  assert.deepEqual(
    profile.families.map((family) => [family.key, family.weight]),
    [['rock', 3]],
  )
  assert.deepEqual(profile.families[0].examples, ['Zelfgekozen Band'])
  assert.equal(profile.families[0].people.u1, 3)
})

test('een zelf gekozen genre bij een artiest telt mee en is te zien', () => {
  const acts = [
    act('a1', 'Zonder Genre', '', { genre_chosen: 'electronic' }),
    act('a2', 'Ook Zonder Genre', '', { genre_chosen: 'electronic' }),
  ]
  const ratings = [{ user_id: 'u1', act_id: 'a1', score: 5 }]
  const profile = tasteProfile({ acts, ratings })
  assert.equal(profile.families.length, 1)
  assert.equal(profile.families[0].key, 'electronic')
  assert.equal(profile.families[0].weight, 3)
  assert.equal(actGenre(acts[0]), 'electronic')

  const suggestions = tasteSuggestions({ profile, acts, ratings, edition: '2027' })
  assert.deepEqual(suggestions.map((item) => item.name), ['Ook Zonder Genre'])
  assert.equal(suggestions[0].genre, 'electronic')
})

test('de actieve editie gaat voor, en de lijst is begrensd', () => {
  const acts = [
    act('old-1', 'Vorig Jaar A', 'pop', { edition: '2026', status: 'confirmed' }),
    act('new-1', 'Dit Jaar', 'nederpop', { edition: '2027' }),
    ...Array.from({ length: 8 }, (_, i) => act(`old-${i + 2}`, `Vorig Jaar ${i + 2}`, 'pop', { edition: '2026' })),
  ]
  const wishes = [{ id: 'w1', user_id: 'u1', name: 'Vorig Jaar A' }]
  const profile = tasteProfile({ acts, wishes })
  const suggestions = tasteSuggestions({ profile, acts, wishes, edition: '2027', limit: 3 })
  assert.equal(suggestions.length, 3)
  assert.equal(suggestions[0].name, 'Dit Jaar', 'bij gelijk gewicht wint de editie waar het om gaat')
  assert.equal(suggestions[0].edition, '2027')
  assert.ok(suggestions.slice(1).every((item) => item.edition === '2026'))
})
