// Oefendata: de programmering van Lowlands 2026 (vr 21 t/m zo 23 augustus 2026).
//
// Bronnen (geraadpleegd 5 november 2026):
//   https://flock-app.app/festivals/lowlands-2026/friday
//   https://flock-app.app/festivals/lowlands-2026/saturday
//   https://flock-app.app/festivals/lowlands-2026/sunday
//   https://timetable.lol/tables/lowlands_2026_timetable
//
// Namen, dagen, podia en aanvangstijden staan zoals de bronnen ze geven. Waar de
// bron ook een eindtijd gaf is die overgenomen; anders is het blok op 60 minuten
// gezet (Hacienda- en Adonis-blokken zijn doorlopende dj-sets uit de bron).
// Er is niets bij verzonnen: geen act, geen podium, geen tijd.

import { EXTRA_2026 } from './seed-2026-extra.js'

const DAY_SOURCE = {
  1: 'https://flock-app.app/festivals/lowlands-2026/friday',
  2: 'https://flock-app.app/festivals/lowlands-2026/saturday',
  3: 'https://flock-app.app/festivals/lowlands-2026/sunday',
}

// [naam, podium, dag, start, eind]
const ROWS = [
  // ------------------------------- vrijdag 21 aug -------------------------------
  ['Adonis Club Night', 'adonis', 1, '22:00', '04:00'],

  ['Amyl and The Sniffers', 'alpha', 1, '14:00', '15:00'],
  ['Antoon', 'alpha', 1, '16:00', '17:00'],
  ['Kneecap', 'alpha', 1, '18:15', '19:15'],
  ['Parcels', 'alpha', 1, '20:15', '21:30'],
  ['New Wave', 'alpha', 1, '22:40', '00:00'],

  ['Nusantara Beat', 'bravo', 1, '13:00', '14:00'],
  ['ADÉLA', 'bravo', 1, '15:00', '15:45'],
  ['Nu Genea Live Band', 'bravo', 1, '17:00', '18:00'],
  ['Willem', 'bravo', 1, '19:15', '20:15'],
  ['Viagra Boys', 'bravo', 1, '21:30', '22:30'],
  ['S-Candalo', 'bravo', 1, '23:00', '00:30'],
  ['Chloé Caillet', 'bravo', 1, '00:30', '02:00'],
  ['Ben UFO', 'bravo', 1, '02:00', '03:30'],
  ['Identified Patient', 'bravo', 1, '03:30', '05:00'],

  ['Kim Josefine', 'hacienda', 1, '12:30', '16:30'],
  ['Charmaine', 'hacienda', 1, '16:30', '18:30'],
  ['Lashanti', 'hacienda', 1, '18:30', '20:30'],
  ['JEA', 'hacienda', 1, '20:30', '22:00'],
  ['TINS', 'hacienda', 1, '22:00', '23:30'],
  ['Tienson', 'hacienda', 1, '23:30', '01:00'],
  ['Dam Swindle', 'hacienda', 1, '01:00', '03:00'],
  ['Laura Meester', 'hacienda', 1, '03:00', '04:30'],

  ['Skye Newman', 'heineken', 1, '13:15', '14:15'],
  ['LEISURE', 'heineken', 1, '15:15', '16:15'],
  ['JPEGMAFIA', 'heineken', 1, '17:15', '18:15'],
  ['Blood Orange', 'heineken', 1, '19:30', '20:30'],
  ['Richie Hawtin DEX EFX X0X', 'heineken', 1, '21:30', '23:00'],
  ['Basshall: Kybba, Tribal Kush & NEMS', 'heineken', 1, '00:00', '04:00'],

  ['Jet van der Steen', 'india', 1, '14:00', '15:00'],
  ['Joy (Anonymous)', 'india', 1, '16:00', '17:00'],
  ['COBRAH', 'india', 1, '18:15', '19:15'],
  ['President', 'india', 1, '20:30', '21:30'],
  ['Fcukers', 'india', 1, '22:30', '23:30'],
  ['Mary Lake', 'india', 1, '00:00', '01:30'],
  ['Freddy K', 'india', 1, '01:30', '03:00'],
  ['MARRØN', 'india', 1, '03:00', '04:30'],

  ['Romy Liz Rose', 'lima', 1, '12:15', '13:15'],
  ['Susobrino', 'lima', 1, '14:15', '15:15'],
  ['Dove Ellis', 'lima', 1, '16:15', '17:15'],
  ['Ana Frango Elétrico', 'lima', 1, '18:30', '19:30'],
  ['Zeyne', 'lima', 1, '20:30', '21:30'],
  ['Fulu Miziki', 'lima', 1, '22:30', '23:30'],
  ['Het Alternatief', 'lima', 1, '00:00', '03:00'],

  ['Chalk', 'xray', 1, '12:30', '13:30'],
  ['Radio Z', 'xray', 1, '14:30', '15:15'],
  ['Rose Gray', 'xray', 1, '16:15', '17:15'],
  ['SONS', 'xray', 1, '18:00', '19:00'],
  ['Gurriers', 'xray', 1, '19:50', '20:50'],
  ['James K', 'xray', 1, '21:45', '22:35'],
  ['Grote Geelstaart', 'xray', 1, '23:00', '00:00'],
  ['Violent Magic Orchestra', 'xray', 1, '00:30', '01:30'],
  ['Kaboutertje Putlucht', 'xray', 1, '02:00', '03:00'],
  ['Gysèle', 'xray', 1, '03:00', '04:30'],

  // ------------------------------- zaterdag 22 aug ------------------------------
  ['Adonis Club Night', 'adonis', 2, '22:00', '04:00'],

  ['Kelis', 'alpha', 2, '14:00', '15:15'],
  ['S10', 'alpha', 2, '16:00', '17:00'],
  ['Major Lazer', 'alpha', 2, '18:15', '19:30'],
  ['sombr', 'alpha', 2, '20:30', '21:30'],
  ['Tyler, The Creator', 'alpha', 2, '22:30', '00:00'],

  ['José González', 'bravo', 2, '13:00', '14:00'],
  ['Zimmer90', 'bravo', 2, '15:00', '16:00'],
  ['IJSLAND', 'bravo', 2, '17:00', '18:00'],
  ['Geese', 'bravo', 2, '19:15', '20:15'],
  ['Eefje de Visser', 'bravo', 2, '21:15', '22:30'],
  ['Afra', 'bravo', 2, '23:00', '00:30'],
  ['Helena Hauff', 'bravo', 2, '00:30', '02:00'],
  ['Héctor Oaks', 'bravo', 2, '02:00', '03:30'],
  ['Boys Noize', 'bravo', 2, '03:30', '05:00'],

  ['Ketama Man', 'hacienda', 2, '12:30', '16:30'],
  ['Folake', 'hacienda', 2, '16:30', '18:30'],
  ['YŮSU', 'hacienda', 2, '18:30', '20:30'],
  ['Fiesta Macumba Soundsystem', 'hacienda', 2, '21:00', '23:00'],
  ['Rockefellababe', 'hacienda', 2, '23:30', '01:00'],
  ['Tera Kòrá', 'hacienda', 2, '01:30', '03:00'],
  ['Lamsi', 'hacienda', 2, '03:00', '04:30'],

  ['Milolaathetlukken', 'heineken', 2, '13:15', '14:15'],
  ['Ravyn Lenae', 'heineken', 2, '15:15', '16:15'],
  ['Pale Jay', 'heineken', 2, '17:15', '18:15'],
  ['Nia Archives', 'heineken', 2, '19:30', '20:30'],
  ['Royal Blood', 'heineken', 2, '21:45', '23:00'],
  ['Lambrini Girls', 'heineken', 2, '00:00', '01:00'],
  ['TLM', 'heineken', 2, '01:30', '03:00'],

  ['Violet Grohl', 'india', 2, '14:15', '15:15'],
  ['Keo', 'india', 2, '16:15', '17:15'],
  ['Chloe Qisha', 'india', 2, '18:20', '19:20'],
  ['ZEP', 'india', 2, '20:30', '21:30'],
  ['Maey', 'india', 2, '22:30', '23:30'],
  ['SMIB', 'india', 2, '00:00', '01:00'],
  ['S!RENE', 'india', 2, '01:00', '02:15'],
  ['WaxFiend', 'india', 2, '02:15', '03:30'],
  ['NALA', 'india', 2, '03:30', '04:30'],

  ['Latanya Alberto', 'lima', 2, '12:15', '13:15'],
  ['Ko Shin Moon', 'lima', 2, '14:15', '15:15'],
  ['Il Mago Del Gelato', 'lima', 2, '16:15', '17:15'],
  ['Tyler Ballgame', 'lima', 2, '18:30', '19:30'],
  ['Fauna', 'lima', 2, '20:40', '21:40'],
  ['Ácido Pantera', 'lima', 2, '22:30', '23:30'],
  ['Olá Brazil!', 'lima', 2, '00:00', '02:00'],

  ['Terzij De Horde', 'xray', 2, '14:00', '15:00'],
  ['Guilt Trip', 'xray', 2, '15:40', '16:40'],
  ['Sophia Stel', 'xray', 2, '17:10', '18:10'],
  ['Tracey', 'xray', 2, '18:45', '19:45'],
  ['Speed', 'xray', 2, '20:30', '21:30'],
  ['Voices From The Lake', 'xray', 2, '22:00', '23:30'],
  ['Skee Mask', 'xray', 2, '23:30', '01:00'],
  ['DjRUM', 'xray', 2, '01:30', '03:15'],
  ['upsammy', 'xray', 2, '03:15', '04:30'],

  // -------------------------------- zondag 23 aug -------------------------------
  ['Adonis Club Night', 'adonis', 3, '22:00', '04:00'],

  ['Noord Nederlands Orkest', 'alpha', 3, '13:30', '14:30'],
  ['Hermanos Gutiérrez', 'alpha', 3, '15:30', '16:30'],
  ['Maribou State', 'alpha', 3, '17:30', '18:30'],
  ['Turnstile', 'alpha', 3, '19:30', '20:30'],
  ['Lorde', 'alpha', 3, '21:30', '23:00'],

  ['Steel Pulse', 'bravo', 3, '12:30', '13:30'],
  ['Sophie Straat', 'bravo', 3, '14:30', '15:30'],
  ['Celeste', 'bravo', 3, '16:30', '17:30'],
  ['2hollis', 'bravo', 3, '18:30', '19:30'],
  ['Clipse', 'bravo', 3, '20:30', '21:30'],
  ['SAIDAH', 'bravo', 3, '22:30', '23:30'],
  ['Benny Rodrigues', 'bravo', 3, '00:30', '02:00'],
  ['KETTAMA', 'bravo', 3, '02:00', '03:30'],
  ['Nene H', 'bravo', 3, '03:30', '05:00'],

  ['Pelanoir', 'hacienda', 3, '13:00', '16:30'],
  ['Eileen', 'hacienda', 3, '16:30', '18:30'],
  ['Shady Lady', 'hacienda', 3, '18:30', '20:30'],
  ['Kingdom Sound', 'hacienda', 3, '20:30', '22:30'],
  ['AK Soundsystem', 'hacienda', 3, '22:30', '00:30'],
  ['Deejay Abstract', 'hacienda', 3, '00:30', '02:30'],
  ['Yucky', 'hacienda', 3, '02:30', '04:00'],

  ['Buraka Som Sistema', 'heineken', 3, '14:45', '15:45'],
  ['Wunderhorse', 'heineken', 3, '16:45', '17:45'],
  ['Dijon', 'heineken', 3, '18:45', '19:45'],
  ['Floating Points (live)', 'heineken', 3, '20:45', '21:45'],
  ['ICONIC', 'heineken', 3, '23:00', '00:30'],

  ['Brother Wallace', 'india', 3, '13:30', '14:30'],
  ['DIKKE', 'india', 3, '15:30', '16:30'],
  ['Maruja', 'india', 3, '17:30', '18:30'],
  ['Naomi Sharon', 'india', 3, '19:30', '20:30'],
  ['sor', 'india', 3, '21:45', '22:45'],
  ['Flava D', 'india', 3, '23:15', '00:45'],
  ['Skream & Benga', 'india', 3, '00:30', '02:00'],
  ['Andromedik', 'india', 3, '02:00', '03:15'],
  ['Tantu Beats', 'india', 3, '03:15', '04:30'],

  ['Politie Warnsveld', 'lima', 3, '12:00', '13:00'],
  ['anaiis', 'lima', 3, '13:45', '14:45'],
  ['Erin LeCount', 'lima', 3, '15:50', '16:50'],
  ['El Pony Pisador', 'lima', 3, '17:45', '18:45'],
  ['Bassolino', 'lima', 3, '19:45', '20:45'],
  ['Compagnia La Giostra', 'lima', 3, '21:45', '22:45'],
  ['Vlooiencircus', 'lima', 3, '23:15', '00:15'],

  ['Teen Mortgage', 'xray', 3, '12:45', '13:45'],
  ['Worldpeace DMT', 'xray', 3, '14:45', '15:15'],
  ['The Femcels', 'xray', 3, '15:20', '16:20'],
  ['Jane Remover', 'xray', 3, '16:45', '17:45'],
  ['Teen Jesus And The Jean Teasers', 'xray', 3, '18:30', '19:30'],
  ['Ninajirachi', 'xray', 3, '20:15', '21:15'],
  ['Geordie Greep', 'xray', 3, '22:00', '23:00'],
  ['Theo Parrish', 'xray', 3, '23:15', '01:15'],
]

// Soort optreden. Podium en aanvangstijd zeggen veel: Hacienda en Adonis zijn
// clubnachten en late dj-sets vallen onder Muziek. Waar een act duidelijk iets
// anders is, staat dat hieronder.
const KIND_OVERRIDE = {
  'Compagnia La Giostra': 'theater-dans',
  Vlooiencircus: 'theater-dans',
}

function kindOf(name) {
  return KIND_OVERRIDE[name] || 'muziek'
}

// Muzieksoort, alleen waar die bekend is. Ontbreekt hij, dan toont de app alleen
// het soort optreden in plaats van een gok.
const GENRES = {
  '2hollis': 'hyperpop',
  'Amyl and The Sniffers': 'punk',
  'Ana Frango Elétrico': 'braziliaanse pop',
  Andromedik: 'drum & bass',
  Antoon: 'nederpop',
  'Bassolino': 'italo disco',
  'Ben UFO': 'techno / bass',
  'Benny Rodrigues': 'techno',
  'Blood Orange': 'indie r&b',
  'Boys Noize': 'electro',
  'Buraka Som Sistema': 'kuduro',
  Celeste: 'soul',
  'Chloé Caillet': 'house',
  Clipse: 'hiphop',
  'COBRAH': 'electropop',
  'Dam Swindle': 'house',
  Dijon: 'r&b',
  'DjRUM': 'techno / bass',
  'Eefje de Visser': 'nederpop',
  'El Pony Pisador': 'folk',
  'Fcukers': 'electropunk',
  'Flava D': 'garage / bass',
  'Floating Points (live)': 'elektronisch',
  'Freddy K': 'techno',
  'Fulu Miziki': 'afro-punk',
  'Geordie Greep': 'artrock',
  Geese: 'indie rock',
  'Gurriers': 'postpunk',
  'Guilt Trip': 'hardcore',
  'Héctor Oaks': 'techno',
  'Helena Hauff': 'electro / techno',
  'Hermanos Gutiérrez': 'latin',
  'Identified Patient': 'techno',
  IJSLAND: 'nederpop',
  'Jane Remover': 'hyperpop',
  'JPEGMAFIA': 'hiphop',
  'José González': 'indie folk',
  Kelis: 'r&b / pop',
  'KETTAMA': 'techno',
  Kneecap: 'hiphop',
  'Lambrini Girls': 'punk',
  'Latanya Alberto': 'neo-soul',
  LEISURE: 'indie soul',
  Lorde: 'pop',
  'Major Lazer': 'dancehall / electro',
  'Maribou State': 'elektronisch',
  Maruja: 'postpunk',
  'MARRØN': 'techno',
  'Nene H': 'techno',
  'Nia Archives': 'jungle',
  'Noord Nederlands Orkest': 'klassiek',
  'Nu Genea Live Band': 'italo disco / funk',
  'Nusantara Beat': 'indonesische funk',
  Parcels: 'indiepop',
  'Ravyn Lenae': 'r&b',
  'Richie Hawtin DEX EFX X0X': 'techno',
  'Rose Gray': 'dancepop',
  'Royal Blood': 'rock',
  'S10': 'nederpop',
  'Skee Mask': 'techno',
  'Skream & Benga': 'dubstep',
  sombr: 'indiepop',
  'Sophie Straat': 'nederpop',
  'Speed': 'hardcore',
  'Steel Pulse': 'reggae',
  'Terzij De Horde': 'black metal',
  'Theo Parrish': 'house',
  'Turnstile': 'hardcore punk',
  'Tyler, The Creator': 'hiphop',
  upsammy: 'ambient / techno',
  'Viagra Boys': 'postpunk',
  'Violent Magic Orchestra': 'noise',
  Willem: 'nederpop',
  Wunderhorse: 'rock',
  'Zimmer90': 'indiepop',
}

export const SEED_2026_VERSION = '2026.4'

const MAIN_2026 = ROWS.map(([name, stageId, day, start, end]) => {
  let startMin = toMinutes(start)
  let endMin = toMinutes(end)
  // Een nachtset (00:30) hoort bij de nacht van dezelfde festivaldag en telt door
  // boven de 1440 minuten, zodat hij achter de avondprogrammering staat.
  if (startMin < 8 * 60) {
    startMin += 1440
    endMin += 1440
  }
  if (endMin <= startMin) endMin += 1440
  return {
    id: `ll26-d${day}-` + slug(name),
    name,
    genre: GENRES[name] || null,
    kind: kindOf(name, stageId, startMin),
    stageId,
    day,
    start: startMin,
    end: endMin,
    status: 'confirmed',
    source: DAY_SOURCE[day],
  }
})

function toMinutes(value) {
  const [h, m] = String(value).split(':').map(Number)
  return h * 60 + (m || 0)
}

function slug(name) {
  return String(name)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

// De acts buiten de muziektijdlijn komen uit dezelfde bron als de site: comedy,
// wetenschap, theater & dans, literatuur, film, kunst en specials, met de dag,
// tijd en het podium die Lowlands er zelf bij zet. Noemt de site geen dag (zoals
// bij installaties en doorlopende programma's), dan blijft die leeg.
const MAIN_NAMES = new Set(MAIN_2026.map((a) => a.name.toLowerCase()))
const MAIN_IDS = new Set(MAIN_2026.map((a) => a.id))

const EXTRA = EXTRA_2026.map((act) => {
  let start = act.start ? toMinutes(act.start) : null
  let end = act.end ? toMinutes(act.end) : null
  // Zelfde regel als bij de muziektijdlijn: een nachtset telt door na middernacht.
  if (start != null && start < 8 * 60) {
    start += 1440
    end = end == null ? null : end + 1440
  }
  if (start != null && end != null && end <= start) end += 1440
  return {
    id: act.day ? `ll26-d${act.day}-${act.slug}` : `ll26-x-${act.slug}`,
    name: act.name,
    genre: null,
    kind: act.kind,
    stageId: act.stageId || null,
    day: act.day,
    start,
    end,
    status: 'confirmed',
    source: act.source,
  }
}).filter((act) => !MAIN_NAMES.has(act.name.toLowerCase()) && !MAIN_IDS.has(act.id))

export const SEED_2026 = [...MAIN_2026, ...EXTRA]
