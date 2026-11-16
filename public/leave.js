// Vertrekadvies: wanneer moet je weg om op tijd bij je volgende gekozen optreden
// te zijn? Loopsnelheid 3 km/u = 50 meter per minuut, zoals overal in de app.
//
// Puur en zonder DOM, zodat de rekensom los te testen is (test/leave.test.js).

export const WALK_METERS_PER_MINUTE = 50

export function travelMinutes(meters) {
  if (meters == null) return null
  const value = Number(meters)
  if (!Number.isFinite(value) || value < 0) return null
  if (value === 0) return 0
  return Math.max(1, Math.round(value / WALK_METERS_PER_MINUTE))
}

// Afstand tussen twee podia: een eigen meting gaat voor de kaartafstand, en
// staat het podium niet op de plattegrond, dan is er geen afstand (null).
// Stilstaan op hetzelfde podium kost geen looptijd.
export function routeMetersBetween(routes, from, to) {
  if (!from || !to) return null
  if (from === to) return 0
  const id = [from, to].sort().join('|')
  const rows = (routes || []).filter((row) => row && row.id === id)
  if (!rows.length) return null
  const own = rows.find((row) => row.source !== 'kaart')
  const row = own || rows[0]
  return row.meters == null ? Math.round(Number(row.minutes) * WALK_METERS_PER_MINUTE) : Number(row.meters)
}

// Het starttijdstip min de looptijd. `minutesUntilLeave` is hoeveel minuten je
// nog hebt voordat je moet lopen; `late` betekent: het is tijd (of te laat).
export function leavePlan({ nowMinute, startMinute, travel }) {
  // Let op: Number(null) is 0, dus lege waarden eerst tot NaN maken.
  const values = [nowMinute, startMinute, travel].map((value) =>
    value == null || value === '' ? NaN : Number(value),
  )
  if (!values.every((value) => Number.isFinite(value)) || values[2] < 0) return null
  const leaveAt = values[1] - values[2]
  return {
    leaveAt,
    minutesUntilLeave: leaveAt - values[0],
    late: leaveAt <= values[0],
  }
}
