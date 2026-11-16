// Rendert de app-iconen uit public/logo.svg, zodat het beginscherm-icoon en het
// merkteken in de app hetzelfde blijven. Gebruik: node scripts/make-icons.mjs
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

// De iconen krijgen een vierkante achtergrond: iOS en Android ronden zelf af,
// en voor het maskable-icoon moet het beeld tot de rand doorlopen.
const square = Buffer.from(svg.toString('utf8').replace('rx="22"', 'rx="0"'))
const sizes = [180, 192, 512]
const icons = []

for (const size of sizes) {
  const file = `public/icon-${size}.png`
  await sharp(square, { density: 384 })
    .resize(size, size, { fit: 'contain', background: '#0b0b10' })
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
