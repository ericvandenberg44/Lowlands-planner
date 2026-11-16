// Rendert de app-iconen uit public/logo.svg, zodat het beginscherm-icoon en het
// merkteken in de app hetzelfde blijven. Gebruik: node scripts/make-icons.mjs
//
// De iconen moeten een vierkant, volledig dekkend beeld hebben: iOS en Android
// ronden zelf af, en voor het maskable-icoon moet het beeld tot de rand lopen.
// Dat regelen we met flatten op de achtergrondkleur in plaats van door in de SVG
// te knippen, zodat dit script niet breekt als de vorm van het logo verandert.
//
// Na het renderen legt dit script de hash van logo.svg vast in
// scripts/icons.manifest.json. De test controleert die hash, zodat je merkt dat
// de iconen verouderd zijn als je het logo aanpast en niet opnieuw rendert.
import sharp from 'sharp'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'

const source = 'public/logo.svg'
const svg = readFileSync(source)
const hash = createHash('sha256').update(svg).digest('hex')

// Zelfde kleur als de onderkant van de achtergrond in logo.svg: de afgeronde
// hoeken van de tegel worden hiermee opgevuld.
const BACKGROUND = '#0b0b10'
const sizes = [180, 192, 512]
const icons = []

for (const size of sizes) {
  const file = `public/icon-${size}.png`
  await sharp(svg, { density: 384 })
    .resize(size, size, { fit: 'contain', background: BACKGROUND })
    .flatten({ background: BACKGROUND })
    .png({ compressionLevel: 9 })
    .toFile(file)
  icons.push({ file, size })
  console.log(file)
}

writeFileSync(
  'scripts/icons.manifest.json',
  JSON.stringify({ source, sha256: hash, icons }, null, 2) + '\n',
)
console.log('scripts/icons.manifest.json')
