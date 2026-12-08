// Paklijst voor het festivalweekend: overgenomen van de Festival Paklijst van
// Festileaks (opgehaald 17 november 2026). Alleen de lijst zelf is overgenomen,
// zonder de affiliate-links: wat je nodig hebt, niet waar je het koopt.
//
// De lijst staat één keer per PACKING_VERSION in de Worker (zoals de kandidaten),
// daarna zijn de aangevinkte vakjes gewone data. Een item erbij of eraf vraagt
// dus een nieuwe versie; wat jullie afvinken blijft bij een nieuwe versie staan.
export const PACKING_SOURCE = {
  label: 'Festileaks — De Festival Paklijst',
  url: 'https://festileaks.com/de-festival-paklijst/',
}

export const PACKING_VERSION = '2027-4'

export const PACKING = [
  {
    group: 'Ticket, (reis)documenten en geld',
    items: [
      'Je festivalticket',
      'Reisplan',
      'Identiteitsbewijs (ID, rijbewijs of paspoort)',
      'Pinpas',
      'Contant geld',
      'Zorgverzekeringspas',
    ],
  },
  {
    group: 'Kamperen / Camping',
    items: [
      'Backpack of rugzak',
      'Campingstoeltje',
      'Eventueel een campingtafel',
      'De tent (compleet: binnentent, buitentent, haringen, tentstokken)',
      'Onderzeil voor je tent',
      'Extra tentharingen of andere tentaccessoires',
      'Hamer',
      'Partytent of luifel',
      'Slaapzak',
      'Hoeslaken',
      'Kussen',
      'Slaapmatje of luchtbed',
      'Pomp voor luchtbed',
      'Nachtlampje of zaklamp',
      'Gasbrander of kooktoestel',
      'Gasbusje (max. 240 gram)',
      'Koffiezetter / percolator of waterketel',
      'Campingpan',
      'Bestek, eet- en drinkgerei en bekers',
      'Afwasborstel en -teiltje',
      'Koelbox en koelelementen',
      'Steekwagentje of bolderkar',
      'Opvouwbare jerrycan',
      'Waslijn',
      'Stukje touw en een schaar',
      'Ducttape en tie wraps',
      'Lege afvalzakken',
    ],
  },
  {
    group: 'Elektronica',
    items: [
      'Smartphone',
      'Oplader van je telefoon',
      'Powerbank',
      'Zaklamp',
      'Instant Camera, wegwerpcamera of digitale camera',
      'Stekkerdoos',
      'Bluetoothspeaker',
    ],
  },
  {
    group: 'Kleding',
    items: [
      'T-shirts of Topjes',
      'Lekkere trui of vest',
      'Regenbescherming',
      'Korte broek, shorts of rokjes',
      'Lange broek, jeans of jurkjes',
      'Ondergoed',
      'Sokken',
      'Schoenen',
      'Slippers',
      'Zwembroek, bikini of badpak',
      'Petje of bucket hat',
      'Zonnebril',
      'Fanny pack',
    ],
  },
  {
    group: 'Verzorging',
    items: [
      'Shampoo',
      'Douchegel',
      'Haarverzorging (gel, wax of haarspray)',
      'Kam',
      'Gehoorbescherming (oordoppen)',
      'Tandpasta',
      'Tandenborstel',
      'Deodorant',
      'Scheermesje of -toestel',
      'Handdoeken en eventueel washandje',
      'Make-up',
      'Pincet',
      'Bril / lenzen / lenzenvloeistof / bril- of lenzenbakjes',
      'Reinigingsdoekjes',
      'Maandverband/tampons',
      'Condooms',
      'Zakdoekjes (ook te gebruiken als toiletpapier)',
      '(Vochtig) toiletpapier',
      'Zonnebrand en aftersun',
      'Pleisters',
      'Pijnstillers (Paracetamol of Iboprofen)',
      'Overige medicijnen',
      'Muggenspray',
      'Kledingverfrisser',
      'EHBO-set',
    ],
  },
  {
    group: 'Festivalfun / accessoires',
    items: [
      'Lampjes om het kampement te versieren',
      'Glitters of schmink',
      'Een beestachtig leuke onesie of andere verkleedset',
      'Feestmasker',
      'Opblaasdieren',
      'Drankspelletje',
      'Pen en papier',
      'Kaartspel',
      'Kleine tas voor op het festivalterrein',
      'Festivalkleed',
      'Festivaldop',
    ],
  },
  {
    group: 'Eten en Drinken',
    items: [
      'Water, frisdrank, bier, wijn, sterke drank (Let op: geen glas!)',
      'Koffie en thee',
      'Extra Joss / instant energy drink',
      'Suikersticks en koffiemelkcups',
      'Eten om op te warmen: knakworstjes, eieren (en eventueel olie om in te bakken), soep, pannenkoekenmix, noodles',
      'Peper en zout',
      'Eten dat je koud kan eten: broodjes, (houdbaar) beleg, kaasuibollen, krentenbollen, fruit, notenrepen',
      'Snacks: chips, nootjes snoep, kauwgom, koekjes',
    ],
  },
  {
    // Deze groep staat niet in de lijst van Festileaks: het is de aanvulling
    // van de planner met dingen die op het terrein vaak ontbreken.
    group: 'Vaak vergeten',
    items: [
      'Kopie van je paspoort of ID (papier of in je mail)',
      'Reserveringsbevestiging van camping of parkeren',
      'Ov-chipkaart of treinticket',
      'Noodnummers op papier (thuis, camping, EHBO)',
      'Waterdichte hoes of zipzak voor je telefoon',
      'Lippenbalsem met zonbescherming',
      'Handdesinfectie',
      'Herbruikbare waterfles of drinkbeker',
      'Wijnopener en blikopener',
      'Aansteker of lucifers',
      'Boterhamzakjes of aluminiumfolie',
      'Keukenpapier',
      'Slaapmasker',
      'Tent reparatieset en extra scheerlijnen',
      'Hangslot voor je tent',
      'Naamlabel of tape voor je spullen',
      'Extra batterijen',
    ],
  },
]

// Een stabiele id per item, zodat een vinkje aan het item blijft hangen en niet
// aan zijn plek in de lijst. Twee items met dezelfde tekst krijgen er een nummer
// bij; de volgorde hierboven bepaalt wie het nummer krijgt.
export function packingId(label) {
  return String(label || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
}

// De hele lijst plat, met groep en volgnummer: dit is wat de Worker invoegt.
export function packingFlat() {
  const seen = new Map()
  const list = []
  let sort = 0
  for (const group of PACKING) {
    for (const label of group.items) {
      const slug = packingId(label)
      const count = (seen.get(slug) || 0) + 1
      seen.set(slug, count)
      list.push({ id: count === 1 ? slug : `${slug}-${count}`, group: group.group, label, sort: sort++ })
    }
  }
  return list
}
