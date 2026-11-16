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
  const headY = 30
  const headR = woman ? 10.5 : 11
  const hipY = 96
  const ankleY = 158
  const coat = woman ? colors.herCoat : colors.hisCoat
  const top = plan.raincoat ? coat : plan.hoodie ? HOODIE : dress ? DRESS : plan.tee ? TEE : '#7d879c'
  const sleeve = plan.raincoat || plan.hoodie
  const parts = []

  // Haar: bij haar eerst de lange lokken achter het hoofd, daarna het gezicht.
  if (woman) {
    parts.push(
      `<path d="M${cx - 16} ${headY} Q${cx - 16} ${headY - 18} ${cx} ${headY - 18} Q${cx + 16} ${headY - 18} ${cx + 16} ${headY} L${cx + 21} ${headY + 40} Q${cx + 10} ${headY + 46} ${cx} ${headY + 40} L${cx - 21} ${headY + 40} Z" fill="${HAIR_HER}"/>`,
    )
  }

  // Benen: huid, en daarover de broek of de korte broek.
  parts.push(
    `<path d="M${cx - 8} ${hipY} L${cx - 9} ${ankleY}" stroke="${SKIN}" stroke-width="12" stroke-linecap="round" fill="none"/>`,
    `<path d="M${cx + 8} ${hipY} L${cx + 9} ${ankleY}" stroke="${SKIN}" stroke-width="12" stroke-linecap="round" fill="none"/>`,
  )
  if (plan.longTrousers) {
    parts.push(
      `<path d="M${cx - 8} ${hipY} L${cx - 9} ${ankleY - 4}" stroke="${TROUSERS}" stroke-width="13" stroke-linecap="round" fill="none"/>`,
      `<path d="M${cx + 8} ${hipY} L${cx + 9} ${ankleY - 4}" stroke="${TROUSERS}" stroke-width="13" stroke-linecap="round" fill="none"/>`,
    )
  } else if (plan.shorts && !woman) {
    parts.push(
      `<path d="M${cx - 8} ${hipY} L${cx - 8.5} ${hipY + 26}" stroke="${SHORTS}" stroke-width="14" stroke-linecap="round" fill="none"/>`,
      `<path d="M${cx + 8} ${hipY} L${cx + 8.5} ${hipY + 26}" stroke="${SHORTS}" stroke-width="14" stroke-linecap="round" fill="none"/>`,
    )
  }

  // Schoenen: sportschoenen of waterdichte laarzen.
  if (plan.boots) {
    parts.push(
      `<rect x="${cx - 17}" y="${ankleY - 4}" width="15" height="16" rx="4" fill="${BOOTS}"/>`,
      `<rect x="${cx + 2}" y="${ankleY - 4}" width="15" height="16" rx="4" fill="${BOOTS}"/>`,
      `<rect x="${cx - 18}" y="${ankleY + 9}" width="17" height="4" rx="2" fill="${DARK}"/>`,
      `<rect x="${cx + 1}" y="${ankleY + 9}" width="17" height="4" rx="2" fill="${DARK}"/>`,
    )
  } else {
    parts.push(
      `<rect x="${cx - 17}" y="${ankleY + 1}" width="16" height="9" rx="4.5" fill="${TRAINERS}"/>`,
      `<rect x="${cx + 1}" y="${ankleY + 1}" width="16" height="9" rx="4.5" fill="${TRAINERS}"/>`,
    )
  }

  // Lijf: jurk, hoody of regenjas — de regenjas valt tot over de heupen.
  const hem = plan.raincoat ? 118 : 100
  if (dress) {
    parts.push(
      `<path d="M${cx - 15} 92 L${cx + 15} 92 L${cx + 21} 126 Q${cx} 134 ${cx - 21} 126 Z" fill="${DRESS}"/>`,
    )
  }
  parts.push(
    `<path d="M${cx - 17} 50 Q${cx - 17} 43 ${cx - 10} 43 L${cx + 10} 43 Q${cx + 17} 43 ${cx + 17} 50 L${cx + 16} ${hem} Q${cx + 15} ${hem + 4} ${cx + 9} ${hem + 4} L${cx - 9} ${hem + 4} Q${cx - 15} ${hem + 4} ${cx - 16} ${hem} Z" fill="${top}"/>`,
  )

  // Capuchon of kraag.
  if (plan.raincoat) {
    parts.push(
      `<path d="M${cx - 16} 40 Q${cx - 16} 8 ${cx} 6 Q${cx + 16} 8 ${cx + 16} 40 Q${cx + 15} 46 ${cx + 10} 44 L${cx - 10} 44 Q${cx - 15} 46 ${cx - 16} 40 Z" fill="${top}"/>`,
    )
  } else if (plan.hoodie) {
    parts.push(
      `<path d="M${cx - 14} 48 Q${cx} 32 ${cx + 14} 48 Q${cx} 56 ${cx - 14} 48 Z" fill="${HOODIE}"/>`,
      `<path d="M${cx - 4} 50 L${cx - 4} 60 M${cx + 4} 50 L${cx + 4} 60" stroke="#e9ecf5" stroke-width="1.6" stroke-linecap="round"/>`,
    )
  }

  // Gezicht.
  parts.push(`<circle cx="${cx}" cy="${headY}" r="${headR}" fill="${SKIN}"/>`)
  if (woman) {
    parts.push(`<path d="M${cx - 11} ${headY - 4} Q${cx - 6} ${headY - 13} ${cx + 2} ${headY - 9} Q${cx - 4} ${headY - 7} ${cx - 8} ${headY - 1} Z" fill="${HAIR_HER}"/>`)
  } else {
    parts.push(
      `<path d="M${cx - 11} ${headY - 2} Q${cx - 11} ${headY - 12} ${cx} ${headY - 12} Q${cx + 11} ${headY - 12} ${cx + 11} ${headY - 2} Z" fill="${HAIR_HIM}"/>`,
    )
  }

  // Armen en handen, met lange mouwen over het bovenste stuk.
  const hand = { left: [cx - 24, 92], right: [cx + 24, 92] }
  parts.push(
    `<path d="M${cx - 14} 52 L${hand.left[0]} ${hand.left[1]}" stroke="${SKIN}" stroke-width="8" stroke-linecap="round" fill="none"/>`,
    `<path d="M${cx + 14} 52 L${hand.right[0]} ${hand.right[1]}" stroke="${SKIN}" stroke-width="8" stroke-linecap="round" fill="none"/>`,
  )
  if (sleeve || plan.tee) {
    const end = sleeve ? [cx - 22, 84] : [cx - 19, 67]
    const endR = sleeve ? [cx + 22, 84] : [cx + 19, 67]
    parts.push(
      `<path d="M${cx - 14} 52 L${end[0]} ${end[1]}" stroke="${top}" stroke-width="10" stroke-linecap="round" fill="none"/>`,
      `<path d="M${cx + 14} 52 L${endR[0]} ${endR[1]}" stroke="${top}" stroke-width="10" stroke-linecap="round" fill="none"/>`,
    )
  }
  parts.push(
    `<circle cx="${hand.left[0]}" cy="${hand.left[1]}" r="4" fill="${SKIN}"/>`,
    `<circle cx="${hand.right[0]}" cy="${hand.right[1]}" r="4" fill="${SKIN}"/>`,
  )

  // Ogen en een mond, behalve achter een zonnebril.
  if (!plan.sunglasses) {
    parts.push(
      `<circle cx="${cx - 4}" cy="${headY - 1}" r="1.4" fill="${DARK}"/>`,
      `<circle cx="${cx + 4}" cy="${headY - 1}" r="1.4" fill="${DARK}"/>`,
      `<path d="M${cx - 3.5} ${headY + 4.5} Q${cx} ${headY + 7.5} ${cx + 3.5} ${headY + 4.5}" stroke="${DARK}" stroke-width="1.2" fill="none" stroke-linecap="round"/>`,
    )
  }

  // Zonnebril en petje.
  if (plan.sunglasses) {
    parts.push(
      `<rect x="${cx - 10}" y="${headY - 3}" width="20" height="6" rx="3" fill="${DARK}"/>`,
      `<rect x="${cx - 8}" y="${headY - 2}" width="7" height="4" rx="2" fill="#3d4a63"/>`,
      `<rect x="${cx + 1}" y="${headY - 2}" width="7" height="4" rx="2" fill="#3d4a63"/>`,
    )
  }
  if (plan.cap) {
    parts.push(
      `<path d="M${cx - 12} ${headY - 5} Q${cx} ${headY - 20} ${cx + 12} ${headY - 5} Z" fill="#2f6f6a"/>`,
      `<path d="M${cx - 14} ${headY - 5} Q${cx - 2} ${headY - 2} ${cx + 14} ${headY - 5} Q${cx + 2} ${headY - 1} ${cx - 14} ${headY - 5} Z" fill="#255956"/>`,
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
    if (plan.raincoat) spots.push([cx - 6, hem - 4, 3.2, 3.8], [cx + 9, hem - 8, 2.6, 3])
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
  return `<svg viewBox="0 0 260 200" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${label.replace(/"/g, '&quot;')}">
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
