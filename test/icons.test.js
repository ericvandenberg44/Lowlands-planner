// Controleert dat de app-iconen gerenderd zijn uit de huidige logo.svg, zodat het
// beginscherm-icoon en het merkteken in de app niet stilletjes uit elkaar lopen.
// Draai je het logo aan en vergeet je te renderen? Dan faalt deze test met de
// opdracht om `node scripts/make-icons.mjs` te draaien.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const manifest = JSON.parse(readFileSync('scripts/icons.manifest.json', 'utf8'))

test('de app-iconen horen bij de huidige logo.svg', () => {
  const hash = createHash('sha256').update(readFileSync('public/logo.svg')).digest('hex')
  assert.equal(
    hash,
    manifest.sha256,
    'logo.svg is gewijzigd sinds de laatste render: draai `node scripts/make-icons.mjs` en commit de PNG-iconen mee',
  )
})

test('elk icoon heeft de maat die het manifest belooft', () => {
  assert.deepEqual(
    manifest.icons.map((icon) => icon.size).sort((a, b) => a - b),
    [180, 192, 512],
  )

  for (const icon of manifest.icons) {
    const png = readFileSync(icon.file)
    assert.equal(png.subarray(1, 4).toString('ascii'), 'PNG', `${icon.file} is geen PNG`)
    assert.equal(png.subarray(12, 16).toString('ascii'), 'IHDR', `${icon.file} heeft geen IHDR-header`)
    const width = png.readUInt32BE(16)
    const height = png.readUInt32BE(20)
    assert.equal(width, icon.size, `${icon.file} is ${width} breed in plaats van ${icon.size}`)
    assert.equal(height, icon.size, `${icon.file} is ${height} hoog in plaats van ${icon.size}`)
  }
})

test('het manifest noemt de bron en alle drie de iconen', () => {
  assert.equal(manifest.source, 'public/logo.svg')
  assert.deepEqual(
    manifest.icons.map((icon) => icon.file),
    ['public/icon-180.png', 'public/icon-192.png', 'public/icon-512.png'],
  )
})
