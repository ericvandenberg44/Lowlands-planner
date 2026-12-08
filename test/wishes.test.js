import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeArtistName, wishGroups, wishesByUser, wishSignal, WISH_STATUS_RANK } from '../public/wishes.js'

const act = (name, extra = {}) => ({ id: 'act-' + normalizeArtistName(name).replace(/\s+/g, '-'), name, status: 'confirmed', cancelled: 0, ...extra })
const news = (title, extra = {}) => ({ id: 'news-' + title.length, title, summary: '', kind: 'nieuws', ...extra })

test('namen vergelijken zonder accenten, hoofdletters en "the"', () => {
  assert.equal(normalizeArtistName('Beyoncé'), 'beyonce')
  assert.equal(normalizeArtistName('  THE War On Drugs '), 'war on drugs')
  assert.equal(normalizeArtistName('Amyl & the Sniffers'), 'amyl and the sniffers')
  assert.equal(normalizeArtistName(null), '')
})

test('een wens in de bevestigde line-up is bevestigd', () => {
  const signal = wishSignal('Froukje', [act('Froukje')], [])
  assert.equal(signal.status, 'bevestigd')
  assert.equal(signal.act.name, 'Froukje')
})

test('een kandidaat met bron is een gerucht, ook zonder nieuwsbericht', () => {
  const signal = wishSignal(
    'Christina Aguilera',
    [act('Christina Aguilera', { status: 'rumor', source_name: 'Festileaks', source_date: '2026-11-04' })],
    [],
  )
  assert.equal(signal.status, 'gerucht')
  assert.equal(signal.act.source_name, 'Festileaks')
})

test('afgelast gaat voor bevestigd', () => {
  assert.equal(wishSignal('Froukje', [act('Froukje', { cancelled: 1 })], []).status, 'afgelast')
})

test('nieuws over de wens zonder kandidaat: gerucht of bericht', () => {
  const rumor = wishSignal('Froukje', [], [news('Froukje mogelijk naar Lowlands 2027', { kind: 'gerucht' })])
  assert.equal(rumor.status, 'gerucht')
  assert.equal(rumor.act, null)
  assert.equal(wishSignal('Froukje', [], [news('Lowlands 2027 kondigt Froukje aan')]).status, 'nieuws')
  assert.equal(wishSignal('Froukje', [], []).status, 'niets')
})

test('het nieuwste bericht over de wens telt', () => {
  const signal = wishSignal('Spinvis', [], [
    news('Spinvis naar Lowlands', { kind: 'gerucht', published_at: '2026-10-01' }),
    news('Spinvis bevestigd voor Lowlands', { published_at: '2026-11-05' }),
  ])
  assert.equal(signal.news.published_at, '2026-11-05')
})

test('de naam moet als woord in het bericht staan', () => {
  assert.equal(wishSignal('Froukje', [], [news('Froukjes nieuwe album')]).status, 'niets')
  assert.equal(wishSignal('Froukje', [], [news('Froukje en De Staat op Lowlands 2027')]).status, 'nieuws')
})

test('wensen van twee mensen met dezelfde naam worden één regel', () => {
  const users = [
    { id: 'u1', name: 'Eric' },
    { id: 'u2', name: 'Guusje' },
  ]
  const groups = wishGroups(
    [
      { id: 'w1', user_id: 'u1', name: 'Froukje' },
      { id: 'w2', user_id: 'u2', name: 'froukje' },
      { id: 'w3', user_id: 'u2', name: 'Spinvis' },
    ],
    users,
  )
  assert.equal(groups.length, 2)
  const froukje = groups.find((group) => group.key === 'froukje')
  assert.deepEqual(froukje.people.map((person) => person.name), ['Eric', 'Guusje'])
  assert.equal(froukje.ids.u1, 'w1')
  assert.equal(froukje.ids.u2, 'w2')
  assert.ok(WISH_STATUS_RANK.bevestigd < WISH_STATUS_RANK.gerucht)
})

test('de wensenlijst staat per persoon, op alfabet, met een losse wens achteraan', () => {
  const users = [
    { id: 'u1', name: 'Eric' },
    { id: 'u2', name: 'Guusje' },
  ]
  const groups = wishesByUser(
    [
      { id: 'w1', user_id: 'u1', name: 'Spinvis' },
      { id: 'w2', user_id: 'u1', name: 'froukje' },
      { id: 'w3', user_id: 'u2', name: 'Froukje' },
      { id: 'w4', user_id: 'u3', name: 'Kneecap' },
      { id: 'w5', user_id: 'u2', name: '   ' },
    ],
    users,
  )
  assert.deepEqual(groups.map((group) => group.user.name), ['Eric', 'Guusje', ''])
  assert.deepEqual(groups[0].wishes.map((wish) => wish.name), ['froukje', 'Spinvis'])
  assert.deepEqual(groups[1].wishes.map((wish) => wish.name), ['Froukje'])
  assert.deepEqual(groups[2].wishes.map((wish) => wish.name), ['Kneecap'])
})
