// Kandidaten voor Lowlands 2027: namen die nog niet bevestigd zijn, zonder dag,
// tijd of podium. De app toont ze onder "niet bevestigd" met hun bron erbij.
//
// Twee soorten, en het verschil is geen detail:
//   - rumor:       media meldden de naam in verband met Lowlands (weekrapport).
//   - speculation: een forumwens met een haakje (nieuw album, tour), uit het
//                  Festileaks-topic over Lowlands 2027.
// Er wordt niets bij verzonnen: geen dag, geen tijd, geen podium.
//
// De lijst wordt één keer per versie ingevoegd (zie SEED_CANDIDATES_VERSION in de
// Worker). Daarna is het gewone data: een naam die jullie weghalen komt bij de
// volgende start niet terug. Een kandidaat erbij of eraf vraagt een nieuwe
// versie, net als bij de oefenstand en de loopafstanden.
export const SEED_CANDIDATES_VERSION = '2027-2'

// De bron is de post zelf, niet het hele topic: daar staat de naam met het haakje
// (album of tour) dat hem tot een kandidaat maakt. Froukje, De Staat en Nothing But
// Thieves staan in dezelfde post, want daar worden ze samen genoemd.
export const FORUM_THREAD = 'https://forum.festileaks.com/threads/lowlands-2027.4338/'
const forumPost = (id) => `https://forum.festileaks.com/posts/${id}/`
const POST_NAME_AND_HOOKS = forumPost(714434)
const POST_OPPOSITES = forumPost(713850)
const POST_WARONDRUGS = forumPost(714351)
const POST_BICEP = forumPost(755561)
const WEEKREPORT_AGUILERA =
  'https://festileaks.com/2026/11/christina-aguilera-naar-pools-festival-in-augustus-kanshebber-lowlands-2027/'
const WEEKREPORT_POOLS =
  'https://kulturalnemedia.pl/muzyka/christina-aguilera-tove-lo-i-david-kushner-na-orange-warsaw-festival-2027/'

export const SEED_CANDIDATES = [
  { id: 'rumor-aguilera', name: 'Christina Aguilera', genre: 'pop / r&b', country: 'VS', status: 'rumor', source: WEEKREPORT_AGUILERA },
  { id: 'rumor-tovelo', name: 'Tove Lo', genre: 'elektropop', country: 'Zweden', status: 'rumor', source: WEEKREPORT_POOLS },
  { id: 'rumor-kushner', name: 'David Kushner', genre: 'indie folk', country: 'VS', status: 'rumor', source: WEEKREPORT_POOLS },
  { id: 'rumor-katseye', name: 'KATSEYE', genre: 'pop', country: 'internationaal', status: 'rumor', source: WEEKREPORT_POOLS },
  // Speculatie van het forum, elk met de post waarin de naam en het haakje staan.
  { id: 'spec-bicep', name: 'BICEP', genre: 'elektronisch', country: 'Verenigd Koninkrijk', status: 'speculation', source: POST_BICEP },
  { id: 'spec-opposites', name: 'The Opposites', genre: 'nederhop', country: 'Nederland', status: 'speculation', source: POST_OPPOSITES },
  { id: 'spec-warondrugs', name: 'The War on Drugs', genre: 'indie rock', country: 'VS', status: 'speculation', source: POST_WARONDRUGS },
  { id: 'spec-froukje', name: 'Froukje', genre: 'nederpop', country: 'Nederland', status: 'speculation', source: POST_NAME_AND_HOOKS },
  { id: 'spec-destaat', name: 'De Staat', genre: 'rock', country: 'Nederland', status: 'speculation', source: POST_NAME_AND_HOOKS },
  { id: 'spec-nothingbutthieves', name: 'Nothing But Thieves', genre: 'rock', country: 'Verenigd Koninkrijk', status: 'speculation', source: POST_NAME_AND_HOOKS },
]
