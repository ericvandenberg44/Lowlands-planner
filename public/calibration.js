// Welk podium is de beste kandidaat om te verschuiven op de kaart? Alleen een
// podium waarvan drie of meer eigen metingen dezelfde kant op afwijken: dat is
// een systematische fout in de positie. Gemengde signalen (de ene keer verder,
// de andere keer korter) wijzen niet op één verschoven podium, en verschuiven
// lost dan niets op.
//
// Puur en zonder DOM, zodat de keuze te testen is (test/calibration.test.js).

export const BIG_DEVIATION = 25 // procent verschil met de kaart

export function worstStage(rows) {
  const counts = new Map()
  for (const row of rows || []) {
    const pct = Number(row && row.pct)
    if (!Number.isFinite(pct) || Math.abs(pct) < BIG_DEVIATION) continue
    for (const stage of [row.from, row.to]) {
      if (!stage) continue
      const entry = counts.get(stage) || { longer: 0, shorter: 0 }
      if (pct > 0) entry.longer += 1
      else entry.shorter += 1
      counts.set(stage, entry)
    }
  }

  let best = null
  for (const [stage, entry] of counts) {
    const direction = entry.longer >= entry.shorter ? 1 : -1
    const count = Math.max(entry.longer, entry.shorter)
    if (count < 3) continue
    if (!best || count > best.count) best = { stage, count, direction }
  }
  return best
}
