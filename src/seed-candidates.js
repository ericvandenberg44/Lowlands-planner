// Kandidaten voor Lowlands 2027: namen die nog niet bevestigd zijn, zonder dag,
// tijd of podium. De app toont ze onder "niet bevestigd" met hun bron erbij.
//
// Twee soorten, en het verschil is geen detail:
//   - rumor:       media meldden de naam in verband met Lowlands (weekrapport).
//   - speculation: een forumwens met een haakje (nieuw album, tour), uit het
//                  Festileaks-topic over Lowlands 2027.
// Er wordt niets bij verzonnen: geen dag, geen tijd, geen podium.
//
// Bij elke kandidaat staat de bron én de datum waarop die bron de naam noemde:
// de publicatiedatum van het artikel, of het moment waarop de post geplaatst is.
// Die datum komt uit de bron zelf; noemt de bron er geen, dan blijft het veld leeg
// in plaats van dat er een datum bij bedacht wordt.
//
// Daarnaast staan de kop van het artikel of de titel van het forumtopic en de
// letterlijke passage waarin de naam aan Lowlands gekoppeld wordt erbij, zodat je
// het stuk zelf kunt teruglezen en beoordelen of het echt een gerucht is. Alleen
// een bron die Lowlands zelf noemt telt: een artikel over een andere festivalboeking
// is geen Lowlands-gerucht, ook niet als de naam dezelfde is.
//
// De lijst wordt één keer per versie ingevoegd (zie SEED_CANDIDATES_VERSION in de
// Worker). Daarna is het gewone data: een naam die jullie weghalen komt bij de
// volgende start niet terug. Een kandidaat erbij of eraf vraagt een nieuwe
// versie, net als bij de oefenstand en de loopafstanden.
export const SEED_CANDIDATES_VERSION = '2027-4'

// De bron is de post zelf, niet het hele topic: daar staat de naam met het haakje
// (album of tour) dat hem tot een kandidaat maakt. Froukje en De Staat staan in
// dezelfde post, want daar worden ze samen genoemd.
export const FORUM_THREAD = 'https://forum.festileaks.com/threads/lowlands-2027.4338/'
const forumPost = (id) => `https://forum.festileaks.com/posts/${id}/`
const POST_OPPOSITES = forumPost(713850)
const POST_WARONDRUGS = forumPost(714351)
const POST_NAME_AND_HOOKS = forumPost(714434)
const POST_NOTHINGBUTTHIEVES = forumPost(724471)
const POST_BICEP = forumPost(755561)

// Eén artikel noemt alle vier de Orange Warsaw-namen en zegt erbij waarom ze
// kanshebber zijn voor Lowlands. De Poolse aankondiging van dat festival noemt
// Lowlands nergens en is daarom geen bron voor een Lowlands-gerucht.
const ORANGE_WARSAW =
  'https://festileaks.com/2026/11/christina-aguilera-naar-pools-festival-in-augustus-kanshebber-lowlands-2027/'
const ORANGE_WARSAW_TITLE = 'Christina Aguilera naar Pools festival in augustus, kanshebber Lowlands 2027?'
const ORANGE_WARSAW_QUOTE =
  'Het festival is een week voor Lowlands 2027 en daarmee zijn deze namen ook kanshebber voor een mooie spot in Biddinghuizen.'

// De datum per post is de plaatsingsdatum van die post op het forum.
const FORUM = 'Festileaks-forum'
const FORUM_TITLE = 'Lowlands 2027'

export const SEED_CANDIDATES = [
  {
    id: 'rumor-aguilera',
    name: 'Christina Aguilera',
    genre: 'pop / r&b',
    country: 'VS',
    status: 'rumor',
    source: ORANGE_WARSAW,
    sourceName: 'Festileaks',
    sourceDate: '2026-11-04',
    sourceTitle: ORANGE_WARSAW_TITLE,
    sourceQuote: ORANGE_WARSAW_QUOTE,
  },
  {
    id: 'rumor-tovelo',
    name: 'Tove Lo',
    genre: 'elektropop',
    country: 'Zweden',
    status: 'rumor',
    source: ORANGE_WARSAW,
    sourceName: 'Festileaks',
    sourceDate: '2026-11-04',
    sourceTitle: ORANGE_WARSAW_TITLE,
    sourceQuote: ORANGE_WARSAW_QUOTE,
  },
  {
    id: 'rumor-kushner',
    name: 'David Kushner',
    genre: 'indie folk',
    country: 'VS',
    status: 'rumor',
    source: ORANGE_WARSAW,
    sourceName: 'Festileaks',
    sourceDate: '2026-11-04',
    sourceTitle: ORANGE_WARSAW_TITLE,
    sourceQuote: ORANGE_WARSAW_QUOTE,
  },
  {
    id: 'rumor-katseye',
    name: 'KATSEYE',
    genre: 'pop',
    country: 'internationaal',
    status: 'rumor',
    source: ORANGE_WARSAW,
    sourceName: 'Festileaks',
    sourceDate: '2026-11-04',
    sourceTitle: ORANGE_WARSAW_TITLE,
    sourceQuote: ORANGE_WARSAW_QUOTE,
  },
  // Speculatie van het forum, elk met de post waarin de naam en het haakje staan.
  {
    id: 'spec-bicep',
    name: 'BICEP',
    genre: 'elektronisch',
    country: 'Verenigd Koninkrijk',
    status: 'speculation',
    source: POST_BICEP,
    sourceName: FORUM,
    sourceDate: '2026-11-13',
    sourceTitle: FORUM_TITLE,
    sourceQuote:
      'Bicep lijkt me echt een goede Lowlands headliner. Mooi in het donker met een vette lichtshow + nieuw album 29 januari.',
  },
  {
    id: 'spec-opposites',
    name: 'The Opposites',
    genre: 'nederhop',
    country: 'Nederland',
    status: 'speculation',
    source: POST_OPPOSITES,
    sourceName: FORUM,
    sourceDate: '2026-08-24',
    sourceTitle: FORUM_TITLE,
    sourceQuote: 'Makkelijk scoren, maar Opposites komen met een nieuwe plaat. Dat lijkt ook wel een zekerheidje…?',
  },
  {
    id: 'spec-warondrugs',
    name: 'The War on Drugs',
    genre: 'indie rock',
    country: 'VS',
    status: 'speculation',
    source: POST_WARONDRUGS,
    sourceName: FORUM,
    sourceDate: '2026-08-25',
    sourceTitle: FORUM_TITLE,
    sourceQuote: 'The war on drugs? Gaan ook een nieuw album uitbrengen',
  },
  {
    id: 'spec-froukje',
    name: 'Froukje',
    genre: 'nederpop',
    country: 'Nederland',
    status: 'speculation',
    source: POST_NAME_AND_HOOKS,
    sourceName: FORUM,
    sourceDate: '2026-08-26',
    sourceTitle: FORUM_TITLE,
    sourceQuote: 'Froukje komt ook met een nieuw album. Of zouden ze De Staat aandurven (ook nieuw album)?',
  },
  {
    id: 'spec-destaat',
    name: 'De Staat',
    genre: 'rock',
    country: 'Nederland',
    status: 'speculation',
    source: POST_NAME_AND_HOOKS,
    sourceName: FORUM,
    sourceDate: '2026-08-26',
    sourceTitle: FORUM_TITLE,
    sourceQuote: 'Froukje komt ook met een nieuw album. Of zouden ze De Staat aandurven (ook nieuw album)?',
  },
  {
    // Stond eerst aan een post gekoppeld die de band niet noemt; deze post noemt
    // hem wel, in het Lowlands-topic zelf: "Dan past een Nothing But Thieves er
    // toch prima?"
    id: 'spec-nothingbutthieves',
    name: 'Nothing But Thieves',
    genre: 'rock',
    country: 'Verenigd Koninkrijk',
    status: 'speculation',
    source: POST_NOTHINGBUTTHIEVES,
    sourceName: FORUM,
    sourceDate: '2026-09-25',
    sourceTitle: FORUM_TITLE,
    sourceQuote: 'Dan past een Nothing But Thieves er toch prima?',
  },
]
