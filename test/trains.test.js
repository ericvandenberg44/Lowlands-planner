import test from 'node:test'
import assert from 'node:assert/strict'
import { nsPlannerUrl, trainPlanUrl, trainTrips } from '../public/trains.js'

// De vorm van het antwoord van Transitous: tijden in UTC, een wandeling tussen
// de perrons en de treindelen met hun lijnnaam.
const payload = {
  itineraries: [
    {
      duration: 4080,
      transfers: 1,
      legs: [
        {
          mode: 'REGIONAL_RAIL',
          routeShortName: 'Intercity',
          startTime: '2027-08-20T05:03:00Z',
          endTime: '2027-08-20T05:41:00Z',
          from: { name: 'Zutphen' },
          to: { name: 'Zwolle' },
        },
        {
          mode: 'WALK',
          startTime: '2027-08-20T05:41:00Z',
          endTime: '2027-08-20T05:43:00Z',
          from: { name: 'Zwolle' },
          to: { name: 'Zwolle' },
        },
        {
          mode: 'REGIONAL_RAIL',
          routeShortName: 'Intercity',
          startTime: '2027-08-20T05:46:00Z',
          endTime: '2027-08-20T06:11:00Z',
          from: { name: 'Zwolle' },
          to: { name: 'Lelystad Centrum' },
        },
      ],
    },
    {
      duration: 3600,
      legs: [
        {
          mode: 'REGIONAL_RAIL',
          routeShortName: 'Intercity',
          startTime: '2027-08-20T09:03:00Z',
          endTime: '2027-08-20T10:11:00Z',
          from: { name: 'Zutphen' },
          to: { name: 'Lelystad Centrum' },
        },
      ],
    },
  ],
}

test('de reisplanner vraagt de vrijdagochtend van de eerste festivaldag', () => {
  const url = new URL(trainPlanUrl('2027-08-20'))
  assert.equal(url.origin + url.pathname, 'https://api.transitous.org/api/v1/plan')
  assert.equal(url.searchParams.get('fromPlace'), 'nl-OpenOV_stoparea:18004')
  assert.equal(url.searchParams.get('toPlace'), 'nl-OpenOV_stoparea:18006')
  // 05:00 in augustus is 03:00 UTC.
  assert.equal(url.searchParams.get('time'), '2027-08-20T03:00:00.000Z')
  assert.equal(trainPlanUrl('geen datum'), '')
})

test('de reisadviezen worden in plaatselijke tijd gelezen, met de overstap erbij', () => {
  const trips = trainTrips(payload)
  assert.equal(trips.length, 2)
  assert.deepEqual(trips[0], {
    departure: '07:03',
    arrival: '08:11',
    via: ['Zwolle'],
    lines: ['Intercity'],
    transfers: 1,
    minutes: 68,
  })
  assert.equal(trips[1].departure, '11:03')
  assert.equal(trips[1].transfers, 0)
})

test('een vervallen treindeel en een vertrek na het ochtendvenster vallen weg', () => {
  const cancelled = structuredClone(payload)
  cancelled.itineraries[0].legs[2].cancelled = true
  assert.equal(trainTrips(cancelled).length, 1)
  const late = structuredClone(payload)
  late.itineraries[1].legs[0].startTime = '2027-08-20T10:30:00Z' // 12:30 plaatselijk
  assert.equal(trainTrips(late).length, 1)
  assert.deepEqual(trainTrips({}), [])
  assert.deepEqual(trainTrips(null), [])
})

test('de NS-link opent dezelfde ochtend, zonder een treintijd te beweren', () => {
  const url = nsPlannerUrl('2027-08-20')
  assert.match(url, /vertrek=Zutphen/)
  assert.match(url, /aankomst=Lelystad%20Centrum/)
  assert.match(url, /tijd=2027-08-20T07:00/)
})
