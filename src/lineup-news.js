// Bevestigde namen uit een officieel bericht van lowlands.nl.
//
// Lowlands publiceert geen machinaal blokkenschema, maar kondigt namen wél zelf
// aan in een update ("Sam Fender, BICEP en De Jeugd van Tegenwoordig zijn de
// eerste drie bevestigingen voor LL27!"). Die namen horen in de artiestenlijst,
// ook zonder dag, tijd of podium: het zijn bevestigingen, geen geruchten.
//
// Deze functie leest alleen wat er letterlijk staat, en alleen bij de organisatie
// zelf. Een lijstje uit een andere bron is geen bevestiging voor Lowlands. Ziet
// de zin er niet uit als een bevestiging, dan komt er niets uit — liever geen
// naam dan een verzonnen artiest.
//
// Puur en zonder netwerk, zodat het te testen is (test/lineup-news.test.js).

import { aboutPastEdition } from './news-feed.js'
import { TICKET_EDITION_YEAR } from '../public/tickets.js'
import { normalizeArtistName } from '../public/wishes.js'

const OFFICIAL_LOWLANDS = /^https?:\/\/(www\.)?lowlands\.nl\//i

function isOfficial(item) {
  const label = String((item && (item.source_label || item.sourceLabel)) || '').toLowerCase()
  const url = String((item && (item.source_url || item.link)) || '')
  return label.startsWith('lowlands.nl') || OFFICIAL_LOWLANDS.test(url)
}

// Noemt het bericht de komende editie? "LL27", "Lowlands 2027", "'27" of
// gewoon "2027". Zonder die verwijzing kan een oud bericht over een vorige
// editie alsnog namen opleveren; die slaan we liever over.
function mentionsEdition(text, year) {
  const short = String(year).slice(2)
  const patterns = [
    new RegExp(`\\bll\\s*['’]?${short}\\b`, 'i'),
    new RegExp(`\\blowlands\\s*['’]?${year}\\b`, 'i'),
    new RegExp(`\\blowlands\\s*['’]?${short}\\b`, 'i'),
    new RegExp(`\\b${year}\\b`),
  ]
  return patterns.some((pattern) => pattern.test(text))
}

// Woorden die van een naam een zin maken. Een artiest die "Festival" heet zou
// hier sneuvelen, maar dat is zeldzamer dan een gemiste aankondiging die als
// artiest in de lijst belandt.
const NOT_A_NAME =
  /\b(lowlands|ll\s*'?27|festival|line-?up|programma|programmering|namen?|bevestig\w*|kaartverkoop|ticket\w*|verkoop\w*|datum|editie|vandaag|gisteren|maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag|eerste|tweede|derde)\b/i

const PRONOUNS = /^(het|dit|dat|er|we|ze|zij|hij|men|deze|die|ook)$/i

function validName(value) {
  const name = String(value || '')
    .trim()
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, '')
    .replace(/\s+/g, ' ')
  if (name.length < 2 || name.length > 60) return false
  if (PRONOUNS.test(name)) return false
  // Een naam begint met een hoofdletter of cijfer, en bevat minstens één
  // hoofdletter. "de jeugd van tegenwoordig" is een zin, geen artiestennaam.
  if (!/^[\p{Lu}\p{L}\p{N}]/u.test(name) || !/\p{Lu}/u.test(name)) return false
  if (NOT_A_NAME.test(name)) return false
  if (/[.!?;:,]$/.test(name)) return false
  if (name.split(/\s+/).length > 9) return false
  return true
}

function cleanupSubject(value) {
  return String(value || '')
    .trim()
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, '')
    .replace(/^(?:ook|en|maar|daarnaast|verder|vandaag|nu)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim()
}

// "A, B en C" wordt drie namen. Zonder komma's splitsen we alleen bij een
// meervoudig werkwoord ("A en B zijn bevestigd"); een duo dat zelf "en" heet
// blijft zo heel.
function splitNames(subject, plural) {
  // De zin kan op een punt eindigen; die hoort niet bij de laatste naam.
  let value = cleanupSubject(subject).replace(/[.!?]+$/g, '').trim()
  if (!value) return []
  let parts
  if (value.includes(',')) {
    parts = value
      .split(/\s*,\s*/)
      .map((part) => part.trim())
      .filter(Boolean)
    const last = parts.pop()
    const pair = /^(.+)\s+en\s+(.+)$/i.exec(last)
    if (pair) parts.push(pair[1], pair[2])
    else parts.push(last)
  } else if (plural) {
    const pair = /^(.+)\s+en\s+(.+)$/i.exec(value)
    parts = pair ? [pair[1], pair[2]] : [value]
  } else {
    parts = [value]
  }
  return parts.map(cleanupSubject).filter(validName)
}

// Eén zin die een bevestiging kan zijn. Drie vormen, allemaal letterlijk uit de
// tekst: "X, Y en Z zijn (de eerste) bevestigingen", "X is bevestigd" en
// "Lowlands voegt X toe". Daarnaast een kop met een dubbele punt en daarachter
// de namen ("De eerste namen voor LL27: X, Y en Z").
function namesInSentence(sentence) {
  const confirm = /^(.+?)\s+(zijn|is)\s+(?:de\s+)?(?:eerste\s+(?:\w+\s+){0,2})?(bevestigingen?|bevestigd|toegevoegd)\b/i.exec(
    sentence,
  )
  if (confirm) return splitNames(confirm[1], /^zijn$/i.test(confirm[2]))

  const list = /^(?:de\s+|dit\s+zijn\s+)?(?:eerste\s+|nieuwe\s+|meer\s+)?(?:namen|bevestigingen|artiesten|acts)\b[^:]{0,80}:\s*(.+)$/i.exec(
    sentence,
  )
  if (list) return splitNames(list[1], true)

  const adds = /\bvoeg(?:t|de)\s+(.+?)\s+toe\b/i.exec(sentence)
  if (adds) return splitNames(adds[1], true)

  return []
}

// Alle bevestigde namen uit de officiële berichten, met de zin waar ze uit
// komen als bewijs. Dezelfde naam twee keer (of met andere hoofdletters) is één
// artiest.
export function confirmedNamesFromNews(rows, { editionYear = TICKET_EDITION_YEAR } = {}) {
  const year = Number(editionYear) || TICKET_EDITION_YEAR
  const list = Array.isArray(rows) ? rows : []
  const found = new Map()

  const ordered = [...list].sort((a, b) =>
    String((b && (b.published_at || b.publishedAt)) || '').localeCompare(
      String((a && (a.published_at || a.publishedAt)) || ''),
    ),
  )

  for (const row of ordered) {
    if (!isOfficial(row)) continue
    const item = {
      title: row.title,
      summary: row.summary,
      publishedAt: row.published_at || row.publishedAt,
    }
    if (aboutPastEdition(item, year)) continue

    // Titel en inleiding apart houden: zonder punt ertussen zou de titel aan de
    // eerste naam vastplakken ("Eerste namen en start kaarverkoop Sam Fender").
    const text = [item.title, item.summary]
      .map((part) => String(part || '').trim())
      .filter(Boolean)
      .join('. ')
    if (!text || !mentionsEdition(text, year)) continue

    for (const sentence of text.split(/(?<=[.!?])\s+/)) {
      for (const name of namesInSentence(sentence)) {
        const key = normalizeArtistName(name)
        if (!key || found.has(key)) continue
        found.set(key, {
          name,
          quote: sentence.trim().slice(0, 400),
          title: String(row.title || ''),
          link: String(row.source_url || row.link || ''),
          publishedAt: String(item.publishedAt || ''),
          sourceLabel: String(row.source_label || 'lowlands.nl'),
        })
      }
    }
  }

  return [...found.values()]
}
