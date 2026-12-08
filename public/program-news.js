// Hoort dit officiële bericht bij de programmering? Het programmablok op de
// Home-pagina toont de wijzigingen uit de import plus de officiële berichten
// die daar echt over gaan: afzeggingen, verzettingen, nieuwe namen en ander
// programmanieuws. Een bericht over kaartverkoop of de aftermovie hoort daar
// niet — dat staat in de nieuwslijst eronder.
//
// Puur en zonder DOM, zodat de regel te testen is (test/program-news.test.js).
// Eerst de bron: alleen wat lowlands.nl zelf plaatst telt als officieel
// programmanieuws. Daarbinnen twee signalen, allebei uit de tekst zelf:
// 1. een woord dat een wijziging in de programmering aanduidt;
// 2. de naam van een act die in deze editie in de lijst staat. Een officieel
//    bericht dat een act noemt gaat over die act; zonder naam zou een
//    aankondiging zonder de woorden hieronder gemist worden.
// Nieuws van een andere bron over een ander festival blijft dus in de
// nieuwslijst eronder staan.

const PROGRAM_WORDS = [
  'afgelast',
  'afzeg',
  'zegt af',
  'zeggen af',
  'gaat niet door',
  'gaan niet door',
  'geannuleerd',
  'gecanceld',
  'verzet',
  'verplaatst',
  'wijzig',
  'gewijzigd',
  'aanvangstijd',
  'tijdschema',
  'speelschema',
  'blokkenschema',
  'programma',
  'programmering',
  'line-up',
  'lineup',
  'treedt niet op',
  'optreden af',
  'uit het programma',
  'niet meer op het programma',
  'vervangt',
  'vervanger',
  'nieuwe naam',
  'nieuwe namen',
  'toegevoegd aan',
]

function normalize(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function isLowlandsSource(item) {
  if (!item) return false
  const label = String(item.source_label || '').toLowerCase()
  const url = String(item.source_url || '').toLowerCase()
  return label.startsWith('lowlands.nl') || /^https?:\/\/(www\.)?lowlands\.nl\//.test(url)
}

export function isProgramNews(item, names = []) {
  if (!isLowlandsSource(item)) return false
  const text = normalize(`${item.title || ''} ${item.summary || ''}`)
  if (!text.trim()) return false
  if (PROGRAM_WORDS.some((word) => text.includes(word))) return true
  return (Array.isArray(names) ? names : []).some((name) => {
    const clean = normalize(name).trim()
    if (clean.length < 4) return false
    return new RegExp(`(^|[^a-z0-9])${escapeRegExp(clean)}([^a-z0-9]|$)`).test(text)
  })
}
