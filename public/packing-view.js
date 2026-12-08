// Weergave-helpers voor de paklijst. Ze staan apart van packing.js, zodat een
// oude service-worker die packing.js nog uit de cache serveert de nieuwe app
// niet stukmaakt: dit bestand kent de oude cache niet en komt vers van het net.
//
// Puur en zonder DOM, zodat de regels los te testen zijn (test/packing.test.js).

// Eén vinkje van één persoon. Bij een gedeeld item telt het gedeelde vinkje
// voor allebei; bij "allebei" en één iemand heeft ieder zijn eigen vinkje.
export function packingCheckFor(item, userId) {
  const scope = item.scope || 'shared'
  if (scope === 'shared') return Boolean(item.checked)
  const check = (item.checks || []).find((entry) => String(entry.user_id) === String(userId))
  return Boolean(check && check.checked)
}

// De voortgang over de hele lijst en per persoon. Een gedeeld item telt voor
// allebei; een persoonlijk item alleen voor wie het nodig heeft.
export function packingProgress(list, users) {
  const rows = list || []
  const people = (users || []).map((user) => {
    const relevant = rows.filter((item) => {
      const scope = item.scope || 'shared'
      return scope === 'shared' || scope === 'both' || (scope === 'owner' && item.owner_id === user.id)
    })
    return {
      id: user.id,
      name: user.name,
      done: relevant.filter((item) => packingCheckFor(item, user.id)).length,
      total: relevant.length,
    }
  })
  return {
    done: rows.filter((item) => item.checked).length,
    total: rows.length,
    buy: rows.filter((item) => item.buy && !item.checked).length,
    personal: rows.some((item) => (item.scope || 'shared') !== 'shared'),
    people,
  }
}

// Twee items zijn hetzelfde als hun labels hetzelfde zijn. Hoofdletters,
// dubbele spaties en leestekens aan het eind tellen daarbij niet mee, zodat
// "Tandenborstel" en "tandenborstel " niet als twee dingen naast elkaar komen.
export function packingLabelKey(label) {
  return String(label || '')
    .trim()
    .toLowerCase()
    .replace(/[.,;:!?]+$/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

// De notitieregel zoals hij overal telt: één regel, zonder spaties aan het
// begin of eind en met enkele spaties ertussen. De app en de Worker gebruiken
// dezelfde functie, zodat je offline meteen ziet wat er na het synchroniseren
// staat.
export function packingNote(value) {
  return String(value || '')
    .trim()
    .replace(/\s+/g, ' ')
}

// Het item dat hetzelfde label al heeft, of null. Zo zie je vóór het toevoegen
// dat iets er al bij staat, ook als het nog in de wachtrij staat.
export function packingDuplicate(list, label, { exceptId = null } = {}) {
  const key = packingLabelKey(label)
  if (!key) return null
  return (
    (list || []).find(
      (item) =>
        (exceptId == null || String(item.id) !== String(exceptId)) && packingLabelKey(item.label) === key,
    ) || null
  )
}

// De prullenbak: wat de server al verborgen heeft, plus wat je op dit toestel
// weghaalde maar nog niet verzond. Die laatste hoort er meteen in te staan,
// anders kun je hem zonder bereik niet terugzetten.
export function packingTrash(serverTrash, ops) {
  // Wat je al terugzette hoort niet meer in de prullenbak, ook niet zolang de
  // server het item nog verborgen houdt: het staat dan al weer in de lijst.
  const restored = new Set(
    (ops || [])
      .filter((op) => op && op.type === 'packing-restore' && op.payload)
      .map((op) => String(op.payload.id || '')),
  )
  const out = (serverTrash || []).filter((row) => !restored.has(String(row.id))).map((row) => ({ ...row }))
  const known = new Set(out.map((row) => String(row.id)))
  for (const op of ops || []) {
    if (!op || op.type !== 'packing-remove' || !op.payload) continue
    const id = String(op.payload.id || '')
    if (!id || known.has(id)) continue
    const info = op.item || {}
    out.push({
      id,
      label: info.label || op.payload.label || 'Item',
      group_label: info.group_label || '',
      note: info.note || null,
      custom: info.custom ? 1 : 0,
      queued: true,
    })
    known.add(id)
  }
  return out
}

// Zoeken en filteren zonder de lijst aan te passen. "Mijn spullen" is wat aan
// jou is toegewezen of allebei is; een gedeeld item zonder eigenaar hoort er
// dus niet bij.
export function packingMatches(item, { query = '', filter = 'alles', meId = null } = {}) {
  const text = String(query || '').trim().toLowerCase()
  if (text) {
    const haystack = `${item.label || ''} ${item.group_label || ''}`.toLowerCase()
    if (!haystack.includes(text)) return false
  }
  const scope = item.scope || 'shared'
  if (filter === 'open') return !item.checked
  if (filter === 'kopen') return Boolean(item.buy) && !item.checked
  if (filter === 'mijn') {
    if (!meId) return false
    return scope === 'both' || item.owner_id === meId
  }
  return true
}
