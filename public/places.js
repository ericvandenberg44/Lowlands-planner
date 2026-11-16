// Plekken zonder podium: de camping, de tent en de ingang van het terrein. Ze
// doen mee in dezelfde metingen als de podia — de loopklok meet van de ene plek
// naar de andere, en het vertrekadvies rekent ermee. Puur en zonder DOM, zodat
// de Worker dezelfde ids en namen gebruikt als de app.
export const EXTRA_PLACES = [
  { id: 'camping', label: 'de camping' },
  { id: 'tent', label: 'de tent' },
  { id: 'ingang', label: 'de ingang van het terrein' },
]

export const EXTRA_PLACE_IDS = EXTRA_PLACES.map((place) => place.id)

// Vanaf de tent loop je eerst naar de ingang en daarna het terrein op; die twee
// stukken zijn de metingen die samen de tocht vanaf de tent maken.
export const TENT = 'tent'
export const GATE = 'ingang'

export function isExtraPlace(id) {
  return EXTRA_PLACE_IDS.includes(String(id || ''))
}
