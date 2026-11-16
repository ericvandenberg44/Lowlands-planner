// Rendert de app-iconen uit public/logo.svg, zodat het beginscherm-icoon en het
// merkteken in de app hetzelfde blijven. Gebruik: node scripts/make-icons.mjs
import sharp from 'sharp'
import { readFileSync } from 'node:fs'

const svg = readFileSync('public/logo.svg')
// De iconen krijgen een vierkante achtergrond: iOS en Android ronden zelf af,
// en voor het maskable-icoon moet het beeld tot de rand doorlopen.
const square = Buffer.from(svg.toString('utf8').replace('rx="22"', 'rx="0"'))
const sizes = [180, 192, 512]

for (const size of sizes) {
  const out = `public/icon-${size}.png`
  await sharp(square, { density: 384 })
    .resize(size, size, { fit: 'contain', background: '#0b0b10' })
    .png({ compressionLevel: 9 })
    .toFile(out)
  console.log(out)
}
