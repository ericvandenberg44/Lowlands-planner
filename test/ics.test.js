import test from 'node:test'
import assert from 'node:assert/strict'

import { SALE_ALARM_MINUTES, icsFilename, saleIcs, saleStartUtc } from '../public/ics.js'

// Lange regels worden gevouwen; voor het lezen van de inhoud plakken we ze weer
// aan elkaar.
const flat = (ics) => ics.replace(/\r\n /g, '')

test('een bevestigde verkoop met tijd gaat als UTC de agenda in, met alarm', () => {
  const ics = saleIcs({ date: '2027-02-06', time: '11:00' }, Date.UTC(2026, 10, 16, 12, 0, 0))
  assert.equal(SALE_ALARM_MINUTES, 70)
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/)
  assert.match(ics, /DTSTART:20270206T100000Z/, '11:00 in Amsterdam is 10:00 UTC in februari')
  assert.match(ics, /DTSTAMP:20261116T120000Z/)
  assert.match(ics, /TRIGGER:-PT1H10M/)
  assert.match(ics, /BEGIN:VALARM/)
  assert.match(ics, /SUMMARY:Kaartverkoop Lowlands 2027/)
  assert.match(flat(ics), /DESCRIPTION:.*11:00 \(Europe\/Amsterdam\) via Ticketmaster\./)
  assert.match(ics, /URL:https:\/\/lowlands\.nl\/tickets\/ticketinformatie/)
  assert.ok(!/DTEND/.test(ics), 'geen verzonnen eindtijd')
  assert.ok(ics.endsWith('\r\n'), 'het bestand eindigt met een regeleinde')
  assert.ok(!/[^\r]\n/.test(ics), 'alleen CRLF, geen losse LF')
  assert.equal(icsFilename('2027-02-06'), 'lowlands-kaartverkoop-2027.ics')
})

test('zonder tijd wordt het de hele dag zelf, zonder alarm', () => {
  const ics = saleIcs({ date: '2027-02-06', time: null }, Date.UTC(2026, 10, 16, 12, 0, 0))
  assert.match(ics, /DTSTART;VALUE=DATE:20270206/)
  assert.match(ics, /DTEND;VALUE=DATE:20270207/, 'de einddatum is de volgende dag')
  assert.ok(!/VALARM/.test(ics), 'een uur dat er niet is valt niet te wekken')
  assert.ok(!/DTSTART:\d{8}T/.test(ics))
  assert.match(flat(ics), /DESCRIPTION:De kaartverkoop begint deze dag: lowlands\.nl noemt nog geen tijd\./)
})

test('de zomertijd telt mee en een onmogelijke datum levert geen bestand op', () => {
  assert.equal(saleStartUtc('2027-07-15', '11:00'), Date.UTC(2027, 6, 15, 9, 0), 'zomertijd is UTC+2')
  assert.equal(saleStartUtc('2027-02-30', '11:00'), null, '30 februari bestaat niet')
  assert.equal(
    saleStartUtc('2027-02-06', '25:00'),
    Date.UTC(2027, 1, 6, 0, 0),
    'een onmogelijke tijd telt als geen tijd',
  )
  assert.equal(saleIcs({ date: '', time: '11:00' }), '', 'zonder datum geen afspraak')
  assert.equal(saleIcs({ date: '2027-02-06', time: '11:00' }).includes('TZID'), false, 'geen tijdzoneblok nodig')
  assert.equal(icsFilename(''), 'lowlands-kaartverkoop-agenda.ics')
})
