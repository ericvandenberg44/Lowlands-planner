// De wenslijst: artiesten die jullie graag op het festival zouden zien, per
// persoon. Puur en zonder DOM, zodat de regels los te testen zijn
// (test/wishes.test.js).
//
// De app kan niet het hele web afzoeken. Wat hij wél heeft, is wat er al
// binnenkomt: de line-up met de kandidaten (acts, met hun bron) en het nieuws van
// de acht feeds. Een wens die daar opduikt is precies het bericht waar je op
// wachtte — en of het een gerucht of een bevestiging is, leest hij uit dezelfde
// gegevens als de rest van de app.

import { isUnconfirmedStatus } from './act-status.js'

// Namen vergelijken: zonder accenten, hoofdletters, leestekens en een voorgevoegd
// "the", zodat "The War On Drugs" en "war on drugs" dezelfde wens zijn.
export function normalizeArtistName(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/^\s*the\s+/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

// Staat de naam als los woord in de tekst? "Froukje" hoort niet te matchen op
// "Froukjes", maar wel op "Froukje en De Staat". Eén letter is te weinig om
// iets te betekenen en zou overal op vallen.
function mentions(text, key) {
  const hay = normalizeArtistName(text)
  if (!key || key.length < 2) return false
  return ` ${hay} `.includes(` ${key} `)
}

function newsMoment(item) {
  return String((item && (item.published_at || item.created_at)) || '')
}

// Wat de app over één wens weet: de act uit de line-up of kandidatenlijst als die
// er is, en anders het nieuwste bericht waarin de naam voorkomt. De status zegt
// meteen wat het is: bevestigd, gerucht, afgelast, alleen een bericht, of nog
// niets.
export function wishSignal(name, acts = [], news = []) {
  const key = normalizeArtistName(name)
  if (!key) return { status: 'niets', act: null, news: null }
  const act = (acts || []).find((entry) => normalizeArtistName(entry.name) === key) || null
  const hit =
    (news || [])
      .filter((item) => mentions(`${item.title || ''} ${item.summary || ''}`, key))
      .sort((a, b) => (newsMoment(a) < newsMoment(b) ? 1 : -1))[0] || null

  if (act && act.cancelled) return { status: 'afgelast', act, news: hit }
  if (act && !isUnconfirmedStatus(act.status)) return { status: 'bevestigd', act, news: hit }
  if (act) return { status: 'gerucht', act, news: hit }
  if (hit && hit.kind === 'gerucht') return { status: 'gerucht', act: null, news: hit }
  if (hit) return { status: 'nieuws', act: null, news: hit }
  return { status: 'niets', act: null, news: null }
}

// Volgorde in de lijst: wat aandacht vraagt bovenaan.
export const WISH_STATUS_RANK = { afgelast: 0, bevestigd: 1, gerucht: 2, nieuws: 3, niets: 4 }

// De wenslijst per persoon: wie deed welke wens. De volgorde van de mensen is die
// van de gebruikerslijst, de wensen staan op alfabet. Een wens van iemand die
// niet (meer) in de lijst staat komt achteraan, zodat hij niet verdwijnt.
export function wishesByUser(wishes = [], users = []) {
  const groups = new Map()
  for (const user of users || []) {
    groups.set(user.id, { user: { id: user.id, name: user.name || '' }, wishes: [] })
  }
  for (const wish of wishes || []) {
    if (!wish || !String(wish.name || '').trim()) continue
    if (!groups.has(wish.user_id)) {
      groups.set(wish.user_id, { user: { id: wish.user_id, name: '' }, wishes: [] })
    }
    groups.get(wish.user_id).wishes.push(wish)
  }
  for (const group of groups.values()) {
    group.wishes.sort((a, b) => String(a.name).localeCompare(String(b.name), 'nl'))
  }
  return [...groups.values()]
}

// Dezelfde artiest twee keer (allebei gewenst, of met andere hoofdletters) is één
// regel, met beide namen erbij. `ids` onthoudt wie welke wens mag weghalen, en
// `genres` welk genre iemand zelf koos toen de app het niet wist.
export function wishGroups(wishes = [], users = []) {
  const groups = new Map()
  for (const wish of wishes || []) {
    const key = normalizeArtistName(wish && wish.name)
    if (!key) continue
    const group = groups.get(key) || { key, name: String(wish.name).trim(), people: [], ids: {}, genres: {} }
    if (!group.people.some((person) => person.id === wish.user_id)) {
      const user = (users || []).find((entry) => entry.id === wish.user_id)
      group.people.push({ id: wish.user_id, name: user && user.name ? user.name : '' })
    }
    group.ids[wish.user_id] = wish.id
    if (wish.genre) group.genres[wish.user_id] = wish.genre
    groups.set(key, group)
  }
  return [...groups.values()]
}
