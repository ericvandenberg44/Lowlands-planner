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
  // Geen paspophouding: het gewicht hangt op één been, het hoofd is een
  // kwartslag gedraaid (de ogen en neus staan iets naar rechts, het ene oor is
  // zichtbaar) en één arm is bij de elleboog gebogen met de hand bij de heup.
  // Daardoor staan er twee mensen in de tekening in plaats van twee hangers.
  const cx = 45
  const headX = cx + 3
  const headY = 41
  const headR = woman ? 15 : 15.5
  const hipY = 113
  const ankleL = 156
  const ankleR = 159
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
  parts.push(`<ellipse cx="${cx + 1}" cy="176" rx="28" ry="4.5" fill="#000" opacity="0.12"/>`)

  // Haar achter het hoofd: bij haar een bos die tot over de schouders valt, met
  // een staart die langs de rug krult. De lokken hebben een golf, anders is het
  // een helm in plaats van haar.
  if (woman) {
    parts.push(
      `<path d="M${headX - 15} 30 C${headX - 20} 7 ${headX + 19} 7 ${headX + 16} 30 C${headX + 19} 47 ${headX + 18} 76 ${headX + 15} 97 C${headX + 14} 102 ${headX + 10} 102 ${headX + 10} 96 C${headX + 11} 72 ${headX + 10} 50 ${headX + 4} 45 C${headX - 2} 42 ${headX - 8} 44 ${headX - 11} 50 C${headX - 13} 72 ${headX - 15} 92 ${headX - 18} 98 C${headX - 22} 102 ${headX - 26} 96 ${headX - 23} 86 C${headX - 19} 64 ${headX - 17} 44 ${headX - 15} 30 Z" fill="${hair}" ${stroke}/>`,
    )
    // De staart: hoog ingestoken aan de achterkant en in een punt uitlopend, zodat
    // hij naar haar leest en niet naar een haak.
    parts.push(
      `<path d="M${headX - 10} 23 C${headX - 23} 31 ${headX - 27} 50 ${headX - 20} 67 C${headX - 18} 72 ${headX - 13} 71 ${headX - 14} 66 C${headX - 19} 50 ${headX - 17} 35 ${headX - 7} 27 Z" fill="${hair}" ${stroke}/>`,
    )
  }

  // Capuchon of hoody-muts: achter het hoofd, zodat het hoofd erin valt.
  if (plan.raincoat) {
    parts.push(
      `<path d="M${headX - 19} 48 Q${headX - 22} 13 ${headX} 13 Q${headX + 22} 13 ${headX + 19} 48 Q${headX + 17} 57 ${headX + 9} 53 L${headX - 9} 53 Q${headX - 17} 57 ${headX - 19} 48 Z" fill="${top}" ${stroke}/>`,
    )
  } else if (plan.hoodie) {
    parts.push(
      `<path d="M${headX - 17} 52 Q${headX - 19} 27 ${headX} 27 Q${headX + 19} 27 ${headX + 17} 52 Q${headX + 11} 57 ${headX + 6} 53 L${headX - 6} 53 Q${headX - 11} 57 ${headX - 17} 52 Z" fill="${HOODIE}" ${stroke}/>`,
    )
  }

  // Benen: het linkergewicht rust, het rechterbeen staat iets uit, dus de voeten
  // staan niet naast elkaar als op een plank.
  parts.push(limb(`M${cx - 6} ${hipY + 1} L${cx - 8} 138 L${cx - 9} ${ankleL - 6}`, SKIN, 11))
  parts.push(limb(`M${cx + 6} ${hipY + 1} L${cx + 11} 137 L${cx + 11} ${ankleR - 6}`, SKIN, 11))
  if (plan.longTrousers) {
    parts.push(limb(`M${cx - 6} ${hipY - 1} L${cx - 8} 138 L${cx - 9} ${ankleL - 8}`, TROUSERS, 12))
    parts.push(limb(`M${cx + 6} ${hipY - 1} L${cx + 11} 137 L${cx + 11} ${ankleR - 8}`, TROUSERS, 12))
  } else if (plan.shorts && !woman) {
    parts.push(limb(`M${cx - 6} ${hipY} L${cx - 7.5} ${hipY + 24}`, SHORTS, 13))
    parts.push(limb(`M${cx + 6} ${hipY} L${cx + 10} ${hipY + 22}`, SHORTS, 13))
  }

  // Schoenen: sportschoenen of waterdichte laarzen, met teen en zool.
  const shoe = (fx, ay, boot) =>
    boot
      ? `<path class="boot" d="M${fx - 7} ${ay - 16} L${fx + 5} ${ay - 16} L${fx + 5} ${ay + 7} Q${fx + 5} ${ay + 12} ${fx - 2} ${ay + 12} L${fx - 7} ${ay + 12} Z" fill="${BOOTS}" ${stroke}/>` +
        `<path d="M${fx - 9} ${ay + 8} L${fx + 7} ${ay + 8}" ${thin}/>`
      : `<path class="trainer" d="M${fx - 7} ${ay - 2} L${fx + 3} ${ay - 2} Q${fx + 10} ${ay} ${fx + 10} ${ay + 7} Q${fx + 10} ${ay + 12} ${fx + 4} ${ay + 12} L${fx - 7} ${ay + 12} Q${fx - 9} ${ay + 12} ${fx - 9} ${ay + 7} Z" fill="${TRAINERS}" ${stroke}/>` +
        `<path d="M${fx - 9} ${ay + 8} L${fx + 9} ${ay + 8}" ${thin}/>`
  parts.push(shoe(cx - 9, ankleL, plan.boots), shoe(cx + 11, ankleR, plan.boots))

  // Lijf. De jurk heeft een eigen silhouet met een zoom; de rest is een hemd of
  // jas van schouder tot heup. De schouderlijn loopt schuin mee met de houding.
  if (dress) {
    parts.push(
      `<path d="M${cx - 11} 61 L${cx + 12} 60 L${cx + 13} 88 L${cx + 21} 121 Q${cx + 1} 130 ${cx - 20} 121 L${cx - 13} 88 Z" fill="${DRESS}" ${stroke}/>`,
      `<path d="M${cx - 13} 88 Q${cx} 94 ${cx + 13} 88" ${thin}/>`,
    )
  } else {
    parts.push(
      `<path d="M${cx - 16} 69 Q${cx - 17} 60 ${cx - 8} 59 L${cx + 8} 57 Q${cx + 17} 57 ${cx + 16} 66 L${cx + 15} ${hemY} Q${cx + 15} ${hemY + 5} ${cx + 7} ${hemY + 5} L${cx - 8} ${hemY + 5} Q${cx - 16} ${hemY + 5} ${cx - 16} ${hemY} Z" fill="${top}" ${stroke}/>`,
    )
  }
  if (plan.raincoat) {
    // Knopen en een ceintuur: een regenjas, geen hemd.
    parts.push(
      `<circle cx="${cx}" cy="87" r="1.7" fill="${INK}"/>`,
      `<circle cx="${cx}" cy="99" r="1.7" fill="${INK}"/>`,
      `<path d="M${cx - 15} 106 Q${cx} 110 ${cx + 15} 106" ${thin}/>`,
    )
  } else if (plan.hoodie) {
    parts.push(
      `<path d="M${cx - 4} 62 L${cx - 4} 72 M${cx + 4} 62 L${cx + 4} 72" fill="none" stroke="#eef1f8" stroke-width="1.8" stroke-linecap="round"/>`,
    )
  }

  // Armen: de arm aan de kant waar het hoofd heen draait hangt ontspannen naar
  // beneden, de andere is gebogen met de hand bij de heup. Bloot bij het jurkje,
  // met een mouw over het bovenste stuk.
  // De gebogen arm komt bij de elleboog naar buiten en draait dan terug naar de
  // heup; de andere hangt naar beneden met een lichte knik, niet als een pijp.
  const bentArm = `M${cx - 15} 73 Q${cx - 25} 82 ${cx - 24} 94 Q${cx - 23} 101 ${cx - 16} 99`
  const looseArm = `M${cx + 15} 71 Q${cx + 21} 88 ${cx + 20} 103 L${cx + 20} 109`
  parts.push(limb(bentArm, SKIN, 8), limb(looseArm, SKIN, 8))
  if (!dress) {
    // Een jas heeft een mouw tot de elleboog, een shirt eentje tot de helft.
    const sleeve = plan.raincoat ? 20 : 11
    parts.push(
      limb(`M${cx - 15} 72 Q${cx - 19} ${72 + sleeve * 0.6} ${cx - 20} ${72 + sleeve}`, top, 9),
      limb(`M${cx + 15} 71 Q${cx + 19} ${71 + sleeve * 0.6} ${cx + 20} ${71 + sleeve}`, top, 9),
    )
  }
  parts.push(
    `<circle cx="${cx - 16}" cy="99" r="4.4" fill="${SKIN}" ${stroke}/>`,
    `<circle cx="${cx + 20}" cy="111" r="4.4" fill="${SKIN}" ${stroke}/>`,
  )

  // Nek en hoofd. Door het hoofd een kwartslag te draaien zie je één oor en
  // staat het gezicht iets uit het midden; dat is wat de houding levend maakt.
  parts.push(`<path d="M${headX - 5} 52 L${headX + 5} 52 L${headX + 4} 63 L${headX - 6} 62 Z" fill="${SKIN}" ${stroke}/>`)
  parts.push(
    `<circle cx="${headX - headR + 0.8}" cy="${headY + 3}" r="3.4" fill="${SKIN}" ${stroke}/>`,
    `<ellipse cx="${headX}" cy="${headY}" rx="${headR}" ry="${headR + 0.6}" fill="${SKIN}" ${stroke}/>`,
  )

  // Gezicht: grote stripogen met een pupil en een lichtpuntje, wenkbrauwen,
  // neus en een mond met mondhoeken. Achter een zonnebril tekenen we geen ogen,
  // want die zie je dan niet.
  const face = `rotate(-4 ${headX} ${headY}) translate(2.4 0)`
  if (!plan.sunglasses) {
    const eyes = [
      { x: headX - 6, rx: 4, ry: 4.8, pupil: 2.1 },
      { x: headX + 6.6, rx: 5.2, ry: 5.9, pupil: 2.7 },
    ]
    const eyeParts = []
    for (const eye of eyes) {
      eyeParts.push(
        `<ellipse cx="${eye.x}" cy="${headY + 1}" rx="${eye.rx}" ry="${eye.ry}" fill="#ffffff" ${stroke}/>`,
        `<circle cx="${eye.x + 0.6}" cy="${headY + 1.8}" r="${eye.pupil}" fill="${INK}"/>`,
        `<circle cx="${eye.x - 0.2}" cy="${headY + 0.6}" r="0.9" fill="#ffffff"/>`,
        `<path d="M${eye.x - eye.rx} ${headY - 1.6} Q${eye.x} ${headY - eye.ry - 0.8} ${eye.x + eye.rx} ${headY - 1.2}" fill="none" stroke="${INK}" stroke-width="1.5" stroke-linecap="round"/>`,
      )
    }
    parts.push(`<g transform="${face}">${eyeParts.join('')}
        <path d="M${headX - 10.4} ${headY - 8.6} Q${headX - 6.6} ${headY - 11.4} ${headX - 2.2} ${headY - 8.2}" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M${headX + 2.6} ${headY - 8} Q${headX + 6.6} ${headY - 11} ${headX + 10.6} ${headY - 8.4}" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M${headX + 1.4} ${headY + 3.4} Q${headX + 3.8} ${headY + 6.2} ${headX + 1} ${headY + 7}" ${thin}/>
        <path d="M${headX - 4.8} ${headY + 10} Q${headX} ${headY + 13.8} ${headX + 4.8} ${headY + 9.6}" fill="none" stroke="${INK}" stroke-width="1.9" stroke-linecap="round"/>
        <path d="M${headX - 1.4} ${headY + 12.8} Q${headX + 0.8} ${headY + 13.6} ${headX + 2.6} ${headY + 12.2}" ${thin}/>
      </g>`)
  }

  // Het haar valt over het voorhoofd, boven de ogen. Bij haar een scheiding opzij
  // met een lok die langs het gezicht valt; bij hem een bos die wat losser zit.
  if (woman) {
    parts.push(
      `<path d="M${headX - 15} 41 C${headX - 20} 14 ${headX + 13} 9 ${headX + 14} 32 C${headX + 11} 24 ${headX + 3} 22 ${headX - 3} 27 C${headX - 8} 31 ${headX - 11} 41 ${headX - 15} 41 Z" fill="${hair}" ${stroke}/>`,
      `<path d="M${headX + 12} 22 C${headX + 17} 34 ${headX + 16} 47 ${headX + 12} 58" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>`,
      `<path d="M${headX + 12} 22 C${headX + 17} 34 ${headX + 16} 47 ${headX + 12} 58" fill="none" stroke="${hair}" stroke-width="3.6" stroke-linecap="round"/>`,
    )
  } else {
    parts.push(
      `<path d="M${headX - 14} 40 C${headX - 18} 20 ${headX - 2} 18 ${headX + 5} 23 C${headX + 11} 27 ${headX + 14} 32 ${headX + 14} 36 C${headX + 9} 27 ${headX + 2} 27 ${headX - 3} 30 C${headX - 8} 33 ${headX - 10} 42 ${headX - 14} 40 Z" fill="${hair}" ${stroke}/>`,
    )
  }

  // Zonnebril en petje.
  if (plan.sunglasses) {
    parts.push(`<g transform="${face}">
        <rect x="${headX - 12.5}" y="${headY - 4}" width="25" height="9.5" rx="4.5" fill="${DARK}" stroke="${INK}" stroke-width="1.6"/>
        <rect x="${headX - 9.5}" y="${headY - 2}" width="7" height="4" rx="2" fill="#3d4a63"/>
        <rect x="${headX + 2.5}" y="${headY - 2}" width="7" height="4" rx="2" fill="#3d4a63"/>
      </g>`)
  }
  if (plan.cap) {
    parts.push(
      `<path d="M${headX - 15} ${headY - 7} Q${headX - 15} ${headY - 26} ${headX} ${headY - 26} Q${headX + 15} ${headY - 26} ${headX + 15} ${headY - 7} Z" fill="#2f6f6a" ${stroke}/>`,
      `<path d="M${headX - 20} ${headY - 7} Q${headX - 4} ${headY - 1} ${headX + 15} ${headY - 7} Q${headX - 2} ${headY + 1} ${headX - 20} ${headY - 7} Z" fill="#255956" ${stroke}/>`,
    )
  }

  // De capuchon zit om het hoofd: een rand boven de ogen, zoals in een strip.
  if (plan.raincoat) {
    parts.push(
      `<path d="M${headX - 15} 33 Q${headX - 17} 16 ${headX} 16 Q${headX + 17} 16 ${headX + 15} 33" fill="none" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>`,
    )
  }

  // Modder van het natte gras: op de schoenen, de broekspijpen of de zoom.
  if (plan.mud) {
    const spots = plan.boots
      ? [
          [cx - 12, ankleL + 2, 4.5, 2.6],
          [cx + 8, ankleR + 6, 3.6, 2.2],
          [cx + 12, ankleR + 11, 2.8, 1.8],
        ]
      : [
          [cx - 11, ankleL - 2, 4, 2.4],
          [cx + 10, ankleR + 3, 3.4, 2],
          [cx + 5, ankleR + 7, 2.6, 1.6],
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
