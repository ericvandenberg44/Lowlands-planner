import test from 'node:test'
import assert from 'node:assert/strict'

import { dayLabels, diffProgram, fmt, parseProgram } from '../src/program.js'

test('CSV met kopregel wordt gelezen', () => {
  const csv = ['naam,dag,start,eind,podium,status,genre,land', 'Turnstile,1,21:00,22:00,Alpha,bevestigd,hardcore,VS'].join('\n')
  const { rows, errors } = parseProgram(csv)
  assert.deepEqual(errors, [])
  assert.equal(rows.length, 1)
  assert.equal(rows[0].name, 'Turnstile')
  assert.equal(rows[0].day, 1)
  assert.equal(rows[0].start, 21 * 60)
  assert.equal(rows[0].end, 22 * 60)
  assert.equal(rows[0].stageId, 'alpha')
  assert.equal(rows[0].status, 'confirmed')
  assert.equal(rows[0].country, 'VS')
})

test('puntkomma, Nederlandse dagnamen en podiumaliassen werken', () => {
  const csv = ['artiest;dag;van;tot;tent', 'Voorbeeld;zaterdag;20.30;21.45;Heineken'].join('\n')
  const { rows, errors } = parseProgram(csv)
  assert.deepEqual(errors, [])
  assert.equal(rows[0].day, 2)
  assert.equal(rows[0].start, 20 * 60 + 30)
  assert.equal(rows[0].stageId, 'heineken')
})

test('JSON-array en {acts: []} worden geaccepteerd', () => {
  const viaArray = parseProgram(JSON.stringify([{ name: 'A', day: 3, start: '14:00', stage: 'Lima' }]))
  assert.equal(viaArray.rows[0].day, 3)
  const viaObject = parseProgram(JSON.stringify({ acts: [{ name: 'B', day: 1, start: 12 * 60 }] }))
  assert.equal(viaObject.rows[0].name, 'B')
})

test('ongeldige tijd wordt als fout gemeld, niet stil ingevoegd', () => {
  const csv = ['naam,dag,start,podium', 'Act X,1,25:99,Alpha'].join('\n')
  const { rows, errors } = parseProgram(csv)
  assert.equal(rows.length, 0)
  assert.equal(errors.length, 1)
  assert.match(errors[0].message, /dag en starttijd/)
})

test('nieuwe act levert een wijziging op', () => {
  const { rows } = parseProgram(['naam,dag,start,podium', 'Nieuwe Act,2,19:00,Bravo'].join('\n'))
  const diff = diffProgram([], rows)
  assert.equal(diff.added.length, 1)
  assert.equal(diff.changes.length, 1)
  assert.equal(diff.changes[0].kind, 'new')
  assert.match(diff.changes[0].detail, /Nieuw in het schema/)
})

test('tijdwijziging wordt beschreven met oud en nieuw', () => {
  const existing = [
    { id: 'a1', name: 'Bestaande Act', day: 1, start_min: 20 * 60, end_min: 21 * 60, stage_id: 'alpha', status: 'confirmed', cancelled: 0 },
  ]
  const { rows } = parseProgram(['naam,dag,start,eind,podium', 'Bestaande Act,1,22:15,23:15,Alpha'].join('\n'))
  const diff = diffProgram(existing, rows)
  assert.equal(diff.updated.length, 1)
  assert.equal(diff.changes.length, 1)
  assert.equal(diff.changes[0].kind, 'time')
  assert.match(diff.changes[0].detail, /20:00–21:00 → 22:15–23:15/)
})

test('podiumwijziging en statuswijziging worden apart benoemd', () => {
  const existing = [
    { id: 'a1', name: 'Act', day: 2, start_min: 600, end_min: 660, stage_id: 'lima', status: 'confirmed', cancelled: 0 },
  ]
  const { rows } = parseProgram(['naam,dag,start,eind,podium,status', 'Act,2,10:00,11:00,India,gerucht'].join('\n'))
  const diff = diffProgram(existing, rows)
  assert.equal(diff.changes.length, 1)
  assert.match(diff.changes[0].detail, /podium: Lima → India/)
  assert.match(diff.changes[0].detail, /status: confirmed → rumor/)
})

test('onveranderde import levert geen wijziging en geen ruis op', () => {
  const existing = [
    { id: 'a1', name: 'Act', day: 1, start_min: 1200, end_min: 1260, stage_id: 'alpha', status: 'confirmed', cancelled: 0 },
  ]
  const { rows } = parseProgram(['naam,dag,start,eind,podium', 'Act,1,20:00,21:00,Alpha'].join('\n'))
  const diff = diffProgram(existing, rows)
  assert.equal(diff.added.length, 0)
  assert.equal(diff.updated.length, 0)
  assert.equal(diff.removed.length, 0)
  assert.equal(diff.changes.length, 0)
})

test('act die uit de import verdwijnt wordt afgelast, niet verwijderd', () => {
  const existing = [
    { id: 'a1', name: 'Weg Act', day: 1, start_min: 1200, end_min: 1260, stage_id: 'alpha', status: 'confirmed', cancelled: 0 },
  ]
  const diff = diffProgram(existing, [], { mode: 'replace' })
  assert.equal(diff.removed.length, 1)
  assert.equal(diff.changes[0].kind, 'cancel')
})

test('aanvullen laat acts buiten de import met rust', () => {
  const existing = [
    { id: 'a1', name: 'Blijft Act', day: 1, start_min: 1200, end_min: 1260, stage_id: 'alpha', status: 'confirmed', cancelled: 0 },
  ]
  const { rows } = parseProgram(['naam,dag,start,eind,podium', 'Eerste Naam,3,15:00,16:00,Lima'].join('\n'))
  const diff = diffProgram(existing, rows)
  assert.equal(diff.added.length, 1)
  assert.equal(diff.removed.length, 0)
  assert.equal(diff.changes.length, 1)
})

test('kandidaten zonder datum worden niet als afgelast gezien', () => {
  // De id zegt er niets over: het is de status die bepaalt of iets een kandidaat
  // is, ook voor een naam die jullie zelf hebben geïmporteerd.
  const existing = [
    { id: 'rumor-aguilera', name: 'Christina Aguilera', day: null, cancelled: 0, status: 'rumor' },
    { id: 'act-999', name: 'Zelf Ingevoerd', day: null, cancelled: 0, status: 'speculation' },
  ]
  const diff = diffProgram(existing, [], { mode: 'replace' })
  assert.equal(diff.removed.length, 0)
  assert.equal(diff.changes.length, 0)
})

test('daglabels volgen de editie', () => {
  assert.deepEqual(dayLabels({ startDate: '2026-08-21' }), { 1: 'vr 21 aug', 2: 'za 22 aug', 3: 'zo 23 aug' })
  assert.deepEqual(dayLabels({ startDate: '2027-08-20' }), { 1: 'vr 20 aug', 2: 'za 21 aug', 3: 'zo 22 aug' })
})

test('eindtijd na middernacht telt door als nachtblok', () => {
  const { rows } = parseProgram(['naam,dag,start,eind,podium', 'Laat Act,1,23:00,00:30,Alpha'].join('\n'))
  assert.equal(rows[0].end, 1470)
  assert.equal(fmt(rows[0].end), '00:30')
})

test('set die na middernacht begint hoort bij de nacht van dezelfde dag', () => {
  const { rows } = parseProgram(['naam,dag,start,eind,podium', 'Nacht Act,2,00:30,02:00,Bravo'].join('\n'))
  assert.equal(rows[0].day, 2)
  assert.equal(rows[0].start, 1470)
  assert.equal(rows[0].end, 1560)
  assert.equal(fmt(rows[0].start), '00:30')
  assert.equal(fmt(rows[0].end), '02:00')
})

test('naamherkenning is ongevoelig voor hoofdletters en leestekens', () => {
  const existing = [
    { id: 'a1', name: 'Fontaines D.C.', day: 1, start_min: 1200, end_min: 1260, stage_id: 'alpha', status: 'confirmed', cancelled: 0 },
  ]
  const { rows } = parseProgram(['naam,dag,start,eind,podium', 'fontaines dc,1,20:00,21:00,Alpha'].join('\n'))
  const diff = diffProgram(existing, rows)
  assert.equal(diff.added.length, 0)
  assert.equal(diff.changes.length, 0)
})

test('fmt formatteert minuten', () => {
  assert.equal(fmt(0), '00:00')
  assert.equal(fmt(1265), '21:05')
  assert.equal(fmt(1470), '00:30')
  assert.equal(fmt(null), '—')
})
