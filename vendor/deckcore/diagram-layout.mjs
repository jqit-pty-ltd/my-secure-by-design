// Baked from the jqit:ppt deck engine with its comments removed by vendor/bake-deckcore.mjs. Never edit it by hand.
import { routeOne, buildGrid, endpointZones, sideOf, ROUTER_DEFAULTS, gutterStandoffIn, stackedLanes, arrivalStubFloorIn } from "./diagram-router-ortho.mjs"

export const DIAGRAM_LAYOUT_VERSION = "0.97.2"


export const FRAME_A13 = { w: 11.95, h: 5.2 }

export const FRAME_A13_CAPPED = { w: 11.95, h: 3.6 }

export function fitToFrame(canvas, frame = FRAME_A13) {
  const sw = frame.w / canvas.w
  const sh = frame.h / canvas.h
  const raw = Math.min(sw, sh)
  const scale = Math.min(1, raw)
  return {
    scale,
    fits: raw >= 1,
    bound: sw < sh ? "width" : "height",
    ox: (frame.w - canvas.w * scale) / 2,
    oy: (frame.h - canvas.h * scale) / 2,
  }
}

export function frameForExtent(canvas, width) {
  if (!(width > 0)) throw new Error(`frameForExtent: width must be positive, got ${width}`)
  const h = canvas.h
  const aspect = width / h
  return {
    w: width,
    h,
    aspect,
    widthBound: canvas.w > width + 1e-9,
    withinSampleBand: aspect >= SAMPLE_ASPECT_MIN - 1e-9 && aspect <= SAMPLE_ASPECT_MAX + 1e-9,
  }
}

export const SAMPLE_ASPECT_MIN = 1.89
export const SAMPLE_ASPECT_MAX = 2.38
export const SAMPLE_ASPECT_MEDIAN = 2.04

export function widenToSampleBand(frame, { min = SAMPLE_ASPECT_MIN, max = SAMPLE_ASPECT_MAX } = {}) {
  if (!(frame?.w > 0) || !(frame?.h > 0)) {
    throw new Error(`widenToSampleBand: frame must have positive w and h, got ${JSON.stringify(frame)}`)
  }
  const aspectBefore = frame.w / frame.h
  const within = (a) => a >= min - 1e-9 && a <= max + 1e-9
  if (aspectBefore >= min - 1e-9) {
    return {
      w: frame.w, h: frame.h, aspect: aspectBefore, aspectBefore, sideMargin: 0, widened: false,
      withinSampleBand: within(aspectBefore),
      why: within(aspectBefore)
        ? `aspect ${aspectBefore.toFixed(4)} already sits in the sample band ${min}..${max}`
        : `aspect ${aspectBefore.toFixed(4)} is WIDER than the band's ${max}; narrowing it would clip, which the sample never does — left alone and reported`,
    }
  }
  const w = min * frame.h
  return {
    w, h: frame.h, aspect: w / frame.h, aspectBefore,
    sideMargin: (w - frame.w) / 2,
    widened: true,
    withinSampleBand: true,
    why: `aspect ${aspectBefore.toFixed(4)} is below the band's ${min}; widened to ${w.toFixed(4)}in by ${((w - frame.w) / 2).toFixed(4)}in of equal side margin, height untouched`,
  }
}

export function typeAtScale(pt, scale) {
  return Math.round(pt * scale * 10) / 10
}


export function itemText(item) {
  return typeof item === "string" ? item : String(item?.text ?? "")
}

export function itemType(item) {
  return typeof item === "string" ? "" : String(item?.type ?? "")
}

export function itemId(item) {
  return typeof item === "string" ? "" : String(item?.id ?? "")
}

export function resolveEndpoint(graph, ref) {
  if (typeof ref !== "string" || !ref) return null
  const zones = graph?.zones ?? []
  for (const z of zones) if (z?.id === ref) return { kind: "zone", zone: z }
  for (const z of zones) {
    const items = z?.items ?? []
    for (let i = 0; i < items.length; i++) if (itemId(items[i]) === ref) return { kind: "item", zone: z, index: i }
  }
  return null
}

export const DEFAULT_PROTOCOL = "HTTPS"

export const PLACEHOLDER_LABELS = Object.freeze(["TBC"])

export function protocolDefaultArmed(env = process.env) {
  return env.JQIT_DIAGRAM_PROTOCOL_DEFAULT === "1"
}

export function authoredFlowLabel(flow) {
  const raw = typeof flow?.label === "string" ? flow.label.trim() : ""
  if (!raw) return null
  if (PLACEHOLDER_LABELS.some((p) => p.toLowerCase() === raw.toLowerCase())) return null
  return flow.label
}

export function resolveFlowLabel(flow, env = process.env) {
  if (!protocolDefaultArmed(env)) return flow?.label
  const authored = authoredFlowLabel(flow)
  return authored === null ? DEFAULT_PROTOCOL : authored
}

export function isDatastoreComponent(item) {
  return !!item && typeof item === "object" && item.datastore === true
}

export const GEOMETRY_UNIT = "inch"

export function validateGraph(graph) {
  const f = []
  if (!graph || typeof graph !== "object") return [{ rule: "graph-shape", detail: "not an object" }]
  const zones = graph.zones
  if (!Array.isArray(zones) || zones.length === 0) {
    f.push({ rule: "graph-zones", detail: "a diagram needs at least one zone" })
    return f
  }
  const ids = new Set()
  zones.forEach((z, i) => {
    if (!z || typeof z.id !== "string" || !z.id) f.push({ rule: "zone-id", detail: `zone ${i} has no id` })
    else if (ids.has(z.id)) f.push({ rule: "zone-id-duplicate", detail: z.id })
    else ids.add(z.id)
    if (typeof z.label !== "string" || !z.label) f.push({ rule: "zone-label", detail: `zone ${z?.id ?? i} has no label` })
    if (!Array.isArray(z.items)) f.push({ rule: "zone-items", detail: `zone ${z?.id ?? i} items must be an array` })
    if (z && z.tag !== undefined && (typeof z.tag !== "string" || !z.tag)) f.push({ rule: "zone-tag", detail: `zone ${z?.id ?? i} tag must be a non-empty string when present` })
    if (z && z.subtitle !== undefined && (typeof z.subtitle !== "string" || !z.subtitle)) f.push({ rule: "zone-subtitle", detail: `zone ${z?.id ?? i} subtitle must be a non-empty string when present` })
    if (z && z.status !== undefined && !Object.prototype.hasOwnProperty.call(STATUS_CHIPS, z.status)) {
      f.push({ rule: "zone-status", detail: `zone ${z?.id ?? i} status must be one of ${Object.keys(STATUS_CHIPS).join(", ")}` })
    }
    if (z && z.change !== undefined && !Object.prototype.hasOwnProperty.call(CHANGE_FILLS, z.change)) {
      f.push({ rule: "zone-change", detail: `zone ${z?.id ?? i} change must be one of ${Object.keys(CHANGE_FILLS).join(", ")}` })
    }
    if (Array.isArray(z?.items)) z.items.forEach((it, j) => {
      if (typeof it === "string") {
        if (!it) f.push({ rule: "item-text", detail: `zone ${z.id} item ${j} is empty` })
        return
      }
      if (!it || typeof it !== "object") { f.push({ rule: "item-text", detail: `zone ${z.id} item ${j} is neither text nor a component` }); return }
      if (typeof it.text !== "string" || !it.text) f.push({ rule: "item-text", detail: `zone ${z.id} item ${j} has no text` })
      if (it.type !== undefined && (typeof it.type !== "string" || !it.type)) {
        f.push({ rule: "item-type", detail: `zone ${z.id} item ${j} has a type that is not a non-empty string` })
      }
      if (it.datastore !== undefined && typeof it.datastore !== "boolean") {
        f.push({ rule: "item-datastore", detail: `zone ${z.id} item ${j} has a non-boolean \`datastore\`` })
      }
      if (it.change !== undefined && !Object.prototype.hasOwnProperty.call(CHANGE_FILLS, it.change)) {
        f.push({ rule: "item-change", detail: `zone ${z.id} item ${j} change must be one of ${Object.keys(CHANGE_FILLS).join(", ")}` })
      }
      if (it.status !== undefined && !Object.prototype.hasOwnProperty.call(STATUS_CHIPS, it.status)) {
        f.push({ rule: "item-status", detail: `zone ${z.id} item ${j} status must be one of ${Object.keys(STATUS_CHIPS).join(", ")}` })
      }
      if (it.id !== undefined && (typeof it.id !== "string" || !it.id)) {
        f.push({ rule: "item-id", detail: `zone ${z.id} item ${j} id must be a non-empty string when present` })
      }
    })
  })
  {
    const seen = new Map()
    for (const z of zones) {
      for (const it of Array.isArray(z?.items) ? z.items : []) {
        const text = typeof it === "string" ? it : it?.text
        if (typeof text !== "string" || !text.trim()) continue
        const key = text.trim().toLowerCase()
        const firstZone = seen.get(key)
        if (firstZone === undefined) seen.set(key, z?.id ?? "?")
        else if (firstZone !== (z?.id ?? "?")) {
          f.push({ rule: "component-duplicate-name", detail: `"${text.trim()}" appears in zone ${firstZone} and zone ${z?.id ?? "?"} — one component is drawn once` })
        }
      }
    }
  }
  const parentOf = new Map()
  zones.forEach((z, i) => {
    if (!z || z.parent === undefined || z.parent === null) return
    if (typeof z.parent !== "string" || !z.parent) {
      f.push({ rule: "zone-parent", detail: `zone ${z?.id ?? i} has a parent that is not an id` })
    } else if (z.parent === z.id) {
      f.push({ rule: "zone-parent-self", detail: `zone ${z.id} is its own parent` })
    } else if (!ids.has(z.parent)) {
      f.push({ rule: "zone-parent-missing", detail: `zone ${z.id} names parent "${z.parent}", which is not a zone` })
    } else {
      parentOf.set(z.id, z.parent)
    }
  })
  for (const [id] of parentOf) {
    const seen = new Set([id])
    let at = parentOf.get(id)
    while (at !== undefined) {
      if (seen.has(at)) { f.push({ rule: "zone-parent-cycle", detail: `zone ${id} is inside itself, through ${[...seen].join(" -> ")}` }); break }
      seen.add(at)
      at = parentOf.get(at)
    }
  }

  const itemIds = new Set()
  for (const z of zones) {
    for (const [j, it] of (Array.isArray(z?.items) ? z.items : []).entries()) {
      const iid = itemId(it)
      if (!iid) continue
      if (ids.has(iid)) f.push({ rule: "item-id-shadows-zone", detail: `zone ${z.id} item ${j} id "${iid}" is also a zone id` })
      else if (itemIds.has(iid)) f.push({ rule: "item-id-duplicate", detail: iid })
      else itemIds.add(iid)
    }
  }

  for (const [i, fl] of (graph.flows ?? []).entries()) {
    if (!fl || typeof fl !== "object") { f.push({ rule: "flow-shape", detail: `flow ${i}` }); continue }
    const from = resolveEndpoint(graph, fl.from)
    const to = resolveEndpoint(graph, fl.to)
    if (!from) f.push({ rule: "flow-endpoint", detail: `flow ${fl.id ?? i} from "${fl.from}" is neither a zone nor a component` })
    if (!to) f.push({ rule: "flow-endpoint", detail: `flow ${fl.id ?? i} to "${fl.to}" is neither a zone nor a component` })
    const zoneFlow = fl.zone === true
    if (!zoneFlow) {
      if (from && from.kind === "zone") {
        f.push({ rule: "flow-endpoint-zone", detail: `flow ${fl.id ?? i}: '${fl.from}' is a zone; an untagged flow starts and ends at a component - name the component inside it, or tag the flow \`zone: true\` if this is a zone-to-zone connection` })
      }
      if (to && to.kind === "zone") {
        f.push({ rule: "flow-endpoint-zone", detail: `flow ${fl.id ?? i}: '${fl.to}' is a zone; an untagged flow starts and ends at a component - name the component inside it, or tag the flow \`zone: true\` if this is a zone-to-zone connection` })
      }
    } else {
      if (from && from.kind === "item") {
        f.push({ rule: "zone-flow-endpoint-component", detail: `flow ${fl.id ?? i}: '${fl.from}' is a component; a flow tagged \`zone: true\` is a zone-to-zone connection and both its ends must be zones - name the zone, or drop the tag` })
      }
      if (to && to.kind === "item") {
        f.push({ rule: "zone-flow-endpoint-component", detail: `flow ${fl.id ?? i}: '${fl.to}' is a component; a flow tagged \`zone: true\` is a zone-to-zone connection and both its ends must be zones - name the zone, or drop the tag` })
      }
    }
    if (from && to && fl.from === fl.to) {
      f.push({ rule: "flow-self-loop", detail: `flow ${fl.id ?? i} joins "${fl.from}" to itself` })
    }
    const hasLabel = typeof fl.label === "string" && fl.label.trim()
    const hasNote = typeof fl.note === "string" && fl.note.trim()
    if (!hasLabel && !hasNote) {
      f.push({ rule: "flow-unlabelled", detail: `flow ${fl.id ?? i} (${fl.from} to ${fl.to}) has neither a label nor a note` })
    }
    if (protocolDefaultArmed() && to?.kind === "item" && authoredFlowLabel(fl) === null &&
      isDatastoreComponent(to.zone.items?.[to.index])) {
      f.push({
        rule: "flow-datastore-default-protocol",
        detail: `flow ${fl.id ?? i} (${fl.from} to ${fl.to}) reaches a datastore and names no protocol — ` +
          `the ${DEFAULT_PROTOCOL} default must not stand in for a datastore's own wire protocol; author it`,
      })
    }
    if (fl.dashed !== undefined && typeof fl.dashed !== "boolean") {
      f.push({ rule: "flow-dashed", detail: `flow ${fl.id ?? i} has a non-boolean \`dashed\`` })
    }
    if (fl.zone !== undefined && typeof fl.zone !== "boolean") {
      f.push({ rule: "flow-zone", detail: `flow ${fl.id ?? i} has a non-boolean \`zone\`` })
    }
    if (fl.change !== undefined && !Object.prototype.hasOwnProperty.call(CHANGE_FILLS, fl.change)) {
      f.push({ rule: "flow-change", detail: `flow ${fl.id ?? i} change must be one of ${Object.keys(CHANGE_FILLS).join(", ")}` })
    }
    if (fl.status !== undefined && !Object.prototype.hasOwnProperty.call(STATUS_CHIPS, fl.status)) {
      f.push({ rule: "flow-status", detail: `flow ${fl.id ?? i} status must be one of ${Object.keys(STATUS_CHIPS).join(", ")}` })
    }
  }

  if (graph.band !== undefined) f.push(...validateBandLike(graph, graph.band, "band", "band"))
  if (graph.footerBand !== undefined) f.push(...validateBandLike(graph, graph.footerBand, "footer-band", "footer band"))
  if (graph.connectors !== undefined) {
    if (!Array.isArray(graph.connectors)) {
      f.push({ rule: "connector-shape", detail: "connectors must be an array of { from, to }" })
    } else {
      const seen = new Set()
      graph.connectors.forEach((c, i) => {
        if (!c || typeof c !== "object") { f.push({ rule: "connector-shape", detail: `connector ${i} must be an object { from, to }` }); return }
        const from = resolveEndpoint(graph, c.from), to = resolveEndpoint(graph, c.to)
        if (!from || from.kind !== "zone") f.push({ rule: "connector-zone", detail: `connector ${i} from "${c.from}" must name a zone in this graph` })
        if (!to || to.kind !== "zone") f.push({ rule: "connector-zone", detail: `connector ${i} to "${c.to}" must name a zone in this graph` })
        if (from && to && c.from === c.to) f.push({ rule: "connector-self", detail: `connector ${i} joins zone "${c.from}" to itself` })
        if (c.label !== undefined && (typeof c.label !== "string" || c.label.trim().length === 0)) {
          f.push({ rule: "connector-label", detail: `connector ${i}'s label must be a non-empty string when present` })
        }
        const key = `${c.from}→${c.to}`
        if (seen.has(key)) f.push({ rule: "connector-duplicate", detail: `connector ${key} is declared more than once` })
        seen.add(key)
      })
    }
  }
  return f
}

function validateBandLike(graph, b, idPrefix, prose) {
  const f = []
  if (!b || typeof b !== "object") {
    f.push({ rule: `${idPrefix}-shape`, detail: `${prose} must be an object` })
    return f
  }
  if (b.title !== undefined && (typeof b.title !== "string" || !b.title)) {
    f.push({ rule: `${idPrefix}-title`, detail: `${prose} title must be a non-empty string when present` })
  }
  if (b.subtitle !== undefined) {
    if (typeof b.subtitle !== "string" || !b.subtitle) {
      f.push({ rule: `${idPrefix}-subtitle`, detail: `${prose} subtitle must be a non-empty string when present` })
    } else if (!b.title) {
      f.push({ rule: `${idPrefix}-subtitle-title`, detail: `${prose} subtitle needs a ${prose} title to sit under` })
    }
  }
  if (!Array.isArray(b.items) || b.items.length === 0) {
    f.push({ rule: `${idPrefix}-items`, detail: `${prose} items must be a non-empty array` })
  } else {
    b.items.forEach((it, j) => {
      if (typeof it !== "string" || !it) f.push({ rule: `${idPrefix}-item`, detail: `${prose} item ${j} must be a non-empty string` })
    })
  }
  if (b.pointer !== undefined) {
    const p = b.pointer
    if (!p || typeof p !== "object") {
      f.push({ rule: `${idPrefix}-pointer-shape`, detail: `${prose} pointer must be an object` })
    } else {
      const target = resolveEndpoint(graph, p.toZone)
      if (!target || target.kind !== "zone") {
        f.push({ rule: `${idPrefix}-pointer-zone`, detail: `${prose} pointer toZone "${p.toZone}" must name a zone in this graph` })
      }
      if (typeof p.label !== "string" || !p.label) {
        f.push({ rule: `${idPrefix}-pointer-label`, detail: `${prose} pointer label must be a non-empty string` })
      }
    }
  }
  return f
}

const finite = (n) => typeof n === "number" && Number.isFinite(n)
const boxOk = (b) => b && finite(b.x) && finite(b.y) && finite(b.w) && finite(b.h) && b.w >= 0 && b.h >= 0

export function validateGeometry(geo, graph) {
  const f = []
  if (!geo || typeof geo !== "object") return [{ rule: "geometry-shape", detail: "not an object" }]
  if (!boxOk({ x: 0, y: 0, ...geo.canvas })) f.push({ rule: "canvas", detail: "canvas w/h must be finite and non-negative" })

  const wantZones = graph.zones.length
  const wantItems = graph.zones.reduce((n, z) => n + z.items.length, 0)
  const wantEdges = (graph.flows ?? []).length
  if ((geo.zones ?? []).length !== wantZones) f.push({ rule: "zone-count", detail: `${(geo.zones ?? []).length} of ${wantZones}` })
  if ((geo.items ?? []).length !== wantItems) f.push({ rule: "item-count", detail: `${(geo.items ?? []).length} of ${wantItems}` })
  if ((geo.edges ?? []).length !== wantEdges) f.push({ rule: "edge-count", detail: `${(geo.edges ?? []).length} of ${wantEdges}` })

  for (const z of geo.zones ?? []) if (!boxOk(z)) f.push({ rule: "zone-box", detail: String(z?.id) })
  for (const [i, it] of (geo.items ?? []).entries()) if (!boxOk(it)) f.push({ rule: "item-box", detail: `item ${i}` })
  for (const e of geo.edges ?? []) {
    if (!Array.isArray(e?.points) || e.points.length < 2) {
      f.push({ rule: "edge-points", detail: `${e?.id}: a route needs at least two points` })
    } else if (!e.points.every((p) => Array.isArray(p) && p.length === 2 && finite(p[0]) && finite(p[1]))) {
      f.push({ rule: "edge-points", detail: `${e.id}: non-finite point` })
    }
    if (e && e.label !== null && e.label !== undefined && !boxOk(e.label)) {
      f.push({ rule: "edge-label-box", detail: String(e?.id) })
    }
  }
  const W = geo.canvas?.w ?? 0, H = geo.canvas?.h ?? 0
  const EPS = 0.01
  const outside = (b) => b.x < -EPS || b.y < -EPS || b.x + b.w > W + EPS || b.y + b.h > H + EPS
  for (const z of geo.zones ?? []) if (boxOk(z) && outside(z)) f.push({ rule: "outside-canvas", detail: `zone ${z.id}` })
  for (const [i, it] of (geo.items ?? []).entries()) if (boxOk(it) && outside(it)) f.push({ rule: "outside-canvas", detail: `item ${i}` })

  const geoZoneById = new Map((geo.zones ?? []).map((z) => [z.id, z]))
  for (const z of graph.zones) {
    const got = geoZoneById.get(z.id)
    if (!got) continue
    for (const field of ["status", "tag", "change", "subtitle"]) {
      const want = typeof z[field] === "string" && z[field] ? z[field] : undefined
      const has = typeof got[field] === "string" && got[field] ? got[field] : undefined
      if (want !== has) {
        f.push({ rule: `zone-${field}-lost`, detail: `zone ${z.id} ${field} is ${want ?? "absent"} in the graph and ${has ?? "absent"} in the geometry` })
      }
    }
  }
  const SEP = "::"
  const nameAndType = (text, kind, chg, st, iid) =>
    String(text) + SEP + String(kind === undefined ? "" : kind) + SEP + String(chg === undefined ? "" : chg) +
    SEP + String(st === undefined ? "" : st) + SEP + String(iid === undefined ? "" : iid)
  const typeKey = (list) => [...list].sort().join("|")
  const itemField = (it, field) => (it && typeof it === "object" && typeof it[field] === "string" ? it[field] : "")
  const byZone = new Map()
  for (const it of geo.items ?? []) {
    if (!byZone.has(it.zone)) byZone.set(it.zone, [])
    byZone.get(it.zone).push(nameAndType(it.text, typeof it.type === "string" ? it.type : "", itemField(it, "change"), itemField(it, "status"), itemField(it, "id")))
  }
  for (const z of graph.zones) {
    if (!geoZoneById.has(z.id)) continue
    const want = typeKey(z.items.map((it) => nameAndType(itemText(it), itemType(it), itemField(it, "change"), itemField(it, "status"), itemId(it))))
    const has = typeKey(byZone.get(z.id) ?? [])
    if (want !== has) f.push({ rule: "item-type-lost", detail: `zone ${z.id} components do not match the graph's names and types` })
  }

  const wantConnectors = Array.isArray(graph.connectors) ? graph.connectors.length : 0
  const gotConnectors = Array.isArray(geo.connectors) ? geo.connectors.length : 0
  if (wantConnectors !== gotConnectors) f.push({ rule: "connector-count", detail: `${gotConnectors} of ${wantConnectors}` })
  for (const c of geo.connectors ?? []) {
    const A = geoZoneById.get(c?.from), B = geoZoneById.get(c?.to)
    if (!A || !B) { f.push({ rule: "connector-zone", detail: `connector ${c?.from}→${c?.to} names a zone the geometry does not carry` }); continue }
    const sameColumn = Math.abs(A.x - B.x) < 1e-6 && Math.abs(A.w - B.w) < 1e-6
    const above = A.y + A.h <= B.y + 1e-6
    if (!sameColumn || !above) {
      f.push({ rule: "connector-stacked", detail: `connector ${c.from}→${c.to}: "${c.from}" must sit directly above "${c.to}" in one column (from y=${A.y} h=${A.h} x=${A.x}; to y=${B.y} x=${B.x})` })
    }
  }

  const geoEdgeById = new Map((geo.edges ?? []).map((e) => [e?.id, e]))
  ;(graph.flows ?? []).forEach((fl, i) => {
    const id = fl?.id ?? `e${i}`
    const got = geoEdgeById.get(id)
    if (!got) return
    const wantDash = fl.dashed === true
    const hasDash = got.dashed === true
    if (wantDash !== hasDash) {
      f.push({ rule: "edge-dashed-lost", detail: `flow ${id} dashed is ${wantDash} in the graph and ${hasDash} in the geometry` })
    }
    for (const field of ["change", "status"]) {
      const want = typeof fl[field] === "string" && fl[field] ? fl[field] : undefined
      const has = typeof got[field] === "string" && got[field] ? got[field] : undefined
      if (want !== has) {
        f.push({ rule: `edge-${field}-lost`, detail: `flow ${id} ${field} is ${want ?? "absent"} in the graph and ${has ?? "absent"} in the geometry` })
      }
    }
  })
  return f
}


const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const overlapArea = (a, b) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))

export function overlapThickness(a, b) {
  const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
  const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  return ox <= 0 || oy <= 0 ? 0 : Math.min(ox, oy)
}

export function collisions(geo, { includeItems = false } = {}) {
  const boxes = []
  for (const z of geo.zones ?? []) boxes.push({ id: `zone:${z.id}`, kind: "zone", ...z })
  for (const e of geo.edges ?? []) if (e.label) boxes.push({ id: `label:${e.id}`, kind: "label", ...e.label })
  if (includeItems) for (const [i, it] of (geo.items ?? []).entries()) boxes.push({ id: `item:${i}`, kind: "item", ...it })

  const hits = []
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j]
      if (a.kind === "zone" && b.kind === "item") continue
      if (b.kind === "zone" && a.kind === "item") continue
      if (overlaps(a, b)) hits.push({ a: a.id, b: b.id, kind: `${a.kind}-${b.kind}`, area: Math.round(overlapArea(a, b) * 1000) / 1000 })
    }
  }
  return hits
}


const ENGINES = new Map()

export function registerEngine(engine) {
  if (!engine || typeof engine.name !== "string" || !engine.name) throw new Error("an engine needs a name")
  if (typeof engine.layout !== "function") throw new Error(`engine "${engine.name}" has no layout()`)
  ENGINES.set(engine.name, engine)
  return engine
}

export function getEngine(name) {
  const e = ENGINES.get(name)
  if (!e) throw new Error(`no layout engine named "${name}" (registered: ${listEngines().join(", ") || "none"})`)
  return e
}

export function listEngines() { return [...ENGINES.keys()] }

export function clearEngines() { const had = listEngines(); ENGINES.clear(); return had }

export const ZONE_FLUSH_TOLERANCE_IN = 2e-3

export function wideZoneColumnsArmed(env = process.env) {
  return env.JQIT_DIAGRAM_WIDE_ZONE_COLUMNS === "1"
}

export function enforceZoneGap(geo, floor = GRID_METRICS.zoneGap, { floorFor = null } = {}) {
  const zones = (geo.zones ?? []).map((z) => ({ ...z }))
  const items = (geo.items ?? []).map((it) => ({ ...it }))
  const edges = (geo.edges ?? []).map((e) => ({
    ...e,
    points: (e.points ?? []).map((p) => [...p]),
    ...(e.label ? { label: { ...e.label } } : {}),
  }))
  const canvas = { ...geo.canvas }

  const shiftFrom = (key, at, by, crossLo, crossHi, strictPoints = false) => {
    const crossKey = key === "x" ? "y" : "x"
    const crossSizeKey = key === "x" ? "h" : "w"
    const inRange = (v0, v1) => v0 < crossHi - 1e-9 && crossLo < v1 - 1e-9
    for (const z of zones) if (z[key] >= at - 1e-9 && inRange(z[crossKey], z[crossKey] + z[crossSizeKey])) z[key] += by
    for (const it of items) if (it[key] >= at - 1e-9 && inRange(it[crossKey], it[crossKey] + it[crossSizeKey])) it[key] += by
    const idx = key === "x" ? 0 : 1
    const past = strictPoints ? (v) => v > at + 1e-9 : (v) => v >= at - 1e-9
    for (const e of edges) {
      for (const p of e.points ?? []) if (past(p[idx])) p[idx] += by
      if (e.label && e.label[key] >= at - 1e-9) e.label[key] += by
    }
    canvas[key === "x" ? "w" : "h"] += by
  }

  for (let guard = 0; guard < zones.length + 2; guard++) {
    let fixed = false
    seek:
    for (let i = 0; i < zones.length; i++) {
      for (let j = 0; j < zones.length; j++) {
        if (i === j) continue
        const a = zones[i], b = zones[j]
        const pairFloor = Math.max(floor, (floorFor ? floorFor(a, b) : null) ?? 0)
        const yOverlap = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
        const hGap = b.x - (a.x + a.w)
        if (yOverlap > 1e-9 && hGap >= -ZONE_FLUSH_TOLERANCE_IN && hGap < pairFloor - 1e-9) {
          shiftFrom("x", Math.min(a.x + a.w, b.x), pairFloor - hGap, Math.min(a.y, b.y), Math.max(a.y + a.h, b.y + b.h), hGap >= 0)
          fixed = true
          break seek
        }
        const xOverlap = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
        const vGap = b.y - (a.y + a.h)
        if (xOverlap > 1e-9 && vGap >= -ZONE_FLUSH_TOLERANCE_IN && vGap < pairFloor - 1e-9) {
          shiftFrom("y", Math.min(a.y + a.h, b.y), pairFloor - vGap, Math.min(a.x, b.x), Math.max(a.x + a.w, b.x + b.w), vGap >= 0)
          fixed = true
          break seek
        }
      }
    }
    if (!fixed) break
  }

  return { ...geo, canvas, zones, items, edges }
}


export function zoneFlowStrokeArmed(env = process.env) {
  return env.JQIT_DIAGRAM_ZONE_FLOW_STROKE === "1"
}

export function interZoneGapArmed(env = process.env) {
  return env.JQIT_DIAGRAM_INTER_ZONE_GAP === "1"
}

export function bendMarginArmed(env = process.env) {
  return env.JQIT_DIAGRAM_BEND_MARGIN === "1"
}


export function labelBesideArrowArmed(env = process.env) {
  return env.JQIT_DIAGRAM_LABEL_BESIDE_ARROW === "1"
}

export function doubleStrokeNeighbourGapArmed(env = process.env) {
  return env.JQIT_DIAGRAM_DOUBLE_STROKE_NEIGHBOUR_GAP === "1"
}

export function gapShrinkToWallArmed(env = process.env) {
  return env.JQIT_DIAGRAM_GAP_SHRINK_TO_WALL === "1"
}

export function chipNearestSourceArmed(env = process.env) {
  return env.JQIT_DIAGRAM_CHIP_NEAREST_SOURCE === "1"
}

export function zoneFlowGapPriorityArmed(env = process.env) {
  return env.JQIT_DIAGRAM_ZONE_FLOW_GAP_PRIORITY === "1"
}

export function wrapLabelQualifier(text) {
  const m = /^(.+?)\s+(\([^()]*\))$/.exec(String(text ?? ""))
  return m ? `${m[1]}\n${m[2]}` : null
}

export const ZONE_FLOW_STROKE_MULT = 2

const ROUTE_STROKE_PT_FOR_GAP = 2
const HEAD_SETBACK_MULT_FOR_GAP = 5
const HEAD_SETBACK_FLOOR_FOR_GAP = 0.1
const PT_IN_FOR_GAP = 1 / 72
const CORNER_RADIUS_MIN_MULT_FOR_GAP = 1.5
const MIN_ACCEPTABLE_CORNER_IN_FOR_GAP = ROUTE_STROKE_PT_FOR_GAP * PT_IN_FOR_GAP * CORNER_RADIUS_MIN_MULT_FOR_GAP

export function headSetbackIn(strokeMult = 1) {
  return Math.max(HEAD_SETBACK_FLOOR_FOR_GAP, ROUTE_STROKE_PT_FOR_GAP * strokeMult * PT_IN_FOR_GAP * HEAD_SETBACK_MULT_FOR_GAP)
}

export function interZoneFlowGaps(geo, graph, env = process.env) {
  const out = new Map()
  const zones = geo?.zones ?? []
  if (!zones.length) return out
  const zoneIds = new Set(zones.map((z) => z.id))
  const labelById = new Map((geo.edges ?? []).map((e) => [e.id, e.label ?? null]))
  const strokeArmed = zoneFlowStrokeArmed(env)

  for (const fl of graph?.flows ?? []) {
    const from = resolveEndpoint(graph, fl.from), to = resolveEndpoint(graph, fl.to)
    const a = from?.zone?.id, b = to?.zone?.id
    if (!a || !b || a === b || !zoneIds.has(a) || !zoneIds.has(b)) continue
    const key = `${a}|${b}`
    const L = labelById.get(fl.id ?? "")
    const plate = L && typeof L.w === "number" ? L.w + LABEL_PLATE_PAD_X * 2 : 0
    const head = headSetbackIn(strokeArmed && fl.zone === true ? ZONE_FLOW_STROKE_MULT : 1)
    const prior = out.get(key) ?? out.get(`${b}|${a}`)
    const merged = {
      plate: Math.max(prior?.plate ?? 0, plate),
      chip: chipNeeds(),
      head: Math.max(prior?.head ?? 0, head),
      gutter: LABEL_LEAD,
      flows: [...(prior?.flows ?? []), fl.id ?? ""],
    }
    merged.floor = Math.round((merged.plate + merged.chip + merged.head + merged.gutter) * 1000) / 1000
    out.set(prior ? (out.has(key) ? key : `${b}|${a}`) : key, merged)
  }
  return out
}

export function bendWallClearance(geo) {
  const walls = wallsOf(geo)
  const out = []
  for (const e of geo?.edges ?? []) {
    for (const col of bendColumns(e.points ?? [])) {
      out.push({ flow: e.id, x: col.x, i: col.i, clearance: nearestWallDistance(col.x, walls) })
    }
  }
  return out
}

function wallsOf(geo) {
  const xs = []
  for (const z of geo?.zones ?? []) { xs.push(z.x); xs.push(z.x + z.w) }
  return xs.sort((p, q) => p - q)
}

function nearestWallDistance(x, walls) {
  let best = Infinity
  for (const w of walls) best = Math.min(best, Math.abs(x - w))
  return best
}

function bendColumns(pts) {
  const out = []
  for (let i = 0; i + 1 < pts.length; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1]
    if (Math.abs(x1 - x0) < 1e-9 && Math.abs(y1 - y0) > 1e-9) out.push({ x: x0, i })
  }
  return out
}

export function enforceBendMargin(geo, graph, { env = process.env, marginFor = null } = {}) {
  if (!bendMarginArmed(env)) return geo
  const walls = wallsOf(geo)
  if (!walls.length) return geo
  const boxes = [...(geo.zones ?? []), ...(geo.items ?? [])]
  const edges = (geo.edges ?? []).map((e) => ({ ...e, points: (e.points ?? []).map((p) => [...p]) }))
  const gaps = marginFor ? null : interZoneFlowGaps(geo, graph, env)
  const shortfall = [], refused = []

  for (const e of edges) {
    const pts = e.points
    for (const col of bendColumns(pts)) {
      const margin = marginFor ? marginFor(e, col) : marginOf(e, gaps)
      if (nearestWallDistance(col.x, walls) >= margin - 1e-9) continue
      const a = pts[col.i], b = pts[col.i + 1]
      const before = pts[col.i - 1], after = pts[col.i + 2]
      const lo = Math.min(before?.[0] ?? -Infinity, after?.[0] ?? -Infinity)
      const hi = Math.max(before?.[0] ?? Infinity, after?.[0] ?? Infinity)
      const inSpan = (x) => x >= lo - 1e-9 && x <= hi + 1e-9
      let want = null, shortBy = null
      const legal = []
      for (const w of walls) for (const x of [w - margin, w + margin]) {
        if (inSpan(x) && nearestWallDistance(x, walls) >= margin - 1e-9) legal.push(x)
      }
      if (legal.length) {
        want = legal.reduce((p, q) => (Math.abs(q - col.x) < Math.abs(p - col.x) ? q : p))
      } else {
        const marks = [lo, hi]
        for (let k = 0; k + 1 < walls.length; k++) marks.push((walls[k] + walls[k + 1]) / 2)
        const reachable = marks.filter((x) => Number.isFinite(x) && inSpan(x))
        if (!reachable.length) continue
        want = reachable.reduce((p, q) => (nearestWallDistance(q, walls) > nearestWallDistance(p, walls) ? q : p))
        shortBy = Math.round(nearestWallDistance(want, walls) * 1000) / 1000
      }
      want = Math.round(want * 1000) / 1000
      if (Math.abs(want - col.x) < 1e-9) continue
      if ((before && Math.abs(want - before[0]) < 1e-6 && Math.abs(before[1] - a[1]) < 1e-9) ||
          (after && Math.abs(want - after[0]) < 1e-6 && Math.abs(after[1] - b[1]) < 1e-9)) {
        if (!refused.includes(e.id)) refused.push(e.id)
        continue
      }
      const entered = (p, q) => new Set(boxes.filter((r) => segmentEntersRect(p[0], p[1], q[0], q[1], r)).map((r) => r.id ?? `${r.x},${r.y},${r.w},${r.h}`))
      const noNew = (p0, q0, p1, q1) => { const was = entered(p0, q0); return [...entered(p1, q1)].every((k) => was.has(k)) }
      const na = [want, a[1]], nb = [want, b[1]]
      if (!noNew(a, b, na, nb) ||
          (before && !noNew(before, a, before, na)) ||
          (after && !noNew(b, after, nb, after))) {
        if (!refused.includes(e.id)) refused.push(e.id)
        continue
      }
      pts[col.i] = na
      pts[col.i + 1] = nb
      if (shortBy !== null) shortfall.push({ flow: e.id, x: want, margin, available: shortBy })
    }
  }
  return {
    ...geo, edges,
    ...(shortfall.length ? { bendMarginShortfall: shortfall } : {}),
    ...(refused.length ? { bendMarginRefused: refused } : {}),
  }
}

export function labelLeadIn(env = process.env) {
  if (!interZoneGapArmed(env)) return LABEL_LEAD
  return Math.max(LABEL_LEAD, headSetbackIn(zoneFlowStrokeArmed(env) ? ZONE_FLOW_STROKE_MULT : 1) + LABEL_PLATE_PAD_X)
}

function marginOf(edge, gaps) {
  if (!gaps || !gaps.size) return GRID_METRICS.zoneGap
  let best = 0
  for (const g of gaps.values()) if (g.flows?.includes(edge.id) || !edge.id) best = Math.max(best, g.floor)
  if (best > 0) return best
  for (const g of gaps.values()) best = Math.max(best, g.floor)
  return best > 0 ? best : GRID_METRICS.zoneGap
}

export function evenItemSpacing(geo) {
  const items = (geo.items ?? []).map((it) => ({ ...it }))
  for (const z of geo.zones ?? []) {
    const zoneItems = items.filter((it) => it.zone === z.id)
    if (zoneItems.length < 2) continue
    zoneItems.sort((a, b) => a.y - b.y)
    const itemH = zoneItems[0].h
    const bandH = titleBandOf(geo, z)
    const standoff = itemH * BAND_STANDOFF_RATIO
    const top = z.y + bandH + standoff + zoneSubtitleH(z)
    const bottom = z.y + z.h - standoff
    const span = bottom - top - itemH
    if (span < -1e-9) continue
    const pitch = span / (zoneItems.length - 1)
    zoneItems.forEach((it, i) => { it.y = Math.round((top + i * pitch) * 1000) / 1000 })
  }
  return { ...geo, items }
}

export function zoneEncloseItemsArmed(env = process.env) {
  return env.JQIT_DIAGRAM_ZONE_ENCLOSE_ITEMS === "1"
}

export function ownZoneBiasArmed(env = process.env) {
  return env.JQIT_DIAGRAM_LABEL_OWN_ZONE === "1"
}

export function growZoneToEncloseItems(geo, env = process.env) {
  if (!zoneEncloseItemsArmed(env)) return geo
  const zones = (geo.zones ?? []).map((z) => ({ ...z }))
  const items = (geo.items ?? []).map((it) => ({ ...it }))
  for (const z of zones) {
    const zoneItems = items.filter((it) => it.zone === z.id)
    if (zoneItems.length === 0) continue
    zoneItems.sort((a, b) => a.y - b.y)
    const itemH = zoneItems[0].h
    const bandH = titleBandOf(geo, z)
    const standoff = itemH * BAND_STANDOFF_RATIO
    const top = z.y + bandH + standoff + zoneSubtitleH(z)
    const neededH = zoneItems.length * itemH + Math.max(0, zoneItems.length - 1) * standoff
    const wantBottom = top + neededH + standoff
    if (wantBottom - (z.y + z.h) > 1e-9) z.h = Math.round((wantBottom - z.y) * 1000) / 1000
    const widest = Math.max(...zoneItems.map((it) => it.w))
    const wantW = widest + 2 * (widest * BAND_STANDOFF_RATIO)
    if (wantW - z.w > 1e-9) {
      const dw = Math.round((wantW - z.w) * 1000) / 1000
      z.x = Math.round((z.x - dw / 2) * 1000) / 1000
      z.w = Math.round((z.w + dw) * 1000) / 1000
    }
    const bottom = z.y + z.h - standoff
    const span = bottom - top - itemH
    if (span < -1e-9) continue
    const pitch = zoneItems.length < 2 ? 0 : span / (zoneItems.length - 1)
    zoneItems.forEach((it, i) => {
      it.y = Math.round((top + i * pitch) * 1000) / 1000
      if (it.w < widest - 1e-9) it.x = Math.round((z.x + (z.w - it.w) / 2) * 1000) / 1000
    })
  }
  return { ...geo, zones, items }
}

export function centreZoneColumns(geo) {
  const zones = (geo.zones ?? []).map((z) => ({ ...z }))
  const items = (geo.items ?? []).map((it) => ({ ...it }))
  const wide = wideZoneColumnsArmed()
  const columns = []
  for (const z of zones) {
    const col = wide
      ? columns.find((c) => c.some((m) => Math.min(m.x + m.w, z.x + z.w) - Math.max(m.x, z.x) > ZONE_FLUSH_TOLERANCE_IN))
      : columns.find((c) => Math.abs(c[0].x - z.x) < 1e-6 && Math.abs(c[0].w - z.w) < 1e-6)
    if (col) col.push(z)
    else columns.push([z])
  }
  if (wide) {
    for (let merged = true; merged;) {
      merged = false
      outer: for (let i = 0; i < columns.length; i++) {
        for (let j = i + 1; j < columns.length; j++) {
          const touch = columns[i].some((a) => columns[j].some((b) =>
            Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > ZONE_FLUSH_TOLERANCE_IN))
          if (touch) { columns[i].push(...columns.splice(j, 1)[0]); merged = true; break outer }
        }
      }
    }
  }
  if (columns.length < 2) return { ...geo, zones, items }
  const spanOf = (col) => {
    const top = Math.min(...col.map((z) => z.y))
    const bottom = Math.max(...col.map((z) => z.y + z.h))
    return { top, bottom, centre: (top + bottom) / 2 }
  }
  const spans = columns.map(spanOf)
  const tallest = spans.reduce((a, b) => (b.bottom - b.top > a.bottom - a.top ? b : a))
  columns.forEach((col, i) => {
    const dy = Math.round((tallest.centre - spans[i].centre) * 1000) / 1000
    if (dy === 0) return
    const ids = new Set(col.map((z) => z.id))
    for (const z of zones) if (ids.has(z.id)) z.y = Math.round((z.y + dy) * 1000) / 1000
    for (const it of items) if (ids.has(it.zone)) it.y = Math.round((it.y + dy) * 1000) / 1000
  })
  return { ...geo, zones, items }
}

export function recentreStackedColumns(geo, graph) {
  const zones = (geo.zones ?? []).map((z) => ({ ...z }))
  const items = (geo.items ?? []).map((it) => ({ ...it }))
  const edges = (geo.edges ?? []).map((e) => ({ ...e, points: (e.points ?? []).map((p) => [...p]) }))
  const columns = []
  for (const z of zones) {
    const col = columns.find((c) => Math.abs(c[0].x - z.x) < 1e-6 && Math.abs(c[0].w - z.w) < 1e-6)
    if (col) col.push(z)
    else columns.push([z])
  }
  if (columns.length < 2) return { ...geo, zones, items, edges }
  const spanOf = (col) => {
    const top = Math.min(...col.map((z) => z.y))
    const bottom = Math.max(...col.map((z) => z.y + z.h))
    return { top, bottom, centre: (top + bottom) / 2 }
  }
  const spans = columns.map(spanOf)
  const tallest = spans.reduce((a, b) => (b.bottom - b.top > a.bottom - a.top ? b : a))
  const flowById = new Map((graph?.flows ?? []).map((f) => [f.id, f]))
  columns.forEach((col, i) => {
    const dy = Math.round((tallest.centre - spans[i].centre) * 1000) / 1000
    if (dy === 0) return
    const ids = new Set(col.map((z) => z.id))
    for (const z of zones) if (ids.has(z.id)) z.y = Math.round((z.y + dy) * 1000) / 1000
    for (const it of items) if (ids.has(it.zone)) it.y = Math.round((it.y + dy) * 1000) / 1000
    const shift = (p) => { p[1] = Math.round((p[1] + dy) * 1000) / 1000 }
    for (const e of edges) {
      const f = flowById.get(e.id)
      if (!f) continue
      const n = e.points.length
      if (n < 2) continue
      if (ids.has(f.to) && !(n === 2 && !ids.has(f.from))) {
        shift(e.points[n - 1])
        shift(e.points[n - 2])
      }
      if (ids.has(f.from) && !(n === 2 && !ids.has(f.to))) {
        shift(e.points[0])
        shift(e.points[1])
      }
    }
  })
  return { ...geo, zones, items, edges }
}

function segmentEntersRect(ax, ay, bx, by, r) {
  const lo = 1e-6
  const left = r.x + lo, right = r.x + r.w - lo, top = r.y + lo, bottom = r.y + r.h - lo
  if (right <= left || bottom <= top) return false
  const dx = bx - ax, dy = by - ay
  let t0 = 0, t1 = 1
  const clip = (p, q) => {
    if (Math.abs(p) < 1e-12) return q >= 0
    const r2 = q / p
    if (p < 0) { if (r2 > t1) return false; if (r2 > t0) t0 = r2 }
    else { if (r2 < t0) return false; if (r2 < t1) t1 = r2 }
    return true
  }
  if (!clip(-dx, ax - left)) return false
  if (!clip(dx, right - ax)) return false
  if (!clip(-dy, ay - top)) return false
  if (!clip(dy, bottom - ay)) return false
  return t0 < t1
}

export const MIN_LEAD_IN_IN = 0.35

export function extendLeadIn(geo, minLeadIn = MIN_LEAD_IN_IN, donorFloor = MIN_LEAD_IN_DONOR_FLOOR_IN) {
  const edges = (geo.edges ?? []).map((e) => ({ ...e, points: (e.points ?? []).map((p) => [...p]) }))
  const boxes = [...(geo.zones ?? []), ...(geo.items ?? [])]
  const relocated = []
  for (const e of edges) {
    const p = e.points
    const n = p.length
    if (n < 4) continue
    const [ax, ay] = p[n - 4], [bx, by] = p[n - 3], [cx, cy] = p[n - 2], [dx, dy] = p[n - 1]
    const entryLen = Math.hypot(dx - cx, dy - cy)
    if (entryLen >= minLeadIn - 1e-9) continue
    const sourceLen = Math.hypot(bx - ax, by - ay)
    const ux = sourceLen > 1e-9 ? (bx - ax) / sourceLen : 0
    const uy = sourceLen > 1e-9 ? (by - ay) / sourceLen : 0
    const borrow = Math.min(minLeadIn - entryLen, Math.max(0, sourceLen - donorFloor))
    if (borrow <= 1e-6) continue
    const nbx = bx - ux * borrow, nby = by - uy * borrow
    const ncx = cx - ux * borrow, ncy = cy - uy * borrow
    const clear = (x1, y1, x2, y2) => !boxes.some((r) => segmentEntersRect(x1, y1, x2, y2, r))
    if (!clear(nbx, nby, ncx, ncy) || !clear(ncx, ncy, cx, cy)) continue
    p[n - 3] = [Math.round(nbx * 1000) / 1000, Math.round(nby * 1000) / 1000]
    p[n - 2] = [Math.round(ncx * 1000) / 1000, Math.round(ncy * 1000) / 1000]
    relocated.push(e.id)
  }
  return { ...geo, edges, leadInRelocated: relocated }
}

function sharedZoneAxis(zones) {
  const counts = new Map()
  for (const z of zones ?? []) {
    const c = Math.round((z.y + z.h / 2) * 1000) / 1000
    counts.set(c, (counts.get(c) ?? 0) + 1)
  }
  let best = null, bestCount = 0
  for (const [c, n] of counts) if (n > bestCount) { best = c; bestCount = n }
  return best
}

export function alignZoneFlowAnchors(geo, graph) {
  const edges = (geo.edges ?? []).map((e) => ({ ...e, points: (e.points ?? []).map((p) => [...p]) }))
  const zones = geo.zones ?? []
  const items = geo.items ?? []
  const zoneById = new Map(zones.map((z) => [z.id, z]))
  const axisY = sharedZoneAxis(zones)
  const skipped = []
  if (axisY == null) return { ...geo, edges, flowAxisExceptions: skipped }
  const flowById = new Map((graph?.flows ?? []).map((f) => [f.id, f]))
  const spans = (z) => z.y - 1e-9 <= axisY && axisY <= z.y + z.h + 1e-9
  const adjacent = (a, b) => {
    const [left, right] = a.x <= b.x ? [a, b] : [b, a]
    const gapLo = left.x + left.w, gapHi = right.x
    return !zones.some((z) => z.id !== left.id && z.id !== right.id && z.x >= gapLo - 1e-6 && z.x + z.w <= gapHi + 1e-6)
  }
  const crossesInk = (zA, zB) => {
    const [left, right] = zA.x <= zB.x ? [zA, zB] : [zB, zA]
    const corridorX0 = left.x + left.w, corridorX1 = right.x
    if (corridorX1 <= corridorX0 + 1e-9) return true
    return items.some((it) =>
      it.x < corridorX1 - 1e-9 && it.x + it.w > corridorX0 + 1e-9 &&
      axisY > it.y - 1e-9 && axisY < it.y + it.h + 1e-9)
  }
  const straightHorizontal = (pts) => pts.length >= 2 && pts.every((p) => Math.abs(p[1] - pts[0][1]) < 1e-6)
  for (const e of edges) {
    const f = flowById.get(e.id)
    if (!f) continue
    const fromZone = zoneById.get(f.from), toZone = zoneById.get(f.to)
    if (!fromZone || !toZone) continue
    if (!spans(fromZone) || !spans(toZone) || !adjacent(fromZone, toZone) || !straightHorizontal(e.points) ||
        crossesInk(fromZone, toZone)) {
      skipped.push(e.id)
      continue
    }
    for (const p of e.points) p[1] = axisY
  }
  return { ...geo, edges, flowAxisExceptions: skipped }
}

export function alignFlowDeparture(geo, graph) {
  const zones = geo.zones ?? []
  const edges = (geo.edges ?? []).map((e) => ({ ...e, points: (e.points ?? []).map((p) => [...p]) }))
  const zoneById = new Map(zones.map((z) => [z.id, z]))
  const axisY = sharedZoneAxis(zones)
  const partial = []
  if (axisY == null) return { ...geo, edges, flowAxisPartial: partial }
  const flowById = new Map((graph?.flows ?? []).map((f) => [f.id, f]))
  const spans = (z) => z.y - 1e-9 <= axisY && axisY <= z.y + z.h + 1e-9
  const groups = new Map()
  for (const e of edges) {
    const f = flowById.get(e.id)
    if (!f) continue
    const fromZone = zoneById.get(f.from), toZone = zoneById.get(f.to)
    if (!fromZone || !toZone || spans(fromZone) === spans(toZone)) continue
    const n = e.points.length
    if (n < 3) continue
    const fromMoves = spans(fromZone)
    const key = fromMoves ? f.from : f.to
    const member = { e, idx: fromMoves ? 0 : n - 1, neighbour: fromMoves ? 1 : n - 2 }
    const g = groups.get(key)
    if (g) g.push(member)
    else groups.set(key, [member])
  }
  for (const members of groups.values()) {
    members.sort((a, b) => a.e.points[a.idx][1] - b.e.points[b.idx][1])
    const k = members.length
    const top = axisY - ((k - 1) * PAIRED_DEPARTURE_GAP_IN) / 2
    members.forEach((m, i) => {
      const target = Math.round((top + i * PAIRED_DEPARTURE_GAP_IN) * 1000) / 1000
      if (Math.abs(m.e.points[m.idx][1] - target) < 1e-6) return
      m.e.points[m.idx][1] = target
      m.e.points[m.neighbour][1] = target
      partial.push(m.e.id)
    })
  }
  return { ...geo, edges, flowAxisPartial: partial }
}

export function centreFlowArrival(geo, graph) {
  const zones = geo.zones ?? []
  const items = geo.items ?? []
  const edges = (geo.edges ?? []).map((e) => ({ ...e, points: (e.points ?? []).map((p) => [...p]) }))
  const zoneById = new Map(zones.map((z) => [z.id, z]))
  const axisY = sharedZoneAxis(zones)
  const centred = []
  if (axisY == null) return { ...geo, edges, arrivalCentred: centred }
  const flowById = new Map((graph?.flows ?? []).map((f) => [f.id, f]))
  const spans = (z) => z.y - 1e-9 <= axisY && axisY <= z.y + z.h + 1e-9
  for (const e of edges) {
    const f = flowById.get(e.id)
    if (!f) continue
    const fromZone = zoneById.get(f.from), toZone = zoneById.get(f.to)
    if (!fromZone || !toZone || !spans(fromZone) || spans(toZone)) continue
    const inner = items.filter((it) => it.zone === toZone.id)
    if (inner.length !== 1) continue
    const n = e.points.length
    if (n < 3) continue
    const target = Math.round((inner[0].y + inner[0].h / 2) * 1000) / 1000
    if (Math.abs(e.points[n - 1][1] - target) < 1e-6) continue
    e.points[n - 1][1] = target
    e.points[n - 2][1] = target
    centred.push(e.id)
  }
  return { ...geo, edges, arrivalCentred: centred }
}

export const ROUTER_LANE_PITCH_IN = 0.16

export function spreadWallAnchors(geo) {
  const zones = geo.zones ?? []
  const items = geo.items ?? []
  const edges = (geo.edges ?? []).map((e) => ({ ...e, points: (e.points ?? []).map((p) => [...p]) }))
  const zoneById = new Map(zones.map((z) => [z.id, z]))

  const boxes = [...zones.map((z) => ({ box: z, key: `z:${z.id}`, isZone: true })),
    ...items.map((it) => ({ box: it, key: `i:${it.zone}.${it.id ?? it.text}`, isZone: false }))]
  const wallOf = (pt) => {
    for (const { box, key, isZone } of boxes) {
      const onX = pt[1] >= box.y - 1e-6 && pt[1] <= box.y + box.h + 1e-6
      const onY = pt[0] >= box.x - 1e-6 && pt[0] <= box.x + box.w + 1e-6
      if (onX && Math.abs(pt[0] - box.x) < 1e-6) return { key: `${key}|L`, box, isZone, axis: 1 }
      if (onX && Math.abs(pt[0] - (box.x + box.w)) < 1e-6) return { key: `${key}|R`, box, isZone, axis: 1 }
      if (onY && Math.abs(pt[1] - box.y) < 1e-6) return { key: `${key}|T`, box, isZone, axis: 0 }
      if (onY && Math.abs(pt[1] - (box.y + box.h)) < 1e-6) return { key: `${key}|B`, box, isZone, axis: 0 }
    }
    return null
  }

  const walls = new Map()
  edges.forEach((e, ei) => {
    const n = e.points?.length ?? 0
    if (n < 2) return
    for (const idx of [0, n - 1]) {
      const w = wallOf(e.points[idx])
      if (!w) continue
      if (!walls.has(w.key)) walls.set(w.key, { members: [], box: w.box, isZone: w.isZone, axis: w.axis })
      walls.get(w.key).members.push({ ei, idx, far: e.points[idx === 0 ? n - 1 : 0] })
    }
  })

  const moved = []
  for (const [, w] of walls) {
    const { members, box, isZone, axis } = w
    const k = members.length
    if (k < 2) continue
    const at = (m) => edges[m.ei].points[m.idx][axis]
    const sorted = [...members].sort((a, b) => at(a) - at(b))
    let tight = false
    for (let i = 1; i < sorted.length; i++) if (at(sorted[i]) - at(sorted[i - 1]) < ROUTER_LANE_PITCH_IN - 1e-9) tight = true
    if (!tight) continue

    const headerH = isZone ? titleBandOf(geo, box) + zoneSubtitleH(box) : 0
    const size = axis === 1 ? box.h : box.w
    const bodyStart = (axis === 1 ? box.y : box.x) + (axis === 1 ? headerH : 0)
    const bodyLen = Math.max(0, size - (axis === 1 ? headerH : 0))
    const mid = bodyStart + bodyLen / 2
    const allowed = (bodyLen - CHIP_METRICS.size) / (k - 1)
    const pitch = Math.max(ROUTER_LANE_PITCH_IN, Math.min(PAIRED_DEPARTURE_GAP_IN, allowed))

    const byFar = [...members].sort((a, b) => a.far[axis] - b.far[axis])
    const top = mid - ((k - 1) * pitch) / 2
    byFar.forEach((m, i) => {
      const target = Math.round((top + i * pitch) * 1000) / 1000
      if (Math.abs(edges[m.ei].points[m.idx][axis] - target) < 1e-6) return
      edges[m.ei].points[m.idx][axis] = target
      moved.push(edges[m.ei].id)
    })
  }
  if (!moved.length) return geo
  return { ...geo, edges, wallAnchorsSpread: moved }
}

function applyPitch(pitchValue, members, mid, k, targetEdges) {
  const top = mid - ((k - 1) * pitchValue) / 2
  const moved = []
  members.forEach((m, i) => {
    const target = Math.round((top + i * pitchValue) * 1000) / 1000
    const cur = targetEdges[m.ei].points[m.idx][1]
    if (Math.abs(cur - target) < 1e-6) return
    const delta = target - cur
    const pts = targetEdges[m.ei].points
    pts[m.idx][1] = target
    if (m.dir != null) {
      let j = m.idx
      while (true) {
        const nextJ = j + m.dir
        if (nextJ < 0 || nextJ >= pts.length) break
        const wasHorizontal = Math.abs(pts[nextJ][1] - (pts[j][1] - delta)) < 1e-6
        if (!wasHorizontal) break
        pts[nextJ][1] = Math.round((pts[nextJ][1] + delta) * 1000) / 1000
        j = nextJ
      }
    }
    moved.push(targetEdges[m.ei].id)
  })
  return moved
}

export function anchorSites(geo, graph) {
  const zoneById = new Map((geo.zones ?? []).map((z) => [z.id, z]))
  const items = geo.items ?? []
  const flowById = new Map((graph?.flows ?? []).map((f) => [f.id, f]))
  const resolve = (ref) => {
    const at = resolveEndpoint(graph, ref)
    if (!at) return null
    if (at.kind === "zone") {
      const box = zoneById.get(at.zone.id)
      return box ? { box, key: `z:${at.zone.id}`, isZone: true } : null
    }
    const src = at.zone.items[at.index], id = itemId(src), text = itemText(src)
    const box = items.find((it) => it.zone === at.zone.id && (id ? it.id === id : it.text === text))
    return box ? { box, key: `i:${at.zone.id}.${id ?? text}`, isZone: false } : null
  }
  const out = []
  ;(geo.edges ?? []).forEach((e, ei) => {
    const f = flowById.get(e.id)
    const n = e.points?.length ?? 0
    if (!f || n < 2) return
    const add = (ep, idx, role, dir) => {
      if (!ep) return
      const headerH = ep.isZone ? titleBandOf(geo, ep.box) + zoneSubtitleH(ep.box) : 0
      out.push({
        ei, idx, role, dir, id: e.id, key: ep.key, box: ep.box, isZone: ep.isZone,
        x: e.points[idx][0], y: e.points[idx][1],
        bodyTop: ep.box.y + headerH, bodyBot: ep.box.y + ep.box.h,
      })
    }
    add(resolve(f.from), 0, "departure", n >= 3 ? 1 : null)
    add(resolve(f.to), n - 1, "arrival", n >= 3 ? -1 : null)
  })
  return out
}

export function fanOffWalls(geo, graph, tol = 2e-3) {
  const walls = new Map()
  for (const a of anchorSites(geo, graph)) {
    const side = a.x <= a.box.x + 1e-6 ? "L" : a.x >= a.box.x + a.box.w - 1e-6 ? "R" : null
    if (!side) continue
    const key = `${a.key}|${side}`
    if (!walls.has(key)) walls.set(key, [])
    walls.get(key).push(a)
  }
  let off = 0
  for (const [, members] of walls) {
    const ys = members.map((m) => m.y).sort((x, y) => x - y)
    const mid = members[0].bodyTop + (members[0].bodyBot - members[0].bodyTop) / 2
    const centre = ys.reduce((t, y) => t + y, 0) / ys.length
    if (Math.abs(centre - mid) > tol) { off++; continue }
    if (ys.length > 2) {
      const gaps = ys.slice(1).map((y, i) => y - ys[i])
      if (gaps.some((g) => Math.abs(g - gaps[0]) > tol)) off++
    }
  }
  return off
}

export function anchorsOutOfBody(geo, graph) {
  const out = []
  for (const a of anchorSites(geo, graph)) {
    if (a.y >= a.bodyTop - 1e-6 && a.y <= a.bodyBot + 1e-6) continue
    out.push({
      flow: a.id, role: a.role, box: a.key,
      y: Math.round(a.y * 1000) / 1000,
      body: [Math.round(a.bodyTop * 1000) / 1000, Math.round(a.bodyBot * 1000) / 1000],
      outBy: Math.round((a.y < a.bodyTop ? a.bodyTop - a.y : a.y - a.bodyBot) * 1000) / 1000,
      where: a.y < a.bodyTop ? "above" : "below",
    })
  }
  return out
}

export function clampAnchorsIntoBody(geo, graph) {
  const edges = (geo.edges ?? []).map((e) => ({ ...e, points: (e.points ?? []).map((p) => [...p]) }))
  const inset = CHIP_METRICS.size / 2
  const clamped = []
  for (const a of anchorSites(geo, graph)) {
    if (a.y >= a.bodyTop - 1e-6 && a.y <= a.bodyBot + 1e-6) continue
    const room = a.bodyBot - a.bodyTop
    const target = room <= inset * 2
      ? a.bodyTop + room / 2
      : Math.min(Math.max(a.y, a.bodyTop + inset), a.bodyBot - inset)
    const rounded = Math.round(target * 1000) / 1000
    const pts = edges[a.ei].points
    const cur = pts[a.idx][1]
    if (Math.abs(cur - rounded) < 1e-6) continue
    const delta = rounded - cur
    pts[a.idx][1] = rounded
    if (a.dir != null) {
      let j = a.idx
      for (;;) {
        const nextJ = j + a.dir
        if (nextJ < 0 || nextJ >= pts.length) break
        const wasHorizontal = Math.abs(pts[nextJ][1] - (pts[j][1] - delta)) < 1e-6
        if (!wasHorizontal) break
        pts[nextJ][1] = Math.round((pts[nextJ][1] + delta) * 1000) / 1000
        j = nextJ
      }
    }
    clamped.push({ flow: a.id, role: a.role, box: a.key, from: Math.round(cur * 1000) / 1000, to: rounded })
  }
  if (!clamped.length) return geo
  return { ...geo, edges, anchorsClamped: [...(geo.anchorsClamped ?? []), ...clamped] }
}

export function perWallFanArmed(env = process.env) {
  return env.JQIT_DIAGRAM_PER_WALL_FAN === "1"
}

export function intraZoneBendArmed(env = process.env) {
  return env.JQIT_DIAGRAM_INTRA_ZONE_BEND === "1"
}

function jogColumnFor(x0, x1, leadIn = MIN_LEAD_IN_IN) {
  const span = Math.abs(x1 - x0)
  const xm = span >= 2 * leadIn - 1e-9 ? x0 + Math.sign(x1 - x0) * leadIn : (x0 + x1) / 2
  return Math.round(xm * 1000) / 1000
}

export function centreWallAnchors(geo, graph, opts = {}) {
  const onlyWalls = opts.onlyWalls instanceof Set ? opts.onlyWalls : null
  const zones = geo.zones ?? []
  const items = geo.items ?? []
  const edges = (geo.edges ?? []).map((e) => ({ ...e, points: (e.points ?? []).map((p) => [...p]) }))
  const zoneById = new Map(zones.map((z) => [z.id, z]))
  const flowById = new Map((graph?.flows ?? []).map((f) => [f.id, f]))
  const touched = []

  const resolve = (ref) => {
    const at = resolveEndpoint(graph, ref)
    if (!at) return null
    if (at.kind === "zone") {
      const box = zoneById.get(at.zone.id)
      return box ? { box, key: `z:${at.zone.id}` } : null
    }
    const src = at.zone.items[at.index]
    const id = itemId(src), text = itemText(src)
    const box = items.find((it) => it.zone === at.zone.id && (id ? it.id === id : it.text === text))
    return box ? { box, key: `i:${at.zone.id}.${id ?? text}` } : null
  }
  const sideOf = (box, x) => (x <= box.x + 1e-6 ? "L" : x >= box.x + box.w - 1e-6 ? "R" : null)

  const walls = new Map()
  edges.forEach((e, ei) => {
    const f = flowById.get(e.id)
    const n = e.points?.length ?? 0
    if (!f || n < 2) return
    const from = resolve(f.from), to = resolve(f.to)
    const add = (endpoint, idx, dir) => {
      if (!endpoint) return
      const s = sideOf(endpoint.box, e.points[idx][0])
      if (!s) return
      const key = `${endpoint.key}|${s}`
      if (!walls.has(key)) walls.set(key, [])
      walls.get(key).push({ ei, idx, dir, box: endpoint.box })
    }
    add(from, 0, n >= 3 ? 1 : null)
    add(to, n - 1, n >= 3 ? -1 : null)
  })

  const bodyMidOf = (box, isZone) => {
    if (!isZone) return box.y + box.h / 2
    const headerH = titleBandOf(geo, box) + zoneSubtitleH(box)
    return box.y + headerH + (box.h - headerH) / 2
  }

  const plateOf = (ei) => {
    const L = edges[ei].label
    return L && typeof L.h === "number" ? labelPlateH(L.h) + LABEL_STEP_GAP : 0
  }
  const dynamic = wallPitchDynamic()
  const refused = []
  for (const [key, members] of walls) {
    if (!members.length) continue
    if (onlyWalls && !onlyWalls.has(key)) continue
    const box = members[0].box
    const isZone = key.startsWith("z:")
    const mid = Math.round(bodyMidOf(box, isZone) * 1000) / 1000
    members.sort((a, b) => edges[a.ei].points[a.idx][1] - edges[b.ei].points[b.idx][1])
    const k = members.length

    if (dynamic && k > 1) {
      const meanY = (g) => g.reduce((s, m) => s + edges[m.ei].points[m.idx][1], 0) / g.length
      const dep = members.filter((m) => m.idx === 0)
      const arr = members.filter((m) => m.idx !== 0)
      if (dep.length && arr.length) {
        const blocks = meanY(dep) <= meanY(arr) ? [dep, arr] : [arr, dep]
        members.length = 0
        members.push(...blocks[0], ...blocks[1])
      }
    }
    const need = k > 1 ? Math.max(...members.map((m) => plateOf(m.ei))) : 0
    const bodyH = isZone ? Math.max(0, box.h - (titleBandOf(geo, box) + zoneSubtitleH(box))) : box.h
    const allowed = k > 1 ? (bodyH - CHIP_METRICS.size) / (k - 1) : Infinity
    const candidate = Math.max(PAIRED_DEPARTURE_GAP_IN, Math.min(need, allowed))

    let pitch = PAIRED_DEPARTURE_GAP_IN
    if (dynamic) {
      const span = bodyH - CHIP_METRICS.size
      if (k > 1 && span < (k - 1) * WALL_PITCH_MIN_IN - 1e-9) {
        refused.push({ wall: key, k, spanIn: Math.round(span * 1000) / 1000, needIn: Math.round((k - 1) * WALL_PITCH_MIN_IN * 1000) / 1000 })
        continue
      }
      pitch = k > 1 ? Math.min(PAIRED_DEPARTURE_GAP_IN, Math.max(WALL_PITCH_MIN_IN, span / (k - 1))) : PAIRED_DEPARTURE_GAP_IN
      touched.push(...applyPitch(pitch, members, mid, k, edges))
      continue
    }
    const containment = k > 1 ? (bodyH - 1e-9) / (k - 1) : Infinity
    pitch = Math.min(pitch, Math.max(WALL_PITCH_MIN_IN, containment))
    if (candidate > PAIRED_DEPARTURE_GAP_IN + 1e-9) {
      const trial = edges.map((e) => ({ ...e, points: e.points.map((p) => [...p]) }))
      applyPitch(candidate, members, mid, k, trial)
      const placed = placeLabels({ ...geo, edges: trial }).labels
      const labelled = members.filter((m) => edges[m.ei].label)
      if (labelled.length > 0 && labelled.every((m) => placed.get(edges[m.ei].id)?.onLine === true)) pitch = candidate
    }
    touched.push(...applyPitch(pitch, members, mid, k, edges))
  }
  const shape = intraZoneBendArmed()
  const bent = []
  for (const e of (laneSeparationArmed() || shape) ? edges : []) {
    const pts = e.points
    if (pts.length !== 2) continue
    if (Math.abs(pts[0][1] - pts[1][1]) < 1e-9) continue
    if (Math.abs(pts[0][0] - pts[1][0]) < 1e-9) continue
    if (process.env.JQIT_DIAGRAM_TRACE_WALLED === "1") {
      console.error(`[TRACE bend] ${e.id} 2-point dy=${Math.round(Math.abs(pts[0][1] - pts[1][1]) * 1000) / 1000} touched=${touched.includes(e.id)} shape=${shape}`)
    }
    if (!shape && !touched.includes(e.id)) continue
    const [x0, y0] = pts[0], [x1, y1] = pts[1]
    const xm = shape ? jogColumnFor(x0, x1) : Math.round(((x0 + x1) / 2) * 1000) / 1000
    e.points = [[x0, y0], [xm, y0], [xm, y1], [x1, y1]]
    bent.push(e.id)
  }

  return {
    ...geo, edges, wallAnchorsCentred: touched, wallPitchRefused: refused,
    ...(bent.length ? { anchorBendsAdded: bent } : {}),
    ...(perWallFanArmed() ? { wallKeys: [...walls.keys()] } : {}),
  }
}

function slideBendToLengthenSegment(points, i, want, floor, boxes) {
  const n = points.length
  if (i + 3 >= n || want <= 1e-6) return 0
  const [ax, ay] = points[i], [bx, by] = points[i + 1]
  const [cx, cy] = points[i + 2], [dx, dy] = points[i + 3]
  const segLen = Math.hypot(bx - ax, by - ay)
  if (segLen < 1e-9) return 0
  const ux = (bx - ax) / segLen, uy = (by - ay) / segLen
  const donorLen = Math.hypot(dx - cx, dy - cy)
  const borrow = Math.min(want, Math.max(0, donorLen - floor))
  if (borrow <= 1e-6) return 0
  const nbx = bx + ux * borrow, nby = by + uy * borrow
  const ncx = cx + ux * borrow, ncy = cy + uy * borrow
  const clear = (x1, y1, x2, y2) => !boxes.some((r) => segmentEntersRect(x1, y1, x2, y2, r))
  if (!clear(ax, ay, nbx, nby) || !clear(nbx, nby, ncx, ncy) || !clear(ncx, ncy, dx, dy)) return 0
  points[i + 1] = [Math.round(nbx * 1000) / 1000, Math.round(nby * 1000) / 1000]
  points[i + 2] = [Math.round(ncx * 1000) / 1000, Math.round(ncy * 1000) / 1000]
  return borrow
}

export function enforceLabelRunResidual(geo, graph) {
  const flowById = new Map((graph?.flows ?? []).map((f) => [f.id, f]))
  const boxes = [...(geo.zones ?? []), ...(geo.items ?? [])]
  const g = { ...geo, edges: (geo.edges ?? []).map((e) => ({ ...e, points: (e.points ?? []).map((p) => [...p]), label: e.label ? { ...e.label } : e.label })) }
  const slid = [], stepped = []
  const shortfall = (e) => {
    const placed = placeLabels(g).labels.get(e.id)
    if (!placed || placed.onLine !== true) return null
    if (labelBesideArrowArmed()) return null
    const residual = runResidual(e.points, placed.w + LABEL_PLATE_PAD_X * 2)
    if (residual === null || residual >= LABEL_RUN_RESIDUAL_IN - 1e-9) return null
    return LABEL_RUN_RESIDUAL_IN - residual
  }
  for (const e of g.edges) {
    if (!flowById.get(e.id) || !e.label) continue
    let need = shortfall(e)
    if (need === null) continue
    const segs = routeSegments(e.points)
    const anchor = anchorSegment(e.points)
    const idx = anchor ? segs.findIndex((sg) =>
      Math.abs(sg.ax - anchor.ax) < 1e-9 && Math.abs(sg.ay - anchor.ay) < 1e-9 &&
      Math.abs(sg.bx - anchor.bx) < 1e-9 && Math.abs(sg.by - anchor.by) < 1e-9) : -1
    if (idx >= 0 && idx < segs.length - 1) {
      const moved = slideBendToLengthenSegment(e.points, idx, need, MIN_LEAD_IN_IN, boxes)
      if (moved > 0) slid.push(e.id)
    }
    need = shortfall(e)
    if (need === null) continue
    e.label.offLine = true
    stepped.push(e.id)
  }
  return { ...g, labelRunSlid: slid, labelRunStepped: stepped }
}

export function enforceLabelTurnRoom(geo, graph) {
  const flowById = new Map((graph?.flows ?? []).map((f) => [f.id, f]))
  const boxes = [...(geo.zones ?? []), ...(geo.items ?? [])]
  const g = { ...geo, edges: (geo.edges ?? []).map((e) => ({ ...e, points: (e.points ?? []).map((p) => [...p]) })) }
  const slid = [], wrapped = []
  const gapInfo = (id) => {
    const edge = g.edges.find((x) => x.id === id)
    if (!edge?.label) return null
    const placed = placeLabels(g).labels.get(id)
    if (!placed || !placed.onLine) return null
    const anchor = [placed.x + placed.w / 2, placed.y + placed.h / 2]
    const segs = routeSegments(edge.points)
    let segIdx = -1, bestD = Infinity
    segs.forEach((s, i) => {
      const c = [(s.ax + s.bx) / 2, (s.ay + s.by) / 2]
      const d = Math.hypot(c[0] - anchor[0], c[1] - anchor[1])
      if (d < bestD) { bestD = d; segIdx = i }
    })
    const seg = segs[segIdx]
    if (!seg || !seg.horizontal) return null
    const dir = Math.sign(seg.bx - seg.ax) || 1
    if (!(dir > 0 && segIdx < segs.length - 1)) return null
    return { segIdx, seg, gap: seg.bx - (placed.x + placed.w) }
  }
  for (const e of g.edges) {
    if (!flowById.get(e.id) || !e.label) continue
    let info = gapInfo(e.id)
    if (!info || info.gap >= LABEL_TURN_ROOM_IN - 1e-9) continue
    const deficit = (LABEL_TURN_ROOM_IN - info.gap) * 2
    const moved = slideBendToLengthenSegment(e.points, info.segIdx, deficit, MIN_LEAD_IN_IN, boxes)
    if (moved > 0) slid.push(e.id)
    info = gapInfo(e.id)
    if (!info || info.gap >= LABEL_TURN_ROOM_IN - 1e-9) continue
    let budget = Math.max(0.3, info.seg.len - LABEL_TURN_ROOM_IN * 2)
    let wrappedText = e.label.text
    let prevW = null
    for (let attempt = 0; attempt < 6; attempt++) {
      wrappedText = wrapLabel(e.label.text, budget, GRID_METRICS.labelPt)
      const trialW = labelWidth(wrappedText, GRID_METRICS.labelPt)
      const trialH = labelHeight(GRID_METRICS.labelPt, wrappedText)
      const trialGeo = {
        ...g,
        edges: g.edges.map((x) => x.id === e.id
          ? { ...x, label: { ...e.label, text: wrappedText, w: Math.round(trialW * 1000) / 1000, h: Math.round(trialH * 1000) / 1000 } }
          : x),
      }
      const placed = placeLabels(trialGeo).labels.get(e.id)
      const gap = placed?.onLine ? info.seg.bx - (placed.x + placed.w) : null
      if (gap !== null && gap >= LABEL_TURN_ROOM_IN - 1e-9) break
      if (gap === null) break
      if (prevW !== null && Math.abs(trialW - prevW) < 1e-6) break
      prevW = trialW
      const shortfallBudget = budget - (LABEL_TURN_ROOM_IN - gap) * 2
      const forcedBudget = trialW - 0.01
      budget = Math.max(0.3, Math.min(shortfallBudget, forcedBudget))
    }
    e.label = {
      ...e.label,
      text: wrappedText,
      w: Math.round(labelWidth(wrappedText, GRID_METRICS.labelPt) * 1000) / 1000,
      h: Math.round(labelHeight(GRID_METRICS.labelPt, wrappedText) * 1000) / 1000,
    }
    const replaced = placeLabels(g).labels.get(e.id)
    if (replaced) e.label = { ...e.label, x: replaced.x, y: replaced.y }
    wrapped.push(e.id)
  }
  return { ...g, labelTurnRoomSlid: slid, labelTurnRoomWrapped: wrapped }
}

export async function layout(graph, { engine, ...opts } = {}) {
  const bad = validateGraph(graph)
  if (bad.length) throw new Error(`diagram graph is not layable: ${bad.map((f) => `${f.rule} (${f.detail})`).join("; ")}`)
  const eng = getEngine(engine)
  const geo = await eng.layout(graph, opts)
  const wrong = validateGeometry(geo, graph)
  if (wrong.length) throw new Error(`engine "${eng.name}" returned unusable geometry: ${wrong.map((f) => `${f.rule} (${f.detail})`).join("; ")}`)
  return { engine: eng.name, engineVersion: eng.version ?? "", unit: GEOMETRY_UNIT, ...geo }
}


export const GRID_METRICS = {
  zoneGap: 0.24,
  zoneW: 2.4,
  titleH: 0.52,
  itemH: 0.36,
  itemPitch: 0.46,
  itemInset: 0.16,
  flowPitch: 0.3,
  flowTop: 0.28,
  labelPt: 9,
}

export const LABEL_TURN_ROOM_IN = GRID_METRICS.zoneGap

export function labelWidth(text, pt = GRID_METRICS.labelPt) {
  return Math.max(0.5, textWidth(text, pt))
}

export function textWidth(text, pt = GRID_METRICS.labelPt) {
  const longest = labelLines(text).reduce((n, line) => Math.max(n, line.length), 0)
  return (longest * pt * 0.55) / 72
}

export const ITEM_LABEL_PT = 10

export const ITEM_LABEL_INSET = 0.06

export const TYPE_TOKEN_PT = 8

export function itemNameLines(item) {
  const [name = "", ...rest] = labelLines(itemText(item))
  return { name, explain: rest.join(" ").trim() }
}

export function explainPt(text, boxW, pt = ITEM_LABEL_PT - 1) {
  if (!text) return null
  return textWidth(text, pt) <= boxW ? pt : null
}

export function labelLines(text) {
  return String(text).split(/\r?\n|\\n/)
}

export function labelHeight(pt = GRID_METRICS.labelPt, text = null) {
  const lines = text === null ? 1 : Math.max(1, labelLines(text).length)
  return (pt * 1.35 * lines) / 72
}


export const LABEL_BUDGET_FRACTION = 0.25

export function labelBudget(frame = FRAME_A13, fraction = LABEL_BUDGET_FRACTION) {
  return frame.w * fraction
}

export const LABEL_BUDGET = labelBudget()

export function wrapLabel(text, maxW = LABEL_BUDGET, pt = GRID_METRICS.labelPt) {
  const words = String(text).split(" ")
  const lines = []
  let cur = null
  for (const w of words) {
    const next = cur === null ? w : `${cur} ${w}`
    if (cur !== null && w !== "" && labelWidth(next, pt) > maxW) { lines.push(cur); cur = w } else cur = next
  }
  if (cur !== null) lines.push(cur)
  return lines.join("\n")
}

export function labelOverflow(text, maxW = LABEL_BUDGET, pt = GRID_METRICS.labelPt) {
  let worst = 0
  for (const line of labelLines(wrapLabel(text, maxW, pt))) {
    worst = Math.max(worst, labelWidth(line, pt) - maxW)
  }
  return Math.max(0, worst)
}

export const gridEngine = {
  name: "grid",
  version: DIAGRAM_LAYOUT_VERSION,
  layout(graph) {
    const M = GRID_METRICS
    const idx = new Map(graph.zones.map((z, i) => [z.id, i]))
    const tallest = Math.max(...graph.zones.map((z) => z.items.length))
    const zoneH = M.titleH + tallest * M.itemPitch + 0.12
    const zones = [], items = []
    graph.zones.forEach((z, i) => {
      const x = i * (M.zoneW + M.zoneGap)
      zones.push({
        id: z.id, label: z.label, x, y: 0, w: M.zoneW, h: zoneH,
        ...(typeof z.tag === "string" && z.tag ? { tag: z.tag } : {}),
        ...(typeof z.status === "string" && z.status ? { status: z.status } : {}),
        ...(typeof z.change === "string" && z.change ? { change: z.change } : {}),
      })
      z.items.forEach((it, j) => {
        const kind = itemType(it)
        const chg = it && typeof it === "object" && typeof it.change === "string" ? it.change : ""
        const st = it && typeof it === "object" && typeof it.status === "string" ? it.status : ""
        const iid = itemId(it)
        items.push({
          zone: z.id, text: itemText(it), ...(kind ? { type: kind } : {}), ...(chg ? { change: chg } : {}),
          ...(st ? { status: st } : {}), ...(iid ? { id: iid } : {}),
          x: x + M.itemInset, y: M.titleH + j * M.itemPitch, w: M.zoneW - M.itemInset * 2, h: M.itemH,
        })
      })
    })
    const flows = graph.flows ?? []
    const edges = flows.map((f, i) => {
      const zoneOf = (ref) => {
        const at = resolveEndpoint(graph, ref)
        return at ? idx.get(at.zone.id) : idx.get(ref)
      }
      const from = zoneOf(f.from), to = zoneOf(f.to)
      const fromX = from * (M.zoneW + M.zoneGap) + M.zoneW
      const toX = to * (M.zoneW + M.zoneGap)
      const y = zoneH + M.flowTop + i * M.flowPitch
      const backward = to < from
      const runW = Math.max(0.1, toX - fromX)
      const lw = Math.max(0.6, Math.abs(toX - fromX))
      const lh = labelHeight()
      return {
        id: f.id ?? `e${i}`,
        points: backward ? [[fromX, y], [toX, y]] : [[fromX, y], [fromX + runW, y]],
        label: { text: f.label, x: Math.min(fromX, toX), y: y - 0.22, w: lw, h: lh },
        ...(f.dashed ? { dashed: true } : {}),
        ...(typeof f.change === "string" && f.change ? { change: f.change } : {}),
        ...(typeof f.status === "string" && f.status ? { status: f.status } : {}),
        ...(f.zone === true ? { zone: true } : {}),
      }
    })
    const w = graph.zones.length * M.zoneW + (graph.zones.length - 1) * M.zoneGap
    const h = zoneH + (flows.length ? M.flowTop + flows.length * M.flowPitch : 0)
    return { canvas: { w: Math.round(w * 1000) / 1000, h: Math.round(h * 1000) / 1000 }, zones, items, edges }
  },
}
registerEngine(gridEngine)


export const SAMPLE_PX_IN = 0.004383
export const TYPE_ALIGNED_CAP_PX = { zoneTitle: 16, routeLabel: 15, itemLabel: 15, legend: 13 }

export function capPxToPt(px) {
  return Math.round((px * SAMPLE_PX_IN / CAP_TO_PT) * 72 * 100) / 100
}

export function typeAlignedArmed(env = process.env) {
  return env.JQIT_DIAGRAM_TYPE_ALIGNED === "1"
}

export function typePt(cls, env = process.env) {
  const today = { zoneTitle: 12, routeLabel: ROUTE_LABEL_PT, itemLabel: ITEM_LABEL_PT, legend: COLUMN_METRICS.pt }
  if (!(cls in today)) throw new Error(`typePt: unknown class "${cls}"`)
  return typeAlignedArmed(env) ? capPxToPt(TYPE_ALIGNED_CAP_PX[cls]) : today[cls]
}

export const ROUTE_LABEL_PT = 9

export const TYPE_FLOOR_CAP_IN = 0.0526

export const CAP_TO_PT = 0.72

export const TYPE_FLOOR_PT = Math.round((TYPE_FLOOR_CAP_IN / CAP_TO_PT) * 72 * 100) / 100

export const SHIPPED_FIT_BOUND_PT = 8

export const DRAW_OPS = ["rect", "text", "polyline", "arrow"]


function segIsHorizontal(p1, p2) { return Math.abs(p2[1] - p1[1]) <= Math.abs(p2[0] - p1[0]) }

export function nearestSegment(points, at) {
  let best = Infinity, horizontal = true, mid = at
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1]
    const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    const d = Math.hypot(c[0] - at[0], c[1] - at[1])
    if (d < best) { best = d; horizontal = segIsHorizontal(a, b); mid = c }
  }
  return { horizontal, mid, distance: best }
}

const boxesOverlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

export function headBoxIn(edge, env = process.env) {
  const pts = edge?.points ?? []
  if (pts.length < 2) return null
  const [x1, y1] = pts[pts.length - 2]
  const [x2, y2] = pts[pts.length - 1]
  const mult = edge.zone === true && zoneFlowStrokeArmed(env) ? ZONE_FLOW_STROKE_MULT : 1
  const setback = headSetbackIn(mult)
  const halfW = ROUTE_HEAD_HALF_W * mult
  if (Math.abs(y2 - y1) < 1e-9 && Math.abs(x2 - x1) >= 1e-9) {
    const dir = Math.sign(x2 - x1)
    const xNear = x2 - dir * setback
    return { x: Math.min(x2, xNear), y: y2 - halfW, w: setback, h: halfW * 2 }
  }
  if (Math.abs(x2 - x1) < 1e-9 && Math.abs(y2 - y1) >= 1e-9) {
    const dir = Math.sign(y2 - y1)
    const yNear = y2 - dir * setback
    return { x: x2 - halfW, y: Math.min(y2, yNear), w: halfW * 2, h: setback }
  }
  return null
}


export const WALL_INK_CLEARANCE_IN = 1 / 72

const WALL_CLEARANCE_MARGIN_IN = 0.001

function besideArrowCandidateAt(e, seg, lw, lh, geo, ownZones, dx, env) {
  const midX = (seg.ax + seg.bx) / 2 + dx
  const box = { x: midX - lw / 2, y: seg.ay - lh / 2, w: lw, h: lh }
  const plate = {
    x: box.x - LABEL_PLATE_PAD_X, y: box.y - LABEL_PLATE_PAD_Y,
    w: box.w + LABEL_PLATE_PAD_X * 2, h: labelPlateH(box.h),
  }
  const overhangStart = Math.round(Math.max(0, seg.ax - plate.x) * 1000) / 1000
  const overhangEnd = Math.round(Math.max(0, plate.x + plate.w - seg.bx) * 1000) / 1000
  const head = headBoxIn(e, env)
  const headClearance = head
    ? Math.round(Math.max(head.x - (plate.x + plate.w), plate.x - (head.x + head.w)) * 1000) / 1000
    : null
  const hitsHead = head ? overlapArea(plate, head) > 0 : false
  const hitsOtherStroke = (geo.edges ?? []).some((o) => {
    if (o.id === e.id) return false
    const pts = o.points ?? []
    for (let i = 1; i < pts.length; i++) {
      if (segmentEntersRect(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], plate)) return true
    }
    return false
  })
  const hitsForeignZone = (geo.zones ?? []).some((z) => !ownZones.has(z.id) && overlapArea(plate, z) > 0)
  let wallHit = null
  for (const z of geo.zones ?? []) {
    const outer = { x: z.x - WALL_INK_CLEARANCE_IN, y: z.y - WALL_INK_CLEARANCE_IN, w: z.w + WALL_INK_CLEARANCE_IN * 2, h: z.h + WALL_INK_CLEARANCE_IN * 2 }
    const inner = { x: z.x + WALL_INK_CLEARANCE_IN, y: z.y + WALL_INK_CLEARANCE_IN, w: Math.max(0, z.w - WALL_INK_CLEARANCE_IN * 2), h: Math.max(0, z.h - WALL_INK_CLEARANCE_IN * 2) }
    if (overlapArea(plate, outer) <= 0) continue
    const clear = plate.x >= inner.x && plate.y >= inner.y && plate.x + plate.w <= inner.x + inner.w && plate.y + plate.h <= inner.y + inner.h
    if (!clear) {
      const leftTargetX = z.x - WALL_INK_CLEARANCE_IN - WALL_CLEARANCE_MARGIN_IN - plate.w
      const rightTargetX = z.x + z.w + WALL_INK_CLEARANCE_IN + WALL_CLEARANCE_MARGIN_IN
      const dxLeft = leftTargetX - plate.x
      const dxRight = rightTargetX - plate.x
      wallHit = { dx: Math.abs(dxLeft) <= Math.abs(dxRight) ? dxLeft : dxRight }
      break
    }
  }
  return {
    fits: !hitsHead && !hitsOtherStroke && !hitsForeignZone && !wallHit,
    box, overhangStart, overhangEnd, headClearance,
    onlyWallHit: !hitsHead && !hitsOtherStroke && !hitsForeignZone && !!wallHit,
    wallHit,
  }
}

export function besideArrowCandidate(e, seg, lw, lh, geo, ownZones, env = process.env) {
  if (!seg.horizontal) return { fits: false, box: null, overhangStart: null, overhangEnd: null, headClearance: null }
  const first = besideArrowCandidateAt(e, seg, lw, lh, geo, ownZones, 0, env)
  if (first.fits || !first.onlyWallHit) return { ...first, onlyWallHit: undefined, wallHit: undefined }
  const nudged = besideArrowCandidateAt(e, seg, lw, lh, geo, ownZones, first.wallHit.dx, env)
  const chosen = nudged.fits ? nudged : first
  return { ...chosen, onlyWallHit: undefined, wallHit: undefined }
}

export function zoneNameBox(zone) {
  return { x: zone.x + 0.08, y: zone.y + 0.05, w: Math.max(0, zone.w - 0.16), h: 0.22 }
}

export const BAND_STANDOFF_RATIO = 0.5

function itemHeightIn(geo, zone) {
  let h = Infinity
  for (const it of geo.items ?? []) if (it.zone === zone.id && it.h < h) h = it.h
  return Number.isFinite(h) ? h : 0
}

export function zoneSubtitleH(zone) {
  return typeof zone?.subtitle === "string" && zone.subtitle.trim().length > 0
    ? labelHeight(typePt("itemLabel"), zone.subtitle)
    : 0
}

export function titleBandOf(geo, zone) {
  let top = Infinity
  for (const it of geo.items ?? []) if (it.zone === zone.id && it.y < top) top = it.y
  if (!Number.isFinite(top)) return 0
  const gap = Math.max(0, Math.min(top - zone.y, zone.h))
  return Math.max(0, gap - itemHeightIn(geo, zone) * BAND_STANDOFF_RATIO - zoneSubtitleH(zone))
}

export function bandStandoffs(geo) {
  const out = []
  for (const z of geo.zones ?? []) {
    const ih = itemHeightIn(geo, z)
    if (ih <= 0) continue
    let top = Infinity
    for (const it of geo.items ?? []) if (it.zone === z.id && it.y < top) top = it.y
    const gap = Math.max(0, Math.min(top - z.y, z.h))
    const want = ih * BAND_STANDOFF_RATIO + zoneSubtitleH(z)
    const got = gap - titleBandOf(geo, z)
    if (got < want - 1e-9) out.push({ zone: z.id, want: Math.round(want * 1000) / 1000, got: Math.round(got * 1000) / 1000 })
  }
  return out
}

export function routeSegments(points) {
  const out = []
  const p = points ?? []
  for (let i = 0; i < p.length - 1; i++) {
    const [ax, ay] = p[i], [bx, by] = p[i + 1]
    const horizontal = Math.abs(ay - by) < 1e-9
    out.push({ i, ax, ay, bx, by, horizontal, len: Math.abs(bx - ax) + Math.abs(by - ay) })
  }
  return out
}

export function anchorSegment(points, { travelMin = 0.3, labelW = null, lead = labelLeadIn() } = {}) {
  const segs = routeSegments(points)
  if (!segs.length) return null
  const first = segs.find((s) => s.len >= travelMin) ?? segs.reduce((a, b) => (b.len > a.len ? b : a))

  if (labelW == null || rotatedLabelOffsetIn() === null) return first
  const need = labelW + lead * 2
  if (first.len + 1e-9 >= need) return first
  const longest = segs.reduce((a, b) => (b.len > a.len ? b : a))
  return longest.len + 1e-9 >= need ? longest : first
}

function destinationAnchorSegment(points, { travelMin = 0.3 } = {}) {
  const segs = routeSegments(points)
  if (!segs.length) return null
  return [...segs].reverse().find((s) => s.len >= travelMin) ?? segs.reduce((a, b) => (b.len > a.len ? b : a))
}

export const LABEL_LEAD = 0.12

export const ROTATED_LABEL_OFFSET_IN = 0.0095

export const ROTATED_LABEL_DEGREES = 90

export function rotatedLabelOffsetIn(env = process.env) {
  const raw = env.JQIT_DIAGRAM_ROTATED_LABELS
  if (raw === "1") return ROTATED_LABEL_OFFSET_IN
  if (typeof raw !== "string" || raw.trim() === "") return null
  const v = Number(raw)
  return Number.isFinite(v) && v > 0 ? v : null
}

export const LABEL_STEP_GAP = 0.02

export const LABEL_PLATE_PAD_X = 0.03

export const LABEL_PLATE_PAD_Y = 0.02
export const LABEL_PLATE_MIN_H = 0.16

export function labelPlateH(h) {
  return Math.max(LABEL_PLATE_MIN_H, h) + LABEL_PLATE_PAD_Y * 2
}

export const ROUTE_HEAD_HALF_W = ((2 / 72) * 5) / 2

export function labelFitsRun(labelW, labelH, seg, lead = labelLeadIn()) {
  if (!seg) return false
  if (!seg.horizontal) return rotatedLabelOffsetIn() !== null && labelW + lead * 2 <= seg.len + 1e-9
  return labelW + lead * 2 <= seg.len + 1e-9
}

export function runResidual(points, labelPlateW) {
  const seg = anchorSegment(points)
  if (!seg || !seg.horizontal) return null
  const chip = chipOnRun(points) ? chipMetrics().size : 0
  return seg.len - labelPlateW - chip - ROUTE_HEAD_HALF_W * 2
}

export function labelRunResidual(geo, { floor = LABEL_RUN_RESIDUAL_IN } = {}) {
  const out = []
  const { labels } = placeLabels(geo)
  for (const e of geo.edges ?? []) {
    if (!e.label) continue
    const placed = labels.get(e.id)
    if (placed?.onLine !== true) continue
    const residual = runResidual(e.points, placed.w + LABEL_PLATE_PAD_X * 2)
    if (residual !== null && residual < floor - 1e-9) out.push({ id: e.id, residual: Math.round(residual * 1000) / 1000 })
  }
  return out
}

function zoneBorderRing(zone, bandH, t = LABEL_LEAD) {
  const bx = zone.x, by = zone.y + bandH, bw = zone.w, bh = Math.max(0, zone.h - bandH)
  if (bw <= 0 || bh <= 0) return []
  const tw = Math.min(t, bw / 2), th = Math.min(t, bh / 2)
  return [
    { x: bx, y: by, w: bw, h: th, weight: 1 },
    { x: bx, y: by + bh - th, w: bw, h: th, weight: 1 },
    { x: bx, y: by + th, w: tw, h: Math.max(0, bh - th * 2), weight: 1 },
    { x: bx + bw - tw, y: by + th, w: tw, h: Math.max(0, bh - th * 2), weight: 1 },
  ]
}

function flowOwnZoneIds(geo, edge) {
  const pts = edge?.points ?? []
  const own = new Set()
  if (!pts.length) return own
  const eps = 1e-6
  const inside = (pt, z) =>
    pt[0] >= z.x - eps && pt[0] <= z.x + z.w + eps && pt[1] >= z.y - eps && pt[1] <= z.y + z.h + eps
  for (const end of [pts[0], pts[pts.length - 1]]) {
    for (const z of geo.zones ?? []) if (inside(end, z)) own.add(z.id)
  }
  return own
}

export function placeLabels(geo, { gap = LABEL_STEP_GAP, zonePenalty = 0.15, lead = labelLeadIn() } = {}) {
  const zoneBoxes = []
  for (const z of geo.zones ?? []) {
    const bandH = titleBandOf(geo, z)
    if (bandH > 0) {
      zoneBoxes.push({ x: z.x, y: z.y, w: z.w, h: bandH, weight: 2, zone: z.id, part: "name" })
      zoneBoxes.push({ x: z.x, y: z.y + bandH, w: z.w, h: Math.max(0, z.h - bandH), weight: zonePenalty, zone: z.id, part: "body" })
    } else {
      zoneBoxes.push({ x: z.x, y: z.y, w: z.w, h: z.h, weight: zonePenalty, zone: z.id, part: "body" })
    }
    for (const ring of zoneBorderRing(z, bandH)) zoneBoxes.push(ring)
  }
  for (const it of geo.items ?? []) zoneBoxes.push({ x: it.x, y: it.y, w: it.w, h: it.h, weight: 1 })
  const placedLabels = []
  const out = new Map()
  const unplaced = []
  const besideArrowShortfall = []

  for (const e of geo.edges ?? []) {
    if (!e.label) continue
    let lw = e.label.w, lh = e.label.h
    let labelText = e.label.text
    const anchor = [e.label.x + lw / 2, e.label.y + lh / 2]
    const { horizontal, mid } = nearestSegment(e.points ?? [[0, 0], [0, 0]], anchor)
    const ownZones = flowOwnZoneIds(geo, e)

    const seg = anchorSegment(e.points, { labelW: lw, lead })
    let onLine = seg ? labelFitsRun(lw, lh, seg, lead) && e.label.offLine !== true : false

    if (!onLine && seg && e.label.offLine !== true && labelBesideArrowArmed()) {
      let rescueSeg = seg
      if (chipNearestSourceArmed()) {
        const chipBox = chipCandidates(e.points)[0]
        if (chipBox) {
          const midX = (seg.ax + seg.bx) / 2
          const sourcePlate = {
            x: midX - lw / 2 - LABEL_PLATE_PAD_X, y: seg.ay - lh / 2 - LABEL_PLATE_PAD_Y,
            w: lw + LABEL_PLATE_PAD_X * 2, h: labelPlateH(lh),
          }
          if (overlapArea(sourcePlate, chipBox) > 0) {
            const dest = destinationAnchorSegment(e.points)
            if (dest && dest.i !== seg.i) rescueSeg = dest
          }
        }
      }
      const attempts = [{ text: e.label.text, w: lw, h: lh }]
      const wrapped = wrapLabelQualifier(e.label.text)
      if (wrapped) {
        const pt = (lh * 72) / 1.35
        const wLw = labelWidth(wrapped, pt)
        if (wLw < lw) attempts.push({ text: wrapped, w: wLw, h: labelHeight(pt, wrapped) })
      }
      let rescue = null
      for (const a of attempts) {
        const cand = besideArrowCandidate(e, rescueSeg, a.w, a.h, geo, ownZones)
        if (!rescue || (cand.fits && !rescue.fits)) rescue = { ...cand, text: a.text, w: a.w, h: a.h }
      }
      if (rescue?.fits) {
        lw = rescue.w
        lh = rescue.h
        labelText = rescue.text
        onLine = true
        placedLabels.push({ ...rescue.box })
        out.set(e.id, {
          ...rescue.box, text: labelText, resolved: true, onLine: true, rotated: false,
          besideArrow: { overhangStart: rescue.overhangStart, overhangEnd: rescue.overhangEnd, headClearance: rescue.headClearance },
        })
        continue
      }
      besideArrowShortfall.push({ id: e.id, overhangStart: rescue.overhangStart, overhangEnd: rescue.overhangEnd, headClearance: rescue.headClearance })
    }
    const alongCandidates = []
    if (onLine) {
      const dir = seg.horizontal ? Math.sign(seg.bx - seg.ax) : Math.sign(seg.by - seg.ay)
      const along = seg.horizontal ? lw : lh
      const room = seg.len - along - lead * 2
      const step = Math.max(0.12, room / 3)
      const midD = room / 2
      const offsets = [midD]
      for (let k = step; midD - k >= -1e-9 || midD + k <= room + 1e-9; k += step) {
        if (midD - k >= -1e-9) offsets.push(midD - k)
        if (midD + k <= room + 1e-9) offsets.push(midD + k)
      }
      for (const end of [0, room]) if (!offsets.some((d) => Math.abs(d - end) < 1e-9)) offsets.push(end)
      for (const d of offsets) {
        const t = lead + along / 2 + d
        alongCandidates.push(seg.horizontal
          ? { x: seg.ax + dir * t - lw / 2, y: seg.ay - lh / 2, w: lw, h: lh, onLine: true }
          : { x: seg.ax - lw / 2, y: seg.ay + dir * t - lh / 2, w: lw, h: lh, onLine: true })
      }
    }

    const steps = horizontal
      ? [-(lh + gap), lh + gap, -(lh * 2 + gap * 2), lh * 2 + gap * 2, -(lh * 3 + gap * 3), lh * 3 + gap * 3]
      : [-(lw / 2 + gap), lw / 2 + gap, -(lw + gap * 2), lw + gap * 2]
    const stepped = steps.map((d) => horizontal
      ? { x: mid[0] - lw / 2, y: mid[1] - lh / 2 + d, w: lw, h: lh }
      : { x: mid[0] - lw / 2 + d, y: mid[1] - lh / 2, w: lw, h: lh })
    const penalty = (c) => {
      let p = 0
      for (const L of placedLabels) p += overlapArea(c, L)
      for (const z of zoneBoxes) p += overlapArea(c, z) * z.weight
      return p
    }
    const hardPenalty = (c) => {
      let p = 0
      for (const L of placedLabels) p += overlapArea(c, L)
      for (const z of zoneBoxes) if (z.weight >= 2) p += overlapArea(c, z)
      return p
    }
    let alongBest = null, alongHard = Infinity
    for (const c of alongCandidates) {
      const h = hardPenalty(c)
      if (h < alongHard - 1e-9) { alongBest = c; alongHard = h }
    }
    const secondaryHardPenalty = (c) => {
      let p = 0
      for (const z of zoneBoxes) if (z.weight === 1) p += overlapArea(c, z)
      return p
    }
    const candidates = alongBest ? [alongBest, ...stepped] : [...stepped]
    const foreignZonePenalty = (c) => {
      let p = 0
      for (const z of zoneBoxes) if (z.part === "body" && !ownZones.has(z.zone)) p += overlapArea(c, z)
      return p
    }
    const strandedPenalty = (c) => {
      if (!ownZoneBiasArmed() || ownZones.size !== 1) return 0
      const zid = [...ownZones][0]
      const z = (geo.zones ?? []).find((zz) => zz.id === zid)
      if (!z) return 0
      const outside = c.x < z.x - 1e-6 || c.y < z.y - 1e-6 || c.x + c.w > z.x + z.w + 1e-6 || c.y + c.h > z.y + z.h + 1e-6
      return outside ? 1 : 0
    }
    let best = candidates[0], bestP = Infinity, bestHard = Infinity, bestForeign = Infinity, bestSecondary = Infinity
    for (const c of candidates) {
      const h = hardPenalty(c)
      const fz = foreignZonePenalty(c) + strandedPenalty(c)
      const h2 = secondaryHardPenalty(c)
      const p = penalty(c)
      const better = h < bestHard - 1e-9
        || (h < bestHard + 1e-9 && fz < bestForeign - 1e-9)
        || (h < bestHard + 1e-9 && fz < bestForeign + 1e-9 && h2 < bestSecondary - 1e-9)
        || (h < bestHard + 1e-9 && fz < bestForeign + 1e-9 && h2 < bestSecondary + 1e-9 && p < bestP - 1e-9)
      if (better) { best = c; bestP = p; bestHard = h; bestForeign = fz; bestSecondary = h2 }
    }
    const hitsLabel = placedLabels.some((L) => boxesOverlap(best, L))
    if (hitsLabel) unplaced.push(e.id)
    placedLabels.push({ ...best })
    const rotated = best.onLine === true && seg ? seg.horizontal === false : false
    out.set(e.id, { ...best, text: labelText, resolved: !hitsLabel, onLine: best.onLine === true, rotated, seg })
  }
  alignBundles(out, { gap, forbidden: (geo.zones ?? []).map((z) => zoneNameBox(z)) })
  for (const L of out.values()) delete L.seg
  return { labels: out, unplaced, ...(besideArrowShortfall.length ? { besideArrowShortfall } : {}) }
}

export function alignBundles(labels, { gap = 0.05, channel = 1.2, minOverlap = 0.5, forbidden = [] } = {}) {
  const entries = [...labels.entries()].filter(([, L]) => L.seg)
  const used = new Set()
  for (const [id, L] of entries) {
    if (used.has(id)) continue
    const group = [[id, L]]
    for (const [id2, L2] of entries) {
      if (id2 === id || used.has(id2)) continue
      const a = L.seg, b = L2.seg
      if (a.horizontal !== b.horizontal) continue
      const coordA = a.horizontal ? a.ay : a.ax, coordB = b.horizontal ? b.ay : b.ax
      if (Math.abs(coordA - coordB) > channel) continue
      const spanA = a.horizontal ? [Math.min(a.ax, a.bx), Math.max(a.ax, a.bx)] : [Math.min(a.ay, a.by), Math.max(a.ay, a.by)]
      const spanB = b.horizontal ? [Math.min(b.ax, b.bx), Math.max(b.ax, b.bx)] : [Math.min(b.ay, b.by), Math.max(b.ay, b.by)]
      if (Math.min(spanA[1], spanB[1]) - Math.max(spanA[0], spanB[0]) < minOverlap) continue
      group.push([id2, L2])
    }
    if (group.length < 2) continue
    for (const [gid] of group) used.add(gid)
    const horizontal = L.seg.horizontal
    const prefs = group.map(([, G]) => (horizontal ? G.x : G.y)).sort((a, b) => a - b)
    const target = prefs[Math.floor(prefs.length / 2)]
    for (const [gid, G] of group) {
      const moved = horizontal ? { ...G, x: target } : { ...G, y: target }
      const clashes = [...labels.entries()].some(([oid, O]) => oid !== gid && boxesOverlap(moved, O)) ||
        forbidden.some((F) => overlapArea(moved, F) > 0)
      if (!clashes) labels.set(gid, moved)
    }
  }
  return labels
}

export function drawnExtent(geo, labels = null) {
  const placed = labels ?? placeLabels(geo).labels
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  const grow = (x, y, w = 0, h = 0) => { minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x + w); maxY = Math.max(maxY, y + h) }
  for (const z of geo.zones ?? []) grow(z.x, z.y, z.w, z.h)
  for (const it of geo.items ?? []) grow(it.x, it.y, it.w, it.h)
  for (const e of geo.edges ?? []) for (const [x, y] of e.points ?? []) grow(x, y)
  for (const b of placed.values()) grow(b.x, b.y, b.w, b.h)
  if (!Number.isFinite(minX)) return { x: 0, y: 0, w: geo.canvas?.w ?? 0, h: geo.canvas?.h ?? 0 }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
}

export function bandGeometry(band, rowExtent, metrics = GRID_METRICS) {
  const items = Array.isArray(band?.items) ? band.items : []
  const hasTitle = typeof band?.title === "string" && band.title.trim().length > 0
  const containerX = rowExtent.x
  const containerW = Math.max(0.1, rowExtent.w)
  const hasSubtitle = hasTitle && typeof band?.subtitle === "string" && band.subtitle.trim().length > 0
  const gap = metrics.zoneGap
  const inset = metrics.itemInset
  const standoff = metrics.itemH * BAND_STANDOFF_RATIO
  const baseTitleH = hasTitle ? labelHeight(12) : 0
  const subtitleH = hasSubtitle ? labelHeight(typePt("itemLabel"), band.subtitle) : 0
  const titleH = hasTitle ? baseTitleH + subtitleH + BAND_HEADER_PAD : 0
  const itemTop = titleH + standoff
  const n = items.length
  const itemW = n > 0 ? Math.max(0.1, (containerW - inset * 2 - (n - 1) * gap) / n) : 0
  const boxes = items.map((text, i) => ({ text, x: containerX + inset + i * (itemW + gap), y: itemTop, w: itemW, h: metrics.itemH }))
  const bandH = itemTop + metrics.itemH + standoff
  return {
    hasTitle,
    hasSubtitle,
    baseTitleH,
    subtitleH,
    titleH, gap, boxes,
    inset, standoff,
    containerX, containerW,
    bandH,
    growth: bandH + gap,
  }
}

export const BAND_OUTER_GAP = GRID_METRICS.zoneGap

export const BAND_HEADER_PAD = 0.007

export const DIAGRAM_TITLE_CLEARANCE_IN = 0.85175

function shiftOpY(op, dy) {
  const out = { ...op }
  if (typeof out.y === "number") out.y += dy
  if (Array.isArray(out.points)) out.points = out.points.map(([x, y]) => [x, y + dy])
  if (Array.isArray(out.at)) out.at = [out.at[0], out.at[1] + dy]
  if (Array.isArray(out.from)) out.from = [out.from[0], out.from[1] + dy]
  return out
}

function bandPointerPath(from, to) {
  const bend = [from[0], to[1]]
  if (Math.abs(bend[0] - to[0]) < 1e-9) return { points: [from, to], headFrom: from }
  return { points: [from, bend, to], headFrom: bend }
}

export function toDrawOps(geo, { frame = FRAME_A13, style = {}, notes = null, column = null, keyBy = null, annotation = null, brand = "" } = {}) {
  column = column ?? columnOf(geo)
  const noteList = notes ? [...notes].filter((n) => n && n.text) : []
  const legend = statusLegend(geo)
  const fills = changeLegend(geo)
  const flowFillsRaw = flowChangeLegend(geo)
  const legendTrivial = legend.length === 0 && fills.length === 0 && noteList.length === 0 &&
    flowFillsRaw.length === 1 && flowFillsRaw[0].change === "existing" && !flowFillsRaw[0].dashed
  const flowFills = legendTrivial ? [] : flowFillsRaw
  const arrangement = annotation ?? (geo?.annotation === "bottom" ? "bottom" : "side")
  const keying = keyBy ?? (geo?.keyBy === "id" ? "id" : "number")
  const hasAnnotation = noteList.length || legend.length || fills.length || flowFills.length
  const cardList = [
    ...legend.map((L) => ({ id: L.id, family: "status", n: null, text: L.label, letter: L.letter, fill: L.fill })),
    ...fills.map((L) => ({ id: L.id, family: "fill", n: null, text: L.label, fill: L.fill, line: L.line })),
    ...flowFills.map((L) => ({ id: L.id, family: "flow-fill", n: null, text: `${L.label} flow`, fill: L.ink, line: L.ink, dashed: L.dashed })),
    ...noteList.map((n) => ({ id: n.id, family: "note", n: null, text: n.text })),
  ]
  const bandFit = (hasAnnotation && arrangement === "bottom") ? fitBand(cardList, frame.w, column) : null
  const bandMetrics = bandFit ? { ...column, w: bandFit.cardW } : column
  const bandH = Math.min(bandFit ? bandFit.height : 0, frame.h * MAX_BAND_FRACTION)
  const reserve = (hasAnnotation && arrangement === "side") ? column.w + column.gap : 0
  const drawFrame = {
    w: frame.w - reserve,
    h: frame.h - (bandH ? bandH + column.cardGap : 0),
  }
  const { labels, unplaced } = placeLabels(geo)
  const ext = drawnExtent(geo, labels)
  const fit = fitToFrame({ w: ext.w, h: ext.h }, drawFrame)
  const X = (x) => fit.ox + (x - ext.x) * fit.scale
  const Y = (y) => fit.oy + (y - ext.y) * fit.scale
  const S = (v) => v * fit.scale
  const pageGeo = {
    canvas: { w: frame.w, h: frame.h },
    zones: (geo.zones ?? []).map((z) => ({ ...z, x: X(z.x), y: Y(z.y), w: S(z.w), h: S(z.h) })),
    items: (geo.items ?? []).map((it) => ({ ...it, x: X(it.x), y: Y(it.y), w: S(it.w), h: S(it.h) })),
    edges: (geo.edges ?? []).map((e) => ({
      ...e,
      points: (e.points ?? []).map(([x, y]) => [X(x), Y(y)]),
      label: e.label ? { ...e.label, x: X(e.label.x), y: Y(e.label.y), w: S(e.label.w), h: S(e.label.h) } : e.label,
    })),
  }
  const pageLabels = new Map()
  for (const [id, L] of labels) pageLabels.set(id, { ...L, x: X(L.x), y: Y(L.y), w: S(L.w), h: S(L.h) })
  const idTexts = keying === "id" ? new Map((geo.edges ?? []).map((e) => [e.id, String(e.id)])) : null
  const chipIds = keying === "id" ? noteList.map((n) => n.id) : (geo.edges ?? []).map((e) => e.id)
  const allChips = placeAllChips(pageGeo, { noteIds: chipIds, labels: pageLabels, idTexts })
  const statusPlacement = allChips.status
  const s = {
    zoneFill: "FFFFFF", zoneLine: "C9CFD8", bandFill: "E4E8EE", itemFill: "FFFFFF",
    ink: "1F2430", muted: "5B6472", accent: "4C3FA8",
    routeInk: "1F2430",
    cardFill: "EEF1FB", cardLine: "C9CFD8", chipFill: "4C3FA8", chipLine: "4C3FA8", chipInk: "FFFFFF",
    ...style,
  }
  const ops = []
  const hasName = typeof geo.title === "string" && geo.title.trim()
  const titleText = hasName ? [brand, geo.title].filter((t) => typeof t === "string" && t.trim()).join(" ") : ""
  if (titleText) {
    const titlePt = typeAtScale(18, fit.scale)
    const titleH = Math.max(titlePt * 1.35 / 72, 0.01)
    if (fit.oy >= titleH + DIAGRAM_TITLE_CLEARANCE_IN) {
      ops.push({
        op: "text", role: "diagram-title", id: "diagram-title", text: titleText,
        x: 0, y: fit.oy - DIAGRAM_TITLE_CLEARANCE_IN - titleH, w: frame.w, h: titleH,
        pt: titlePt, bold: true, align: "centre", colour: s.ink,
      })
    }
  }
  const dropped = []
  for (const z of geo.zones ?? []) {
    const zc = z.change && CHANGE_FILLS[z.change] ? CHANGE_FILLS[z.change] : null
    ops.push({ op: "rect", role: "zone", id: z.id, x: X(z.x), y: Y(z.y), w: S(z.w), h: S(z.h), fill: zc ? zc.fill : s.zoneFill, line: zc ? zc.line : s.zoneLine })
    const bandH = titleBandOf(geo, z)
    const hasSubtitle = typeof z.subtitle === "string" && z.subtitle.trim().length > 0
    const subtitlePt = typeAtScale(typePt("itemLabel"), fit.scale)
    const subtitleH = hasSubtitle ? labelHeight(subtitlePt) : 0
    if (bandH > 0) ops.push({ op: "rect", role: "zone-band", id: z.id, x: X(z.x), y: Y(z.y), w: S(z.w), h: S(bandH) + subtitleH, fill: s.bandFill, line: s.bandFill })
    const nb = zoneNameBox(z)
    const titlePt = typeAtScale(typePt("zoneTitle"), fit.scale)
    const titleLineH = labelHeight(titlePt)
    const barY = bandH > 0 ? Y(z.y) : Y(z.y) + (nb.y - z.y)
    const barH = bandH > 0 ? S(bandH) + subtitleH : nb.h
    const blockH = titleLineH + subtitleH
    const blockTop = barY + (barH - blockH) / 2
    ops.push({ op: "text", role: "zone-label", id: z.id, text: z.label, x: X(z.x), y: blockTop, w: S(z.w), h: titleLineH, pt: titlePt, bold: true, align: "centre", colour: s.ink })
    if (hasSubtitle) {
      ops.push({ op: "text", role: "zone-subtitle", id: z.id, text: z.subtitle, x: X(z.x), y: blockTop + titleLineH, w: S(z.w), h: subtitleH, pt: subtitlePt, align: "centre", colour: s.muted })
    }
    if (z.status && STATUS_CHIPS[z.status]) {
      const sb = statusPlacement.chips.get(z.id)
      if (sb) {
        ops.push({ op: "rect", role: "status-chip-plate", id: z.id, x: sb.x, y: sb.y, w: sb.w, h: sb.h, radius: chipRadius(sb), fill: STATUS_CHIPS[z.status].fill, line: STATUS_CHIPS[z.status].fill })
        ops.push({ op: "text", role: "status-chip", id: z.id, text: STATUS_CHIPS[z.status].letter, x: sb.x, y: sb.y, w: sb.w, h: sb.h, pt: CHIP_METRICS.pt, align: "centre", colour: "FFFFFF" })
      }
    }
    if (typeof z.tag === "string" && z.tag) {
      ops.push({ op: "text", role: "zone-tag", id: z.id, text: z.tag, x: X(z.x) + (nb.x - z.x), y: Y(z.y) + (nb.y - z.y), w: S(z.w) - (z.w - nb.w), h: nb.h, pt: typeAtScale(10, fit.scale), bold: true, align: "right", colour: s.muted })
    }
  }
  for (const [i, it] of (geo.items ?? []).entries()) {
    const ic = it.change && CHANGE_FILLS[it.change] ? CHANGE_FILLS[it.change] : null
    ops.push({ op: "rect", role: "item", id: `item-${i}`, x: X(it.x), y: Y(it.y), w: S(it.w), h: S(it.h), fill: ic ? ic.fill : s.itemFill, line: ic ? ic.line : s.zoneLine })
    if (it.status && STATUS_CHIPS[it.status]) {
      const ib = statusPlacement.chips.get(`item-${i}`)
      if (ib) {
        ops.push({ op: "rect", role: "status-chip-plate", id: `item-${i}`, x: ib.x, y: ib.y, w: ib.w, h: ib.h, radius: chipRadius(ib), fill: STATUS_CHIPS[it.status].fill, line: STATUS_CHIPS[it.status].fill })
        ops.push({ op: "text", role: "status-chip", id: `item-${i}`, text: STATUS_CHIPS[it.status].letter, x: ib.x, y: ib.y, w: ib.w, h: ib.h, pt: CHIP_METRICS.pt, align: "centre", colour: "FFFFFF" })
      }
    }
    const { name, explain } = itemNameLines(it)
    const namePt = typeAtScale(typePt("itemLabel"), fit.scale)
    const wrappedName = wrapLabel(name, Math.max(0.1, S(it.w) - ITEM_LABEL_INSET * 2), namePt)
    const ePt = explainPt(explain, S(it.w))
    if (explain && ePt === null) dropped.push(`item-${i}`)
    if (!explain || ePt === null) {
      ops.push({ op: "text", role: "item-label", id: `item-${i}`, text: wrappedName, x: X(it.x), y: Y(it.y), w: S(it.w), h: S(it.h), pt: namePt, align: "centre", colour: s.ink })
    } else {
      const nameH = labelHeight(namePt, wrappedName)
      const eBand = labelHeight(typeAtScale(ePt, fit.scale))
      const top = Y(it.y) + (S(it.h) - nameH - eBand) / 2
      ops.push({ op: "text", role: "item-label", id: `item-${i}`, text: wrappedName, x: X(it.x), y: top, w: S(it.w), h: nameH, pt: namePt, align: "centre", colour: s.ink })
      ops.push({ op: "text", role: "item-explain", id: `item-${i}`, text: explain, x: X(it.x), y: top + nameH, w: S(it.w), h: eBand, pt: typeAtScale(ePt, fit.scale), align: "centre", colour: s.ink })
    }
  }
  const edgeChangeById = new Map((geo.edges ?? []).map((e) => [e.id, e.change]))
  const routeOps = [], labelOps = []
  for (const e of geo.edges ?? []) {
    const pts = (e.points ?? []).map(([x, y]) => [X(x), Y(y)])
    const dash = e.dashed ? { dashed: true } : {}
    const ink = CHANGE_INKS[e.change] ?? s.routeInk
    const thick = (zoneFlowStrokeArmed() && e.zone === true) ? { strokeMult: ZONE_FLOW_STROKE_MULT } : {}
    routeOps.push({ op: "polyline", role: "route", id: e.id, points: pts, colour: ink, ...dash, ...thick })
    routeOps.push({ op: "arrow", role: "route-head", id: e.id, at: pts[pts.length - 1], from: pts[pts.length - 2] ?? pts[0], colour: ink, ...dash, ...thick })
    const L = labels.get(e.id)
    if (L) {
      const rot = L.rotated === true ? { rotate: ROTATED_LABEL_DEGREES } : {}
      labelOps.push({ op: "rect", role: "route-label-plate", id: e.id, x: X(L.x) - 0.03, y: Y(L.y) - LABEL_PLATE_PAD_Y, w: S(L.w) + 0.06, h: labelPlateH(S(L.h)), fill: s.itemFill, line: s.itemFill, ...rot })
      labelOps.push({ op: "text", role: "route-label", id: e.id, text: L.text, x: X(L.x), y: Y(L.y), w: S(L.w), h: Math.max(0.16, S(L.h)), pt: typeAtScale(9, fit.scale), align: "centre", colour: s.muted, resolved: L.resolved, onLine: L.onLine === true, ...rot })
    }
  }
  const droppedConnectorLabels = []
  for (const c of geo.connectors ?? []) {
    const A = pageGeo.zones.find((z) => z.id === c.from), B = pageGeo.zones.find((z) => z.id === c.to)
    if (!A || !B) continue
    const from = [A.x + A.w / 2, A.y + A.h], to = [B.x + B.w / 2, B.y]
    const connId = `${c.from}-${c.to}`
    routeOps.push({ op: "polyline", role: "connector", id: connId, points: [from, to], colour: s.routeInk })
    routeOps.push({ op: "arrow", role: "connector-head", id: connId, at: to, from, colour: s.routeInk })
    if (typeof c.label === "string" && c.label.trim().length > 0) {
      const pt = typeAtScale(typePt("routeLabel"), fit.scale)
      const lw = S(labelWidth(c.label, typePt("routeLabel"))), lh = S(labelHeight(typePt("routeLabel"), c.label))
      const midY = (from[1] + to[1]) / 2
      const box = { x: from[0] + ROUTE_HEAD_HALF_W + LABEL_STEP_GAP, y: midY - lh / 2, w: lw, h: lh }
      const plate = { x: box.x, y: box.y - 0.02, w: box.w + LABEL_PLATE_PAD_X, h: Math.max(0.16, box.h) + 0.04 }
      const collidesName = pageGeo.zones.some((z) => overlapArea(plate, zoneNameBox(z)) > 0)
      if (collidesName) {
        droppedConnectorLabels.push({ id: connId, reason: "would overlap a zone's own name" })
      } else {
        labelOps.push({ op: "rect", role: "connector-label-plate", id: connId, ...plate, fill: s.itemFill, line: s.itemFill })
        labelOps.push({ op: "text", role: "connector-label", id: connId, text: c.label, x: box.x, y: box.y, w: box.w, h: Math.max(0.16, box.h), pt, align: "centre", colour: s.muted })
      }
    }
  }
  ops.push(...routeOps, ...labelOps)

  let overflow = [], unkeyed = [], unplacedIds = []
  if (noteList.length || legend.length || fills.length || flowFillsRaw.length) {
    const positional = numberChips(chipIds)
    const numbers = new Map(chipIds.map((id) => [id, flowNumber(id) ?? String(positional.get(id)).padStart(2, "0")]))
    const chipOverhang = CHIP_METRICS.size / 2
    const colX = frame.w - column.w - chipOverhang
    const ordered = cardList.map((c) => (c.family === "note" ? { ...c, n: numbers.get(c.id) } : c))
    const laid = arrangement === "bottom"
      ? layoutBottomBand(ordered, { x: 0, y: frame.h - bandH - CHIP_METRICS.size / 2, w: frame.w, h: bandH, metrics: { ...bandMetrics, legendCardW: legendBandWidth(ordered, frame.w, bandMetrics) } })
      : layoutSideColumn(ordered, { x: colX, y: 0, h: frame.h, metrics: column })
    overflow = laid.overflow

    const chipText = (b, n, role, id) => {
      ops.push({ op: "rect", role: `${role}-plate`, id, x: b.x, y: b.y, w: b.w, h: b.h, radius: chipRadius(b), fill: s.chipFill, line: s.chipLine })
      ops.push({ op: "text", role, id, text: String(n), x: b.x, y: b.y, w: b.w, h: b.h, pt: chipMetrics().pt, align: "centre", colour: s.chipInk })
    }

    const { chips: chipAt, unplaced: chipless } = allChips.notes
    const notedIds = new Set(noteList.map((n) => n.id))
    unkeyed = (keying === "id" ? allChips.ids.unplaced : chipless).filter((id) => notedIds.has(id))
    unplacedIds = keying === "id" ? allChips.ids.unplaced : [...chipless]
    for (const id of chipIds) {
      const at = chipAt.get(id)
      if (!at) continue
      chipText(at, numbers.get(id), "flow-chip", id)
    }
    for (const [eid, box] of allChips.ids.chips) {
      const chip = CHANGE_CHIPS[edgeChangeById.get(eid)]
      ops.push({ op: "rect", role: "flow-id-chip-plate", id: eid, x: box.x, y: box.y, w: box.w, h: box.h, radius: chipRadius(box), fill: chip?.fill ?? s.chipFill, line: chip?.fill ?? s.chipLine })
      ops.push({
        op: "text", role: "flow-id-chip", id: eid, text: eid,
        x: box.x, y: box.y, w: box.w, h: box.h, pt: ID_CHIP_METRICS.pt, align: "centre", colour: s.chipInk,
        ...(chip ? { outline: { colour: CHANGE_CHIP_OUTLINE.colour, pt: CHANGE_CHIP_OUTLINE.pt } } : {}),
      })
    }

    for (const c of laid.cards) {
      if (c.family === "status") {
        ops.push({ op: "rect", role: "legend-card", id: c.id, x: c.x, y: c.y, w: c.w, h: c.h, fill: s.cardFill, line: s.cardLine })
        ops.push({ op: "text", role: "legend-text", id: c.id, text: c.text, x: c.x + column.pad, y: c.y + column.pad, w: c.w - column.pad * 2, h: c.h - column.pad * 2, pt: typePt("legend"), align: "left", colour: s.ink })
        const lb = cardChipBox(c)
        ops.push({ op: "rect", role: "legend-chip-plate", id: c.id, x: lb.x, y: lb.y, w: lb.w, h: lb.h, radius: chipRadius(lb), fill: c.fill, line: c.fill })
        ops.push({ op: "text", role: "legend-chip", id: c.id, text: c.letter, x: lb.x, y: lb.y, w: lb.w, h: lb.h, pt: CHIP_METRICS.pt, align: "centre", colour: "FFFFFF" })
        continue
      }
      if (c.family === "fill") {
        const sw = LEGEND_SYMBOL_W
        const swH = Math.min(Math.max(0, c.h - column.pad * 2), sw * legendSwatchAspect(geo))
        const swY = c.y + (c.h - swH) / 2
        ops.push({ op: "rect", role: "legend-card", id: c.id, x: c.x, y: c.y, w: c.w, h: c.h, fill: s.cardFill, line: s.cardLine })
        ops.push({ op: "rect", role: "legend-swatch", id: c.id, x: c.x + column.pad, y: swY, w: sw, h: swH, fill: c.fill, line: c.line })
        ops.push({
          op: "text", role: "legend-text", id: c.id, text: c.text,
          x: c.x + column.pad * 2 + sw, y: c.y + column.pad,
          w: Math.max(0.2, c.w - column.pad * 3 - sw), h: c.h - column.pad * 2,
          pt: typePt("legend"), align: "left", colour: s.ink,
        })
        continue
      }
      if (c.family === "flow-fill") {
        const runLen = LEGEND_SYMBOL_W
        const midY = c.y + c.h / 2
        const from = [c.x + column.pad, midY], to = [c.x + column.pad + runLen, midY]
        ops.push({ op: "rect", role: "legend-card", id: c.id, x: c.x, y: c.y, w: c.w, h: c.h, fill: s.cardFill, line: s.cardLine })
        ops.push({ op: "polyline", role: "legend-flow-key", id: c.id, points: [from, to], colour: c.fill, ...(c.dashed ? { dashed: true } : {}) })
        ops.push({ op: "arrow", role: "legend-flow-key-head", id: c.id, from, at: to, colour: c.fill, ...(c.dashed ? { dashed: true } : {}) })
        ops.push({
          op: "text", role: "legend-text", id: c.id, text: c.text,
          x: c.x + column.pad * 2 + runLen, y: c.y + column.pad,
          w: Math.max(0.2, c.w - column.pad * 3 - runLen), h: c.h - column.pad * 2,
          pt: typePt("legend"), align: "left", colour: s.ink,
        })
        continue
      }
      ops.push({ op: "rect", role: "note-card", id: c.id, x: c.x, y: c.y, w: c.w, h: c.h, fill: s.cardFill, line: s.cardLine })
      ops.push({
        op: "text", role: "note-text", id: c.id, text: wrapLabel(c.text, c.w - column.pad * 2, typePt("legend")),
        x: c.x + column.pad, y: c.y + column.pad, w: c.w - column.pad * 2, h: c.h - column.pad * 2,
        pt: typePt("legend"), align: "left", colour: s.ink,
      })
      if (keying === "id") {
        const base = cardChipBox(c)
        const w = idChipWidth(c.id)
        const box = { x: base.x + base.w - w, y: base.y, w, h: base.h }
        ops.push({ op: "rect", role: "note-chip-plate", id: c.id, x: box.x, y: box.y, w: box.w, h: box.h, radius: chipRadius(box), fill: s.chipFill, line: s.chipLine })
        ops.push({ op: "text", role: "note-chip", id: c.id, text: c.id, x: box.x, y: box.y, w: box.w, h: box.h, pt: ID_CHIP_METRICS.pt, align: "centre", colour: s.chipInk })
      } else {
        chipText(cardChipBox(c), c.n, "note-chip", c.id)
      }
    }
  }
  const smallestPt = typeAtScale(typePt("routeLabel"), fit.scale)

  let canvasOut
  const isLegendOp = (o) => typeof o.role === "string" && /^(legend|note)-/.test(o.role)
  const opTop = (o) => Array.isArray(o.points) ? Math.min(...o.points.map((p) => p[1]))
    : Array.isArray(o.at) ? Math.min(o.at[1], o.from?.[1] ?? o.at[1])
      : typeof o.y === "number" ? o.y : Infinity
  const opBottom = (o) => Array.isArray(o.points) ? Math.max(...o.points.map((p) => p[1]))
    : Array.isArray(o.at) ? Math.max(o.at[1], o.from?.[1] ?? o.at[1])
      : typeof o.y === "number" ? o.y + (typeof o.h === "number" ? o.h : 0) : -Infinity
  const zoneRowExtent = (geo.band || geo.footerBand) && pageGeo.zones.length
    ? (() => {
        const x0 = Math.min(...pageGeo.zones.map((z) => z.x))
        const x1 = Math.max(...pageGeo.zones.map((z) => z.x + z.w))
        return { x: x0, w: x1 - x0 }
      })()
    : { x: 0, w: frame.w }
  let topShift = 0
  if (geo.band && Array.isArray(geo.band.items) && geo.band.items.length > 0) {
    const bg = bandGeometry(geo.band, zoneRowExtent)
    const contentTop = Math.min(...ops.filter((o) => !isLegendOp(o)).map(opTop))
    const dy = (BAND_OUTER_GAP + bg.growth) - (Number.isFinite(contentTop) ? contentTop : 0)
    topShift = dy
    for (let i = 0; i < ops.length; i++) ops[i] = shiftOpY(ops[i], dy)
    const legendTopAfter = Math.min(...ops.filter(isLegendOp).map(opTop))
    if (Number.isFinite(legendTopAfter) && legendTopAfter < bg.growth) {
      const ldy = bg.growth - legendTopAfter
      for (let i = 0; i < ops.length; i++) if (isLegendOp(ops[i])) ops[i] = shiftOpY(ops[i], ldy)
    }
    const bandOps = []
    bandOps.push({ op: "rect", role: "band-container", id: "band", x: bg.containerX, y: BAND_OUTER_GAP, w: bg.containerW, h: bg.bandH, fill: s.zoneFill, line: s.zoneLine })
    if (bg.hasTitle) {
      const titlePt = typeAtScale(typePt("zoneTitle"), fit.scale)
      bandOps.push({ op: "rect", role: "band-title-band", id: "band", x: bg.containerX, y: BAND_OUTER_GAP, w: bg.containerW, h: bg.titleH, fill: s.bandFill, line: s.bandFill })
      bandOps.push({ op: "text", role: "band-title", id: "band", text: geo.band.title, x: bg.containerX, y: BAND_OUTER_GAP, w: bg.containerW, h: bg.baseTitleH, pt: titlePt, bold: true, align: "centre", colour: s.ink })
      if (bg.hasSubtitle) {
        const subtitlePt = typeAtScale(typePt("itemLabel"), fit.scale)
        bandOps.push({ op: "text", role: "band-subtitle", id: "band", text: geo.band.subtitle, x: bg.containerX, y: BAND_OUTER_GAP + bg.baseTitleH, w: bg.containerW, h: bg.subtitleH, pt: subtitlePt, align: "centre", colour: s.muted })
      }
    }
    const itemPt = typeAtScale(typePt("itemLabel"), fit.scale)
    bg.boxes.forEach((b, i) => {
      bandOps.push({ op: "rect", role: "band-item", id: `band-item-${i}`, x: b.x, y: BAND_OUTER_GAP + b.y, w: b.w, h: b.h, fill: s.itemFill, line: s.zoneLine })
      const wrapped = wrapLabel(b.text, Math.max(0.1, b.w - ITEM_LABEL_INSET * 2), itemPt)
      bandOps.push({ op: "text", role: "band-item-label", id: `band-item-${i}`, text: wrapped, x: b.x, y: BAND_OUTER_GAP + b.y, w: b.w, h: b.h, pt: itemPt, align: "centre", colour: s.ink })
    })
    ops.unshift(...bandOps)

    if (geo.band.pointer && typeof geo.band.pointer.toZone === "string" && geo.band.pointer.toZone &&
        typeof geo.band.pointer.label === "string" && geo.band.pointer.label) {
      const zone = pageGeo.zones.find((z) => z.id === geo.band.pointer.toZone)
      if (zone) {
        const from = [bg.containerX + bg.containerW / 2, BAND_OUTER_GAP + bg.bandH]
        const to = [zone.x + zone.w / 2, zone.y + dy]
        const ink = s.routeInk
        const { points, headFrom } = bandPointerPath(from, to)
        ops.push({ op: "polyline", role: "band-pointer", id: "band-pointer", points, colour: ink })
        ops.push({ op: "arrow", role: "band-pointer-head", id: "band-pointer", from: headFrom, at: to, colour: ink })
        const labelPt = typeAtScale(typePt("routeLabel"), fit.scale)
        const labelText = geo.band.pointer.label
        const labelW = labelWidth(labelText, labelPt)
        const labelH = labelHeight(labelPt, labelText)
        const labelX = (headFrom[0] + to[0]) / 2 - labelW / 2
        const labelY = (headFrom[1] + to[1]) / 2 - labelH / 2
        ops.push({ op: "rect", role: "band-pointer-label-plate", id: "band-pointer", x: labelX - 0.03, y: labelY - 0.02, w: labelW + 0.06, h: labelH + 0.04, fill: s.itemFill, line: s.itemFill })
        ops.push({ op: "text", role: "band-pointer-label", id: "band-pointer", text: labelText, x: labelX, y: labelY, w: labelW, h: labelH, pt: labelPt, align: "centre", colour: s.muted })
      }
    }

    canvasOut = { w: frame.w, h: frame.h + dy }
  }

  if (geo.footerBand && Array.isArray(geo.footerBand.items) && geo.footerBand.items.length > 0) {
    const fbg = bandGeometry(geo.footerBand, zoneRowExtent)
    const contentBottom = Math.max(...ops.filter((o) => !isLegendOp(o)).map(opBottom))
    const originY = (Number.isFinite(contentBottom) ? contentBottom : (canvasOut ? canvasOut.h : frame.h)) + fbg.gap
    const footerOps = []
    footerOps.push({ op: "rect", role: "footer-band-container", id: "footer-band", x: fbg.containerX, y: originY, w: fbg.containerW, h: fbg.bandH, fill: s.zoneFill, line: s.zoneLine })
    if (fbg.hasTitle) {
      const titlePt = typeAtScale(typePt("zoneTitle"), fit.scale)
      footerOps.push({ op: "rect", role: "footer-band-title-band", id: "footer-band", x: fbg.containerX, y: originY, w: fbg.containerW, h: fbg.titleH, fill: s.bandFill, line: s.bandFill })
      footerOps.push({ op: "text", role: "footer-band-title", id: "footer-band", text: geo.footerBand.title, x: fbg.containerX, y: originY, w: fbg.containerW, h: fbg.baseTitleH, pt: titlePt, bold: true, align: "centre", colour: s.ink })
      if (fbg.hasSubtitle) {
        const subtitlePt = typeAtScale(typePt("itemLabel"), fit.scale)
        footerOps.push({ op: "text", role: "footer-band-subtitle", id: "footer-band", text: geo.footerBand.subtitle, x: fbg.containerX, y: originY + fbg.baseTitleH, w: fbg.containerW, h: fbg.subtitleH, pt: subtitlePt, align: "centre", colour: s.muted })
      }
    }
    const footerItemPt = typeAtScale(typePt("itemLabel"), fit.scale)
    fbg.boxes.forEach((b, i) => {
      footerOps.push({ op: "rect", role: "footer-band-item", id: `footer-band-item-${i}`, x: b.x, y: b.y + originY, w: b.w, h: b.h, fill: s.itemFill, line: s.zoneLine })
      const wrapped = wrapLabel(b.text, Math.max(0.1, b.w - ITEM_LABEL_INSET * 2), footerItemPt)
      footerOps.push({ op: "text", role: "footer-band-item-label", id: `footer-band-item-${i}`, text: wrapped, x: b.x, y: b.y + originY, w: b.w, h: b.h, pt: footerItemPt, align: "centre", colour: s.ink })
    })
    ops.push(...footerOps)

    if (geo.footerBand.pointer && typeof geo.footerBand.pointer.toZone === "string" && geo.footerBand.pointer.toZone &&
        typeof geo.footerBand.pointer.label === "string" && geo.footerBand.pointer.label) {
      const zone = pageGeo.zones.find((z) => z.id === geo.footerBand.pointer.toZone)
      if (zone) {
        const zoneDy = topShift
        const to = [zone.x + zone.w / 2, zone.y + zoneDy]
        const from = [fbg.containerX + fbg.containerW / 2, originY + fbg.bandH]
        const ink = s.routeInk
        const { points, headFrom } = bandPointerPath(from, to)
        ops.push({ op: "polyline", role: "footer-band-pointer", id: "footer-band-pointer", points, colour: ink })
        ops.push({ op: "arrow", role: "footer-band-pointer-head", id: "footer-band-pointer", from: headFrom, at: to, colour: ink })
        const labelPt = typeAtScale(typePt("routeLabel"), fit.scale)
        const labelText = geo.footerBand.pointer.label
        const labelW = labelWidth(labelText, labelPt)
        const labelH = labelHeight(labelPt, labelText)
        const labelX = (headFrom[0] + to[0]) / 2 - labelW / 2
        const labelY = (headFrom[1] + to[1]) / 2 - labelH / 2
        ops.push({ op: "rect", role: "footer-band-pointer-label-plate", id: "footer-band-pointer", x: labelX - 0.03, y: labelY - 0.02, w: labelW + 0.06, h: labelH + 0.04, fill: s.itemFill, line: s.itemFill })
        ops.push({ op: "text", role: "footer-band-pointer-label", id: "footer-band-pointer", text: labelText, x: labelX, y: labelY, w: labelW, h: labelH, pt: labelPt, align: "centre", colour: s.muted })
      }
    }

    const legendTop = Math.min(...ops.filter(isLegendOp).map(opTop))
    if (Number.isFinite(legendTop)) {
      const ldy = originY + fbg.bandH + fbg.gap - legendTop
      for (let i = 0; i < ops.length; i++) if (isLegendOp(ops[i])) ops[i] = shiftOpY(ops[i], ldy)
    }
    const pageBottom = Math.max(...ops.map(opBottom))
    canvasOut = { w: frame.w, h: (Number.isFinite(pageBottom) ? pageBottom : originY + fbg.bandH) + BAND_OUTER_GAP }
  }

  return {
    fit, ops, unplaced, noteOverflow: overflow, unkeyedNotes: unkeyed, unplacedStatus: statusPlacement.unplaced,
    unplacedIds,
    droppedExplanations: dropped,
    droppedConnectorLabels,
    smallestType: { pt: smallestPt, floor: TYPE_FLOOR_PT, margin: Math.round((smallestPt - TYPE_FLOOR_PT) * 100) / 100 },
    ...(canvasOut ? { canvas: canvasOut } : {}),
  }
}


export const CHIP_METRICS = {
  size: 0.18,
  lead: 0.05,
  pt: 8,
}

export const CHIP_SET_SIZE_IN = 0.1315
export const CHIP_SET_DEPARTURE_IN = 0.2126

export const CHIP_SET_CAP_IN = 0.0526


export const CHIP_SET_PT = Math.round((CHIP_SET_CAP_IN / CAP_TO_PT) * 72 * 100) / 100

export function chipMetrics(env = process.env) {
  return env.JQIT_DIAGRAM_CHIP_SET === "1"
    ? { ...CHIP_METRICS, size: CHIP_SET_SIZE_IN, pt: CHIP_SET_PT }
    : CHIP_METRICS
}

export function chipDepartureIn(env = process.env) {
  return env.JQIT_DIAGRAM_CHIP_SET === "1" ? CHIP_SET_DEPARTURE_IN : CHIP_DEPARTURE_IN
}

export const CHIP_DEPARTURE_IN = 0.219

export const CHIP_DEPARTURE_BEND_IN = 0.123

export const WORST_CASE_FIT_SCALE_FOR_CHIP = SHIPPED_FIT_BOUND_PT / ROUTE_LABEL_PT

export const MIN_LEAD_IN_DONOR_FLOOR_IN = (2 * MIN_ACCEPTABLE_CORNER_IN_FOR_GAP) / WORST_CASE_FIT_SCALE_FOR_CHIP

export const FIT_DERIVED_FLOORS_FLAG = "JQIT_DIAGRAM_FIT_DERIVED_FLOORS"

export function fitDerivedFloors(env = process.env) {
  return env[FIT_DERIVED_FLOORS_FLAG] === "1"
}

export function chipDepartureRoom(m = chipMetrics(), fitScale = null, env = process.env) {
  if (!fitDerivedFloors(env)) return m.size / WORST_CASE_FIT_SCALE_FOR_CHIP
  const measured = typeof fitScale === "number" && fitScale > 0 && fitScale <= 1
  return m.size / (measured ? fitScale : WORST_CASE_FIT_SCALE_FOR_CHIP)
}

export function departureRooms(geo, m = chipMetrics()) {
  const side = chipDepartureRoom(m)
  const out = []
  for (const e of geo.edges ?? []) {
    const cands = chipCandidates(e.points, m)
    if (!cands.length) continue
    const first = cands[0]
    const cx = first.x + first.w / 2
    const cy = first.y + first.h / 2
    out.push({ x: cx - side / 2, y: cy - side / 2, w: side, h: side, edge: e.id })
  }
  return out
}

export const LEGEND_SYMBOL_W = CHIP_METRICS.size * 2

export const PAIRED_DEPARTURE_GAP_IN = CHIP_METRICS.size * 1.5

export const DOUBLE_STROKE_NEIGHBOUR_GAP_STANDARD_IN = PAIRED_DEPARTURE_GAP_IN

export function enforceDoubleStrokeNeighbourGap(geo, graph, { env = process.env, gap = DOUBLE_STROKE_NEIGHBOUR_GAP_STANDARD_IN } = {}) {
  if (!doubleStrokeNeighbourGapArmed(env)) return geo
  const edges = geo.edges ?? []
  const zoneFlow = new Map((graph?.flows ?? []).map((f) => [f.id, f.zone === true]))
  const runs = []
  for (const e of edges) {
    const seg = anchorSegment(e.points)
    if (seg && seg.horizontal) runs.push({ id: e.id, y: seg.ay, xMin: Math.min(seg.ax, seg.bx), xMax: Math.max(seg.ax, seg.bx), zone: zoneFlow.get(e.id) === true })
  }
  if (runs.length < 2) return geo
  const overlaps = (a, b) => Math.min(a.xMax, b.xMax) - Math.max(a.xMin, b.xMin) > 1e-6
  const order = [...runs].sort((a, b) => a.y - b.y)
  const shrinkArmed = gapShrinkToWallArmed(env)
  const r3 = (x) => Math.round(x * 1000) / 1000

  const blocks = []
  for (let i = 0; i < order.length; i++) {
    if (!order[i].zone) continue
    const open = blocks[blocks.length - 1]
    if (open && open.end === i - 1 && overlaps(order[i - 1], order[i])) open.end = i
    else blocks.push({ start: i, end: i })
  }
  if (!blocks.length) return geo

  const boundsFor = (ids) => {
    let top = -Infinity, bottom = Infinity
    for (const id of ids) {
      const e = edges.find((x) => x.id === id)
      for (const zid of e ? flowOwnZoneIds(geo, e) : []) {
        const z = (geo.zones ?? []).find((zz) => zz.id === zid)
        if (!z) continue
        const bandH = titleBandOf(geo, z) + zoneSubtitleH(z)
        top = Math.max(top, z.y + bandH)
        bottom = Math.min(bottom, z.y + z.h)
      }
    }
    return top > -Infinity && bottom < Infinity && bottom > top ? { top, bottom } : null
  }

  const need = gap * 2
  const shift = new Map()
  const warnings = []
  const shrinks = []
  const priorities = []
  const priorityArmed = zoneFlowGapPriorityArmed(env)
  for (const b of blocks) {
    const top = order[b.start], bottom = order[b.end]
    const blockIds = order.slice(b.start, b.end + 1).map((r) => r.id)
    const bounds = boundsFor(blockIds)
    const above = b.start > 0 ? order[b.start - 1] : null
    const below = b.end < order.length - 1 ? order[b.end + 1] : null
    const aboveOverlaps = !!(above && overlaps(above, top))
    const belowOverlaps = !!(below && overlaps(bottom, below))

    function buildPriorityTargets(step0, stepN, anchorY, anchorIsBelow) {
      const targets = new Map()
      let refY = anchorY
      let movedFarEndY = null
      const seq = anchorIsBelow ? [...members].reverse() : members
      for (let i = 0; i < seq.length; i++) {
        const step = i === 0 ? step0 : stepN
        const curGap = anchorIsBelow ? refY - seq[i].y : seq[i].y - refY
        const wantY = anchorIsBelow ? refY - step : refY + step
        const moved = curGap < step - 1e-9
        const finalY = moved ? wantY : seq[i].y
        targets.set(seq[i].id, finalY)
        if (moved) movedFarEndY = finalY
        refY = finalY
      }
      return { targets, movedFarEndY }
    }
    const fitsWall = (movedFarEndY, anchorIsBelow) => movedFarEndY === null
      || (anchorIsBelow ? movedFarEndY >= bounds.top - 1e-9 : movedFarEndY <= bounds.bottom + 1e-9)

    let priorityHandled = false
    const members = priorityArmed && (b.end - b.start + 1) >= 2 && aboveOverlaps !== belowOverlaps
      ? order.slice(b.start, b.end + 1) : null
    if (members && bounds) {
      let picked = null
      const anchorY = belowOverlaps ? below.y : above.y
      const have = belowOverlaps ? below.y - bottom.y : top.y - above.y
      if (have < need - 1e-9) {
        const full = buildPriorityTargets(need, need, anchorY, belowOverlaps)
        if (fitsWall(full.movedFarEndY, belowOverlaps)) {
          picked = { targets: full.targets, externalGapIn: r3(need) }
        } else {
          const casc = buildPriorityTargets(gap, need, anchorY, belowOverlaps)
          if (fitsWall(casc.movedFarEndY, belowOverlaps)) picked = { targets: casc.targets, externalGapIn: r3(gap) }
        }
      }
      if (picked) {
        for (const m of members) {
          const t = picked.targets.get(m.id)
          if (Math.abs(t - m.y) > 1e-9) shift.set(m.id, t - m.y)
        }
        const near = belowOverlaps ? [bottom.id, below.id] : [above.id, top.id]
        priorities.push({
          block: members.map((m) => m.id), internalGapIn: r3(need),
          externalPair: near, externalGapIn: picked.externalGapIn,
        })
        priorityHandled = true
      }
    }
    if (priorityHandled) continue

    const haveAbove = aboveOverlaps ? top.y - above.y : null
    const haveBelow = belowOverlaps ? below.y - bottom.y : null
    const needsAbove = haveAbove !== null && haveAbove < need - 1e-9
    const needsBelow = haveBelow !== null && haveBelow < need - 1e-9
    if (!needsAbove && !needsBelow) continue

    if (!bounds) {
      if (needsAbove) warnings.push({ pair: [top.id, above.id], haveIn: r3(haveAbove), needIn: r3(need) })
      if (needsBelow) warnings.push({ pair: [bottom.id, below.id], haveIn: r3(haveBelow), needIn: r3(need) })
      continue
    }
    const wallMin = bounds.top - top.y
    const wallMax = bounds.bottom - bottom.y
    const orderMin = aboveOverlaps ? -haveAbove : -Infinity
    const orderMax = belowOverlaps ? haveBelow : Infinity
    const envLo = Math.max(wallMin, orderMin)
    const envHi = Math.min(wallMax, orderMax)

    const needDyLo = needsAbove ? need - haveAbove : -Infinity
    const needDyHi = needsBelow ? -(need - haveBelow) : Infinity
    const fullLo = Math.max(needDyLo, envLo)
    const fullHi = Math.min(needDyHi, envHi)

    let dy = null, isShrink = false
    if (fullLo <= fullHi + 1e-9) {
      dy = needsAbove ? fullLo : fullHi
    } else if (shrinkArmed) {
      const floorDyLo = needsAbove ? gap - haveAbove : -Infinity
      const floorDyHi = needsBelow ? -(gap - haveBelow) : Infinity
      const floorLo = Math.max(floorDyLo, envLo)
      const floorHi = Math.min(floorDyHi, envHi)
      if (floorLo <= floorHi + 1e-9) {
        const target = (needsAbove && needsBelow) ? (haveBelow - haveAbove) / 2 : (needsAbove ? needDyLo : needDyHi)
        dy = Math.min(Math.max(target, floorLo), floorHi)
        isShrink = true
      }
    }

    if (dy === null) {
      if (needsAbove) warnings.push({ pair: [top.id, above.id], haveIn: r3(haveAbove), needIn: r3(need) })
      if (needsBelow) warnings.push({ pair: [bottom.id, below.id], haveIn: r3(haveBelow), needIn: r3(need) })
      continue
    }
    for (const id of blockIds) shift.set(id, dy)
    if (isShrink) {
      if (needsAbove) {
        const achieved = haveAbove + dy
        if (achieved < need - 1e-9) shrinks.push({ pair: [top.id, above.id], haveIn: r3(haveAbove), needIn: r3(need), achievedIn: r3(achieved), shrunkByIn: r3(Math.max(0, need - achieved)) })
      }
      if (needsBelow) {
        const achieved = haveBelow - dy
        if (achieved < need - 1e-9) shrinks.push({ pair: [bottom.id, below.id], haveIn: r3(haveBelow), needIn: r3(need), achievedIn: r3(achieved), shrunkByIn: r3(Math.max(0, need - achieved)) })
      }
    }
  }
  if (!shift.size) {
    return (warnings.length || shrinks.length || priorities.length)
      ? {
          ...geo, ...(warnings.length ? { doubleStrokeNeighbourGapWarnings: warnings } : {}),
          ...(shrinks.length ? { doubleStrokeNeighbourGapShrinks: shrinks } : {}),
          ...(priorities.length ? { zoneFlowGapPriorities: priorities } : {}),
        }
      : geo
  }
  const shiftedEdges = edges.map((e) => {
    const dy = shift.get(e.id)
    return dy ? { ...e, points: e.points.map(([x, y]) => [x, y + dy]) } : e
  })
  return {
    ...geo, edges: shiftedEdges,
    ...(warnings.length ? { doubleStrokeNeighbourGapWarnings: warnings } : {}),
    ...(shrinks.length ? { doubleStrokeNeighbourGapShrinks: shrinks } : {}),
    ...(priorities.length ? { zoneFlowGapPriorities: priorities } : {}),
  }
}


export function zoneFlowCorridorClearanceArmed(env = process.env) {
  return env.JQIT_DIAGRAM_ZONE_FLOW_CORRIDOR_CLEARANCE === "1"
}

export function zoneFlowCorridorClearanceIn() {
  return ROUTE_STROKE_PT_FOR_GAP * ZONE_FLOW_STROKE_MULT * PT_IN_FOR_GAP + labelHeight()
}

export function enforceZoneFlowCorridorClearance(geo, graph, { env = process.env } = {}) {
  if (!zoneFlowCorridorClearanceArmed(env)) return geo
  const edges = geo.edges ?? []
  const isZoneFlow = new Map((graph?.flows ?? []).map((f) => [f.id, f.zone === true]))
  const clearance = zoneFlowCorridorClearanceIn()
  const bendClearance = clearance + (ROUTE_STROKE_PT_FOR_GAP * ZONE_FLOW_STROKE_MULT * PT_IN_FOR_GAP) / 2 + (ROUTE_STROKE_PT_FOR_GAP * PT_IN_FOR_GAP) / 2
  const xOverlaps = (aMin, aMax, bMin, bMax) => Math.min(aMax, bMax) - Math.max(aMin, bMin) > 1e-6
  const inBand = (seg, b) => seg.horizontal &&
    xOverlaps(Math.min(seg.ax, seg.bx), Math.max(seg.ax, seg.bx), b.xMin, b.xMax) && seg.ay > b.lo - 1e-9 && seg.ay < b.hi + 1e-9

  const bands = []
  for (const e of edges) {
    if (isZoneFlow.get(e.id) !== true) continue
    for (const seg of routeSegments(e.points)) {
      bands.push({
        xMin: Math.min(seg.ax, seg.bx) - bendClearance, xMax: Math.max(seg.ax, seg.bx) + bendClearance,
        lo: Math.min(seg.ay, seg.by) - bendClearance, hi: Math.max(seg.ay, seg.by) + bendClearance,
      })
    }
  }
  if (!bands.length) return geo
  const bandsHit = (points) => bands.filter((b) => routeSegments(points).some((seg) => inBand(seg, b)))

  const candidates = []
  for (const e of edges) {
    if (isZoneFlow.get(e.id) === true) continue
    if (bandsHit(e.points).length) candidates.push({ id: e.id, sourceX: Math.min(e.points[0][0], e.points[e.points.length - 1][0]) })
  }
  candidates.sort((a, b) => a.sourceX - b.sourceX)
  if (!candidates.length) return geo

  const inflateBox = (b, pad) => ({ x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 })
  const ANCHOR_EXEMPTION_EPS_IN = 1e-6
  const pointInBox = (p, b) => p[0] >= b.x - ANCHOR_EXEMPTION_EPS_IN && p[0] <= b.x + b.w + ANCHOR_EXEMPTION_EPS_IN && p[1] >= b.y - ANCHOR_EXEMPTION_EPS_IN && p[1] <= b.y + b.h + ANCHOR_EXEMPTION_EPS_IN
  const shrinkAnchorTraps = (pairs, start, end) => pairs.map((p) => (pointInBox(start, p.box) || pointInBox(end, p.box) ? p.bare : p.box))
  const routerOpts = { ...ROUTER_DEFAULTS }
  routerOpts.stackedLanes = stackedLanes()
  const f11 = arrivalStubFloorIn(routerOpts.fitScale ?? null)
  routerOpts.arrivalFloor = routerOpts.stackedLanes ? f11.floor : 0
  routerOpts.standoff = gutterStandoffIn()
  const allowedZones = endpointZones(graph)

  const ROUTE_LADDER = [{}, { pitch: routerOpts.mergeTol }, { pitch: routerOpts.mergeTol, enforceStandoff: false }]
  const routeWithLadder = (pairs, start, end, startSide, endSide, allowedZoneSet) => {
    for (const shrinkTraps of [false, true]) {
      const candidateItems = shrinkTraps ? shrinkAnchorTraps(pairs, start, end) : pairs.map((p) => p.box)
      for (const [rungIndex, relax] of ROUTE_LADDER.entries()) {
        const o = { ...routerOpts, ...relax }
        const workGeo = { ...geo, items: candidateItems }
        const grid = buildGrid(workGeo, o)
        const pts = routeOne(workGeo, grid, start, end, startSide, endSide, [], o, allowedZoneSet)
        if (pts) return { pts, bentViaFallback: shrinkTraps || rungIndex > 0 }
      }
    }
    return { pts: null, bentViaFallback: false }
  }

  const sidesOfOriginal = (start, end) => {
    let startSide = null, endSide = null
    for (const z of geo.zones ?? []) { const s = sideOf(start[0], start[1], z); if (s) { startSide = s; break } }
    for (const z of geo.zones ?? []) { const s = sideOf(end[0], end[1], z); if (s) { endSide = s; break } }
    if (!startSide) for (const it of geo.items ?? []) { const s = sideOf(start[0], start[1], it); if (s) { startSide = s; break } }
    if (!endSide) for (const it of geo.items ?? []) { const s = sideOf(end[0], end[1], it); if (s) { endSide = s; break } }
    return [startSide, endSide]
  }

  const asPair = (box) => ({ box, bare: box })

  const zoneLabels = placeLabels(geo).labels
  let obstaclePairs = (geo.items ?? []).map(asPair)
  for (const e of edges) {
    if (isZoneFlow.get(e.id) !== true) continue
    for (const box of edgeEnvelopeBoxes(e, { isZoneFlow, labels: zoneLabels })) obstaclePairs.push({ box: inflateBox(box, clearance), bare: box })
  }

  const bentPoints = new Map()
  for (const c of candidates) {
    const e = edges.find((x) => x.id === c.id)
    const start = e.points[0], end = e.points[e.points.length - 1]
    const [startSide, endSide] = sidesOfOriginal(start, end)
    const { pts, bentViaFallback } = routeWithLadder(obstaclePairs, start, end, startSide, endSide, allowedZones.get(c.id) ?? null)
    if (!pts) continue
    bentPoints.set(c.id, pts)
    const routedSoFar = edges.map((x) => (bentPoints.has(x.id) ? { ...x, points: bentPoints.get(x.id) } : x))
    const curLabels = placeLabels({ ...geo, edges: routedSoFar }).labels
    for (const box of edgeEnvelopeBoxes({ ...e, points: pts }, { isZoneFlow, labels: curLabels })) {
      obstaclePairs = [...obstaclePairs, bentViaFallback ? { box, bare: box } : { box: inflateBox(box, clearance), bare: box }]
    }
  }
  if (!bentPoints.size) return geo

  let bent = edges.map((e) => (bentPoints.has(e.id) ? { ...e, points: bentPoints.get(e.id) } : e))
  let bestBent = bent
  let bestCount = corridorClearanceViolations({ ...geo, edges: bent }, graph, { env }).length

  const REROUTE_ON_CONFLICT_MAX_ITERS = 4
  for (let iter = 0; iter < REROUTE_ON_CONFLICT_MAX_ITERS && bestCount > 0; iter++) {
    const violations = corridorClearanceViolations({ ...geo, edges: bent }, graph, { env })
    let changed = false
    for (const v of violations) {
      let [earlierId, laterId] = v.pair
      if (!bentPoints.has(earlierId) && !bentPoints.has(laterId)) continue
      const aIdx = candidates.findIndex((c) => c.id === earlierId)
      const bIdx = candidates.findIndex((c) => c.id === laterId)
      if (aIdx !== -1 && bIdx !== -1 && aIdx > bIdx) [earlierId, laterId] = [laterId, earlierId]
      if (!bentPoints.has(laterId)) { if (!bentPoints.has(earlierId)) continue;[earlierId, laterId] = [laterId, earlierId] }
      const eLater = edges.find((x) => x.id === laterId)
      const start = eLater.points[0], end = eLater.points[eLater.points.length - 1]
      const [startSide, endSide] = sidesOfOriginal(start, end)
      const earlierCur = bent.find((x) => x.id === earlierId)
      const curLabels = placeLabels({ ...geo, edges: bent }).labels
      const extraObstacles = earlierCur ? edgeEnvelopeBoxes(earlierCur, { isZoneFlow, labels: curLabels }).map((box) => ({ box: inflateBox(box, clearance), bare: box })) : []
      const { pts } = routeWithLadder([...obstaclePairs, ...extraObstacles], start, end, startSide, endSide, allowedZones.get(laterId) ?? null)
      if (!pts) continue
      bentPoints.set(laterId, pts)
      changed = true
    }
    if (!changed) break
    bent = edges.map((e) => (bentPoints.has(e.id) ? { ...e, points: bentPoints.get(e.id) } : e))
    const count = corridorClearanceViolations({ ...geo, edges: bent }, graph, { env }).length
    if (count < bestCount) { bestCount = count; bestBent = bent }
  }

  if (bestCount > 0) {
    const finalLabels = placeLabels({ ...geo, edges: bestBent }).labels
    const finalViolations = corridorClearanceViolations({ ...geo, edges: bestBent }, graph, { env })
    for (const v of finalViolations) {
      if (!v.kinds || !v.kinds.includes("label")) continue
      const [a, b] = v.pair
      const labelOwnerId = v.kinds[0] === "label" ? a : b
      const lineSideId = labelOwnerId === a ? b : a
      if (!bentPoints.has(lineSideId)) continue
      const lb = finalLabels.get(labelOwnerId)
      if (!lb) continue
      const eLine = edges.find((x) => x.id === lineSideId)
      const start = eLine.points[0], end = eLine.points[eLine.points.length - 1]
      const [startSide, endSide] = sidesOfOriginal(start, end)
      const { pts } = routeWithLadder([...obstaclePairs, { box: inflateBox(lb, clearance), bare: lb }], start, end, startSide, endSide, allowedZones.get(lineSideId) ?? null)
      if (!pts) continue
      const trialPoints = new Map(bentPoints)
      trialPoints.set(lineSideId, pts)
      const trial = edges.map((e) => (trialPoints.has(e.id) ? { ...e, points: trialPoints.get(e.id) } : e))
      const trialCount = corridorClearanceViolations({ ...geo, edges: trial }, graph, { env }).length
      if (trialCount < bestCount) { bestCount = trialCount; bestBent = trial; bentPoints.set(lineSideId, pts) }
    }
  }

  return { ...geo, edges: bestBent, zoneFlowCorridorBent: [...bentPoints.keys()] }
}

function edgeEnvelopeBoxes(e, { isZoneFlow, labels }) {
  const mult = isZoneFlow.get(e.id) === true ? ZONE_FLOW_STROKE_MULT : 1
  const half = (ROUTE_STROKE_PT_FOR_GAP * mult * PT_IN_FOR_GAP) / 2
  const boxes = routeSegments(e.points).map((seg) => seg.horizontal
    ? { x: Math.min(seg.ax, seg.bx), y: seg.ay - half, w: Math.abs(seg.bx - seg.ax), h: half * 2, kind: "line-h" }
    : { x: seg.ax - half, y: Math.min(seg.ay, seg.by), w: half * 2, h: Math.abs(seg.by - seg.ay), kind: "line-v" })
  const lb = labels.get(e.id)
  if (lb) boxes.push({ x: lb.x, y: lb.y, w: lb.w, h: lb.h, kind: "label" })
  const finalSeg = routeSegments(e.points).at(-1)
  const setback = headSetbackIn(mult)
  if (finalSeg) {
    const [ex, ey] = e.points[e.points.length - 1]
    boxes.push(finalSeg.horizontal
      ? { x: ex - (finalSeg.bx >= finalSeg.ax ? setback : 0), y: ey - setback / 2, w: setback, h: setback, kind: "head" }
      : { x: ex - setback / 2, y: ey - (finalSeg.by >= finalSeg.ay ? setback : 0), w: setback, h: setback, kind: "head" })
  }
  return boxes
}

export function corridorClearanceViolations(geo, graph, { env = process.env } = {}) {
  if (!zoneFlowCorridorClearanceArmed(env)) return []
  const edges = geo.edges ?? []
  if (edges.length < 2) return []
  const isZoneFlow = new Map((graph?.flows ?? []).map((f) => [f.id, f.zone === true]))
  const clearance = zoneFlowCorridorClearanceIn()
  const { labels } = placeLabels(geo)

  const bands = []
  for (const e of edges) {
    if (isZoneFlow.get(e.id) !== true) continue
    for (const seg of routeSegments(e.points)) {
      bands.push({
        xMin: Math.min(seg.ax, seg.bx) - clearance, xMax: Math.max(seg.ax, seg.bx) + clearance,
        lo: Math.min(seg.ay, seg.by) - clearance, hi: Math.max(seg.ay, seg.by) + clearance,
      })
    }
  }
  if (!bands.length) return []

  const insideCorridor = (b) => bands.some((band) => b.x < band.xMax && band.xMin < b.x + b.w && b.y < band.hi && band.lo < b.y + b.h)

  const envelope = (e) => edgeEnvelopeBoxes(e, { isZoneFlow, labels })

  const isOrdinaryCrossing = (ba, bb) => ba.kind === "line-h" && bb.kind === "line-v" || ba.kind === "line-v" && bb.kind === "line-h"

  const seen = new Set()
  const violations = []
  for (let i = 0; i < edges.length; i++) {
    for (let j = i + 1; j < edges.length; j++) {
      const a = edges[i], b = edges[j]
      if (a.id === b.id) continue
      if (isZoneFlow.get(a.id) === true && isZoneFlow.get(b.id) === true) continue
      let hit = false
      let hitKinds = null
      for (const ba of envelope(a)) {
        if (hit) break
        for (const bb of envelope(b)) {
          if (isOrdinaryCrossing(ba, bb)) continue
          if (overlaps(ba, bb) && (insideCorridor(ba) || insideCorridor(bb))) { hit = true; hitKinds = [ba.kind, bb.kind]; break }
        }
      }
      if (!hit) continue
      const key = [a.id, b.id].sort().join("|")
      if (seen.has(key)) continue
      seen.add(key)
      violations.push({ pair: [a.id, b.id], kinds: hitKinds })
    }
  }
  return violations
}

export const WALL_PITCH_MIN_IN = 0.1315

export function wallPitchDynamic(env = process.env) {
  return env.JQIT_DIAGRAM_WALL_PITCH_DYNAMIC === "1"
}

export const LANE_SEPARATION_FLAG = "JQIT_DIAGRAM_LANE_SEPARATION"

export function laneSeparationArmed(env = process.env) {
  return env[LANE_SEPARATION_FLAG] === "1"
}

export const LABEL_RUN_RESIDUAL_IN = CHIP_METRICS.size / 2

export const LEGEND_CARD_W = 1.5

export function legendBandWidth(cards, w, metrics) {
  const n = cards.filter((c) => LEGEND_SYMBOL_FAMILIES.has(c.family)).length
  if (n === 0) return undefined
  return (w - (n - 1) * metrics.cardGap) / n
}

export function legendSwatchAspect(geo) {
  const items = geo?.items ?? []
  if (!items.length) return 1
  const h = items.reduce((n, it) => n + (it.h ?? 0), 0) / items.length
  const w = items.reduce((n, it) => n + (it.w ?? 0), 0) / items.length
  return w > 0 ? h / w : 1
}

export function chipRadius(box) {
  return Math.min(box.w, box.h) / 2
}

export function chipNeeds(m = chipMetrics()) {
  return m.size + m.lead * 2
}

export const TAIL_MARK_RADIUS = 0.0417

export const CHIP_GRAZE_IN = 1 / 72

function pickChipSpot(cands, soft, hard, placed) {
  const onChip = (c) => {
    let d = 0
    for (const b of hard) d = Math.max(d, overlapThickness(c, b))
    for (const b of placed.values()) d = Math.max(d, overlapThickness(c, b))
    return d
  }
  const onSoft = (c) => {
    let d = 0
    for (const o of soft) d = Math.max(d, overlapThickness(c, o))
    return d
  }
  for (const c of cands) if (onChip(c) <= 0 && onSoft(c) <= 0) return { box: c, grazed: false }
  for (const c of cands) if (onChip(c) <= 0 && onSoft(c) <= CHIP_GRAZE_IN) return { box: c, grazed: true }
  return null
}

export function chipBox(at, m = CHIP_METRICS) {
  return { x: at[0] - m.size / 2, y: at[1] - m.size / 2, w: m.size, h: m.size }
}

export function chipOnRun(points, m = chipMetrics()) {
  const seg = anchorSegment(points)
  if (!seg || seg.len < chipNeeds(m)) return null
  const t = m.lead + m.size / 2
  if (seg.horizontal) {
    const dir = Math.sign(seg.bx - seg.ax) || 1
    return chipBox([seg.ax + dir * t, seg.ay], m)
  }
  const dir = Math.sign(seg.by - seg.ay) || 1
  return chipBox([seg.ax, seg.ay + dir * t], m)
}

export function chipCandidates(points, m = chipMetrics()) {
  const out = []
  const segs = routeSegments(points)
  const need = chipNeeds(m)
  const anchor = anchorSegment(points)

  if (anchor && anchor.len >= need) {
    const dir = anchor.horizontal
      ? (Math.sign(anchor.bx - anchor.ax) || 1)
      : (Math.sign(anchor.by - anchor.ay) || 1)
    const departure = chipDepartureIn()
    const straightNeeds = departure + m.size / 2 + m.lead
    const t = anchor.len >= straightNeeds ? departure : CHIP_DEPARTURE_BEND_IN
    if (anchor.len >= t + m.size / 2 + m.lead) {
      out.push(anchor.horizontal
        ? chipBox([anchor.ax + dir * t, anchor.ay], m)
        : chipBox([anchor.ax, anchor.ay + dir * t], m))
    }
  }

  const ordered = anchor ? [anchor, ...segs.filter((x) => x.i !== anchor.i).sort((a, b) => b.len - a.len)]
    : [...segs].sort((a, b) => b.len - a.len)
  for (const seg of ordered) {
    if (seg.len < need) continue
    const room = seg.len - need
    const step = Math.max(m.size / 2, room / 4)
    for (let d = 0; d <= room + 1e-9; d += step) {
      const t = m.lead + m.size / 2 + d
      out.push(seg.horizontal
        ? chipBox([seg.ax + (Math.sign(seg.bx - seg.ax) || 1) * t, seg.ay], m)
        : chipBox([seg.ax, seg.ay + (Math.sign(seg.by - seg.ay) || 1) * t], m))
      if (room <= 1e-9) break
    }
  }
  return out
}

export function placeChips(geo, noteIds, { metrics = CHIP_METRICS, labels = null, occupied = [] } = {}) {
  const want = new Set(noteIds ?? [])
  const placedLabels = labels ?? placeLabels(geo).labels
  const soft = []
  const hard = []
  for (const it of geo.items ?? []) soft.push({ x: it.x, y: it.y, w: it.w, h: it.h })
  for (const L of placedLabels.values()) soft.push({ x: L.x, y: L.y, w: L.w, h: L.h })
  for (const o of occupied) hard.push(o)
  const out = new Map()
  const unplaced = []
  const grazed = []
  for (const e of geo.edges ?? []) {
    if (!want.has(e.id)) continue
    const cands = chipCandidates(e.points, metrics)
    if (!cands.length) { unplaced.push(e.id); continue }
    const pick = pickChipSpot(cands, soft, hard, out)
    if (!pick) { unplaced.push(e.id); continue }
    if (pick.grazed) grazed.push(e.id)
    out.set(e.id, pick.box)
  }
  return { chips: out, unplaced, grazed }
}


export const ID_CHIP_METRICS = {
  h: 0.18,
  pt: 8,
  padX: 0.03,
  gap: 0.04,
}

export function idChipWidth(text, m = ID_CHIP_METRICS) {
  return Math.max(m.h, (String(text).length * m.pt * 0.55) / 72 + m.padX * 2)
}

export function idChipCandidates(points, text, m = ID_CHIP_METRICS) {
  const p = points ?? []
  if (p.length < 2) return []
  const w = idChipWidth(text, m)
  const [ax, ay] = p[0], [bx, by] = p[1]
  const horizontal = Math.abs(by - ay) <= Math.abs(bx - ax)
  const dir = horizontal ? Math.sign(bx - ax) || 1 : Math.sign(by - ay) || 1
  const out = []
  for (const lane of [0, 1, 2]) {
    for (const along of [m.gap + m.h * 0.5, m.gap + m.h * 1.5, m.gap + m.h * 2.5]) {
      for (const side of [-1, 1]) {
        if (horizontal) {
          const cx = ax + dir * along
          const cy = ay + side * (m.gap + m.h / 2 + lane * (m.h + m.gap))
          out.push({ x: cx - w / 2, y: cy - m.h / 2, w, h: m.h })
        } else {
          const cy = ay + dir * along
          const cx = ax + side * (m.gap + w / 2 + lane * (w + m.gap))
          out.push({ x: cx - w / 2, y: cy - m.h / 2, w, h: m.h })
        }
      }
    }
  }
  return out
}

export function placeIdChips(geo, texts, { metrics = ID_CHIP_METRICS, labels = null, occupied = [] } = {}) {
  const want = new Map(texts instanceof Map ? texts : [])
  const placedLabels = labels ?? placeLabels(geo).labels
  const soft = []
  const hard = []
  for (const it of geo.items ?? []) soft.push({ x: it.x, y: it.y, w: it.w, h: it.h })
  for (const L of placedLabels.values()) soft.push({ x: L.x, y: L.y, w: L.w, h: L.h })
  for (const o of occupied) hard.push(o)
  const out = new Map()
  const unplaced = []
  const grazed = []
  for (const e of geo.edges ?? []) {
    const text = want.get(e.id)
    if (!text) continue
    const pick = pickChipSpot(idChipCandidates(e.points, text, metrics), soft, hard, out)
    if (!pick) { unplaced.push(e.id); continue }
    if (pick.grazed) grazed.push(e.id)
    out.set(e.id, pick.box)
  }
  return { chips: out, unplaced, grazed }
}

export function numberChips(ids) {
  const out = new Map()
  ;[...ids].forEach((id, i) => out.set(id, i + 1))
  return out
}

export function flowNumber(id) {
  const m = String(id ?? "").match(/(\d+)\s*$/)
  return m ? String(Number(m[1])).padStart(2, "0") : null
}


export const MAX_BAND_FRACTION = 0.5

export const COLUMN_METRICS = {
  w: 2.5,
  gap: 0.18,
  cardGap: 0.1,
  pad: 0.07,
  pt: 8,
}

export function columnOf(geo, m = COLUMN_METRICS) {
  const w = geo?.column
  return typeof w === "number" && Number.isFinite(w) && w > 0 ? { ...m, w } : m
}

export function cardHeight(text, m = COLUMN_METRICS) {
  const inner = m.w - m.pad * 2
  const lines = labelLines(wrapLabel(String(text), inner, m.pt)).length
  return Math.max(m.pt * 1.35 / 72 + m.pad * 2, (m.pt * 1.35 * lines) / 72 + m.pad * 2)
}

const LEGEND_SYMBOL_FAMILIES = new Set(["fill", "flow-fill"])

const metricsFor = (c, metrics) => (LEGEND_SYMBOL_FAMILIES.has(c.family) ? { ...metrics, w: metrics.legendCardW ?? LEGEND_CARD_W } : metrics)

export function layoutSideColumn(cards, { x, y, h, metrics = COLUMN_METRICS } = {}) {
  const out = []
  const overflow = []
  let cy = y
  for (const c of cards) {
    const m = metricsFor(c, metrics)
    const ch = cardHeight(c.text, m)
    if (cy + ch > y + h + 1e-9) { overflow.push(c.id); continue }
    out.push({ ...c, x, y: cy, w: m.w, h: ch })
    cy += ch + m.cardGap
  }
  return { cards: out, overflow, usedH: Math.max(0, cy - y - metrics.cardGap) }
}


export function layoutBottomBand(cards, { x = 0, y = 0, w, h, metrics = COLUMN_METRICS } = {}) {
  const out = []
  const overflow = []
  const usableFor = (c) => w - (LEGEND_SYMBOL_FAMILIES.has(c.family) ? 0 : CHIP_METRICS.size / 2)
  let cx = x
  let rowY = y
  let rowH = 0
  for (const c of cards) {
    const m = metricsFor(c, metrics)
    const ch = cardHeight(c.text, m)
    if (cx > x && cx + m.w > x + usableFor(c) + 1e-9) {
      rowY += rowH + m.cardGap
      cx = x
      rowH = 0
    }
    if (rowY + ch > y + h + 1e-9) { overflow.push(c.id); continue }
    out.push({ ...c, x: cx, y: rowY, w: m.w, h: ch })
    cx += m.w + m.cardGap
    rowH = Math.max(rowH, ch)
  }
  return { cards: out, overflow, usedH: Math.max(0, rowY + rowH - y) }
}

export function fitBand(cards, w, metrics = COLUMN_METRICS) {
  let best = null
  for (let cw = metrics.w; cw <= w / 2 + 1e-9; cw = Math.round((cw + 0.25) * 100) / 100) {
    const m = { ...metrics, w: cw }
    const h = layoutBottomBand(cards, { x: 0, y: 0, w, h: Infinity, metrics: m }).usedH
    if (!best || h < best.height - 1e-9) best = { cardW: cw, height: h }
  }
  return best ?? { cardW: metrics.w, height: 0 }
}

export function bandHeight(cards, w, metrics = COLUMN_METRICS) {
  return layoutBottomBand(cards, { x: 0, y: 0, w, h: Infinity, metrics }).usedH
}

export function cardChipBox(card, m = CHIP_METRICS) {
  return { x: card.x + card.w - m.size / 2, y: card.y + card.h - m.size / 2, w: m.size, h: m.size }
}


export const CHANGE_FILLS = {
  new: { fill: "FDF3D6", line: "FF8000", label: "New" },
  changed: { fill: "DDE7F7", line: "0070DD", label: "Changed" },
  existing: { fill: "FFFFFF", line: "C9CFD8", label: "Existing" },
}

export const CHANGE_INKS = {
  new: "FF8000",
  changed: "0070DD",
  existing: "1F2430",
}


export const CHANGE_CHIPS = {
  new: { fill: "FF8000" },
  changed: { fill: "0070DD" },
}

export const CHANGE_CHIP_OUTLINE = { colour: "1F2430", pt: 0.5 }

export function changeLegend(geo) {
  const used = new Set()
  for (const z of geo.zones ?? []) if (z.change && CHANGE_FILLS[z.change]) used.add(z.change)
  for (const it of geo.items ?? []) if (it.change && CHANGE_FILLS[it.change]) used.add(it.change)
  return Object.keys(CHANGE_FILLS).filter((k) => used.has(k)).map((k) => ({ id: `change:${k}`, change: k, ...CHANGE_FILLS[k] }))
}

export function flowChangeLegend(geo) {
  const used = new Set()
  const edges = geo.edges ?? []
  for (const e of edges) if (e.change && CHANGE_INKS[e.change]) used.add(e.change)
  return Object.keys(CHANGE_INKS).filter((k) => used.has(k))
    .map((k) => ({
      id: `flow-change:${k}`, change: k, ink: CHANGE_INKS[k], label: CHANGE_FILLS[k].label,
      dashed: edges.filter((e) => e.change === k).every((e) => e.dashed === true),
    }))
}


export const STATUS_CHIPS = {
  current: { letter: "C", label: "Status: Current", fill: "2E7D4F" },
  target: { letter: "T", label: "Status: Target", fill: "B35F00" },
}

export function statusChipBox(box, m = CHIP_METRICS) {
  return { x: box.x + box.w - m.size / 2, y: box.y + box.h - m.size / 2, w: m.size, h: m.size }
}

export function zoneStatusChipBox(zone, m = CHIP_METRICS) {
  return statusChipBox(zone, m)
}

export function placeStatusChips(geo, { metrics = CHIP_METRICS, occupied = [] } = {}) {
  const items = geo.items ?? []
  const out = new Map()
  const unplaced = []

  const targets = []
  items.forEach((it, i) => {
    if (it.status && STATUS_CHIPS[it.status]) targets.push({ key: `item-${i}`, box: it, own: it })
  })
  const marked = (geo.zones ?? []).filter((z) => z.status && STATUS_CHIPS[z.status])
  for (const z of [...marked].sort((a, b) => a.w * a.h - b.w * b.h)) targets.push({ key: z.id, box: z, own: null })

  for (const t of targets) {
    const obstacles = []
    for (const it of items) if (it !== t.own) obstacles.push({ x: it.x, y: it.y, w: it.w, h: it.h })
    for (const o of occupied) obstacles.push(o)

    const base = statusChipBox(t.box, metrics)
    const step = metrics.size + metrics.lead
    let best = null
    for (let x = base.x; x >= t.box.x - metrics.size / 2 - 1e-9; x -= step) {
      const cand = { ...base, x }
      let p = 0
      for (const o of obstacles) p += overlapArea(cand, o)
      for (const b of out.values()) p += overlapArea(cand, b)
      if (p <= 1e-12) { best = cand; break }
    }
    if (!best) { unplaced.push(t.key); continue }
    out.set(t.key, best)
  }
  return { chips: out, unplaced }
}

export function placeAllChips(geo, { noteIds = [], labels = null, metrics = chipMetrics(), idTexts = null } = {}) {
  const wantIds = idTexts instanceof Map && idTexts.size > 0
  const notes = placeChips(geo, wantIds ? [] : noteIds, { metrics, labels })
  const ids = wantIds
    ? placeIdChips(geo, idTexts, { labels })
    : { chips: new Map(), unplaced: [] }
  const status = placeStatusChips(geo, {
    metrics,
    occupied: [...notes.chips.values(), ...ids.chips.values()],
  })
  return { notes, ids, status }
}

export function statusLegend(geo) {
  const used = new Set()
  for (const z of geo.zones ?? []) if (z.status && STATUS_CHIPS[z.status]) used.add(z.status)
  for (const it of geo.items ?? []) if (it.status && STATUS_CHIPS[it.status]) used.add(it.status)
  return Object.keys(STATUS_CHIPS).filter((k) => used.has(k)).map((k) => ({ id: `status:${k}`, status: k, ...STATUS_CHIPS[k] }))
}


function bendCount(points) {
  return Math.max(0, (points?.length ?? 0) - 2)
}

function routeLength(points) {
  let n = 0
  for (let i = 0; i < (points?.length ?? 0) - 1; i++) n += Math.hypot(points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1])
  return n
}

export function collapseEdges(geo, graph, { representative = "straightest" } = {}) {
  if (representative !== "straightest") throw new Error(`unknown representative rule "${representative}"`)
  const ends = new Map()
  for (const f of graph?.flows ?? []) ends.set(f.id, `${f.from} ${f.to}`)

  const order = []
  const byPair = new Map()
  for (const e of geo.edges ?? []) {
    const key = ends.get(e.id) ?? ` unpaired:${e.id}`
    if (!byPair.has(key)) { byPair.set(key, []); order.push(key) }
    byPair.get(key).push(e)
  }

  const edges = []
  const groups = []
  for (const key of order) {
    const members = byPair.get(key)
    if (members.length === 1) { edges.push(members[0]); continue }
    const rep = [...members].sort((a, b) =>
      bendCount(a.points) - bendCount(b.points) ||
      routeLength(a.points) - routeLength(b.points) ||
      String(a.id).localeCompare(String(b.id)))[0]
    const collapsed = { id: rep.id, points: rep.points, collapsedFrom: members.map((m) => m.id) }
    const valuesOf = (field) => new Set(members.map((m) => (typeof m[field] === "string" && m[field] ? m[field] : "")))
    const disagreed = []
    if (members.some((m) => m.dashed === true)) collapsed.dashed = true
    if (new Set(members.map((m) => m.dashed === true)).size > 1) disagreed.push("dashed")

    const statuses = valuesOf("status")
    if (statuses.size > 1) disagreed.push("status")
    if (statuses.has("target")) collapsed.status = "target"
    else if (statuses.size === 1 && [...statuses][0]) collapsed.status = [...statuses][0]

    const changes = valuesOf("change")
    if (changes.size > 1) disagreed.push("change")
    if (changes.size === 1) { const only = [...changes][0]; if (only) collapsed.change = only }
    else if (changes.has("new") || changes.has("changed")) collapsed.change = "changed"

    edges.push(collapsed)
    groups.push({ id: rep.id, members: members.map((m) => m.id), ...(disagreed.length ? { disagreed } : {}) })
  }
  return { geo: { ...geo, edges }, groups }
}

export function roomArmed(env = process.env) {
  return env.JQIT_DIAGRAM_ROOM === "1"
}

export function resolveAnnotation(geo, opts = {}, env = process.env) {
  const preferred = geo?.annotation === "bottom" ? "bottom" : "side"
  if (!roomArmed(env)) return { annotation: preferred, column: null, why: "flag off", measurements: [] }

  const chosen = chooseAnnotation(geo, opts)
  const byName = Object.fromEntries(chosen.measurements.map((m) => [m.annotation, m]))
  const pref = byName[preferred]

  if (pref && pref.holds && pref.margin >= 0) {
    return { annotation: preferred, column: null, why: `${preferred} clears the floor (margin ${pref.margin})`, measurements: chosen.measurements }
  }
  const other = byName[preferred === "bottom" ? "side" : "bottom"]
  if (other && other.holds && other.margin >= 0) {
    return {
      annotation: other.annotation,
      column: other.columnW ? { ...COLUMN_METRICS, w: other.columnW } : null,
      why: `${preferred} breaches the type floor (margin ${pref?.margin ?? "n/a"}); ${other.annotation} clears it (margin ${other.margin})`,
      measurements: chosen.measurements,
    }
  }
  return {
    annotation: chosen.annotation,
    column: null,
    why: "neither arrangement clears the type floor; the ruled third rung (a free corner) is not built",
    cornerUnavailable: true,
    measurements: chosen.measurements,
  }
}

export function chooseAnnotation(geo, opts = {}, { columnWidths = null } = {}) {
  const measure = (annotation, column = opts.column ?? null) => {
    const r = toDrawOps(geo, { ...opts, annotation, ...(column ? { column } : {}) })
    return {
      annotation,
      columnW: annotation === "side" ? (column?.w ?? columnOf(geo).w) : null,
      result: r,
      pt: r.smallestType.pt,
      margin: r.smallestType.margin,
      scale: r.fit.scale,
      overflow: r.noteOverflow.length,
      unkeyed: r.unkeyedNotes.length,
      unplacedStatus: r.unplacedStatus.length,
      holds: r.noteOverflow.length === 0,
    }
  }
  const sideWidths = columnWidths ?? [COLUMN_METRICS.w, 2.0, 1.7, 1.4]
  const sideRuns = sideWidths.map((w) => measure("side", { ...COLUMN_METRICS, ...(opts.column ?? {}), w }))
  let bestSide = sideRuns[0]
  for (const m of sideRuns) {
    if ((m.holds && !bestSide.holds) || (m.holds === bestSide.holds && m.pt > bestSide.pt + 1e-9)) bestSide = m
  }
  const measurements = [bestSide, measure("bottom")]
  const candidates = measurements.filter((m) => m.holds)
  const pool = candidates.length ? candidates : measurements.filter((m) => m.annotation === "side")
  let best = pool[0]
  for (const m of pool) if (m.pt > best.pt + 1e-9) best = m
  return { annotation: best.annotation, result: best.result, measurements }
}

export const LAYOUT_EMITTED_FILES = ["diagram-layout.mjs", "diagram-layout.d.mts"]

export const LAYOUT_STAMP_NAME = "DIAGRAM_LAYOUT_VERSION"