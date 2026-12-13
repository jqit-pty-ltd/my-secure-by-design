// Baked from the jqit:ppt deck engine with its comments removed by vendor/bake-deckcore.mjs. Never edit it by hand.
export const ORTHO_ROUTER_VERSION = "1.17.2"

export const CLEARANCE_RATIO = 0.5

import { titleBandOf, zoneSubtitleH } from "./diagram-layout.mjs"

export const STANDOFF_FLOOR_IN = 0.13

export const STANDOFF_PREFERRED_IN = 0.23

export const GUTTER_DAYLIGHT_IN = 0.2191

const ROUTE_STROKE_PT_FOR_GUTTER = 2
export const ROUTE_INK_HALF_IN = ROUTE_STROKE_PT_FOR_GUTTER / 72 / 2

export function gutterStandoffIn(env = process.env) {
  return env.JQIT_DIAGRAM_GUTTER_DAYLIGHT === "1"
    ? GUTTER_DAYLIGHT_IN + ROUTE_INK_HALF_IN
    : STANDOFF_PREFERRED_IN
}

export function daylightOf(centreGapIn) {
  return centreGapIn - ROUTE_INK_HALF_IN
}

export function clearanceFor(geo, ratio = CLEARANCE_RATIO) {
  const hs = (geo?.items ?? []).map((it) => it.h).filter((h) => Number.isFinite(h) && h > 0).sort((a, b) => a - b)
  if (!hs.length) return ROUTER_DEFAULTS.clearance
  return hs[Math.floor(hs.length / 2)] * ratio
}

export const ROUTER_DEFAULTS = {
  clearance: 0.09,
  standoff: null,
  anchorTol: 0.02,
  enforceStandoff: true,
  stackedLanes: null,
  arrivalFloor: null,
  fitScale: null,
  pitch: 0.16,
  bendCost: 0.6,
  lanesPerGap: 5,
  stubMax: 0.27,
  mergeTol: 0.03,
  maxExpansions: 60000,
}

const EPS = 1e-6
const r3 = (n) => Math.round(n * 1000) / 1000


const uniq = (xs) => {
  const out = []
  for (const v of [...xs].sort((a, b) => a - b)) if (!out.length || v - out[out.length - 1] > EPS) out.push(v)
  return out
}

function crossesInterior(ax, ay, bx, by, r) {
  const x0 = r.x, y0 = r.y, x1 = r.x + r.w, y1 = r.y + r.h
  if (x1 - x0 <= EPS || y1 - y0 <= EPS) return false
  const dx = bx - ax, dy = by - ay
  let t0 = 0, t1 = 1
  for (const [p, q] of [[-dx, ax - x0], [dx, x1 - ax], [-dy, ay - y0], [dy, y1 - ay]]) {
    if (Math.abs(p) < EPS) { if (q <= EPS) return false; continue }
    const t = q / p
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t } else { if (t < t0) return false; if (t < t1) t1 = t }
  }
  return t1 - t0 > EPS
}

export function sideOf(px, py, r, tol = 0.02) {
  const x0 = r.x, y0 = r.y, x1 = r.x + r.w, y1 = r.y + r.h
  const inX = px >= x0 - tol && px <= x1 + tol
  const inY = py >= y0 - tol && py <= y1 + tol
  if (inX && Math.abs(py - y0) <= tol) return "n"
  if (inX && Math.abs(py - y1) <= tol) return "s"
  if (inY && Math.abs(px - x0) <= tol) return "w"
  if (inY && Math.abs(px - x1) <= tol) return "e"
  return null
}

const OUTWARD = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }


export function diagonalSegments(geo) {
  const out = []
  for (const e of geo.edges ?? []) {
    const p = e.points ?? []
    for (let i = 0; i < p.length - 1; i++) {
      const [ax, ay] = p[i], [bx, by] = p[i + 1]
      if (Math.abs(ax - bx) > EPS && Math.abs(ay - by) > EPS) out.push({ edge: e.id, at: i })
    }
  }
  return out
}

export function endpointZones(graph = null) {
  const allowed = new Map()
  if (!graph?.zones) return allowed
  const zoneOfId = new Map(graph.zones.map((z) => [z.id, z]))
  const chain = (zid) => {
    const out = []
    let z = zoneOfId.get(zid)
    const seen = new Set()
    while (z && !seen.has(z.id)) { seen.add(z.id); out.push(z.id); z = z.parent ? zoneOfId.get(z.parent) : null }
    return out
  }
  const homeOf = (ref) => {
    for (const z of graph.zones) if (z.id === ref) return z.id
    for (const z of graph.zones) {
      for (const it of z.items ?? []) {
        const iid = it && typeof it === "object" && typeof it.id === "string" ? it.id : ""
        if (iid === ref) return z.id
      }
    }
    return null
  }
  for (const [i, f] of (graph.flows ?? []).entries()) {
    const id = f?.id ?? `e${i}`
    const set = new Set()
    for (const ref of [f?.from, f?.to]) {
      const home = homeOf(ref)
      if (home) for (const z of chain(home)) set.add(z)
    }
    allowed.set(id, set)
  }
  return allowed
}

export function zoneCrossings(geo, graph = null) {
  const allowed = endpointZones(graph)
  const out = []
  for (const e of geo.edges ?? []) {
    const p = e.points ?? []
    const ok = allowed.get(e.id)
    for (let i = 0; i < p.length - 1; i++) {
      for (const z of geo.zones ?? []) {
        if (ok?.has(z.id)) continue
        if (crossesInterior(p[i][0], p[i][1], p[i + 1][0], p[i + 1][1], z)) out.push({ edge: e.id, zone: z.id, at: i })
      }
    }
  }
  return out
}

export function itemCrossings(geo) {
  const out = []
  for (const e of geo.edges ?? []) {
    const p = e.points ?? []
    for (let i = 0; i < p.length - 1; i++) {
      for (const [k, it] of (geo.items ?? []).entries()) {
        if (crossesInterior(p[i][0], p[i][1], p[i + 1][0], p[i + 1][1], it)) out.push({ edge: e.id, item: k, at: i })
      }
    }
  }
  return out
}

export function headerCrossings(geo) {
  const out = []
  for (const e of geo.edges ?? []) {
    const p = e.points ?? []
    for (let i = 0; i < p.length - 1; i++) {
      for (const z of geo.zones ?? []) {
        const bandH = titleBandOf(geo, z) + zoneSubtitleH(z)
        if (bandH <= 0) continue
        const header = { x: z.x, y: z.y, w: z.w, h: bandH }
        if (crossesInterior(p[i][0], p[i][1], p[i + 1][0], p[i + 1][1], header)) out.push({ edge: e.id, zone: z.id, at: i })
      }
    }
  }
  return out
}

export function routeCrossings(geo, { tol = 1e-6 } = {}) {
  const segs = []
  for (const e of geo.edges ?? []) {
    const p = e.points ?? []
    for (let i = 0; i < p.length - 1; i++) {
      const [ax, ay] = p[i], [bx, by] = p[i + 1]
      if (Math.abs(ay - by) < EPS) segs.push({ id: e.id, i, axis: "h", y: ay, lo: Math.min(ax, bx), hi: Math.max(ax, bx) })
      else if (Math.abs(ax - bx) < EPS) segs.push({ id: e.id, i, axis: "v", x: ax, lo: Math.min(ay, by), hi: Math.max(ay, by) })
    }
  }
  const out = []
  for (const h of segs) {
    if (h.axis !== "h") continue
    for (const v of segs) {
      if (v.axis !== "v" || v.id === h.id) continue
      if (!(v.x > h.lo + tol && v.x < h.hi - tol)) continue
      if (!(h.y > v.lo + tol && h.y < v.hi - tol)) continue
      const a = h.id < v.id ? h.id : v.id, b = h.id < v.id ? v.id : h.id
      if (!out.some((o) => o.a === a && o.b === b && Math.abs(o.x - v.x) < tol && Math.abs(o.y - h.y) < tol)) {
        out.push({ a, b, x: Math.round(v.x * 1000) / 1000, y: Math.round(h.y * 1000) / 1000 })
      }
    }
  }
  return out
}

export function boxStandoffs(geo, { min = null, anchorTol = 0.02 } = {}) {
  const floor = min ?? STANDOFF_FLOOR_IN
  const out = []
  for (const e of geo.edges ?? []) {
    const p = e.points ?? []
    const ends = [p[0], p[p.length - 1]].filter(Boolean)
    for (let i = 0; i < p.length - 1; i++) {
      const [ax, ay] = p[i], [bx, by] = p[i + 1]
      for (const [k, it] of (geo.items ?? []).entries()) {
        const dx = Math.max(it.x - Math.max(ax, bx), 0, Math.min(ax, bx) - (it.x + it.w))
        const dy = Math.max(it.y - Math.max(ay, by), 0, Math.min(ay, by) - (it.y + it.h))
        const d = Math.hypot(dx, dy)
        if (d >= floor - 1e-9) continue
        const arrives = ends.some((pt) =>
          pt[0] >= it.x - anchorTol && pt[0] <= it.x + it.w + anchorTol &&
          pt[1] >= it.y - anchorTol && pt[1] <= it.y + it.h + anchorTol &&
          ((Math.abs(pt[0] - ax) < 1e-9 && Math.abs(pt[1] - ay) < 1e-9) ||
           (Math.abs(pt[0] - bx) < 1e-9 && Math.abs(pt[1] - by) < 1e-9)))
        if (arrives) continue
        out.push({ edge: e.id, item: k, at: i, gap: Math.round(d * 1000) / 1000, floor: Math.round(floor * 1000) / 1000 })
      }
    }
  }
  return out
}

function segmentsOf(geo, stubMax) {
  const segs = []
  for (const e of geo.edges ?? []) {
    const p = e.points ?? []
    if (p.length < 2) continue
    const s = p[0], t = p[p.length - 1]
    for (let i = 0; i < p.length - 1; i++) {
      const [ax, ay] = p[i], [bx, by] = p[i + 1]
      const len = Math.abs(bx - ax) + Math.abs(by - ay)
      const at = (x, y, q) => Math.abs(x - q[0]) < EPS && Math.abs(y - q[1]) < EPS
      const stub = len <= stubMax + EPS &&
        (at(ax, ay, s) || at(bx, by, s) || at(ax, ay, t) || at(bx, by, t))
      if (Math.abs(ay - by) < EPS && Math.abs(ax - bx) > EPS) segs.push({ edge: e.id, axis: "h", coord: ay, lo: Math.min(ax, bx), hi: Math.max(ax, bx), stub })
      else if (Math.abs(ax - bx) < EPS && Math.abs(ay - by) > EPS) segs.push({ edge: e.id, axis: "v", coord: ax, lo: Math.min(ay, by), hi: Math.max(ay, by), stub })
    }
  }
  return segs
}

function pairsWithin(segs, tol, filter) {
  const out = []
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      const a = segs[i], b = segs[j]
      if (a.edge === b.edge || a.axis !== b.axis) continue
      if (filter && !filter(a, b)) continue
      if (Math.abs(a.coord - b.coord) >= tol - EPS) continue
      const overlap = Math.min(a.hi, b.hi) - Math.max(a.lo, b.lo)
      if (overlap > EPS) out.push({ a: a.edge, b: b.edge, axis: a.axis, coord: r3(a.coord), gap: r3(Math.abs(a.coord - b.coord)), overlap: r3(overlap) })
    }
  }
  return out
}

export function laneConflicts(geo, { mergeTol = ROUTER_DEFAULTS.mergeTol, stubMax = ROUTER_DEFAULTS.stubMax } = {}) {
  return pairsWithin(segmentsOf(geo, stubMax), mergeTol, null)
}

export function separateLanesAfterCentring(geo, { step = BUNDLE_PITCH_IN, tries = 8 } = {}) {
  const boxes = [...(geo.zones ?? []), ...(geo.items ?? [])]
  const columnClear = (x, y0, y1) => {
    const lo = Math.min(y0, y1), hi = Math.max(y0, y1)
    return !boxes.some((b) => x > b.x + EPS && x < b.x + b.w - EPS && hi > b.y + EPS && lo < b.y + b.h - EPS)
  }
  const conflictsFor = (g, id) => laneConflicts(g).filter((c) => c.a === id || c.b === id)

  let working = { ...geo, edges: (geo.edges ?? []).map((e) => ({ ...e, points: (e.points ?? []).map((q) => [...q]) })) }
  const moved = [], unresolved = []
  let guard = 0
  for (;;) {
    const conflicts = laneConflicts(working)
    if (!conflicts.length || guard++ > 12) break
    const c = conflicts[0]
    const candidates = [c.b, c.a].filter((id) => {
      const e = working.edges.find((x) => x.id === id)
      return e && e.points.length === 4 && Math.abs(e.points[1][0] - e.points[2][0]) < 1e-9
    })
    if (!candidates.length) { unresolved.push({ ...c, why: "neither route has a bend column to move" }); break }

    let fixed = false
    for (const id of candidates) {
      const idx = working.edges.findIndex((x) => x.id === id)
      const original = working.edges[idx].points.map((q) => [...q])
      const x0 = original[1][0]
      const lanes = new Set()
      for (const e2 of working.edges ?? []) {
        const q = e2.points ?? []
        for (let i = 0; i + 1 < q.length; i++) {
          if (Math.abs(q[i][0] - q[i + 1][0]) < 1e-9 && Math.abs(q[i][1] - q[i + 1][1]) > 1e-9) lanes.add(r3(q[i][0]))
        }
      }
      lanes.delete(r3(x0))
      const existing = [...lanes].sort((a, b) => Math.abs(a - x0) - Math.abs(b - x0)).map((v) => v - x0)
      const offsets = [...existing]
      for (let k = 1; k <= tries; k++) offsets.push(k * step, -k * step)
      for (const d of offsets) {
        const nx = Math.round((x0 + d) * 1000) / 1000
        const [ax] = original[0], [dx] = original[3]
        if (nx <= Math.min(ax, dx) + EPS || nx >= Math.max(ax, dx) - EPS) continue
        if (!columnClear(nx, original[1][1], original[2][1])) continue
        const trial = {
          ...working,
          edges: working.edges.map((e, i) => (i !== idx ? e : { ...e, points: [original[0], [nx, original[1][1]], [nx, original[2][1]], original[3]] })),
        }
        if (conflictsFor(trial, id).length === 0 && laneConflicts(trial).length < conflicts.length) {
          working = trial
          moved.push({ flow: id, from: x0, to: nx, was: `${c.a}/${c.b} ${c.axis} overlap ${c.overlap}` })
          fixed = true
          break
        }
      }
      if (fixed) break
    }
    if (!fixed) { unresolved.push({ ...c, why: "no offset within range clears it without creating another" }); break }
  }

  if (!moved.length && !unresolved.length) return geo
  return {
    ...working,
    ...(moved.length ? { lanesSeparated: [...(geo.lanesSeparated ?? []), ...moved] } : {}),
    ...(unresolved.length ? { lanesUnresolved: [...(geo.lanesUnresolved ?? []), ...unresolved] } : {}),
  }
}

export function ensureArrivalRun(geo, { need = 0 } = {}) {
  if (!(need > 0)) return geo
  const boxes = [...(geo.zones ?? []), ...(geo.items ?? [])]
  const columnClear = (x, y0, y1) => {
    const lo = Math.min(y0, y1), hi = Math.max(y0, y1)
    return !boxes.some((b) => x > b.x + EPS && x < b.x + b.w - EPS && hi > b.y + EPS && lo < b.y + b.h - EPS)
  }
  const before = laneConflicts(geo).length
  let working = { ...geo, edges: (geo.edges ?? []).map((e) => ({ ...e, points: (e.points ?? []).map((q) => [...q]) })) }
  const moved = [], unresolved = []

  for (const e of working.edges) {
    const p = e.points
    if (p.length !== 4) continue
    if (Math.abs(p[1][0] - p[2][0]) > 1e-9) continue
    if (Math.abs(p[2][1] - p[3][1]) > 1e-9) continue
    const arm = Math.abs(p[3][0] - p[2][0])
    if (arm >= need - 1e-9) continue

    const dir = p[3][0] > p[2][0] ? -1 : 1
    const nx = r3(p[3][0] + dir * (need + ROUNDING_MARGIN_IN))
    const [ax] = p[0], [dx] = p[3]
    const legal = nx > Math.min(ax, dx) + EPS && nx < Math.max(ax, dx) - EPS && columnClear(nx, p[1][1], p[2][1])
    if (!legal) { unresolved.push({ flow: e.id, arm: r3(arm), need: r3(need), why: "no legal column leaves the run inside the route's own span" }); continue }

    const original = p.map((q) => [...q])
    e.points = [p[0], [nx, p[1][1]], [nx, p[2][1]], p[3]]
    if (laneConflicts(working).length > before) {
      e.points = original
      unresolved.push({ flow: e.id, arm: r3(arm), need: r3(need), why: "the column that would leave the run creates a lane conflict" })
      continue
    }
    moved.push({ flow: e.id, from: r3(original[1][0]), to: nx, arm: r3(arm), now: r3(Math.abs(p[3][0] - nx)) })
  }

  if (!moved.length && !unresolved.length) return geo
  return {
    ...working,
    ...(moved.length ? { arrivalRunsExtended: [...(geo.arrivalRunsExtended ?? []), ...moved] } : {}),
    ...(unresolved.length ? { arrivalRunUnresolved: [...(geo.arrivalRunUnresolved ?? []), ...unresolved] } : {}),
  }
}

export function standoffCensus(geo) {
  const attached = boxStandoffs(geo, { min: STANDOFF_FLOOR_IN })
  const preferredMin = gutterStandoffIn()
  const preferred = boxStandoffs(geo, { min: preferredMin })
  const gaps = preferred.map((v) => v.gap)
  return {
    attached: attached.length,
    crowded: preferred.length - attached.length,
    worst: gaps.length ? Math.min(...gaps) : null,
    floor: STANDOFF_FLOOR_IN,
    preferred: Math.round(preferredMin * 10000) / 10000,
    preferredDaylight: Math.round(daylightOf(preferredMin) * 10000) / 10000,
    worstDaylight: gaps.length ? Math.round(daylightOf(Math.min(...gaps)) * 10000) / 10000 : null,
    breaches: attached,
  }
}


export function pitchShortfalls(geo, { pitch = ROUTER_DEFAULTS.pitch, stubMax = ROUTER_DEFAULTS.stubMax } = {}) {
  return pairsWithin(segmentsOf(geo, stubMax), pitch, (a, b) => !(a.stub && b.stub))
}

export function routeReport(geo, opts = {}) {
  return {
    diagonals: diagonalSegments(geo).length,
    zoneCrossings: zoneCrossings(geo, opts.graph ?? null).length,
    itemCrossings: itemCrossings(geo).length,
    laneConflicts: laneConflicts(geo, opts).length,
    pitchShortfalls: pitchShortfalls(geo, opts).length,
    boxStandoffs: boxStandoffs(geo).length,
    crossings: routeCrossings(geo).length,
  }
}


export function buildGrid(geo, o) {
  const zones = geo.zones ?? []
  const c = o.clearance
  const s = o.standoff ?? c
  const baseX = [], baseY = []
  for (const z of zones) {
    baseX.push(z.x - c, z.x + z.w + c)
    baseY.push(z.y - c, z.y + z.h + c)
  }
  const zoneOf = new Map((geo.zones ?? []).map((z) => [z.id, z]))
  const insideOwnZone = (it, v) => {
    const z = zoneOf.get(it.zone)
    if (!z) return true
    return v >= z.x - EPS && v <= z.x + z.w + EPS
  }
  const keepInZone = stackedLanes()
  for (const it of geo.items ?? []) {
    for (const v of [it.x - s, it.x + it.w + s]) {
      if (!keepInZone || insideOwnZone(it, v)) baseX.push(v)
    }
    baseY.push(it.y - s, it.y + it.h + s)
  }
  const anchorX = [], anchorY = []
  for (const e of geo.edges ?? []) {
    const p = e.points ?? []
    if (p.length < 2) continue
    anchorX.push(p[0][0], p[p.length - 1][0])
    anchorY.push(p[0][1], p[p.length - 1][1])
  }
  const fan = (base) => {
    const sorted = uniq(base)
    const lines = [...sorted]
    for (let i = 0; i < sorted.length - 1; i++) {
      const lo = sorted[i], hi = sorted[i + 1]
      const mid = (lo + hi) / 2
      if (hi - lo < o.pitch * 2) continue
      for (let k = 0; k <= o.lanesPerGap; k++) {
        for (const s of k === 0 ? [0] : [-1, 1]) {
          const v = mid + s * k * o.pitch
          if (v > lo + o.pitch / 2 && v < hi - o.pitch / 2) lines.push(v)
        }
      }
    }
    return lines
  }
  return { xs: uniq([...fan(baseX), ...anchorX]), ys: uniq([...fan(baseY), ...anchorY]) }
}


const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]]

export function routeOne(geo, grid, start, end, startSide, endSide, reserved, o, allowedZones = null) {
  let { xs, ys } = grid
  if (o.stackedLanes && o.arrivalFloor > 0) {
    const f = o.arrivalFloor
    const near = (v, at) => Math.abs(v - at) > EPS && Math.abs(v - at) < f - EPS
    if (endSide === "w" || endSide === "e") {
      const kept = xs.filter((v) => !near(v, end[0]))
      if (kept.length && kept.some((v) => Math.abs(v - end[0]) < EPS)) xs = kept
    } else if (endSide === "n" || endSide === "s") {
      const kept = ys.filter((v) => !near(v, end[1]))
      if (kept.length && kept.some((v) => Math.abs(v - end[1]) < EPS)) ys = kept
    }
  }

  const xi = new Map(xs.map((v, i) => [i, v])), yi = new Map(ys.map((v, i) => [i, v]))
  const ix = (v) => { const i = xs.findIndex((u) => Math.abs(u - v) < EPS); return i }
  const iy = (v) => { const i = ys.findIndex((u) => Math.abs(u - v) < EPS); return i }

  const sx = ix(start[0]), sy = iy(start[1]), ex = ix(end[0]), ey = iy(end[1])
  if (sx < 0 || sy < 0 || ex < 0 || ey < 0) return null

  const zones = geo.zones ?? []
  const items = geo.items ?? []
  const outStart = OUTWARD[startSide] ?? null
  const outEnd = OUTWARD[endSide] ?? null

  const isStub = (ax, ay, bx, by) => {
    const len = Math.abs(bx - ax) + Math.abs(by - ay)
    if (len > o.stubMax + EPS) return false
    const at = (x, y, p) => Math.abs(x - p[0]) < EPS && Math.abs(y - p[1]) < EPS
    return at(ax, ay, start) || at(bx, by, start) || at(ax, ay, end) || at(bx, by, end)
  }

  const legal = (ax, ay, bx, by) => {
    for (const z of zones) {
      if (allowedZones?.has(z.id)) continue
      if (crossesInterior(ax, ay, bx, by, z)) return false
    }
    for (const it of items) if (crossesInterior(ax, ay, bx, by, it)) return false
    const horizontal = Math.abs(ay - by) < EPS
    for (const it of o.enforceStandoff === false ? [] : items) {
      const dx = Math.max(it.x - Math.max(ax, bx), 0, Math.min(ax, bx) - (it.x + it.w))
      const dy = Math.max(it.y - Math.max(ay, by), 0, Math.min(ay, by) - (it.y + it.h))
      if (Math.hypot(dx, dy) >= STANDOFF_FLOOR_IN - 1e-9) continue
      const own = [start, end].some((pt) => {
        if (!(pt[0] >= it.x - o.anchorTol && pt[0] <= it.x + it.w + o.anchorTol &&
              pt[1] >= it.y - o.anchorTol && pt[1] <= it.y + it.h + o.anchorTol)) return false
        if (horizontal ? Math.abs(pt[1] - ay) > EPS : Math.abs(pt[0] - ax) > EPS) return false
        const lo = horizontal ? Math.min(ax, bx, pt[0]) : Math.min(ay, by, pt[1])
        const hi = horizontal ? Math.max(ax, bx, pt[0]) : Math.max(ay, by, pt[1])
        const b0 = horizontal ? it.x : it.y
        const b1 = horizontal ? it.x + it.w : it.y + it.h
        return !(hi > b0 + EPS && lo < b1 - EPS)
      })
      if (!own) return false
    }
    const thisIsStub = isStub(ax, ay, bx, by)
    const coord = horizontal ? ay : ax
    const lo = horizontal ? Math.min(ax, bx) : Math.min(ay, by)
    const hi = horizontal ? Math.max(ax, bx) : Math.max(ay, by)
    for (const r of reserved) {
      if (r.axis !== (horizontal ? "h" : "v")) continue
      const floor = thisIsStub && r.stub ? o.mergeTol : o.pitch
      if (Math.abs(r.coord - coord) >= floor - EPS) continue
      if (Math.min(r.hi, hi) - Math.max(r.lo, lo) > EPS) return false
    }
    return true
  }

  const key = (x, y, d) => `${x},${y},${d}`
  const h = (x, y) => Math.abs(xi.get(x) - xi.get(ex)) + Math.abs(yi.get(y) - yi.get(ey))

  const open = [{ x: sx, y: sy, d: -1, g: 0, f: h(sx, sy) }]
  const best = new Map([[key(sx, sy, -1), 0]])
  const from = new Map()
  let expansions = 0

  while (open.length) {
    if (++expansions > o.maxExpansions) return null
    let bi = 0
    for (let i = 1; i < open.length; i++) if (open[i].f < open[bi].f) bi = i
    const cur = open.splice(bi, 1)[0]
    const ck = key(cur.x, cur.y, cur.d)
    if (best.get(ck) < cur.g - EPS) continue

    if (cur.x === ex && cur.y === ey) {
      if (!outEnd || (DIRS[cur.d] && DIRS[cur.d][0] === -outEnd[0] && DIRS[cur.d][1] === -outEnd[1])) {
        const pts = []
        let k = ck, node = cur
        while (node) {
          pts.push([xi.get(node.x), yi.get(node.y)])
          const prev = from.get(k)
          if (!prev) break
          node = prev.node; k = prev.key
        }
        pts.reverse()
        return dropStubs(simplify(pts))
      }
      continue
    }

    for (let d = 0; d < 4; d++) {
      if (cur.d === -1 && outStart && (DIRS[d][0] !== outStart[0] || DIRS[d][1] !== outStart[1])) continue
      if (cur.d >= 0 && DIRS[d][0] === -DIRS[cur.d][0] && DIRS[d][1] === -DIRS[cur.d][1]) continue
      const nx = DIRS[d][0] !== 0 ? cur.x + DIRS[d][0] : cur.x
      const ny = DIRS[d][1] !== 0 ? cur.y + DIRS[d][1] : cur.y
      if (nx < 0 || ny < 0 || nx >= xs.length || ny >= ys.length) continue
      const ax = xi.get(cur.x), ay = yi.get(cur.y), bx = xi.get(nx), by = yi.get(ny)
      if (!legal(ax, ay, bx, by)) continue
      const step = Math.abs(bx - ax) + Math.abs(by - ay)
      const g = cur.g + step + (cur.d >= 0 && cur.d !== d ? o.bendCost : 0)
      const nk = key(nx, ny, d)
      if (best.has(nk) && best.get(nk) <= g + EPS) continue
      best.set(nk, g)
      from.set(nk, { node: cur, key: ck })
      open.push({ x: nx, y: ny, d, g, f: g + h(nx, ny) })
    }
  }
  return null
}

export const MIN_SEGMENT_IN = 0.0208

export function dropStubs(pts, min = MIN_SEGMENT_IN) {
  if (!Array.isArray(pts) || pts.length < 3) return pts
  const isOrtho = (p) => {
    for (let i = 0; i < p.length - 1; i++) {
      const dx = Math.abs(p[i + 1][0] - p[i][0]), dy = Math.abs(p[i + 1][1] - p[i][1])
      if (dx > EPS && dy > EPS) return false
    }
    return true
  }
  let out = pts
  for (let guard = 0; guard < pts.length; guard++) {
    let cut = -1
    for (let i = 0; i < out.length - 1; i++) {
      const d = Math.hypot(out[i + 1][0] - out[i][0], out[i + 1][1] - out[i][1])
      if (d > EPS && d < min) { cut = i; break }
    }
    if (cut < 0) break

    const axis = Math.abs(out[cut + 1][0] - out[cut][0]) > Math.abs(out[cut + 1][1] - out[cut][1]) ? 0 : 1
    const from = out[cut][axis], to = out[cut + 1][axis]
    const next = out.map((p, i) => (i <= cut && Math.abs(p[axis] - from) < min ? (axis === 0 ? [to, p[1]] : [p[0], to]) : p))

    const cleaned = simplify(next.filter((p, i) => i === 0 || Math.hypot(p[0] - next[i - 1][0], p[1] - next[i - 1][1]) > EPS))
    if (cleaned.length < 2 || !isOrtho(cleaned)) return out
    if (cleaned.length === out.length && JSON.stringify(cleaned) === JSON.stringify(out)) break
    out = cleaned
  }
  return out
}

export function simplify(pts) {
  if (pts.length < 3) return pts
  const out = [pts[0]]
  for (let i = 1; i < pts.length - 1; i++) {
    const [ax, ay] = out[out.length - 1], [bx, by] = pts[i], [cx, cy] = pts[i + 1]
    const straightH = Math.abs(ay - by) < EPS && Math.abs(by - cy) < EPS
    const straightV = Math.abs(ax - bx) < EPS && Math.abs(bx - cx) < EPS
    if (!straightH && !straightV) out.push(pts[i])
  }
  out.push(pts[pts.length - 1])
  return out.map(([x, y]) => [r3(x), r3(y)])
}

export const REORDER_FLOORS = ["diagonals", "zone", "item", "merges"]

export function takeReorder(before, after) {
  if (REORDER_FLOORS.some((k) => (after[k] ?? 0) > (before[k] ?? 0))) return false
  if (REORDER_FLOORS.some((k) => (after[k] ?? 0) < (before[k] ?? 0))) return true
  return (after.crossings ?? 0) < (before.crossings ?? 0)
}

export function allocateRoutes(geo, opts = {}) {
  const o = { ...ROUTER_DEFAULTS, ...opts }
  if (o.stackedLanes == null) o.stackedLanes = stackedLanes()
  if (o.arrivalFloor == null) {
    const f11 = arrivalStubFloorIn(o.fitScale ?? null)
    o.arrivalFloor = o.stackedLanes ? f11.floor : 0
    o.arrivalFloorMeasured = f11.measured
  }
  if (o.standoff == null) o.standoff = gutterStandoffIn()
  const grid = buildGrid(geo, o)
  const reserved = []
  const routed = [], kept = [], relaxed = [], floorRelaxed = []
  const zones = geo.zones ?? []
  const items = geo.items ?? []
  const allowed = endpointZones(opts.graph ?? null)

  const sidesOf = (start, end) => {
    let startSide = null, endSide = null
    for (const z of zones) { const s = sideOf(start[0], start[1], z); if (s) { startSide = s; break } }
    for (const z of zones) { const s = sideOf(end[0], end[1], z); if (s) { endSide = s; break } }
    if (!startSide) for (const it of items) { const s = sideOf(start[0], start[1], it); if (s) { startSide = s; break } }
    if (!endSide) for (const it of items) { const s = sideOf(end[0], end[1], it); if (s) { endSide = s; break } }
    return [startSide, endSide]
  }

  const reserve = (pts, start, end) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1]
      const len = Math.abs(bx - ax) + Math.abs(by - ay)
      const touchesAnchor = (Math.abs(ax - start[0]) < EPS && Math.abs(ay - start[1]) < EPS) ||
        (Math.abs(bx - end[0]) < EPS && Math.abs(by - end[1]) < EPS)
      const stub = len <= o.stubMax + EPS && touchesAnchor
      if (Math.abs(ay - by) < EPS) reserved.push({ axis: "h", coord: ay, lo: Math.min(ax, bx), hi: Math.max(ax, bx), stub })
      else reserved.push({ axis: "v", coord: ax, lo: Math.min(ay, by), hi: Math.max(ay, by), stub })
    }
  }

  const out = new Map()

  for (const e of geo.edges ?? []) {
    const p = e.points ?? []
    if (p.length < 2) continue
    const start = p[0], end = p[p.length - 1]
    const [startSide, endSide] = sidesOf(start, end)
    const pts = routeOne(geo, grid, start, end, startSide, endSide, reserved, o, allowed.get(e.id) ?? null)
    if (!pts) continue
    reserve(pts, start, end)
    out.set(e.id, pts)
    routed.push(e.id)
  }

  for (const e of geo.edges ?? []) {
    if (out.has(e.id)) continue
    const p = e.points ?? []
    if (p.length < 2) { kept.push(e.id); continue }
    const start = p[0], end = p[p.length - 1]
    const [startSide, endSide] = sidesOf(start, end)
    const pts = routeOne(geo, grid, start, end, startSide, endSide, reserved, { ...o, pitch: o.mergeTol }, allowed.get(e.id) ?? null)
    if (!pts) continue
    reserve(pts, start, end)
    out.set(e.id, pts)
    routed.push(e.id)
    relaxed.push(e.id)
  }

  for (const relax of [{ pitch: o.pitch }, { pitch: o.mergeTol }]) {
    for (const e of geo.edges ?? []) {
      if (out.has(e.id)) continue
      const p = e.points ?? []
      if (p.length < 2) continue
      const start = p[0], end = p[p.length - 1]
      const [startSide, endSide] = sidesOf(start, end)
      const pts = routeOne(geo, grid, start, end, startSide, endSide, reserved,
        { ...o, ...relax, enforceStandoff: false }, allowed.get(e.id) ?? null)
      if (!pts) continue
      reserve(pts, start, end)
      out.set(e.id, pts)
      routed.push(e.id)
      floorRelaxed.push(e.id)
      if (relax.pitch === o.mergeTol) relaxed.push(e.id)
    }
  }
  for (const e of geo.edges ?? []) if (!out.has(e.id)) kept.push(e.id)

  const edges = (geo.edges ?? []).map((e) => (out.has(e.id) ? { ...e, points: out.get(e.id) } : e))
  return { geo: { ...geo, edges }, routed, kept, relaxed, floorRelaxed }
}

export const BUNDLE_PITCH_IN = 0.1085

export function bundlePitchIn(env = process.env) {
  return env.JQIT_DIAGRAM_BUNDLE_PITCH === "1" ? BUNDLE_PITCH_IN : ROUTER_DEFAULTS.pitch
}

export const STACKED_LANES_FLAG = "JQIT_DIAGRAM_STACKED_LANES"

export function stackedLanes(env = process.env) {
  return env[STACKED_LANES_FLAG] === "1"
}

export function arrivalStubFloorIn(fitScale = null) {
  const page = HEAD_SETBACK_IN + 2 * MIN_ACCEPTABLE_CORNER_IN
  const measured = typeof fitScale === "number" && fitScale > 0 && fitScale <= 1
  return { floor: page / (measured ? fitScale : WORST_CASE_FIT_SCALE), measured, page }
}

export function orthogonalise(geo, opts = {}) {
  const opted = opts.pitch == null ? { ...opts, pitch: bundlePitchIn() } : opts
  const o = { ...ROUTER_DEFAULTS, ...opted }
  if (o.stackedLanes == null) o.stackedLanes = stackedLanes()
  if (o.arrivalFloor == null) {
    const f = arrivalStubFloorIn(o.fitScale ?? null)
    o.arrivalFloor = o.stackedLanes ? f.floor : 0
    o.arrivalFloorMeasured = f.measured
  }
  opted.stackedLanes = o.stackedLanes
  opted.arrivalFloor = o.arrivalFloor
  const first = allocateRoutes(geo, opted)
  if (!first.kept.length) return first

  const front = new Set(first.kept)
  const reordered = { ...geo, edges: [...(geo.edges ?? [])].sort((a, b) => (front.has(b.id) ? 1 : 0) - (front.has(a.id) ? 1 : 0)) }
  const retry = allocateRoutes(reordered, opted)
  const score = (g) => ({
    diagonals: diagonalSegments(g).length,
    zone: zoneCrossings(g).length,
    item: itemCrossings(g).length,
    merges: laneConflicts(g, o).length,
    crossings: routeCrossings(g).length,
  })
  if (takeReorder(score(first.geo), score(retry.geo))) {
    return { ...retry, reordered: reordered.edges.map((e) => e.id) }
  }
  return first
}

const ROUTE_STROKE_PT_FOR_LEAD_IN = 2
const HEAD_SETBACK_MULT = 5
const HEAD_SETBACK_FLOOR_IN = 0.1
const CORNER_RADIUS_MIN_MULT_FOR_LEAD_IN = 1.5
const PT_IN_FOR_LEAD_IN = 1 / 72

const HEAD_SETBACK_IN = Math.max(HEAD_SETBACK_FLOOR_IN, ROUTE_STROKE_PT_FOR_LEAD_IN * PT_IN_FOR_LEAD_IN * HEAD_SETBACK_MULT)
const MIN_ACCEPTABLE_CORNER_IN = ROUTE_STROKE_PT_FOR_LEAD_IN * PT_IN_FOR_LEAD_IN * CORNER_RADIUS_MIN_MULT_FOR_LEAD_IN

const SHIPPED_FIT_BOUND_PT_FOR_LEAD_IN = 8
const ROUTE_LABEL_PT_FOR_LEAD_IN = 9
export const WORST_CASE_FIT_SCALE = SHIPPED_FIT_BOUND_PT_FOR_LEAD_IN / ROUTE_LABEL_PT_FOR_LEAD_IN

export const MIN_FINAL_LEAD_IN_IN = (HEAD_SETBACK_IN + 2 * MIN_ACCEPTABLE_CORNER_IN) / WORST_CASE_FIT_SCALE
export const MIN_INTERIOR_SEGMENT_IN = (2 * MIN_ACCEPTABLE_CORNER_IN) / WORST_CASE_FIT_SCALE

export function fitDerivedFloors(env = process.env) {
  return env.JQIT_DIAGRAM_FIT_DERIVED_FLOORS === "1"
}

function floorScale(fitScale) {
  const measured = typeof fitScale === "number" && fitScale > 0 && fitScale <= 1
  return { scale: measured ? fitScale : WORST_CASE_FIT_SCALE, measured }
}

export function minFinalLeadIn(fitScale = null, env = process.env) {
  if (!fitDerivedFloors(env)) return { floor: MIN_FINAL_LEAD_IN_IN, measured: false, armed: false }
  const { scale, measured } = floorScale(fitScale)
  return { floor: (HEAD_SETBACK_IN + 2 * MIN_ACCEPTABLE_CORNER_IN) / scale, measured, armed: true }
}

export function minInteriorSegmentIn(fitScale = null, env = process.env) {
  if (!fitDerivedFloors(env)) return { floor: MIN_INTERIOR_SEGMENT_IN, measured: false, armed: false }
  const { scale, measured } = floorScale(fitScale)
  return { floor: (2 * MIN_ACCEPTABLE_CORNER_IN) / scale, measured, armed: true }
}

const ROUNDING_MARGIN_IN = 0.002

export function extendShortSegments(geo, { finalMin = null, interiorMin = null, fitScale = null } = {}) {
  const _final = finalMin ?? minFinalLeadIn(fitScale).floor
  const _interior = interiorMin ?? minInteriorSegmentIn(fitScale).floor
  const boxes = [...(geo.zones ?? []), ...(geo.items ?? [])]
  const clear = (x1, y1, x2, y2) => !boxes.some((r) => crossesInterior(x1, y1, x2, y2, r))

  const sweepBackward = (p, minForEnd) => {
    const n = p.length
    let changed = false
    for (let end = n - 1; end >= 3; end--) {
      const [ax, ay] = p[end - 3], [bx, by] = p[end - 2], [cx, cy] = p[end - 1], [dx, dy] = p[end]
      const min = minForEnd(end, n)
      const entryLen = Math.hypot(dx - cx, dy - cy)
      if (entryLen >= min - 1e-9) continue
      const sourceLen = Math.hypot(bx - ax, by - ay)
      if (sourceLen < 1e-9) continue
      const ux = (bx - ax) / sourceLen, uy = (by - ay) / sourceLen
      const target = min + ROUNDING_MARGIN_IN
      const borrow = Math.min(target - entryLen, Math.max(0, sourceLen - target))
      if (borrow <= 1e-6) continue
      const nbx = bx - ux * borrow, nby = by - uy * borrow
      const ncx = cx - ux * borrow, ncy = cy - uy * borrow
      if (!clear(nbx, nby, ncx, ncy) || !clear(ncx, ncy, cx, cy)) continue
      p[end - 2] = [r3(nbx), r3(nby)]
      p[end - 1] = [r3(ncx), r3(ncy)]
      changed = true
    }
    return changed
  }

  const edges = (geo.edges ?? []).map((e) => ({ ...e, points: (e.points ?? []).map((p) => [...p]) }))
  const relocated = []
  for (const e of edges) {
    const p = e.points
    if (p.length < 4) continue
    const changed1 = sweepBackward(p, (end, n) => (end === n - 1 ? _final : _interior))
    const rev = [...p].reverse()
    const changed2 = sweepBackward(rev, () => _interior)
    if (changed2) { const fixed = [...rev].reverse(); for (let i = 0; i < p.length; i++) p[i] = fixed[i] }
    if (changed1 || changed2) relocated.push(e.id)
  }
  return { ...geo, edges, shortSegmentsExtended: relocated }
}