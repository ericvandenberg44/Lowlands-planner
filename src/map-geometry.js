// Meetkunde van de plattegrond. Uit de onderlinge afstanden in seed-routes.js
// leiden we posities af (in meters), zodat de app de positie van één podium kan
// herijken zonder de hele kaart opnieuw te renderen: de afstanden tussen de
// podia zijn immers een volledige graaf (10 podia, 45 overstappen).
import { SEED_ROUTES } from './seed-routes.js'

const METERS = new Map()
for (const [id, , , meters] of SEED_ROUTES) METERS.set(id, meters)

export function pairId(a, b) {
  return [a, b].sort().join('|')
}

// De kaartafstand uit de seed, of null als dat paar niet op de kaart staat.
export function seedMeters(a, b) {
  const value = METERS.get(pairId(a, b))
  return value == null ? null : value
}

export const BASE_POSITIONS = buildPositions()

export const STAGES_ON_MAP = [...BASE_POSITIONS.keys()]

function buildPositions() {
  const stages = [...new Set(SEED_ROUTES.flatMap(([, from, to]) => [from, to]))]

  // Ankerdriehoek: het verste paar, en het podium dat daar het verst vanaf ligt.
  let anchorA = stages[0]
  let anchorB = stages[1]
  let widest = -1
  for (const a of stages) {
    for (const b of stages) {
      if (a === b) continue
      const d = seedMeters(a, b)
      if (d != null && d > widest) {
        widest = d
        anchorA = a
        anchorB = b
      }
    }
  }
  const dAB = seedMeters(anchorA, anchorB)

  let anchorC = null
  let bestMin = -1
  for (const c of stages) {
    if (c === anchorA || c === anchorB) continue
    const ac = seedMeters(anchorA, c)
    const bc = seedMeters(anchorB, c)
    if (ac == null || bc == null) continue
    const min = Math.min(ac, bc)
    if (min > bestMin) {
      bestMin = min
      anchorC = c
    }
  }
  const dAC = seedMeters(anchorA, anchorC)
  const dBC = seedMeters(anchorB, anchorC)
  const cx = (dAC * dAC + dAB * dAB - dBC * dBC) / (2 * dAB)
  const cy = Math.sqrt(Math.max(dAC * dAC - cx * cx, 0))

  const positions = new Map([
    [anchorA, { x: 0, y: 0 }],
    [anchorB, { x: dAB, y: 0 }],
    [anchorC, { x: cx, y: cy }],
  ])

  const rest = stages.filter((stage) => !positions.has(stage))
  let progress = true
  while (rest.length && progress) {
    progress = false
    for (let i = rest.length - 1; i >= 0; i--) {
      const stage = rest[i]
      const constraints = []
      for (const [other, pos] of positions) {
        const distance = seedMeters(stage, other)
        if (distance != null) constraints.push({ x: pos.x, y: pos.y, distance })
      }
      if (constraints.length < 3) continue
      const solved = solvePosition(centroid(constraints), constraints)
      if (!solved) continue
      positions.set(stage, solved)
      rest.splice(i, 1)
      progress = true
    }
  }
  return positions
}

function centroid(points) {
  return {
    x: points.reduce((sum, p) => sum + p.x, 0) / points.length,
    y: points.reduce((sum, p) => sum + p.y, 0) / points.length,
  }
}

// Kleinste-kwadraten voor één onbekend punt: de plek die het best past bij de
// afstanden tot de podia die al vaststaan. Levenberg-demping houdt het stabiel
// als de metingen bijna op één lijn liggen.
export function solvePosition(start, constraints, { iterations = 80 } = {}) {
  if (!constraints.length) return null
  let x = start.x
  let y = start.y
  let damping = 1e-3
  let cost = residualCost(x, y, constraints)

  for (let i = 0; i < iterations; i++) {
    let jtj00 = 0
    let jtj01 = 0
    let jtj11 = 0
    let jtr0 = 0
    let jtr1 = 0
    for (const c of constraints) {
      const dx = x - c.x
      const dy = y - c.y
      const len = Math.hypot(dx, dy) || 1e-9
      const residual = len - c.distance
      const ux = dx / len
      const uy = dy / len
      jtj00 += ux * ux
      jtj01 += ux * uy
      jtj11 += uy * uy
      jtr0 += ux * residual
      jtr1 += uy * residual
    }
    const a = jtj00 * (1 + damping)
    const d = jtj11 * (1 + damping)
    const det = a * d - jtj01 * jtj01
    if (Math.abs(det) < 1e-12) {
      damping *= 10
      continue
    }
    const stepX = (-jtr0 * d + jtr1 * jtj01) / det
    const stepY = (-jtr1 * a + jtr0 * jtj01) / det
    const nextX = x + stepX
    const nextY = y + stepY
    const nextCost = residualCost(nextX, nextY, constraints)
    if (nextCost <= cost) {
      x = nextX
      y = nextY
      cost = nextCost
      damping = Math.max(damping / 3, 1e-6)
      if (Math.hypot(stepX, stepY) < 1e-7) break
    } else {
      damping *= 5
      if (damping > 1e6) break
    }
  }

  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null
}

function residualCost(x, y, constraints) {
  return constraints.reduce((sum, c) => {
    const residual = Math.hypot(x - c.x, y - c.y) - c.distance
    return sum + residual * residual
  }, 0)
}

// Posities inclusief de verschuivingen die de app heeft opgeslagen.
export function positionsWith(offsets) {
  const positions = new Map(BASE_POSITIONS)
  for (const [stage, offset] of Object.entries(offsets || {})) {
    const base = positions.get(stage)
    if (!base || !Array.isArray(offset)) continue
    positions.set(stage, { x: base.x + Number(offset[0] || 0), y: base.y + Number(offset[1] || 0) })
  }
  return positions
}

export function distanceBetween(positions, a, b) {
  const pa = positions.get(a)
  const pb = positions.get(b)
  if (!pa || !pb) return null
  return Math.hypot(pa.x - pb.x, pa.y - pb.y)
}
