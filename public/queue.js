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
