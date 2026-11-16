// Eén lijst met statussen die "nog niet bevestigd" betekenen: gerucht of
// speculatie. De editie-tellingen in de Worker (SQL) en de tabbladen in de app
// gebruiken allebei deze lijst, zodat ze niet uit elkaar kunnen lopen.
//
// Puur en zonder DOM: de Worker importeert hem bij de build, de browser laadt
// hetzelfde bestand, en test/act-status.test.js controleert de lijst.

export const UNCONFIRMED_STATUSES = ['rumor', 'rumour', 'speculation', 'gerucht', 'speculatie']

// Klaar om in SQL te plakken: LOWER(COALESCE(status, '')) IN (<dit>).
export const UNCONFIRMED_STATUS_SQL = UNCONFIRMED_STATUSES.map((status) => `'${status}'`).join(', ')

export function isUnconfirmedStatus(value) {
  const status = String(value == null ? '' : value).trim().toLowerCase()
  return UNCONFIRMED_STATUSES.includes(status)
}
