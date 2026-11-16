// De kleding die bij de verwachting past, als tekening van twee personen. De
// regels volgen dezelfde grenzen als weatherAdvice() in weather.js, zodat het
// plaatje nooit iets anders zegt dan het advies ernaast: buien vanaf
// SHOWER_CHANCE, waterdichte schoenen vanaf 60%, korte broek vanaf 20 graden,
// zonnebril vanaf UV 3. Puur en zonder DOM, zodat het los te testen is
// (test/weather-outfit.test.js) en de kaart hetzelfde blijft tekenen.
import { SHOWER_CHANCE, beaufort } from './weather.js'

export const HIM = 'Eric'
export const HER = 'Guusje'

const SKIN = '#e7b48c'
const HAIR_HIM = '#3a2a21'
const HAIR_HER = '#5c3722'
const TEE = '#8fd6c4'
const DRESS = '#ef7ba3'
const SHORTS = '#3a4560'
const TROUSERS = '#2b3346'
const HOODIE = '#7787d8'
const RAINCOAT_HIM = '#f0c04a'
const RAINCOAT_HER = '#e96a8f'
const BOOTS = '#20262f'
const TRAINERS = '#f1efe9'
const DARK = '#151a22'
const MUD = '#5a4227'
// De inktlijn van de tekening: alles krijgt een zwarte rand, zoals in een strip.
const INK = '#1b1b24'

function num(value) {
  return value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value)
}

// Wat trek je aan? Alleen uit de cijfers van die dag, met dezelfde grenzen als
// het advies. Ontbreekt een cijfer, dan valt die regel weg in plaats van dat er
// iets bij verzonnen wordt.
export function outfitPlan(day) {
  const max = num(day && day.max)
  const rain = num(day && day.rainChance)
  const uv = num(day && day.uv)

  const wet = rain !== null && rain >= 60
  const showers = rain !== null && rain >= SHOWER_CHANCE && !wet
  const raincoat = wet || showers
  const boots = wet
  const mud = rain !== null && rain >= SHOWER_CHANCE
  const warm = max !== null && max >= 20
  const cool = max === null ? false : max < 20
  const sunnies = uv !== null && uv >= 3 && !raincoat
  const cap = sunnies && warm

  const plan = {
    raincoat,
    boots,
    trainers: !boots,
    mud,
    tee: !raincoat && warm,
    shorts: warm,
    dress: !raincoat && warm,
    hoodie: cool && !raincoat,
    // De temperatuur bepaalt de broek, niet de regen: een regenjas over een korte
    // broek is precies wat het advies bij 20 graden met buien zegt.
    longTrousers: !warm,
    sunglasses: sunnies,
    cap,
    wet,
    showers,
  }

  const him = []
  const her = []
  if (raincoat) {
    him.push('regentjas met capuchon')
    her.push('regenjas met capuchon')
    if (warm) {
      him.push('korte broek')
      her.push('jurkje')
    } else if (cool) {
      him.push('lange broek')
      her.push('lange broek')
    }
  } else if (warm) {
    him.push('t-shirt', 'korte broek')
    her.push('jurkje')
  } else if (cool) {
    him.push('hoody', 'lange broek')
    her.push('hoody', 'lange broek')
  }
  // Zonder temperatuur zegt de kaart niets over het bovenlijf in plaats van
  // "hoody" te beweren.
  if (boots) {
    him.push('waterdichte schoenen')
    her.push('waterdichte schoenen')
  } else {
    him.push('sportschoenen')
    her.push('sportschoenen')
  }
  if (sunnies) {
    him.push('zonnebril')
    her.push('zonnebril')
  }
  if (cap) him.push('petje')

  return { ...plan, him, her }
}

function person(kind, plan, colors) {
  const woman = kind === 'woman'
  // Zij draagt het jurkje, hij het t-shirt met de korte broek: dezelfde dag,
  // andere kleding. Daarom kiest elke figuur zijn eigen bovenstuk.
  const dress = Boolean(plan.dress && woman)
  const cx = 45
  const headY = 42
  const headR = woman ? 15.5 : 16
  const hipY = 116
  const ankleY = 158
  // De regenjas valt over de heupen; de rest van de kleding stopt bij de heup.
  const hemY = plan.raincoat ? 126 : 120
  const coat = woman ? colors.herCoat : colors.hisCoat
  const top = plan.raincoat ? coat : plan.hoodie ? HOODIE : dress ? DRESS : plan.tee ? TEE : '#7d879c'
  const hair = woman ? HAIR_HER : HAIR_HIM
  const parts = []

  // Alles krijgt een zwarte lijn en een platte kleur: dat is de tekenstijl. Wat
  // de figuren aan hebben komt nog steeds uit het plan.
  const stroke = `stroke="${INK}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"`
  const thin = `fill="none" stroke="${INK}" stroke-width="1.4" stroke-linecap="round"`
  // Een arm of been: eerst een dikkere inktlijn, dan de kleur eroverheen, zodat
  // het ledemaat één zwarte omtrek heeft zoals in een strip.
  const limb = (d, color, width) =>
    `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${width + 3.6}" stroke-linecap="round"/>` +
    `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`

  // Schaduw op de grond, zodat de figuren staan en niet zweven.
  parts.push(`<ellipse cx="${cx}" cy="175" rx="27" ry="4.5" fill="#000" opacity="0.12"/>`)

  // Haar achter het hoofd: bij haar de lange lokken naast de schouders.
  if (woman) {
    parts.push(
      `<path d="M${cx - 20} 40 Q${cx - 24} 14 ${cx} 14 Q${cx + 24} 14 ${cx + 20} 40 L${cx + 24} 100 Q${cx + 15} 106 ${cx + 9} 99 L${cx + 11} 46 Q${cx} 41 ${cx - 11} 46 L${cx - 9} 99 Q${cx - 15} 106 ${cx - 24} 100 Z" fill="${hair}" ${stroke}/>`,
    )
  }

  // Capuchon of hoody-muts: achter het hoofd, zodat het hoofd erin valt.
  if (plan.raincoat) {
    parts.push(
      `<path d="M${cx - 19} 48 Q${cx - 22} 14 ${cx} 14 Q${cx + 22} 14 ${cx + 19} 48 Q${cx + 17} 57 ${cx + 9} 53 L${cx - 9} 53 Q${cx - 17} 57 ${cx - 19} 48 Z" fill="${top}" ${stroke}/>`,
    )
  } else if (plan.hoodie) {
    parts.push(
      `<path d="M${cx - 17} 52 Q${cx - 19} 28 ${cx} 28 Q${cx + 19} 28 ${cx + 17} 52 Q${cx + 11} 57 ${cx + 6} 53 L${cx - 6} 53 Q${cx - 11} 57 ${cx - 17} 52 Z" fill="${HOODIE}" ${stroke}/>`,
    )
  }

  // Benen: huid, met de broek eroverheen.
  const leftFoot = cx - 9
  const rightFoot = cx + 9
  parts.push(limb(`M${cx - 7} ${hipY} L${leftFoot} ${ankleY - 6}`, SKIN, 11))
  parts.push(limb(`M${cx + 7} ${hipY} L${rightFoot} ${ankleY - 6}`, SKIN, 11))
  if (plan.longTrousers) {
    parts.push(limb(`M${cx - 7} ${hipY - 2} L${leftFoot} ${ankleY - 8}`, TROUSERS, 12))
    parts.push(limb(`M${cx + 7} ${hipY - 2} L${rightFoot} ${ankleY - 8}`, TROUSERS, 12))
  } else if (plan.shorts && !woman) {
    parts.push(limb(`M${cx - 7} ${hipY} L${cx - 8} ${hipY + 26}`, SHORTS, 13))
    parts.push(limb(`M${cx + 7} ${hipY} L${cx + 8} ${hipY + 26}`, SHORTS, 13))
  }

  // Schoenen: sportschoenen of waterdichte laarzen, met teen en zool.
  const shoe = (fx, boot) =>
    boot
      ? `<path class="boot" d="M${fx - 7} ${ankleY - 16} L${fx + 5} ${ankleY - 16} L${fx + 5} ${ankleY + 7} Q${fx + 5} ${ankleY + 12} ${fx - 2} ${ankleY + 12} L${fx - 7} ${ankleY + 12} Z" fill="${BOOTS}" ${stroke}/>` +
        `<path d="M${fx - 9} ${ankleY + 8} L${fx + 7} ${ankleY + 8}" ${thin}/>`
      : `<path class="trainer" d="M${fx - 7} ${ankleY - 2} L${fx + 3} ${ankleY - 2} Q${fx + 10} ${ankleY} ${fx + 10} ${ankleY + 7} Q${fx + 10} ${ankleY + 12} ${fx + 4} ${ankleY + 12} L${fx - 7} ${ankleY + 12} Q${fx - 9} ${ankleY + 12} ${fx - 9} ${ankleY + 7} Z" fill="${TRAINERS}" ${stroke}/>` +
        `<path d="M${fx - 9} ${ankleY + 8} L${fx + 9} ${ankleY + 8}" ${thin}/>`
  parts.push(shoe(leftFoot, plan.boots), shoe(rightFoot, plan.boots))

  // Lijf. De jurk heeft een eigen silhouet met een zoom; de rest is een hemd of
  // jas van schouder tot heup.
  if (dress) {
    parts.push(
      `<path d="M${cx - 12} 61 L${cx + 12} 61 L${cx + 13} 90 L${cx + 21} 122 Q${cx} 131 ${cx - 21} 122 L${cx - 13} 90 Z" fill="${DRESS}" ${stroke}/>`,
      `<path d="M${cx - 13} 90 Q${cx} 95 ${cx + 13} 90" ${thin}/>`,
    )
  } else {
    parts.push(
      `<path d="M${cx - 16} 68 Q${cx - 16} 60 ${cx - 8} 60 L${cx + 8} 60 Q${cx + 16} 60 ${cx + 16} 68 L${cx + 15} ${hemY} Q${cx + 15} ${hemY + 5} ${cx + 7} ${hemY + 5} L${cx - 7} ${hemY + 5} Q${cx - 15} ${hemY + 5} ${cx - 15} ${hemY} Z" fill="${top}" ${stroke}/>`,
    )
  }
  if (plan.raincoat) {
    // Knopen en een ceintuur: een regenjas, geen hemd.
    parts.push(
      `<circle cx="${cx}" cy="86" r="1.7" fill="${INK}"/>`,
      `<circle cx="${cx}" cy="98" r="1.7" fill="${INK}"/>`,
      `<path d="M${cx - 15} 106 Q${cx} 110 ${cx + 15} 106" ${thin}/>`,
    )
  } else if (plan.hoodie) {
    parts.push(
      `<path d="M${cx - 4} 62 L${cx - 4} 72 M${cx + 4} 62 L${cx + 4} 72" fill="none" stroke="#eef1f8" stroke-width="1.8" stroke-linecap="round"/>`,
    )
  }

  // Armen: bloot bij het jurkje, met een mouw over het bovenste stuk.
  const arms = [
    { sx: cx - 15, sy: 72, ex: cx - 24, ey: 96, hx: cx - 28, hy: 112, ix: -1 },
    { sx: cx + 15, sy: 72, ex: cx + 24, ey: 96, hx: cx + 28, hy: 112, ix: 1 },
  ]
  for (const arm of arms) {
    parts.push(limb(`M${arm.sx} ${arm.sy} Q${arm.ex} ${arm.ey} ${arm.hx} ${arm.hy}`, SKIN, 8))
  }
  if (!dress) {
    for (const arm of arms) {
      parts.push(
        limb(`M${arm.sx} ${arm.sy} Q${arm.sx + arm.ix * 6} ${arm.sy + 10} ${arm.sx + arm.ix * 9} ${arm.sy + 20}`, top, 10),
      )
    }
  }
  for (const arm of arms) {
    parts.push(`<circle cx="${arm.hx}" cy="${arm.hy}" r="4.6" fill="${SKIN}" ${stroke}/>`)
  }

  // Nek en hoofd, met oren aan de zijkant.
  parts.push(`<path d="M${cx - 5} 52 L${cx + 5} 52 L${cx + 5} 62 L${cx - 5} 62 Z" fill="${SKIN}" ${stroke}/>`)
  parts.push(
    `<circle cx="${cx - headR - 0.5}" cy="${headY + 3}" r="3.4" fill="${SKIN}" ${stroke}/>`,
    `<circle cx="${cx + headR + 0.5}" cy="${headY + 3}" r="3.4" fill="${SKIN}" ${stroke}/>`,
    `<circle cx="${cx}" cy="${headY}" r="${headR}" fill="${SKIN}" ${stroke}/>`,
  )

  // Gezicht: grote stripogen, wenkbrauwen, neus en een mond. Achter een
  // zonnebril tekenen we geen ogen, want die zie je dan niet.
  if (!plan.sunglasses) {
    parts.push(
      `<ellipse cx="${cx - 5.5}" cy="${headY + 1}" rx="4.8" ry="5.4" fill="#ffffff" ${stroke}/>`,
      `<ellipse cx="${cx + 5.5}" cy="${headY + 1}" rx="4.8" ry="5.4" fill="#ffffff" ${stroke}/>`,
      `<circle cx="${cx - 5}" cy="${headY + 1.8}" r="2.2" fill="${INK}"/>`,
      `<circle cx="${cx + 6}" cy="${headY + 1.8}" r="2.2" fill="${INK}"/>`,
      `<path d="M${cx - 9} ${headY - 6} Q${cx - 5.5} ${headY - 8.5} ${cx - 2} ${headY - 6}" ${thin}/>`,
      `<path d="M${cx + 2} ${headY - 6} Q${cx + 5.5} ${headY - 8.5} ${cx + 9} ${headY - 6}" ${thin}/>`,
      `<path d="M${cx} ${headY + 5} Q${cx + 2.6} ${headY + 7} ${cx + 0.6} ${headY + 8}" ${thin}/>`,
      `<path d="M${cx - 4} ${headY + 10} Q${cx} ${headY + 13} ${cx + 4} ${headY + 10}" fill="none" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>`,
    )
  }

  // Het haar valt over het voorhoofd, boven de ogen.
  parts.push(
    woman
      ? `<path d="M${cx - 14} 40 Q${cx - 16} 25 ${cx - 1} 25 Q${cx + 13} 25 ${cx + 14} 38 Q${cx + 7} 29 ${cx - 2} 32 Q${cx - 8} 34 ${cx - 12} 42 Z" fill="${hair}" ${stroke}/>`
      : `<path d="M${cx - 14} 39 Q${cx - 16} 24 ${cx} 24 Q${cx + 13} 24 ${cx + 14} 37 Q${cx + 8} 28 ${cx + 1} 30 Q${cx - 4} 31 ${cx - 6} 35 Q${cx - 11} 32 ${cx - 14} 39 Z" fill="${hair}" ${stroke}/>`,
  )

  // Zonnebril en petje.
  if (plan.sunglasses) {
    parts.push(
      `<rect x="${cx - 12}" y="${headY - 4}" width="24" height="9.5" rx="4.5" fill="${DARK}" stroke="${INK}" stroke-width="1.6"/>`,
      `<rect x="${cx - 9}" y="${headY - 2}" width="7" height="4" rx="2" fill="#3d4a63"/>`,
      `<rect x="${cx + 2}" y="${headY - 2}" width="7" height="4" rx="2" fill="#3d4a63"/>`,
    )
  }
  if (plan.cap) {
    parts.push(
      `<path d="M${cx - 15} ${headY - 7} Q${cx - 15} ${headY - 26} ${cx} ${headY - 26} Q${cx + 15} ${headY - 26} ${cx + 15} ${headY - 7} Z" fill="#2f6f6a" ${stroke}/>`,
      `<path d="M${cx - 20} ${headY - 7} Q${cx - 4} ${headY - 1} ${cx + 15} ${headY - 7} Q${cx - 2} ${headY + 1} ${cx - 20} ${headY - 7} Z" fill="#255956" ${stroke}/>`,
    )
  }

  // De capuchon zit om het hoofd: een rand boven de ogen, zoals in een strip.
  if (plan.raincoat) {
    parts.push(
      `<path d="M${cx - 15} 34 Q${cx - 17} 17 ${cx} 17 Q${cx + 17} 17 ${cx + 15} 34" fill="none" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>`,
    )
  }

  // Modder van het natte gras: op de schoenen, de broekspijpen of de zoom.
  if (plan.mud) {
    const spots = plan.boots
      ? [
          [cx - 12, ankleY + 2, 4.5, 2.6],
          [cx + 8, ankleY + 6, 3.6, 2.2],
          [cx + 12, ankleY + 11, 2.8, 1.8],
        ]
      : [
          [cx - 11, ankleY - 2, 4, 2.4],
          [cx + 10, ankleY + 3, 3.4, 2],
          [cx + 5, ankleY + 7, 2.6, 1.6],
        ]
    if (plan.longTrousers) spots.push([cx - 7, 132, 3.4, 4.4], [cx + 8, 142, 2.8, 3.6])
    if (plan.raincoat) spots.push([cx - 6, hemY - 4, 3.2, 3.8], [cx + 9, hemY - 8, 2.6, 3])
    // Bij een korte broek blijft de modder bij de schoenen en de zoom van de jas:
    // geen spikkels op blote benen.
    for (const [x, y, rx, ry] of spots) {
      parts.push(`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${MUD}" opacity="0.9"/>`)
    }
  }

  return `<g class="figure">${parts.join('')}</g>`
}

export function outfitSvg(plan) {
  const colors = { hisCoat: RAINCOAT_HIM, herCoat: RAINCOAT_HER }
  const label = `${HIM} en ${HER} in kleding voor dit weer: ${plan.him.join(', ')}; ${plan.her.join(', ')}`
  // Een wit stripvlak met een zwarte rand: op de donkere kaart zouden zwarte
  // lijnen anders wegvallen, en dan is het geen klare lijn meer.
  return `<svg viewBox="0 0 260 200" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${label.replace(/"/g, '&quot;')}">
    <rect x="1.5" y="1.5" width="257" height="197" rx="12" fill="#fdfaf2" stroke="${INK}" stroke-width="2"/>
    <path d="M16 175 H244" stroke="${INK}" stroke-width="1.2" opacity="0.3" stroke-linecap="round"/>
    <g transform="translate(15,0)">${person('man', plan, colors)}</g>
    <g transform="translate(145,0)">${person('woman', plan, colors)}</g>
  </svg>`
}

// Eén regel onder de tekening: wie heeft wat aan, en waar komt de modder vandaan.
export function outfitCaption(plan) {
  return `${HIM}: ${plan.him.join(', ')} · ${HER}: ${plan.her.join(', ')}${plan.mud ? ' · modder van het natte gras' : ''}`
}

// De kaart gebruikt deze: tekening plus onderschrift, in dezelfde stijl als de
// rest van het weerblok.
export function weatherOutfitHtml(day) {
  const plan = outfitPlan(day)
  const wind = num(day && day.wind)
  const bft = wind === null ? null : beaufort(wind)
  const note =
    plan.mud && bft !== null && bft >= 4
      ? 'En het waait: capuchon op en je paraplu thuis laten.'
      : plan.mud
        ? 'Het gras is nat; modder hoort erbij.'
        : ''
  return `<figure class="weather-outfit">${outfitSvg(plan)}<figcaption>${outfitCaption(plan)}${note ? ` · ${note}` : ''}</figcaption></figure>`
}
