// De mediaan van meerdere metingen van hetzelfde stuk. Eén misklik — de klok te
// vroeg gestopt, een verkeerd vakje — mag de overstap niet voor altijd bepalen.
// Met de mediaan telt die ene uitschieter niet zwaarder dan de rest, en met twee
// metingen is het gemiddelde van de twee het eerlijkste midden.
//
// Puur en zonder database, zodat de rekensom los te testen is
// (test/route-stats.test.js).

// Afstanden gaan in stappen van 10 meter, net als bij het opslaan.
export const ROUTE_STEP_METERS = 10

export function medianMeters(values) {
  const list = (values || [])
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value) && value > 0)
    .sort((a, b) => a - b)
  if (!list.length) return null
  const middle = Math.floor(list.length / 2)
  const raw = list.length % 2 ? list[middle] : (list[middle - 1] + list[middle]) / 2
  return Math.round(raw / ROUTE_STEP_METERS) * ROUTE_STEP_METERS
}

// De herkomst van een overstap die uit meerdere metingen komt: is elke meting op
// dezelfde manier gedaan, dan blijft die naam staan; anders is "mediaan" eerlijker
// dan doen alsof het één klokmeting was.
export function measureSource(sources) {
  const list = [...new Set((sources || []).filter(Boolean))]
  if (!list.length) return 'zelf'
  return list.length === 1 ? list[0] : 'mediaan'
}
