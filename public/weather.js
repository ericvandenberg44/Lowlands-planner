// Het weer op de Lowlandsdagen. Bron: Open-Meteo, een openbare weerdienst die
// geen sleutel vraagt en per uur temperatuur, neerslagkans, bewolking, wind en
// UV-index geeft. De coördinaten zijn van het Evenemententerrein Walibi Holland
// in Biddinghuizen, waar Lowlands staat.
//
// Puur en zonder DOM, zodat de rekenkundige kant los te testen is
// (test/weather.test.js). Niets wordt ingevuld als de bron het niet geeft: een
// ontbrekend cijfer blijft leeg in plaats van een verzonnen verwachting.

export const WEATHER_PLACE = {
  name: 'Biddinghuizen',
  detail: 'Evenemententerrein Walibi Holland',
  lat: 52.44,
  lon: 5.77,
}

// De festivaldagen van 2027 zoals lowlands.nl ze noemt: 20 + 21 + 22 augustus 2027.
export const LOWLANDS_DAYS = ['2027-08-20', '2027-08-21', '2027-08-22']

// Open-Meteo geeft een verwachting tot zestien dagen vooruit. Daarbuiten is er
// geen betrouwbare voorspelling, en dan zegt de kaart dat ook.
export const FORECAST_HORIZON_DAYS = 16

export const WEATHER_SOURCE = 'https://open-meteo.com/'
export const WEATHER_CACHE_KEY = 'll27:weather'

// Zo lang mag een opgehaald bericht meegaan voordat de app het opnieuw vraagt.
export const WEATHER_FRESH_MS = 30 * 60 * 1000

function isDay(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))
}

function dayMs(value) {
  const ms = Date.parse(`${String(value || '').slice(0, 10)}T00:00:00Z`)
  return Number.isFinite(ms) ? ms : null
}

// Aantal dagen van `from` naar `to`; negatief als `to` al geweest is.
export function daysBetween(from, to) {
  const a = dayMs(from)
  const b = dayMs(to)
  if (a === null || b === null) return null
  return Math.round((b - a) / 86400000)
}

// Wanneer de voorspelling kan beginnen: de eerste festivaldag min het bereik
// van de weerdienst. Dat is een echte datum, geen schatting van het weer.
export function forecastOpensOn(days = LOWLANDS_DAYS, horizon = FORECAST_HORIZON_DAYS) {
  const first = dayMs(days[0])
  if (first === null) return ''
  return new Date(first - horizon * 86400000).toISOString().slice(0, 10)
}

// Mag de app vandaag al een verwachting vragen? Drie antwoorden: nog te vroeg,
// de dagen zijn geweest, of ja.
export function forecastStatus(days = LOWLANDS_DAYS, today = '') {
  const list = Array.isArray(days) ? days.filter(isDay) : []
  if (!list.length || !isDay(today)) return { state: 'unknown', daysUntil: null, opensOn: '' }
  const daysUntil = daysBetween(today, list[0])
  const lastDay = daysBetween(today, list[list.length - 1])
  const opensOn = forecastOpensOn(list)
  if (lastDay !== null && lastDay < 0) return { state: 'past', daysUntil, opensOn }
  if (daysUntil !== null && daysUntil > FORECAST_HORIZON_DAYS) return { state: 'too-early', daysUntil, opensOn }
  return { state: 'forecast', daysUntil, opensOn }
}

export function weatherUrl(days = LOWLANDS_DAYS, place = WEATHER_PLACE) {
  const list = Array.isArray(days) ? days.filter(isDay) : []
  if (!list.length) return ''
  const params = new URLSearchParams({
    latitude: String(place.lat),
    longitude: String(place.lon),
    daily:
      'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,cloud_cover_mean,wind_speed_10m_max,wind_gusts_10m_max,uv_index_max,sunshine_duration',
    hourly: 'temperature_2m,precipitation_probability,cloud_cover,wind_speed_10m,uv_index',
    timezone: 'Europe/Amsterdam',
    start_date: list[0],
    end_date: list[list.length - 1],
  })
  return `https://api.open-meteo.com/v1/forecast?${params.toString()}`
}

function number(value) {
  // Number(null) is 0 en dat zou een ontbrekend cijfer als "nul graden" of
  // "geen wind" wegzetten. Ontbreekt het, dan blijft het leeg.
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

// Vanaf welke kans het weerbericht van buien spreekt. Het advies zegt bij dit
// percentage "kans op buien" en de regenuren gebruiken dezelfde grens, zodat de
// tijdvakken en het advies elkaar nooit tegenspreken: staat er een tijdvak,
// dan noemt het advies ook buien — en andersom. Eronder is het "waarschijnlijk
// droog" en heeft een tijdvak geen zin.
export const SHOWER_CHANCE = 30

// Op welke uren wordt er regen verwacht? Uit de uurlijkse kansen van de
// weerdienst zelf, in de volgorde waarin die ze geeft: aaneengesloten uren vanaf
// de grens worden één tijdvak, met de hoogste kans erbij. Een droog of
// ontbrekend uur ertussen maakt er twee — de app verzint geen doorlopende bui
// waar de cijfers een gaatje laten.
export function rainWindows(hourly, date, chance = SHOWER_CHANCE) {
  const times = Array.isArray(hourly?.time) ? hourly.time : []
  const values = Array.isArray(hourly?.precipitation_probability) ? hourly.precipitation_probability : []
  const clock = (hour) => `${String(hour % 24).padStart(2, '0')}:00`
  const windows = []
  let last = null
  for (let index = 0; index < times.length; index += 1) {
    const stamp = String(times[index])
    if (!stamp.startsWith(`${date}T`)) continue
    const value = number(values[index])
    if (value === null || value < chance) continue
    const hour = Number(stamp.slice(11, 13))
    if (last && last.to === clock(hour)) {
      last.to = clock(hour + 1)
      last.peak = Math.max(last.peak, Math.round(value))
      continue
    }
    last = { from: clock(hour), to: clock(hour + 1), peak: Math.round(value) }
    windows.push(last)
  }
  return windows
}

// De momenten waarop je op het terrein bent: aankomst in de ochtend, de hete
// middag, de avond en de nacht. De uren komen uit de uurlijkse reeks van de
// weerdienst zelf; ontbreekt een uur, dan valt dat moment weg.
const DAY_SLOTS = [
  { key: 'ochtend', hour: 9 },
  { key: 'middag', hour: 15 },
  { key: 'avond', hour: 19 },
  { key: 'nacht', hour: 23 },
]

export function weatherDays(payload, days = LOWLANDS_DAYS) {
  const daily = (payload && payload.daily) || {}
  const hourly = (payload && payload.hourly) || {}
  const times = Array.isArray(hourly.time) ? hourly.time : []
  const wanted = Array.isArray(days) ? days.filter(isDay) : []
  const dailyTimes = Array.isArray(daily.time) ? daily.time : []
  const rows = []
  for (const date of wanted) {
    const index = dailyTimes.indexOf(date)
    if (index === -1) continue
    const slots = []
    for (const slot of DAY_SLOTS) {
      const hour = String(slot.hour).padStart(2, '0')
      const at = times.findIndex((t) => String(t) === `${date}T${hour}:00`)
      if (at === -1) continue
      slots.push({
        key: slot.key,
        temp: number(hourly.temperature_2m && hourly.temperature_2m[at]),
        rain: number(hourly.precipitation_probability && hourly.precipitation_probability[at]),
        cloud: number(hourly.cloud_cover && hourly.cloud_cover[at]),
        wind: number(hourly.wind_speed_10m && hourly.wind_speed_10m[at]),
        uv: number(hourly.uv_index && hourly.uv_index[at]),
      })
    }
    const sunshine = number(daily.sunshine_duration && daily.sunshine_duration[index])
    // Alle uren van de dag, voor de grafiek in de kaart. Ontbreekt een uur, dan
    // valt het weg; de grafiek laat het gat zien in plaats van het te vullen.
    const hours = []
    for (let hour = 0; hour < 24; hour += 1) {
      const at = times.indexOf(`${date}T${String(hour).padStart(2, '0')}:00`)
      if (at === -1) continue
      hours.push({
        hour,
        temp: number(hourly.temperature_2m && hourly.temperature_2m[at]),
        rain: number(hourly.precipitation_probability && hourly.precipitation_probability[at]),
      })
    }
    rows.push({
      date,
      code: number(daily.weather_code && daily.weather_code[index]),
      max: number(daily.temperature_2m_max && daily.temperature_2m_max[index]),
      min: number(daily.temperature_2m_min && daily.temperature_2m_min[index]),
      rainChance: number(daily.precipitation_probability_max && daily.precipitation_probability_max[index]),
      rainMm: number(daily.precipitation_sum && daily.precipitation_sum[index]),
      cloud: number(daily.cloud_cover_mean && daily.cloud_cover_mean[index]),
      wind: number(daily.wind_speed_10m_max && daily.wind_speed_10m_max[index]),
      gusts: number(daily.wind_gusts_10m_max && daily.wind_gusts_10m_max[index]),
      uv: number(daily.uv_index_max && daily.uv_index_max[index]),
      sunshineHours: sunshine === null ? null : Math.round((sunshine / 3600) * 10) / 10,
      slots,
      hours,
      rainWindows: rainWindows(hourly, date),
    })
  }
  return rows
}

// Wind in Beaufort, de schaal die op het strand en op de camping gebruikt wordt.
const BEAUFORT_LIMITS = [1, 6, 12, 20, 29, 39, 50, 62, 75, 89, 103, 118]

export function beaufort(kmh) {
  const value = number(kmh)
  if (value === null || value < 0) return null
  let level = 0
  for (const limit of BEAUFORT_LIMITS) {
    if (value >= limit) level += 1
  }
  return level
}

// Korte omschrijving van het weerbeeld, uit de WMO-codes van de weerdienst.
// Onbekende codes leveren niets op; dan staat er geen weerbeeld.
export function weatherCodeText(code) {
  const value = number(code)
  if (value === null) return null
  if (value === 0) return { text: 'helder', icon: '☀️' }
  if (value === 1 || value === 2) return { text: 'half bewolkt', icon: '🌤️' }
  if (value === 3) return { text: 'bewolkt', icon: '☁️' }
  if (value === 45 || value === 48) return { text: 'mist', icon: '🌫️' }
  if (value >= 51 && value <= 57) return { text: 'motregen', icon: '🌦️' }
  if (value >= 61 && value <= 67) return { text: 'regen', icon: '🌧️' }
  if (value >= 71 && value <= 77) return { text: 'sneeuw', icon: '🌨️' }
  if (value >= 80 && value <= 82) return { text: 'buien', icon: '🌦️' }
  if (value >= 95) return { text: 'onweer', icon: '⛈️' }
  return null
}

// Het advies dat bij de cijfers hoort. Vaste regels, zodat dezelfde verwachting
// altijd hetzelfde advies geeft — en er niets bij verzonnen wordt.
export function weatherAdvice(day) {
  if (!day) return null
  const uv = number(day.uv)
  const rain = number(day.rainChance)
  const max = number(day.max)
  const min = number(day.min)
  const wind = number(day.wind)
  const bft = beaufort(wind)

  let sun = null
  if (uv !== null) {
    // Dezelfde afronding als in de cijfers erboven, zodat er niet "UV 2" staat
    // naast "UV 1,5".
    const uvText = String(Math.round(uv * 10) / 10).replace('.', ',')
    if (uv >= 6) {
      sun = {
        level: 'alert',
        text: `Zonnebrandalarm: UV ${uvText}. Smeren (SPF 30+), pet op en tussen 12 en 15 uur de schaduw zoeken.`,
      }
    } else if (uv >= 3) {
      sun = { level: 'let-op', text: `Zonnebrand mee: UV ${uvText}. Smeren voordat je het terrein op gaat.` }
    } else {
      sun = { level: 'laag', text: `Lage zonkracht (UV ${uvText}); geen zonnebrandalert.` }
    }
  }

  let rainText = null
  if (rain !== null) {
    if (rain >= 60) rainText = `Regen waarschijnlijk (${Math.round(rain)}%): poncho en droge kleren mee.`
    else if (rain >= SHOWER_CHANCE) rainText = `Kans op buien (${Math.round(rain)}%): poncho in de tas.`
    else rainText = `Waarschijnlijk droog (${Math.round(rain)}% neerslagkans).`
  }

  let clothing = null
  if (max !== null || min !== null) {
    if (max !== null && max >= 25) clothing = 'Kort en luchtig: t-shirt, korte broek, pet.'
    else if (max !== null && max >= 20) clothing = 'T-shirt en korte broek; dun vest voor de avond.'
    else if (max !== null && max >= 15) clothing = 'T-shirt met vest of hoodie, lange broek.'
    else if (max !== null && max >= 10) clothing = 'Trui en jas mee; het is fris.'
    else clothing = 'Warme laag, jas en sjaal; het is koud.'
    if (min !== null && min <= 10) clothing += ' Voor de nacht: warme slaapzak en extra deken.'
    // De tekening met de kleding trekt bij buien een regenjas aan; het advies
    // zegt dat dan ook, zodat tekst en plaatje hetzelfde vertellen.
    if (rain !== null && rain >= SHOWER_CHANCE) clothing += ' Regenjas mee voor de buien.'
    if (rain !== null && rain >= 60) clothing += ' Waterdichte schoenen.'
  }

  let windText = null
  if (bft !== null) {
    if (bft >= 7) windText = `Stormachtig (${bft} Bft): tent goed vastzetten en geen losse spullen laten staan.`
    else if (bft >= 6) windText = `Stevige wind (${bft} Bft): scheerlijnen vast, geen paraplu.`
    else if (bft >= 4) windText = `Stevige bries (${bft} Bft): tentluiken dicht.`
    else windText = `Weinig wind (${bft} Bft).`
  }

  return { sun, rain: rainText, clothing, wind: windText }
}
