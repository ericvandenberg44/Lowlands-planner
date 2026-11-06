// Loopafstanden tussen de podia van Lowlands 2026, berekend uit de posities op
// de officiële plattegrond. IJkpunt: Heineken ↔ Alpha = 602 meter (zelf gemeten),
// dat geeft 0,4181 meter per pixel; de looptijd volgt uit 3 km/u (50 m/min).
// Gegenereerd met `node scripts/walk-distances.mjs --calibration=heineken-alpha:602`.
// Wat jullie zelf in de app invullen gaat altijd voor: de rijen worden alleen
// toegevoegd als die overstap nog leeg is.

export const SEED_ROUTES_VERSION = '2026.2'

// [id, van, naar, meters, minuten]
export const SEED_ROUTES = [
  ['armadillow|hacienda', 'armadillow', 'hacienda', 90, 2],
  ['echo|juliet', 'echo', 'juliet', 90, 2],
  ['armadillow|india', 'armadillow', 'india', 100, 2],
  ['armadillow|xray', 'armadillow', 'xray', 120, 2],
  ['echo|lima', 'echo', 'lima', 140, 3],
  ['hacienda|xray', 'hacienda', 'xray', 140, 3],
  ['india|xray', 'india', 'xray', 140, 3],
  ['bravo|india', 'bravo', 'india', 160, 3],
  ['juliet|xray', 'juliet', 'xray', 170, 3],
  ['armadillow|bravo', 'armadillow', 'bravo', 180, 4],
  ['echo|xray', 'echo', 'xray', 190, 4],
  ['hacienda|india', 'hacienda', 'india', 190, 4],
  ['juliet|lima', 'juliet', 'lima', 200, 4],
  ['alpha|juliet', 'alpha', 'juliet', 240, 5],
  ['echo|hacienda', 'echo', 'hacienda', 250, 5],
  ['bravo|hacienda', 'bravo', 'hacienda', 260, 5],
  ['heineken|lima', 'heineken', 'lima', 260, 5],
  ['echo|heineken', 'echo', 'heineken', 270, 5],
  ['bravo|xray', 'bravo', 'xray', 280, 6],
  ['hacienda|juliet', 'hacienda', 'juliet', 280, 6],
  ['alpha|xray', 'alpha', 'xray', 290, 6],
  ['armadillow|echo', 'armadillow', 'echo', 290, 6],
  ['armadillow|juliet', 'armadillow', 'juliet', 290, 6],
  ['india|juliet', 'india', 'juliet', 300, 6],
  ['alpha|echo', 'alpha', 'echo', 330, 7],
  ['alpha|india', 'alpha', 'india', 330, 7],
  ['echo|india', 'echo', 'india', 330, 7],
  ['hacienda|heineken', 'hacienda', 'heineken', 330, 7],
  ['lima|xray', 'lima', 'xray', 330, 7],
  ['heineken|juliet', 'heineken', 'juliet', 370, 7],
  ['hacienda|lima', 'hacienda', 'lima', 380, 8],
  ['heineken|xray', 'heineken', 'xray', 380, 8],
  ['alpha|armadillow', 'alpha', 'armadillow', 390, 8],
  ['armadillow|heineken', 'armadillow', 'heineken', 410, 8],
  ['alpha|lima', 'alpha', 'lima', 420, 8],
  ['alpha|hacienda', 'alpha', 'hacienda', 430, 9],
  ['armadillow|lima', 'armadillow', 'lima', 430, 9],
  ['bravo|juliet', 'bravo', 'juliet', 450, 9],
  ['bravo|echo', 'bravo', 'echo', 470, 9],
  ['india|lima', 'india', 'lima', 470, 9],
  ['alpha|bravo', 'alpha', 'bravo', 480, 10],
  ['heineken|india', 'heineken', 'india', 500, 10],
  ['bravo|heineken', 'bravo', 'heineken', 580, 12],
  ['alpha|heineken', 'alpha', 'heineken', 600, 12],
  ['bravo|lima', 'bravo', 'lima', 610, 12],
]
