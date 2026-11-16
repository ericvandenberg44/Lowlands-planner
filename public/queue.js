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
  }
}
