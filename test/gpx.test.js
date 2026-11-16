import test from 'node:test'
import assert from 'node:assert/strict'
import { gpxPoints, haversineMeters, parseGpx } from '../public/gpx.js'

// Twee punten ongeveer 111 meter uit elkaar (0,001 graad breedte).
const GPX = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="StravaGPX">
 <trk>
  <name>Lowlands wandeling</name>
  <trkseg>
   <trkpt lat="52.453500" lon="5.678900"><ele>3.0</ele><time>2026-08-21T21:12:05Z</time></trkpt>
   <trkpt lat="52.454500" lon="5.678900"><ele>3.0</ele><time>2026-08-21T21:14:10Z</time></trkpt>
   <trkpt lat="52.456000" lon="5.679500"><ele>3.0</ele><time>2026-08-21T21:18:25Z</time></trkpt>
  </trkseg>
 </trk>
</gpx>`

test('de afstand tussen twee punten klopt op wandelschaal', () => {
  const meters = haversineMeters({ lat: 52.4535, lon: 5.6789 }, { lat: 52.4545, lon: 5.6789 })
  assert.ok(Math.abs(meters - 111) < 2, `verwacht ongeveer 111 m, kreeg ${meters}`)
  assert.equal(haversineMeters(null, { lat: 1, lon: 1 }), 0)
})

test('een GPX levert tijd en afstand van de wandeling', () => {
  const points = gpxPoints(GPX)
  assert.equal(points.length, 3)
  assert.equal(points[0].at, Date.parse('2026-08-21T21:12:05Z'))

  const walk = parseGpx(GPX)
  assert.equal(walk.points, 3)
  assert.equal(walk.startedAt, '2026-08-21T21:12:05.000Z')
  assert.equal(walk.endedAt, '2026-08-21T21:18:25.000Z')
  assert.equal(walk.seconds, 380, 'van 21:12:05 tot 21:18:25')
  assert.ok(walk.meters > 250 && walk.meters < 350, `afstand ongeveer 300 m, kreeg ${walk.meters}`)
})

test('zonder twee punten of zonder tijden is het geen meting', () => {
  assert.equal(parseGpx(''), null)
  assert.equal(parseGpx('<gpx></gpx>'), null)
  assert.equal(parseGpx(GPX.replace(/<trkpt[^>]*>[\s\S]*?<\/trkpt>/gi, '').trim()), null)
  const noTime = GPX.replace(/<time>[^<]*<\/time>/g, '')
  const walk = parseGpx(noTime)
  assert.equal(walk.seconds, null, 'zonder tijdsstempels geen looptijd')
  assert.ok(walk.meters > 0, 'de afstand is er nog wel')
})

test('een gat in de gps telt niet als gelopen afstand', () => {
  const jump = `<gpx><trk><trkseg>
    <trkpt lat="52.4535" lon="5.6789"><time>2026-08-21T21:00:00Z</time></trkpt>
    <trkpt lat="52.4900" lon="5.6789"><time>2026-08-21T21:05:00Z</time></trkpt>
  </trkseg></trk></gpx>`
  const walk = parseGpx(jump)
  assert.equal(walk.meters, 0, 'een sprong van kilometers is geen wandeling')
  assert.equal(walk.seconds, 300)
})

test('punten zonder tijd tellen mee voor de afstand, niet voor de klok', () => {
  const mixed = `<gpx><trk><trkseg>
    <trkpt lat="52.4535" lon="5.6789"><time>2026-08-21T21:00:00Z</time></trkpt>
    <trkpt lat="52.4538" lon="5.6789"></trkpt>
    <trkpt lat="52.4545" lon="5.6789"><time>2026-08-21T21:03:00Z</time></trkpt>
  </trkseg></trk></gpx>`
  const walk = parseGpx(mixed)
  assert.equal(walk.seconds, 180)
  assert.ok(walk.meters > 100, 'alle drie de punten tellen voor de afstand')
})
