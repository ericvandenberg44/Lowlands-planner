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
export const SEED_NEWS_VERSION = '2026.1'

export const SEED_NEWS = [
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
