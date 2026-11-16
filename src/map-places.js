// Waar de podia op de officiële plattegrond van 2026 staan, in kaartpixels
// (2560 × 2560). Dezelfde waarden waarmee `scripts/walk-distances.mjs` de
// loopafstanden berekende; Adonis staat niet op de kaart.
//
// Plekken die je zelf op de kaart tikt (wc, ehbo, eten, kraam, afspreekplek)
// staan in dezelfde pixels, zodat de afstand ertussen met dezelfde schaal gaat.
export const STAGE_PIXELS = {
  alpha: { x: 2068, y: 1122 },
  bravo: { x: 1218, y: 1882 },
  heineken: { x: 734, y: 580 },
  lima: { x: 1332, y: 433 },
  india: { x: 1414, y: 1559 },
  xray: { x: 1376, y: 1228 },
  echo: { x: 1357, y: 770 },
  juliet: { x: 1563, y: 861 },
  armadillow: { x: 1189, y: 1454 },
  hacienda: { x: 1055, y: 1289 },
}
