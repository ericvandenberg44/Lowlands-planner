import test from 'node:test'
import assert from 'node:assert/strict'
import { homeStage, startCountdown } from '../public/home-plan.js'
import { saleMoment } from '../public/tickets.js'

const at = (iso) => Date.parse(iso)
const festival = { startDate: '2027-08-20', endDate: '2027-08-22', sale: null }

test('de aftelling gaat naar vrijdag 10:00 op de eerste festivaldag', () => {
  assert.equal(startCountdown('2027-08-20', at('2027-08-13T10:00:00+02:00')).text, 'Nog 7 dagen')
  assert.equal(startCountdown('2027-08-20', at('2027-08-19T10:00:00+02:00')).text, 'Nog 1 dag')
  assert.equal(startCountdown('2027-08-20', at('2027-08-20T07:30:00+02:00')).text, 'Nog 2 uur en 30 min')
  assert.equal(startCountdown('2027-08-20', at('2027-08-20T09:45:00+02:00')).text, 'Nog 15 min')
  assert.equal(startCountdown('2027-08-20', at('2027-08-20T09:59:30+02:00')).text, 'Het begint nu')
  assert.equal(startCountdown('2027-08-20', at('2027-08-20T10:00:00+02:00')).started, true)
})

test('zonder geldige startdatum is er geen aftelling', () => {
  assert.equal(startCountdown('geen datum'), null)
  assert.deepEqual(homeStage({ startDate: '', endDate: '', sale: null, now: at('2026-11-23T12:00:00+01:00') }), {
    saleStarted: false,
    weekBefore: false,
    programNews: false,
  })
})

test('de kaartverkoop verdwijnt alleen na een bevestigde start, niet na een schatting', () => {
  const sale = { date: '2027-02-06', time: '11:00', title: 'Ticketverkoop Lowlands 2027', link: 'https://lowlands.nl/x' }
  const moment = saleMoment({ date: sale.date, time: sale.time })
  assert.equal(homeStage({ ...festival, sale, now: moment - 1000 }).saleStarted, false)
  assert.equal(homeStage({ ...festival, sale, now: moment }).saleStarted, true)
  // De verwachting is geen bevestiging: zonder officiële datum blijft de kaart.
  assert.equal(homeStage({ ...festival, now: at('2027-03-01T12:00:00+01:00') }).saleStarted, false)
  // Een bevestiging zonder leesbare datum is geen startmoment.
  assert.equal(
    homeStage({ ...festival, sale: { date: 'geen datum', time: '11:00' }, now: at('2027-03-01T12:00:00+01:00') })
      .saleStarted,
    false,
  )
})

test('het weer en de trein horen bij de laatste week, de wijzigingen bij de festivaldagen', () => {
  assert.equal(homeStage({ ...festival, now: at('2027-08-13T09:59:00+02:00') }).weekBefore, false)
  assert.equal(homeStage({ ...festival, now: at('2027-08-13T10:00:00+02:00') }).weekBefore, true)
  assert.equal(homeStage({ ...festival, now: at('2027-08-20T09:59:00+02:00') }).weekBefore, true)
  assert.equal(homeStage({ ...festival, now: at('2027-08-20T10:00:00+02:00') }).weekBefore, false)
  assert.equal(homeStage({ ...festival, now: at('2027-08-19T23:59:00+02:00') }).programNews, false)
  assert.equal(homeStage({ ...festival, now: at('2027-08-20T00:01:00+02:00') }).programNews, true)
  assert.equal(homeStage({ ...festival, now: at('2027-08-22T23:00:00+02:00') }).programNews, true)
  assert.equal(homeStage({ ...festival, now: at('2027-08-23T00:01:00+02:00') }).programNews, false)
})
