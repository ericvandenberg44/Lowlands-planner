// Nieuwsoverzicht voor de Nieuws-tab.
//
// Alles hier is afkomstig uit het weekrapport (lowlands-2027-weekrapport-2026-11-05.md)
// en heeft een echte bron met publicatiedatum. Geen enkel item is verzonnen.
//
// kind 'nieuws'   = ergens echt aangekondigd of bevestigd, met bron
// kind 'gerucht'  = aanwijzing of interpretatie, zonder bevestiging voor Lowlands
//
// Let op: nieuws over een ander festival is nieuws, maar geen Lowlands-bevestiging.
// Dat staat dan expliciet in de samenvatting.
export const SEED_NEWS_VERSION = '2026.2'

export const SEED_NEWS = [
  {
    id: 'news-2026-11-11-coachella-2027',
    title: 'Coachella 2027: Dua Lipa, Tame Impala en SZA als headliners',
    summary:
      'Coachella maakt de line-up voor 9–11 en 16–18 april 2027 bekend: Dua Lipa op vrijdag, Tame Impala op zaterdag, SZA op zondag, met Madonna in de danstent en Robyn op de zaterdag. Dat is nieuws over een festival in april, geen bevestiging voor Lowlands; het laat wel zien wie er in 2027 touren.',
    kind: 'nieuws',
    publishedAt: '2026-11-11',
    sourceUrl: 'https://www.billboard.com/music/music-news/coachella-2027-lineup-1236376135',
    sourceLabel: 'Billboard, 11 november 2026',
    edition: '2027',
  },
  {
    id: 'news-2026-11-11-reading-leeds-leak',
    title: 'Olivia Dean en Dua Lipa genoemd voor Reading & Leeds, een week na Lowlands',
    summary:
      'Festileaks noemt Olivia Dean het meest concrete gerucht voor Lowlands 2027: leaker Gavin Leigh Davis plaatst haar op Reading & Leeds (26–29 augustus 2027), een week na Lowlands. Dezelfde leaker noemt Dua Lipa, die ook op de Coachella-poster van 2027 staat. Geen enkel signaal uit Biddinghuizen: het blijft een gerucht.',
    kind: 'gerucht',
    publishedAt: '2026-11-11',
    sourceUrl:
      'https://festileaks.com/2026/11/geruchtenoverzicht-lowlands-2027-welke-grote-artiesten-zien-we-terug-op-de-line-up/',
    sourceLabel: 'Festileaks, 11 november 2026',
    edition: '2027',
  },
  {
    id: 'news-2026-11-11-europese-tournees',
    title: 'Robyn, Pitbull en Lola Young spelen rond de Lowlandsweek in Europa',
    summary:
      'Robyn staat op 12 augustus op Way Out West en in april op Coachella; Pitbull en Lola Young staan in de Lowlandsweek op Le Cabaret Vert en FM4 Frequency, Lola Young bovendien een week eerder op Sziget. Volgens Festileaks maakt dat hen kanshebbers voor Lowlands 2027, maar er is niets bevestigd.',
    kind: 'gerucht',
    publishedAt: '2026-11-11',
    sourceUrl:
      'https://festileaks.com/2026/11/geruchtenoverzicht-lowlands-2027-welke-grote-artiesten-zien-we-terug-op-de-line-up/',
    sourceLabel: 'Festileaks, 11 november 2026',
    edition: '2027',
  },
  {
    id: 'news-2026-11-07-bilbao-bbk',
    title: 'The xx, Pixies en The War On Drugs naar Bilbao BBK Live 2027',
    summary:
      'De eerste namen voor Bilbao BBK Live (8–10 juli 2027) zijn bekend: The xx, Pixies, The War On Drugs, Teddy Swims, alt-J, Bonobo, Amelie Lens en Jack Johnson. Het festival valt een week na Rock Werchter en Down The Rabbit Hole; The xx stond deze zomer al op beide, dus die naam valt daar af. Over Lowlands (eind augustus) zegt het niets.',
    kind: 'nieuws',
    publishedAt: '2026-11-07',
    sourceUrl:
      'https://festileaks.com/2026/11/the-xx-the-war-on-drugs-en-meer-naar-bilbao-bbk-live-2027/',
    sourceLabel: 'Festileaks, 7 november 2026',
    edition: '2027',
  },
  {
    id: 'news-2026-11-04-aguilera-kanshebber',
    title: 'Christina Aguilera kanshebber voor Lowlands 2027',
    summary:
      'Aguilera staat op 13 augustus 2027 op Orange Warsaw Festival, precies een week voor Lowlands. Festileaks trekt daaruit de lijn dat ze in Europa is en noemt haar kanshebber, maar plaatst zelf vraagtekens bij de haalbaarheid. Er is geen enkel signaal uit Biddinghuizen.',
    kind: 'gerucht',
    publishedAt: '2026-11-04',
    sourceUrl:
      'https://festileaks.com/2026/11/christina-aguilera-naar-pools-festival-in-augustus-kanshebber-lowlands-2027/',
    sourceLabel: 'Festileaks, 4 november 2026',
    edition: '2027',
  },
  {
    id: 'news-2026-11-03-orange-warsaw',
    title: 'Aguilera, Tove Lo en David Kushner bevestigd voor Orange Warsaw Festival',
    summary:
      'Het Poolse festival op 13 en 14 augustus 2027 bevestigt deze drie namen, plus KATSEYE. Dat is nieuws over dat festival, geen bevestiging voor Lowlands: het betekent alleen dat ze die week in Europa staan.',
    kind: 'nieuws',
    publishedAt: '2026-11-03',
    sourceUrl:
      'https://kulturalnemedia.pl/muzyka/christina-aguilera-tove-lo-i-david-kushner-na-orange-warsaw-festival-2027/',
    sourceLabel: 'Kulturalne Media, 3 november 2026',
    edition: '2027',
  },
  {
    id: 'news-2026-11-03-nothing-but-thieves-werchter',
    title: 'Nothing But Thieves naar Rock Werchter 2027',
    summary:
      'Bevestigd voor Rock Werchter (1–4 juli 2027). Daarmee is een Lowlands-boeking in augustus zeer onwaarschijnlijk, maar niet officieel uitgesloten.',
    kind: 'nieuws',
    publishedAt: '2026-11-03',
    sourceUrl: 'https://www.rockwerchter.be/en/news/nothing-but-thieves-at-rock-werchter',
    sourceLabel: 'Rock Werchter, 3 november 2026',
    edition: '2027',
  },
  {
    id: 'news-2026-10-27-best-kept-secret',
    title: 'Best Kept Secret 2027: Fontaines D.C., Phoebe Bridgers en JUNGLE als headliners',
    summary:
      'Bevestigd voor Best Kept Secret (11–13 juni 2027). Deze namen gelden daarmee als afgevallen voor Lowlands: de agenda overlapt niet en dit soort headliners wordt doorgaans niet twee keer in één zomer geboekt.',
    kind: 'nieuws',
    publishedAt: '2026-10-27',
    sourceUrl:
      'https://festileaks.com/2026/10/line-up-best-kept-secret-2027-fontaines-d-c-phoebe-bridgers-jungle-en-meer/',
    sourceLabel: 'Festileaks, 27 oktober 2026',
    edition: '2027',
  },
  {
    id: 'news-2026-10-26-pinkpop',
    title: 'Pinkpop 2027 maakt de line-up bekend',
    summary:
      'Onder meer blink-182, RAYE, Mumford & Sons, Sting, Froukje en The Opposites staan op Pinkpop (18–20 juni 2027). Voor augustus vallen die namen daarmee vrijwel af.',
    kind: 'nieuws',
    publishedAt: '2026-10-26',
    sourceUrl: 'https://festileaks.com/2026/10/pinkpop-2027-lineup',
    sourceLabel: 'Festileaks, 26 oktober 2026',
    edition: '2027',
  },
  {
    id: 'news-2026-08-24-lowlands-film',
    title: 'Bioscoopfilm over Lowlands verschijnt voorjaar 2027',
    summary:
      'In het slotinterview van 3voor12 over Lowlands 2026 wordt aangekondigd dat er een film over het festival naar de bioscoop komt, in het voorjaar van 2027.',
    kind: 'nieuws',
    publishedAt: '2026-08-24',
    sourceUrl:
      'https://3voor12.vpro.nl/artikelen/slotinterview-lowlands-2026-lekker-rustig-met-60000-bezoekers',
    sourceLabel: '3voor12, 24 augustus 2026',
    edition: '2027',
  },
  {
    id: 'news-2026-08-23-lowlands-2027-datum',
    title: 'Lowlands 2027 is 20, 21 en 22 augustus',
    summary:
      'De datum stond op de billboards op het terrein bij de afsluiting van 2026 en is door Lowlands bevestigd. Locatie blijft het Evenemententerrein Walibi Holland in Biddinghuizen.',
    kind: 'nieuws',
    publishedAt: '2026-08-23',
    sourceUrl: 'https://festileaks.com/2026/08/dit-is-de-datum-voor-lowlands-2027/',
    sourceLabel: 'Festileaks, 23 augustus 2026',
    edition: '2027',
  },
  {
    id: 'news-2026-08-06-vlekkenplannen',
    title: "Terrein gaat op de schop: 'vlekkenplannen' voor 2027",
    summary:
      'Directeur Camiel le Rutte werkt aan nieuwe posities voor podia, routes en publieksgebieden. De India en de route Alpha → Bravo staan ter discussie. Er is nog geen nieuwe plattegrond gepubliceerd, dus elke looptijd in de app is nog een LL26-meting.',
    kind: 'nieuws',
    publishedAt: '2026-08-06',
    sourceUrl:
      'https://3voor12.vpro.nl/artikelen/lowlands-directeur-camiel-le-rutte-we-zijn-toe-aan-een-grote-frisse-verandering',
    sourceLabel: '3voor12, 6 augustus 2026',
    edition: '2027',
  },
]
