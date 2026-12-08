// Offline-wachtrij: één regel per onderwerp (beoordeling, keuze of notitie van
// één act). De laatste invoer wint, zodat je op het terrein gerust een cijfer kunt
// bijstellen zonder dat de wachtrij groeit.
//
// Puur en zonder DOM, zodat de regels los te testen zijn (test/queue.test.js).

export function upsertOp(list, op) {
  const rest = (list || []).filter((item) => item.key !== op.key)
  return [...rest, { ...op, at: op.at || new Date().toISOString() }]
}

export function dropOp(list, key) {
  return (list || []).filter((item) => item.key !== key)
}

// Alleen zonder bereik of bij een storing op de server is opnieuw proberen zinvol.
// Een afwijzing van de inhoud (400, 401, 403) houdt eeuwig in de wachtrij staan.
export function shouldRetry(result) {
  if (!result) return true
  const error = String(result.error || '')
  if (!error) return false
  if (error === 'Geen verbinding') return true
  return /^Server error \(5\d\d\)$/.test(error)
}

export function queueSummary(list) {
  const ops = list || []
  return {
    count: ops.length,
    ratings: ops.filter((op) => op.type === 'rating').length,
    choices: ops.filter((op) => op.type === 'choice').length,
    notes: ops.filter((op) => op.type === 'note').length,
    walks: ops.filter((op) => op.type === 'walk').length,
    routes: ops.filter((op) => op.type === 'route').length,
  }
}

// Een wandeling uit een gps-bestand in de wachtrij. De sleutel komt uit het
// bestand zelf (begin, duur, afstand): hetzelfde bestand twee keer importeren
// zet dus geen tweede regel in de wachtrij.
export function walkKey(payload) {
  return `walk:${payload.startedAt}|${payload.seconds}|${payload.meters}`
}

export function walkOp(payload) {
  return { key: walkKey(payload), type: 'walk', url: '/api/walks', payload }
}

// Een wens uit de wenslijst. De id komt van de app, zodat een wens die zonder
// bereik is gezet later dezelfde id houdt en niet dubbel in de lijst komt.
export function wishAddOp(wish) {
  return {
    key: `wish-add:${wish.id}`,
    type: 'wish',
    url: '/api/wish',
    payload: { id: wish.id, name: wish.name, genre: wish.genre || '' },
  }
}

export function wishRemoveOp(id) {
  return { key: `wish-remove:${id}`, type: 'wish-remove', url: '/api/wish/remove', payload: { id } }
}

// Een klokmeting van een overstap. De sleutel is het podepaar, zodat een
// bijgestelde tijd de eerdere verving in plaats van allebei te versturen.
export function routeOp(payload) {
  const id = [payload.from, payload.to].sort().join('|')
  return { key: `route:${id}`, type: 'route', url: '/api/route', payload }
}

// De tent vastleggen of wissen. Eén regel: de laatste vastlegging telt.
export function tentOp(payload) {
  return { key: 'tent', type: 'tent', url: '/api/tent', payload: payload || {} }
}

// Waar je staat, per account. Eén regel: de laatste keuze telt.
export function hereOp(here) {
  return { key: 'here', type: 'here', url: '/api/here', payload: { here: here || '' } }
}

// Een plek op de kaart (wc, ehbo, eten, kraam, afspreekplek). De id komt van de
// app, zodat een tik die opnieuw wordt verstuurd dezelfde plek houdt.
export function spotAddOp(spot) {
  return { key: `spot:${spot.id}`, type: 'spot', url: '/api/spots', payload: spot }
}

export function spotRemoveOp(id) {
  return { key: `spot-remove:${id}`, type: 'spot-remove', url: '/api/spots/remove', payload: { id } }
}

export function walkRemoveOp(id) {
  return { key: `walk-remove:${id}`, type: 'walk-remove', url: '/api/walks/remove', payload: { id } }
}

// De paklijst: een eigen item houdt de id die de app al had, zodat het na het
// verzenden hetzelfde item is en niet dubbel in de lijst komt. Weghalen en
// afvinken gaan als aparte regels mee; de wachtrij bewaart de volgorde.
export function packingAddOp(item) {
  return {
    key: `packing-add:${item.id}`,
    type: 'packing-add',
    url: '/api/packing/add',
    payload: {
      id: item.id,
      label: item.label,
      group: item.group,
      scope: item.scope || 'shared',
      owner: item.owner || item.owner_id || null,
    },
  }
}

// Wat je weghaalt, moet meteen in de prullenbak staan — ook als de verwijdering
// nog niet verzonden is. Daarom gaat het label en de groep mee als `item`: dat
// blijft op het toestel (het gaat niet mee in de payload) en is genoeg om de
// regel in de prullenbak te tonen en het terugzetten terug te draaien.
export function packingRemoveOp(id, item) {
  const op = { key: `packing-remove:${id}`, type: 'packing-remove', url: '/api/packing/remove', payload: { id } }
  return item ? { ...op, item } : op
}

// Terugzetten uit de prullenbak. Net als bij weghalen blijft het item zelf op
// het toestel: `item` (label, groep, notitie, oud vinkje) gaat niet mee in de
// payload, maar is genoeg om het item meteen weer in de lijst te zetten.
export function packingRestoreOp(id, item) {
  const op = {
    key: `packing-restore:${id}`,
    type: 'packing-restore',
    url: '/api/packing/restore',
    payload: { id },
  }
  return item ? { ...op, item } : op
}

// Een item van een notitie voorzien, of een eigen item hernoemen en verplaatsen.
// Eén regel per item: de laatste bewerking telt.
export function packingEditOp(id, patch) {
  // Alleen wat er verandert: een notitie bij een bronitem stuurt geen lege
  // naam en groep mee, want die blijven van de bron.
  const payload = { id, note: patch.note || '' }
  if (patch.label) payload.label = patch.label
  if (patch.group) payload.group = patch.group
  return { key: `packing-edit:${id}`, type: 'packing-edit', url: '/api/packing/edit', payload }
}

// Bij "allebei" heeft ieder zijn eigen vinkje. De gebruiker hoort daarom in de
// sleutel: anders zou het vinkje van de een dat van de ander overschrijven.
export function packingCheckOp(id, checked, forUser) {
  const target = forUser || ''
  return {
    key: `packing:${id}:${target || 'samen'}`,
    type: 'packing',
    url: '/api/packing/check',
    payload: target ? { id, checked, for: target } : { id, checked },
  }
}

// Voor wie, wie het meeneemt en of het nog gekocht moet worden. Eén regel per
// item: de laatste keuze telt, ook als je offline meerdere dingen aanpast.
export function packingMetaOp(id, meta) {
  return {
    key: `packing-meta:${id}`,
    type: 'packing-meta',
    url: '/api/packing/meta',
    payload: { id, scope: meta.scope || 'shared', owner: meta.owner || null, buy: meta.buy ? 1 : 0 },
  }
}

function packingPeople(users) {
  return Array.isArray(users) ? users : []
}

// Welke mensen een vinkje nodig hebben voor dit item. Bij een gedeeld item
// houdt de server één vinkje bij; bij "allebei" en één iemand staat het hier.
function packingCheckList(row, users) {
  const people = packingPeople(users)
  if (row.scope === 'owner') {
    const owner = people.find((entry) => String(entry.id) === String(row.owner_id))
    return owner ? [owner] : []
  }
  return row.scope === 'both' ? people : []
}

function ensureChecks(row, users) {
  const current = new Map((row.checks || []).map((check) => [String(check.user_id), check]))
  row.checks = packingCheckList(row, users).map((user) => {
    const check = current.get(String(user.id))
    return {
      user_id: user.id,
      name: user.name,
      checked: check && check.checked ? 1 : 0,
      checked_at: check ? check.checked_at : null,
    }
  })
}

// Dezelfde regel als de server: een andere doelgroep wist de oude vinkjes, een
// andere "neemt mee" bij een gedeeld item laat ze staan.
export function applyPackingMeta(row, meta, users) {
  const currentScope = row.scope || 'shared'
  const nextScope = ['shared', 'both', 'owner'].includes(meta.scope) ? meta.scope : 'shared'
  const nextOwner = nextScope === 'both' ? null : meta.owner || null
  const changed = nextScope !== currentScope || (nextScope !== 'shared' && nextOwner !== (row.owner_id || null))
  row.scope = nextScope
  row.owner_id = nextOwner
  row.buy = meta.buy ? 1 : 0
  if (changed) {
    row.checked = 0
    row.checked_by = null
    row.checked_at = null
    row.checks = []
  }
  ensureChecks(row, users)
  return row
}

export function applyPackingCheck(row, payload, me, users) {
  const person = me && typeof me === 'object' ? me : { id: null, name: me || null }
  const checked = payload.checked ? 1 : 0
  if ((row.scope || 'shared') === 'shared') {
    row.checked = checked
    row.checked_by = checked ? person.name || null : null
    row.checked_at = checked ? new Date().toISOString() : null
    if (checked) row.buy = 0
    return row
  }
  ensureChecks(row, users)
  const target = payload.for || (row.scope === 'owner' ? row.owner_id : person.id)
  const check = (row.checks || []).find((entry) => String(entry.user_id) === String(target))
  if (!check) return row
  check.checked = checked
  check.checked_at = checked ? new Date().toISOString() : null
  const done = row.checks.length > 0 && row.checks.every((entry) => entry.checked)
  row.checked = done ? 1 : 0
  row.checked_by = row.checks.filter((entry) => entry.checked).map((entry) => entry.name).join(' + ') || null
  row.checked_at = done ? new Date().toISOString() : null
  if (done) row.buy = 0
  return row
}

// De paklijst zoals je hem op dit toestel ziet: de serverstand plus wat nog in
// de wachtrij staat. Een offline toegevoegd item krijgt `pending`, een offline
// verwijderd item valt weg, en een offline vinkje telt meteen mee.
export function applyPackingQueue(list, ops, me, users) {
  const queue = ops || []
  const rows = (list || []).map((row) => ({
    ...row,
    scope: row.scope || 'shared',
    owner_id: row.owner_id || null,
    buy: row.buy ? 1 : 0,
    checks: (row.checks || []).map((check) => ({ ...check })),
  }))
  const removed = new Set(
    queue.filter((op) => op.type === 'packing-remove' && op.payload).map((op) => String(op.payload.id)),
  )

  for (const op of queue) {
    if (op.type !== 'packing-add' || !op.payload) continue
    const id = String(op.payload.id || '')
    if (!id || rows.some((row) => String(row.id) === id)) continue
    rows.push({
      id,
      edition: '2027',
      group_label: op.payload.group,
      label: op.payload.label,
      sort: Number.MAX_SAFE_INTEGER,
      checked: 0,
      checked_by: null,
      checked_at: null,
      custom: 1,
      scope: op.payload.scope || 'shared',
      owner_id: op.payload.owner || null,
      buy: 0,
      checks: [],
      pending: true,
    })
  }

  // Een gepland terugzetten zet het item weer in de lijst, op de plek waar het
  // stond, met zijn groep, notitie en oude vinkje. Pas na het verzenden komt de
  // echte rij van de server terug; tot die tijd staat er `pending` bij.
  for (const op of queue) {
    if (op.type !== 'packing-restore' || !op.payload) continue
    const id = String(op.payload.id || '')
    if (!id || rows.some((row) => String(row.id) === id)) continue
    const info = op.item || {}
    const row = {
      id,
      edition: '2027',
      group_label: info.group_label || '',
      label: info.label || 'Item',
      note: info.note || null,
      sort: info.sort === undefined || info.sort === null ? Number.MAX_SAFE_INTEGER : Number(info.sort),
      checked: info.checked ? 1 : 0,
      checked_by: info.checked_by || null,
      checked_at: info.checked_at || null,
      custom: info.custom ? 1 : 0,
      scope: info.scope || 'shared',
      owner_id: info.owner_id || null,
      buy: info.buy ? 1 : 0,
      checks: [],
      pending: true,
    }
    const at = rows.findIndex((entry) => Number(entry.sort) > row.sort)
    if (at < 0) rows.push(row)
    else rows.splice(at, 0, row)
  }

  const out = rows.filter((row) => !removed.has(String(row.id)))
  for (const op of queue) {
    if (!op.payload) continue
    const row = out.find((entry) => String(entry.id) === String(op.payload.id))
    if (!row) continue
    if (op.type === 'packing-meta') applyPackingMeta(row, op.payload, users)
    if (op.type === 'packing-edit') {
      if (op.payload.label) row.label = op.payload.label
      if (op.payload.group) row.group_label = op.payload.group
      row.note = op.payload.note || null
    }
    if (op.type === 'packing') applyPackingCheck(row, op.payload, me, users)
  }
  return out
}

// De wandelingen die nog niet verzonden zijn, als rijen zoals de server ze zou
// teruggeven. Zo kloppen het totaal en de geschiedenis meteen, ook zonder
// bereik, en zie je aan `pending` dat ze nog onderweg zijn.
export function pendingWalks(list) {
  return (list || [])
    .filter((op) => op && op.type === 'walk' && op.payload)
    .map((op) => ({
      id: op.key,
      from_stage: op.payload.from,
      to_stage: op.payload.to,
      meters: Number(op.payload.meters) || 0,
      seconds: Number(op.payload.seconds) || 0,
      started_at: op.payload.startedAt,
      pending: true,
    }))
}
