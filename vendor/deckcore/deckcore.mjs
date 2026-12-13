// Baked from the jqit:ppt deck engine with its comments removed by vendor/bake-deckcore.mjs. Never edit it by hand.
export const DECKCORE_VERSION = "2.26.1"

import { toDrawOps, typeAtScale, TAIL_MARK_RADIUS } from "./diagram-layout.mjs"

export const PATCH_HEX = { green: "2E7D32", amber: "B7791F", red: "C0392B", black: "2A2E37" }
const INK = "10141A"
const MUTED = "5B6472"
const RULE = "D5D9E0"
const WASH = "F4F6F8"
const PAPER = "FFFFFF"
const NEUTRAL = "8A94A3"
const BAND_GREYS = ["C6CED8", "D6DCE4", "E4E9EF", "F0F3F7"]

export function darken(hex, factor) {
  const n = hex.replace("#", "")
  const ch = [0, 2, 4].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(n.slice(i, i + 2), 16) * factor))))
  return ch.map((c) => c.toString(16).padStart(2, "0")).join("").toUpperCase()
}

function parseHex(hex) {
  const h = hex.replace("#", "")
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
}

function relativeLuminance([r, g, b]) {
  const channel = (c) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

export function contrastRatio(hexA, hexB) {
  const la = relativeLuminance(parseHex(hexA))
  const lb = relativeLuminance(parseHex(hexB))
  const [hi, lo] = la > lb ? [la, lb] : [lb, la]
  return (hi + 0.05) / (lo + 0.05)
}

export function safeTextOn(background) {
  return contrastRatio("#000000", background) >= contrastRatio("#ffffff", background) ? "#000000" : "#ffffff"
}

export function compositeOver(hex, backingHex, alpha) {
  const c = parseHex(hex)
  const b = parseHex(backingHex)
  return c.map((v, i) => Math.round(alpha * v + (1 - alpha) * b[i]))
    .map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase()
}

export const DEFAULT_PANEL = { colour: "1A1A1A", opacity: 0.75, cap: 0.9, step: 0.05, minRatio: 4.5 }

export function panelGuarantee({ text = "FFFFFF", panel = DEFAULT_PANEL.colour, opacity = DEFAULT_PANEL.opacity,
  cap = DEFAULT_PANEL.cap, step = DEFAULT_PANEL.step, minRatio = DEFAULT_PANEL.minRatio } = {}) {
  const attempts = []
  for (let a = opacity; a <= cap + 1e-9; a = Math.round((a + step) * 1000) / 1000) {
    const overBlack = contrastRatio(text, compositeOver(panel, "000000", a))
    const overWhite = contrastRatio(text, compositeOver(panel, "FFFFFF", a))
    attempts.push({ opacity: Math.round(a * 100) / 100, overBlack, overWhite })
    if (overBlack >= minRatio && overWhite >= minRatio) {
      return {
        ok: true,
        opacity: Math.round(a * 100) / 100,
        ratios: { overBlack: Math.round(overBlack * 100) / 100, overWhite: Math.round(overWhite * 100) / 100 },
        reason: `passes over both extremes at ${Math.round(a * 100)}% — so it passes over any image`,
      }
    }
  }
  const last = attempts[attempts.length - 1]
  return {
    ok: false,
    opacity: null,
    ratios: { overBlack: Math.round(last.overBlack * 100) / 100, overWhite: Math.round(last.overWhite * 100) / 100 },
    reason: `text ${text} on panel ${panel} cannot reach ${minRatio}:1 over both extremes at the ${Math.round(cap * 100)}% cap — the pair is wrong, not the image`,
  }
}

export const LOGO_DEFAULTS = { clearSpaceRatio: 0.5, minWordmarkIn: 0.3, minSymbolIn: 0.2 }

export function checkLogo({ heightIn, widthIn, clearIn, kind = "wordmark", aspect = null, drawnAspect = null }, supplied = null) {
  const rules = { ...LOGO_DEFAULTS, ...(supplied ?? {}) }
  const from = (key) => (supplied && key in supplied ? "ERROR" : "WARN")
  const findings = []
  const minH = kind === "symbol" ? rules.minSymbolIn : rules.minWordmarkIn
  const minKey = kind === "symbol" ? "minSymbolIn" : "minWordmarkIn"
  if (heightIn < minH) {
    findings.push({ rule: "logo-min-size", severity: from(minKey),
      detail: `${kind} drawn at ${heightIn}in, below the ${minH}in minimum` })
  }
  if (clearIn !== undefined && clearIn < heightIn * rules.clearSpaceRatio - 1e-9) {
    findings.push({ rule: "logo-clear-space", severity: from("clearSpaceRatio"),
      detail: `${clearIn}in of clear space, below ${rules.clearSpaceRatio}x the ${heightIn}in height` })
  }
  if (aspect !== null && drawnAspect !== null && Math.abs(aspect - drawnAspect) > 0.01) {
    findings.push({ rule: "logo-aspect", severity: "ERROR",
      detail: `drawn at ${drawnAspect.toFixed(3)} against the supplied ${aspect.toFixed(3)}` })
  }
  return findings
}

export function logoBoxes(assets, L, style = "band") {
  const out = []
  const card = assets?.cover?.logoCard
  if (card?.path && style === "white") {
    const h = card.heightIn ?? 0.7
    const w = h * aspectOrThrow(card, "the cover logo")
    out.push({ where: "cover.logoCard", logo: card, box: { x: L.marginL, y: 0.45, w, h } })
    const secondary = assets?.cover?.logoSecondary
    if (secondary?.path) {
      const sh = secondary.heightIn ?? h * 0.55
      const sw = sh * aspectOrThrow(secondary, "the cover secondary logo")
      out.push({ where: "cover.logoSecondary", logo: secondary, box: { x: L.marginL, y: 0.45 + h + 0.13, w: sw, h: sh } })
    }
  } else if (card?.path) {
    const h = card.heightIn ?? 1.0
    const w = h * aspectOrThrow(card, "the cover logo")
    out.push({ where: "cover.logoCard", logo: card, box: { x: L.rightEdge - w, y: 0.82, w, h } })
  }
  const mark = assets?.logoMark
  if (mark?.path) {
    const h = mark.heightIn ?? 0.32
    const w = h * aspectOrThrow(mark, "the per-page logo mark")
    out.push({ where: "logoMark", logo: mark, box: { x: L.rightEdge - w, y: 0.28, w, h } })
  }
  return out
}

export function checkAssets(assets, L) {
  return logoBoxes(assets, L).flatMap(({ where, logo, box }) =>
    checkLogo(
      { heightIn: box.h, widthIn: box.w, clearIn: box.h * (logo.clearSpaceRatio ?? LOGO_DEFAULTS.clearSpaceRatio),
        kind: logo.kind ?? "wordmark", aspect: logo.aspect ?? null, drawnAspect: box.w / box.h },
      logo.supplied ?? null,
    ).map((f) => ({ ...f, where })),
  )
}

export function assetSlotsFor(archetype) {
  if (archetype === "cover") return ["background", "logoCard", "logoSecondary"]
  if (archetype === "divider") return ["background"]
  if (archetype === "diagram") return ["image"]
  return []
}

export const BRAND_CHROME_ROLES = ["primary", "deep", "onPrimary", "accent", "band", "dark", "secondaryPrimary", "heading", "body"]
export const STATUS_KEYS = ["green", "amber", "red", "black"]

export function paletteReachesStatus(palette = {}) {
  return Object.keys(palette).filter((k) => STATUS_KEYS.includes(k) || !BRAND_CHROME_ROLES.includes(k))
}

export const NEUTRAL_BRAND = {
  primary: "3F4A5A",
  deep: darken("3F4A5A", 0.72),
  onPrimary: "FFFFFF",
  heading: "Arial",
  body: "Arial",
  justification:
    "Graphite, because the neutral default must not look like anybody's brand. A board pack carries " +
    "status colour that has to mean one fixed thing, so the chrome around it is deliberately the " +
    "quietest colour that still holds white text at contrast.",
}

export const DEFAULT_MARKING = { colour: PATCH_HEX.black, sizePt: 8, tracking: 1.4, topY: 0.1, bottomY: 7.18, showTop: false }

export const DEFAULT_REGISTER = {
  sectionLabel: "SECTION",
  scoreOutOf: "out of 100",
  bandsPrefix: "Bands",
  pageSeparator: "/",
  recommendedLabel: "Recommended",
  riskScalePrefix: "Risk scale",
  strideCategory: "STRIDE category",
  strideAiCategory: "STRIDE-AI category",
  inherentRisk: "Inherent risk",
  residualRisk: "Residual risk",
  strideLegend:
    "How to read this table: each row states the risk BEFORE controls, the controls proposed or in " +
    "place, then the risk AFTER them. A residual rating is a claim about what the controls achieve.",
  strideAiLegend:
    "How to read this table: the STRIDE-AI lens over the solution's AI components, read the same way " +
    "— risk before controls, the controls, then the risk after them.",
}

export const DEFAULT_LAYOUT = {
  wideW: 13.33,
  wideH: 7.5,
  railW: 0.22,
  marginL: 0.78,
  marginR: 0.6,
  bodyTop: 1.42,
  bodyBottom: 6.59,
  footRuleY: 6.84,
  footY: 6.94,
  chartX: 13.33 / 2,
  chartGutter: 0.35,
  contentTopGapIn: 0.25,
}

export const DEFAULT_TYPE = {
  score: 66,
  statValue: 28,
  slideTitle: 24,
  ordinal: 20,
  body: 15,
  detail: 14,
  statLabel: 11,
  caption: 11,
  note: 9,
  floor: 8,
}

function deepFreeze(o) {
  for (const v of Object.values(o)) if (v && typeof v === "object") deepFreeze(v)
  return Object.freeze(o)
}

export function settleStyle(opts = {}) {
  const layout = { ...DEFAULT_LAYOUT, ...(opts.layout ?? {}) }
  const L = {
    ...layout,
    contentW: layout.wideW - layout.marginL - layout.marginR,
    rightEdge: layout.wideW - layout.marginR,
    chartW: layout.wideW - layout.marginR - layout.chartX,
    leftW: layout.chartX - layout.marginL - layout.chartGutter,
  }
  if (opts.brand && !String(opts.brand.justification ?? NEUTRAL_BRAND.justification).trim()) {
    throw new Error(
      "deckcore: a brand profile needs a `justification` — one sentence saying why this colour. A " +
        "profile that cannot state it is copying a recipe. Nobody can check the sentence is good; " +
        "its absence is what is checkable, and absence is the case worth catching.",
    )
  }
  const brand = { ...NEUTRAL_BRAND, ...(opts.brand ?? {}) }
  brand.accent = brand.accent ?? brand.primary
  brand.dark = brand.dark ?? brand.deep
  brand.band = brand.band ?? WASH
  return deepFreeze({
    brand,
    marking: { ...DEFAULT_MARKING, ...(opts.marking ?? {}) },
    register: { ...DEFAULT_REGISTER, ...(opts.register ?? {}) },
    type: { ...DEFAULT_TYPE, ...(opts.type ?? {}) },
    thresholds: Object.freeze([...(opts.thresholds ?? [])]),
    assets: opts.assets ? { ...opts.assets } : null,
    diagramBySlide: opts.diagramBySlide ? { ...opts.diagramBySlide } : null,
    diagramNotesBySlide: opts.diagramNotesBySlide ? { ...opts.diagramNotesBySlide } : null,
    panel: { ...DEFAULT_PANEL, ...(opts.panel ?? {}) },
    body: { ...DEFAULT_BODY_STYLE, ...(opts.body ?? {}) },
    L,
  })
}

function toneHex(key, brand) {
  switch (key) {
    case "green":
    case "positive":
      return PATCH_HEX.green
    case "amber":
    case "warning":
      return PATCH_HEX.amber
    case "red":
    case "danger":
      return PATCH_HEX.red
    case "black":
      return PATCH_HEX.black
    case "neutral":
      return NEUTRAL
    case "brand":
      return brand.primary
    default:
      return INK
  }
}

function rule(slide, ctx, y, x = ctx.L.marginL, w = ctx.L.contentW, colour = RULE) {
  slide.addShape("rect", { x, y, w, h: 0.012, fill: { color: colour }, line: { width: 0 } })
}

function drawMarking(slide, classification, ctx, onPanel = null, within = null) {
  const { marking, brand, L } = ctx
  const colour = onPanel ?? marking.colour
  const text = classification.toUpperCase()
  const x = within?.x ?? L.marginL
  const w = within?.w ?? L.contentW
  if (marking.showTop) {
    slide.addText(text, {
      x, y: marking.topY, w, h: 0.2, fontSize: marking.sizePt, bold: true, charSpacing: marking.tracking,
      color: colour, fontFace: brand.body, align: "center",
    })
  }
  slide.addText(text, {
    x, y: marking.bottomY, w, h: 0.2, fontSize: marking.sizePt, bold: true, charSpacing: marking.tracking,
    color: colour, fontFace: brand.body, align: "center",
  })
}

function footerSaysTheMarking(footer, classification) {
  const norm = (v) => (v ?? "").replace(/\s+/g, " ").trim().toLowerCase()
  return norm(footer) === norm(classification)
}

const DEFAULT_TITLE_BOX_H = 0.66
const DEFAULT_TITLE_RULE_Y = 1.34
const TITLE_TOP_Y = 0.62
const TITLE_LINE_HEIGHT_FACTOR = 1.2

const BOLD_ADVANCE_WIDTHS_1000 = {
  " ": 278, "!": 333, "\"": 474, "#": 556, $: 556, "%": 889, "&": 722, "'": 238,
  "(": 333, ")": 333, "*": 389, "+": 584, ",": 278, "-": 333, ".": 278, "/": 278,
  0: 556, 1: 556, 2: 556, 3: 556, 4: 556, 5: 556, 6: 556, 7: 556, 8: 556, 9: 556,
  ":": 333, ";": 333, "<": 584, "=": 584, ">": 584, "?": 611, "@": 975,
  A: 722, B: 722, C: 722, D: 722, E: 667, F: 611, G: 778, H: 722, I: 278, J: 556,
  K: 722, L: 611, M: 833, N: 722, O: 778, P: 667, Q: 778, R: 722, S: 667, T: 611,
  U: 722, V: 667, W: 944, X: 667, Y: 667, Z: 611,
  "[": 333, "\\": 278, "]": 333, "^": 584, _: 556, "`": 333,
  a: 556, b: 611, c: 556, d: 611, e: 556, f: 333, g: 611, h: 611, i: 278, j: 278,
  k: 556, l: 278, m: 889, n: 611, o: 611, p: 611, q: 611, r: 389, s: 556, t: 333,
  u: 611, v: 556, w: 778, x: 556, y: 556, z: 500,
  "{": 389, "|": 280, "}": 389, "~": 584,
}
const BOLD_ADVANCE_DEFAULT_1000 = 611

function measureBoldTextWidthIn(text, fontSizePt, charSpacingPt = 0) {
  const s = text ?? ""
  let units = 0
  for (const ch of s) units += BOLD_ADVANCE_WIDTHS_1000[ch] ?? BOLD_ADVANCE_DEFAULT_1000
  return (units / 1000) * (fontSizePt / 72) + (s.length * charSpacingPt) / 72
}

function estimateTitleLines(title, widthIn, fontSizePt, charSpacingPt = 0) {
  const avgCharWidthIn = (fontSizePt * 0.52 + charSpacingPt) / 72
  const charsPerLine = Math.max(1, Math.floor(widthIn / avgCharWidthIn))
  return Math.max(1, Math.ceil((title ?? "").length / charsPerLine))
}

function estimateTextWidthIn(text, fontSizePt, charSpacingPt = 0) {
  const len = (text ?? "").length
  return (len * fontSizePt * 0.52) / 72 + (len * charSpacingPt) / 72
}

const COVER_PANEL_WIDTH_CAP_RATIO = 0.62
const COVER_PANEL_FALLBACK_RATIO = 0.55
const COVER_PANEL_RIGHT_PAD_IN = 0.3
const COVER_TITLE_FONT_PT = 38
const COVER_SUBTITLE_FONT_PT = 13
const COVER_SUBTITLE_CHAR_SPACING_PT = 1.6
const COVER_TITLE_FONT_FLOOR_RATIO = 0.8
const COVER_TITLE_FONT_STEP_PT = 1
const COVER_TITLE_RULE_CLEARANCE_IN = 0.15

export function coverPanelGeometry(s, L) {
  const capRatio = s.cover?.panelMaxFraction ?? COVER_PANEL_WIDTH_CAP_RATIO
  const capW = L.wideW * capRatio
  const subtitleW = measureBoldTextWidthIn((s.subtitle ?? "").toUpperCase(), COVER_SUBTITLE_FONT_PT, COVER_SUBTITLE_CHAR_SPACING_PT)

  if (s.cover?.titleSingleLine) {
    const floorPt = Math.floor(COVER_TITLE_FONT_PT * COVER_TITLE_FONT_FLOOR_RATIO)
    let fontPt = COVER_TITLE_FONT_PT
    let titleW = measureBoldTextWidthIn(s.title, fontPt)
    let wanted = L.marginL + Math.max(titleW, subtitleW) + COVER_PANEL_RIGHT_PAD_IN
    while (wanted > capW && fontPt > floorPt) {
      fontPt -= COVER_TITLE_FONT_STEP_PT
      titleW = measureBoldTextWidthIn(s.title, fontPt)
      wanted = L.marginL + Math.max(titleW, subtitleW) + COVER_PANEL_RIGHT_PAD_IN
    }
    const width = Math.min(capW, wanted)
    return { width, innerW: width - L.marginL - COVER_PANEL_RIGHT_PAD_IN, titleFontPt: fontPt }
  }

  const titleW = measureBoldTextWidthIn(s.title, COVER_TITLE_FONT_PT)
  const wanted = L.marginL + Math.max(titleW, subtitleW) + COVER_PANEL_RIGHT_PAD_IN
  const width = Math.min(capW, wanted)
  return { width, innerW: width - L.marginL - COVER_PANEL_RIGHT_PAD_IN, titleFontPt: COVER_TITLE_FONT_PT }
}

function titleReserve(title, L, T) {
  let fontSize = T.slideTitle
  let lines = estimateTitleLines(title, L.contentW, fontSize)
  if (lines > 2) {
    fontSize = Math.round(fontSize * 0.85)
    lines = estimateTitleLines(title, L.contentW, fontSize)
  }
  lines = Math.min(2, Math.max(1, lines))
  if (lines <= 1 && fontSize === T.slideTitle) {
    return { fontSize, boxH: DEFAULT_TITLE_BOX_H, ruleY: DEFAULT_TITLE_RULE_Y }
  }
  const lineH = (fontSize * TITLE_LINE_HEIGHT_FACTOR) / 72
  const boxH = Math.max(DEFAULT_TITLE_BOX_H, lines * lineH + 0.18)
  return { fontSize, boxH, ruleY: TITLE_TOP_Y + boxH + 0.06 }
}

function drawChrome(slide, s, ctx, meta, page, total) {
  const { brand, register, L, type: T } = ctx
  slide.background = { color: PAPER }
  slide.addShape("rect", { x: 0, y: 0, w: L.railW, h: L.wideH, fill: { color: brand.primary }, line: { width: 0 } })
  drawMarking(slide, meta.classification, ctx)

  const eyebrow = [s.section ? String(s.section).padStart(2, "0") : null, meta.organisation].filter(Boolean).join(" - ")
  slide.addText(eyebrow.toUpperCase(), {
    x: L.marginL, y: 0.38, w: L.contentW, h: 0.24,
    fontSize: 9, bold: true, charSpacing: 1.2, color: MUTED, fontFace: brand.body,
  })
  const titleFit = titleReserve(s.title, L, T)
  slide.addText(s.title, {
    x: L.marginL, y: TITLE_TOP_Y, w: L.contentW, h: titleFit.boxH,
    fontSize: titleFit.fontSize, bold: true, color: INK, fontFace: brand.heading, valign: "top",
  })
  rule(slide, ctx, titleFit.ruleY, L.marginL, L.contentW)
  if (s.rule?.accent) rule(slide, ctx, titleFit.ruleY, L.marginL, 1.1, brand.accent)

  rule(slide, ctx, L.footRuleY)
  if (!footerSaysTheMarking(s.footer, meta.classification)) {
    slide.addText(s.footer, {
      x: L.marginL, y: L.footY, w: L.contentW - 1.2, h: 0.28, fontSize: 8, color: MUTED, fontFace: brand.body, align: "left",
    })
  }
  if (page !== null) {
    slide.addText(`${page} ${register.pageSeparator} ${total}`, {
      x: L.rightEdge - 1.2, y: L.footY, w: 1.2, h: 0.28, fontSize: 8, color: MUTED, fontFace: brand.body, align: "right",
    })
  }

  for (const { where, logo, box } of logoBoxes(ctx.assets, L)) {
    if (where === "logoMark") drawLogo(slide, logo, ctx, box, false)
  }
  return titleFit
}

function drawStats(slide, stats, ctx, top) {
  const { brand, L } = ctx
  const gap = 0.2
  const h = 1.18
  const evenW = (L.contentW - gap * (stats.length - 1)) / stats.length
  const w = Math.min(evenW, (L.contentW - gap * 2) / 3)
  stats.forEach((stat, i) => {
    const x = L.marginL + i * (w + gap)
    slide.addShape("roundRect", {
      x, y: top, w, h, rectRadius: 0.06,
      fill: { color: WASH }, line: { color: RULE, width: 0.75 },
    })
    slide.addText(stat.value, {
      x: x + 0.18, y: top + 0.1, w: w - 0.36, h: 0.5,
      fontSize: 28, bold: true, color: toneHex(stat.tone, brand), fontFace: brand.heading, valign: "top",
    })
    slide.addText(stat.label, {
      x: x + 0.18, y: top + 0.6, w: w - 0.36, h: 0.28, fontSize: 11, bold: true, color: INK, fontFace: brand.body,
    })
    if (stat.note) {
      slide.addText(stat.note, {
        x: x + 0.18, y: top + 0.85, w: w - 0.36, h: 0.24, fontSize: 9, color: MUTED, fontFace: brand.body,
      })
    }
  })
  return top + h + 0.3
}

function drawChip(slide, text, x, y, w, fill, size = null) {
  const h = size?.h ?? 0.34
  slide.addShape("roundRect", { x, y, w, h, rectRadius: h / 2, fill: { color: fill }, line: { width: 0 } })
  slide.addText(text, {
    x, y, w, h, fontSize: size?.fontSize ?? 11, bold: true, align: "center", valign: "middle",
    ...(size ? { margin: [0, 0, 0, 0] } : {}),
    color: safeTextOn(`#${fill}`).replace("#", ""), fontFace: "Arial",
  })
}

const DEFAULT_BODY_STYLE = { bold: false, fontSizePt: null, bullet: "round" }

function resolveBullet(bullet) {
  if (bullet === "none") return false
  if (bullet === "round") return true
  return bullet
}

function bodyText(slide, lines, ctx, opts = {}) {
  const { brand, L, body: bodyDefault } = ctx
  const {
    x = L.marginL, y = L.bodyTop, w = L.contentW, h = L.bodyBottom - L.bodyTop,
    bullet: bulletOpt = bodyDefault?.bullet ?? true,
    fontSize = bodyDefault?.fontSizePt ?? 14,
    bold: boldOpt = bodyDefault?.bold ?? false,
    paraSpaceAfterPt: paraOpt = 8,
  } = opts
  const blockBullet = resolveBullet(bulletOpt)
  const paragraphs = lines.map((line) => {
    const item = typeof line === "string" ? { text: line } : line
    const bulletHere = item.bullet !== undefined ? resolveBullet(item.bullet) : blockBullet
    const indentLevel = item.indentLevel ?? 0
    const runOpts = { bullet: bulletHere ? { indent: 16 + indentLevel * 20 } : false, breakLine: true, paraSpaceAfter: item.paraSpaceAfterPt ?? paraOpt }
    if (item.bold !== undefined) runOpts.bold = item.bold
    if (item.fontSizePt !== undefined) runOpts.fontSize = item.fontSizePt
    if (item.color !== undefined) runOpts.color = item.color
    if (item.bandWord) {
      const word = /^\S+/.exec(item.text)?.[0] ?? item.text
      const rest = item.text.slice(word.length)
      const leadOpts = { ...runOpts }
      delete leadOpts.breakLine
      const tailOpts = { breakLine: true }
      if (item.bold !== undefined) tailOpts.bold = item.bold
      if (item.fontSizePt !== undefined) tailOpts.fontSize = item.fontSizePt
      if (item.color !== undefined) tailOpts.color = item.color
      return rest
        ? [{ text: word, options: { ...leadOpts, color: toneHex(item.bandWord, brand) } }, { text: rest, options: tailOpts }]
        : [{ text: word, options: { ...runOpts, color: toneHex(item.bandWord, brand) } }]
    }
    return [{ text: item.text, options: runOpts }]
  }).flat()
  slide.addText(paragraphs, { x, y, w, h, fontSize, bold: boldOpt, color: INK, fontFace: brand.body, valign: "top", lineSpacingMultiple: 1.3 })
}

export function chartShowsLegend(chart) {
  return (chart?.series?.length ?? 0) > 1
}

function drawChart(slide, chart, ctx, box) {
  const { brand } = ctx
  const flip = chart.type !== "doughnut" && chart.type !== "line"
  const labels = flip ? [...chart.labels].reverse() : chart.labels
  const data = chart.series.map((s) => ({
    name: s.name,
    labels,
    values: flip ? [...s.values].reverse() : s.values,
  }))
  const colours = chart.pointColours
    ? (flip ? [...chart.pointColours].reverse() : chart.pointColours).map((c) => toneHex(c, brand))
    : chart.series.map((s) => toneHex(s.colour ?? "brand", brand))

  const base = {
    ...box,
    chartColors: colours,
    fill: PAPER,
    border: { pt: 0, color: PAPER },
    dataLabelFontFace: brand.body,
    dataLabelFontSize: 10,
    dataLabelColor: INK,
    legendFontFace: brand.body,
    legendFontSize: 10,
    legendColor: MUTED,
    catAxisLabelFontFace: brand.body,
    catAxisLabelFontSize: 10,
    catAxisLabelColor: MUTED,
  }

  if (chart.type === "bullet") {
    drawBullet(slide, chart, ctx, box)
    return
  }

  if (chart.type === "doughnut") {
    slide.addChart("doughnut", data, {
      ...base,
      holeSize: 62,
      showLegend: true,
      legendPos: "b",
      showValue: true,
      dataLabelPosition: "bestFit",
    })
    return
  }

  if (chart.type === "line") {
    slide.addChart("line", data, {
      ...base,
      lineSmooth: false,
      lineSize: 2.5,
      lineDataSymbol: "circle",
      lineDataSymbolSize: 6,
      showLegend: chartShowsLegend(chart),
      legendPos: "b",
      showValue: true,
      dataLabelPosition: "t",
      valAxisHidden: true,
      valGridLine: { style: "none" },
      valAxisLineShow: false,
      catAxisLineShow: true,
    })
    return
  }

  const stacked = chart.type === "barStacked" || chart.type === "barPercentStacked"
  slide.addChart("bar", data, {
    ...base,
    barDir: "bar",
    barGrouping: chart.type === "barPercentStacked" ? "percentStacked" : stacked ? "stacked" : "clustered",
    barGapWidthPct: 120,
    showLegend: chartShowsLegend(chart),
    legendPos: "b",
    showValue: !stacked,
    ...(stacked ? {} : { dataLabelPosition: "outEnd" }),
    valAxisHidden: true,
    valGridLine: { style: "none" },
    catAxisLineShow: false,
    valAxisLineShow: false,
  })
}

function drawBullet(slide, chart, ctx, box) {
  const { brand, register } = ctx
  const max = chart.max ?? 100
  const bands = chart.bands ?? []
  const rowH = 0.52
  const gap = 0.72
  const barH = 0.22
  const values = chart.series[0]?.values ?? []
  const VALUE_W = 0.7
  const trackW = Math.max(0.5, box.w - VALUE_W)

  chart.labels.forEach((label, i) => {
    const y = box.y + 0.2 + i * (rowH + gap)
    slide.addText(label, {
      x: box.x, y, w: box.w, h: 0.24, fontSize: 11, bold: true, color: INK, fontFace: brand.body,
    })
    const trackY = y + 0.3
    let from = 0
    bands.forEach((band, bi) => {
      slide.addShape("rect", {
        x: box.x + (from / max) * trackW,
        y: trackY,
        w: ((band.to - from) / max) * trackW,
        h: barH,
        fill: { color: BAND_GREYS[Math.min(bi, BAND_GREYS.length - 1)] },
        line: { width: 0 },
      })
      from = band.to
    })

    const value = values[i] ?? 0
    const tone = bands.find((b) => value <= b.to)?.tone
    slide.addShape("rect", {
      x: box.x, y: trackY + 0.055, w: (Math.max(0, Math.min(value, max)) / max) * trackW, h: barH - 0.11,
      fill: { color: toneHex(tone, brand) }, line: { width: 0 },
    })
    slide.addText(String(value), {
      x: box.x + trackW + 0.06, y: trackY - 0.04, w: VALUE_W, h: 0.3,
      fontSize: 11, bold: true, color: INK, fontFace: brand.heading,
    })

    const target = chart.targets?.[i]
    if (typeof target === "number") {
      slide.addShape("rect", {
        x: box.x + (target / max) * trackW - 0.015, y: trackY - 0.05, w: 0.03, h: barH + 0.1,
        fill: { color: INK }, line: { width: 0 },
      })
    }
  })

  if (bands.length > 0) {
    let from = 0
    const legend = bands
      .map((b) => {
        const range = b.to >= max ? `${from}+` : `${from} to ${b.to}`
        from = b.to + 1
        return `${range} ${b.label.toLowerCase()}`
      })
      .join("   ")
    slide.addText(`${register.bandsPrefix}: ${legend}`, {
      x: box.x, y: box.y + 0.2 + chart.labels.length * (rowH + gap) - 0.3, w: box.w, h: 0.5,
      fontSize: 9, color: MUTED, fontFace: brand.body, valign: "top",
    })
  }
}


const ROWS_CHART_BAR_MIN_IN = 0.22
const ROWS_CHART_BAR_MAX_IN = 0.34
const ROWS_CHART_BAR_PITCH_SHARE = 0.7
const ROWS_CHART_BAR_PITCH_CEILING = 0.85
function rowsChartBarHeightIn(pitchIn) {
  return Math.min(pitchIn * ROWS_CHART_BAR_PITCH_CEILING, Math.min(ROWS_CHART_BAR_MAX_IN, Math.max(ROWS_CHART_BAR_MIN_IN, pitchIn * ROWS_CHART_BAR_PITCH_SHARE)))
}
function anchorPitchIn(anchors, box) {
  if (anchors.length < 2) return Math.min(box.h, 1)
  let pitch = Infinity
  for (let i = 1; i < anchors.length; i++) pitch = Math.min(pitch, anchors[i] - anchors[i - 1])
  return pitch > 0 ? pitch : Math.min(box.h, 1)
}
const ROWS_CHART_LABEL_GAP_IN = 0.12
const ROWS_CHART_VALUE_GAP_IN = 0.08
const ROWS_CHART_VALUE_W_IN = 0.85
const ROWS_CHART_LEGEND_H_IN = 0.26
const ROWS_CHART_LEGEND_GAP_IN = 0.15
function rowsChartLegendBandIn(chart) {
  const stacked = chart.type === "barStacked" || chart.type === "barPercentStacked"
  return stacked && chart.series.length > 1 ? ROWS_CHART_LEGEND_H_IN + ROWS_CHART_LEGEND_GAP_IN : 0
}

function chartBarCount(chart) {
  return chart.labels.length
}

const BODY_LINE_SPACING_MULTIPLE = 1.3
const BODY_PARA_SPACE_AFTER_PT = 8
function itemCentresIn(count, top, fontSizePt) {
  const lineH = (fontSizePt * BODY_LINE_SPACING_MULTIPLE) / 72
  const pitch = lineH + BODY_PARA_SPACE_AFTER_PT / 72
  const first = top + lineH / 2
  const last = top + Math.max(0, count - 1) * pitch + lineH / 2
  return { first, last }
}

function measureChartLabelWidthIn(text, fontSizePt, bold) {
  return bold ? measureBoldTextWidthIn(text, fontSizePt) : ((text ?? "").length * fontSizePt * TABLE_AVG_CHAR_WIDTH_EM) / 72
}

function drawRowAlignedBarChart(slide, chart, ctx, box, anchors) {
  const { brand } = ctx
  const bold = !!chart.textBold
  const endValues = chart.endValues !== false
  const fontSize = 10
  const textColour = bold ? INK : MUTED
  const stacked = chart.type === "barStacked" || chart.type === "barPercentStacked"
  const percentStacked = chart.type === "barPercentStacked"
  const labels = chart.labels

  const labelColW = Math.max(0, ...labels.map((l) => measureChartLabelWidthIn(l, fontSize, bold)))
  const axisX = box.x + labelColW + ROWS_CHART_LABEL_GAP_IN
  const trackW = Math.max(0.3, box.x + box.w - axisX - ROWS_CHART_VALUE_GAP_IN - ROWS_CHART_VALUE_W_IN)
  const rowTotal = (i) => chart.series.reduce((sum, ser) => sum + (ser.values[i] ?? 0), 0)
  const max = stacked
    ? (percentStacked ? 1 : Math.max(1, ...labels.map((_, i) => rowTotal(i))))
    : Math.max(1, ...chart.series.flatMap((ser) => ser.values))

  const textOpts = { fontSize, bold, color: textColour, fontFace: brand.body, valign: "middle", margin: [0, 0, 0, 0] }
  const barH = rowsChartBarHeightIn(anchorPitchIn(anchors, box))
  const VALUE_BOX_H_IN = 0.26
  const valueLabel = (text, x, cy) =>
    slide.addText(text, { x, y: cy - VALUE_BOX_H_IN / 2, w: ROWS_CHART_VALUE_W_IN, h: VALUE_BOX_H_IN, align: "left", ...textOpts })
  labels.forEach((label, i) => {
    const cy = anchors[i]
    slide.addText(label, { x: box.x, y: cy - 0.12, w: labelColW, h: 0.24, align: "left", ...textOpts })
    const barY = cy - barH / 2
    if (stacked) {
      let x = axisX
      chart.series.forEach((ser) => {
        const v = ser.values[i] ?? 0
        const w = percentStacked ? (v / Math.max(1, rowTotal(i))) * trackW : (v / max) * trackW
        if (w > 0.001) {
          slide.addShape("rect", { x, y: barY, w, h: barH, fill: { color: toneHex(ser.colour ?? "brand", brand) }, line: { width: 0 } })
        }
        x += w
      })
      if (endValues) valueLabel(rowTotal(i).toLocaleString("en-AU"), x + ROWS_CHART_VALUE_GAP_IN, cy)
    } else {
      const v = chart.series[0]?.values[i] ?? 0
      const w = (v / max) * trackW
      const colour = chart.pointColours ? toneHex(chart.pointColours[i], brand) : toneHex(chart.series[0]?.colour ?? "brand", brand)
      if (w > 0.001) {
        slide.addShape("rect", { x: axisX, y: barY, w, h: barH, fill: { color: colour }, line: { width: 0 } })
      }
      if (endValues) valueLabel(v.toLocaleString("en-AU"), axisX + w + ROWS_CHART_VALUE_GAP_IN, cy)
    }
  })

  if (stacked && chart.series.length > 1) {
    const legendY = box.y + box.h - ROWS_CHART_LEGEND_H_IN
    let lx = box.x
    chart.series.forEach((ser) => {
      slide.addShape("rect", { x: lx, y: legendY + 0.05, w: 0.14, h: 0.14, fill: { color: toneHex(ser.colour ?? "brand", brand) }, line: { width: 0 } })
      slide.addText(ser.name, { x: lx + 0.18, y: legendY, w: 1.3, h: 0.24, fontSize: 9, color: MUTED, fontFace: brand.body, valign: "middle" })
      lx += 1.3 + 0.18 + 0.15
    })
  }
}

export function aspectOrThrow(asset, what) {
  if (asset?.aspect > 0) return asset.aspect
  throw new Error(
    `deckcore: ${what} needs its source \`aspect\` (width ÷ height). The renderer opens no files and ` +
      "pptxgenjs does not read an image's real dimensions either — it treats every path-based image " +
      "as square — so an undeclared aspect can only be guessed at, and guessing is what shipped a " +
      "pack of stretched client photographs. `match-assets.mjs` reports it on the manifest.",
  )
}

export function fitBox(aspect, box, mode = "fill") {
  const boxAspect = box.w / box.h
  const wider = aspect > boxAspect
  const matchHeight = mode === "fill" ? wider : !wider
  const w = matchHeight ? box.h * aspect : box.w
  const h = matchHeight ? box.h : box.w / aspect
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h }
}

function drawBackground(slide, asset, ctx, text) {
  if (!asset?.path) return null
  const { L } = ctx
  const box = fitBox(aspectOrThrow(asset, "a full-bleed background"), { x: 0, y: 0, w: L.wideW, h: L.wideH }, asset.fit ?? "fill")
  slide.addImage({ path: asset.path, ...box })
  const g = panelGuarantee(text ? { ...ctx.panel, text } : ctx.panel)
  if (!g.ok) throw new Error(`deckcore: ${g.reason}`)
  return { colour: ctx.panel.colour ?? DEFAULT_PANEL.colour, opacity: g.opacity }
}

function multiTextPanelGuarantee(texts, panelColour) {
  let best = null
  for (const text of texts) {
    const g = panelGuarantee({ text, panel: panelColour })
    if (!g.ok) return g
    if (!best || g.opacity > best.opacity) best = g
  }
  return best
}

export function coverPanelBands(L) {
  return [
    { x: 0, y: 0.7, w: L.wideW, h: 2.32 },
    { x: 0, y: 3.25, w: L.wideW, h: 3.05 },
    { x: 0, y: L.footRuleY - 0.1, w: L.wideW, h: L.wideH - L.footRuleY + 0.1 },
  ]
}

function drawPanel(slide, panel, box) {
  if (!panel) return
  slide.addShape("rect", {
    x: box.x, y: box.y, w: box.w, h: box.h,
    fill: { color: panel.colour, transparency: Math.round((1 - panel.opacity) * 100) },
    line: { width: 0 },
  })
}

function drawLogo(slide, logo, ctx, box, onImage) {
  if (!logo?.path) return
  const clear = box.h * (logo.clearSpaceRatio ?? LOGO_DEFAULTS.clearSpaceRatio)
  if (onImage && logo.card !== false) {
    slide.addShape("rect", {
      x: box.x - clear, y: box.y - clear, w: box.w + clear * 2, h: box.h + clear * 2,
      fill: { color: PAPER }, line: { width: 0 },
    })
  }
  slide.addImage({ path: logo.path, x: box.x, y: box.y, w: box.w, h: box.h })
}

function resolveCoverStyle(s, assets) {
  if (s.style) return s.style
  return assets?.cover?.logoCard?.path && assets?.cover?.logoSecondary?.path ? "white" : "band"
}

function drawCoverWhite(slide, s, ctx) {
  const { brand, marking, L, assets } = ctx
  slide.background = { color: PAPER }
  const bg = assets?.cover?.background
  let panelTextW = L.contentW
  let titleFontPt = COVER_TITLE_FONT_PT
  if (bg?.path) {
    const box = fitBox(aspectOrThrow(bg, "the white cover's background"), { x: 0, y: 0, w: L.wideW, h: L.wideH }, bg.fit ?? "fill")
    slide.addImage({ path: bg.path, ...box })
    const texts = [MUTED, marking.colour, brand.primary, brand.secondaryPrimary ?? MUTED]
    const g = multiTextPanelGuarantee(texts, PAPER)
    if (!g.ok) throw new Error(`deckcore: the white cover's panel ${g.reason}`)
    const panel = coverPanelGeometry(s, L)
    panelTextW = panel.innerW
    titleFontPt = panel.titleFontPt
    slide.addShape("rect", {
      x: 0, y: 0, w: panel.width, h: L.wideH,
      fill: { color: PAPER, transparency: Math.round((1 - g.opacity) * 100) }, line: { width: 0 },
    })
  }
  if (marking.showTop) {
    slide.addText(s.classification.toUpperCase(), {
      x: L.marginL, y: marking.topY, w: L.contentW, h: 0.2, fontSize: marking.sizePt, bold: true,
      charSpacing: marking.tracking, color: marking.colour, fontFace: brand.body, align: "center",
    })
  }
  slide.addText(s.classification.toUpperCase(), {
    x: L.marginL, y: marking.bottomY, w: L.contentW, h: 0.2, fontSize: marking.sizePt, bold: true,
    charSpacing: marking.tracking, color: marking.colour, fontFace: brand.body, align: "center",
  })

  for (const { where, logo, box } of logoBoxes(assets, L, "white")) {
    if (where === "cover.logoCard" || where === "cover.logoSecondary") drawLogo(slide, logo, ctx, box, false)
  }

  const subtitleLines = estimateTitleLines(s.subtitle.toUpperCase(), panelTextW, COVER_SUBTITLE_FONT_PT, COVER_SUBTITLE_CHAR_SPACING_PT)
  const subtitleExtraLines = Math.max(0, subtitleLines - 1)
  const extraY = subtitleExtraLines * ((COVER_SUBTITLE_FONT_PT * TITLE_LINE_HEIGHT_FACTOR) / 72)

  slide.addText(s.subtitle.toUpperCase(), {
    x: L.marginL, y: 1.98, w: panelTextW, h: 0.3, fontSize: COVER_SUBTITLE_FONT_PT, bold: true, charSpacing: COVER_SUBTITLE_CHAR_SPACING_PT,
    color: MUTED, fontFace: brand.body,
  })
  const titleY = 2.25 + extraY
  slide.addText(s.title, {
    x: L.marginL, y: titleY, w: panelTextW, h: 1.1, fontSize: titleFontPt, bold: true, color: brand.primary,
    fontFace: brand.heading, margin: [0, 0, 0, 0],
  })
  const titleLines = estimateTitleLines(s.title, panelTextW, titleFontPt)
  const titleBottomY = titleY + (titleLines * titleFontPt * TITLE_LINE_HEIGHT_FACTOR) / 72
  const ruleY = titleBottomY + COVER_TITLE_RULE_CLEARANCE_IN
  rule(slide, ctx, ruleY, L.marginL, 1.1, brand.accent)

  if (s.paperType) {
    drawChip(slide, s.paperType, L.marginL, ruleY + 0.2, Math.min(2.6, 1.0 + s.paperType.length * 0.09), brand.deep)
  }
  slide.addText(s.run, { x: L.marginL, y: ruleY + 0.8, w: L.contentW, h: 0.4, fontSize: 15, color: MUTED, fontFace: brand.body })
  if (s.preparedFor) {
    slide.addText(s.preparedFor, { x: L.marginL, y: ruleY + 1.52, w: L.contentW, h: 0.35, fontSize: 12, color: MUTED, fontFace: brand.body })
  }
  if (!footerSaysTheMarking(s.footer, s.classification)) {
    slide.addText(s.footer, { x: L.marginL, y: L.footY, w: L.contentW, h: 0.28, fontSize: 8, color: MUTED, fontFace: brand.body })
  }
  if (s.preparedBy) {
    slide.addText(s.preparedBy, { x: L.marginL, y: 6.0 + extraY, w: L.contentW, h: 0.3, fontSize: 10, color: brand.secondaryPrimary ?? MUTED, fontFace: brand.body })
  }
}

function drawCover(slide, s, ctx) {
  if (resolveCoverStyle(s, ctx.assets) === "white") { drawCoverWhite(slide, s, ctx); return }
  const { brand, marking, L, assets } = ctx
  slide.background = { color: PAPER }
  const panel = drawBackground(slide, assets?.cover?.background, ctx)
  if (!panel) {
    slide.addShape("rect", { x: 0, y: 0, w: L.wideW, h: 2.9, fill: { color: brand.primary }, line: { width: 0 } })
    slide.addShape("rect", { x: 0, y: 2.9, w: L.wideW, h: 0.12, fill: { color: brand.dark }, line: { width: 0 } })
  } else {
    for (const band of coverPanelBands(L)) drawPanel(slide, panel, band)
  }

  if (marking.showTop) {
    slide.addText(s.classification.toUpperCase(), {
      x: L.marginL, y: 0.3, w: L.contentW, h: 0.2, fontSize: marking.sizePt, bold: true, charSpacing: marking.tracking,
      color: brand.onPrimary, fontFace: brand.body, align: "center",
    })
  }
  slide.addText(s.classification.toUpperCase(), {
    x: L.marginL, y: marking.bottomY, w: L.contentW, h: 0.2, fontSize: marking.sizePt, bold: true, charSpacing: marking.tracking,
    color: panel ? safeTextOn(compositeOver(panel.colour, "000000", panel.opacity)) : marking.colour,
    fontFace: brand.body, align: "center",
  })

  slide.addText(s.subtitle.toUpperCase(), {
    x: L.marginL, y: 0.95, w: L.contentW, h: 0.4, fontSize: 13, bold: true, charSpacing: 1.6,
    color: brand.onPrimary, fontFace: brand.body,
  })
  slide.addText(s.title, {
    x: L.marginL, y: 1.3, w: L.contentW, h: 1.1, fontSize: 38, bold: true, color: brand.onPrimary, fontFace: brand.heading,
  })

  if (s.paperType) {
    drawChip(slide, s.paperType, L.marginL, 3.42, Math.min(2.6, 1.0 + s.paperType.length * 0.09), brand.deep)
  }
  const coverInk = panel ? safeTextOn(compositeOver(panel.colour, "000000", panel.opacity)) : INK
  const coverMuted = panel ? coverInk : MUTED
  slide.addText(s.run, { x: L.marginL, y: 4.0, w: L.contentW, h: 0.4, fontSize: 15, color: coverInk, fontFace: brand.body })
  rule(slide, ctx, 4.5, L.marginL, 2.4, brand.primary)
  if (s.preparedFor) {
    slide.addText(s.preparedFor, { x: L.marginL, y: 4.72, w: L.contentW, h: 0.35, fontSize: 12, color: coverMuted, fontFace: brand.body })
  }
  drawChip(slide, s.classification, L.marginL, 5.4, Math.min(4.6, 1.1 + s.classification.length * 0.085), PATCH_HEX.black)
  if (!footerSaysTheMarking(s.footer, s.classification)) {
    slide.addText(s.footer, { x: L.marginL, y: L.footY, w: L.contentW, h: 0.28, fontSize: 8, color: coverMuted, fontFace: brand.body })
  }
  for (const { where, logo, box } of logoBoxes(assets, L)) {
    if (where === "cover.logoCard") drawLogo(slide, logo, ctx, box, Boolean(panel))
  }
  if (s.preparedBy) {
    slide.addText(s.preparedBy, { x: L.marginL, y: 6.0, w: L.contentW, h: 0.3, fontSize: 10, color: brand.secondaryPrimary ?? coverMuted, fontFace: brand.body })
  }
}

function drawDivider(slide, s, ctx, meta, page, total, slideIndex) {
  const { brand, register, L, assets } = ctx
  slide.background = { color: PAPER }
  const art = assets?.dividerByPage?.[slideIndex] ?? assets?.divider?.background
  const hasArt = Boolean(art?.path)
  const blockW = 3.5
  const artW = hasArt ? L.wideW * 0.38 : 0
  const artX = L.wideW - artW
  let panel = null
  if (hasArt) {
    const box = fitBox(aspectOrThrow(art, "a divider image"), { x: artX, y: 0, w: artW, h: L.wideH }, art.fit ?? "fill")
    slide.addImage({ path: art.path, ...box })
  }
  if (hasArt) {
    slide.addShape("rect", { x: 0, y: 0, w: artX, h: L.wideH, fill: { color: PAPER }, line: { width: 0 } })
  }
  drawMarking(slide, meta.classification, ctx, null, hasArt ? { x: blockW + 0.3, w: artX - blockW - 0.6 } : null)
  slide.addShape("rect", {
    x: 0, y: 0, w: blockW, h: L.wideH, fill: { color: brand.primary }, line: { width: 0 },
  })
  slide.addText(s.section ? String(s.section).padStart(2, "0") : "", {
    x: 0.6, y: 2.4, w: blockW - 1.0, h: 1.6, fontSize: 88, bold: true, color: brand.onPrimary, fontFace: brand.heading,
  })
  slide.addText(register.sectionLabel, {
    x: 0.62, y: 2.05, w: blockW - 1.0, h: 0.3, fontSize: 11, bold: true, charSpacing: 2, color: brand.onPrimary, fontFace: brand.body,
  })

  const x = blockW + 0.7
  const w = (hasArt ? artX - 0.4 : L.rightEdge) - x
  const onPanel = null
  slide.addText(s.title, { x, y: 2.5, w, h: 0.9, fontSize: 30, bold: true, color: onPanel ?? INK, fontFace: brand.heading })
  slide.addText(s.question, { x, y: 3.45, w, h: 0.9, fontSize: 15, color: onPanel ?? MUTED, fontFace: brand.body })
  drawChip(slide, s.subtitle, x, 4.5, Math.min(4.4, 1.1 + s.subtitle.length * 0.085), NEUTRAL)
  const footInk = onPanel ?? MUTED
  if (!footerSaysTheMarking(s.footer, meta.classification)) {
    slide.addText(s.footer, { x, y: L.footY, w: w - 1.2, h: 0.28, fontSize: 8, color: footInk, fontFace: brand.body })
  }
  if (page !== null) {
    const numX = (hasArt ? artX - 0.3 : L.rightEdge) - 1.2
    slide.addText(`${page} ${register.pageSeparator} ${total}`, {
      x: numX, y: L.footY, w: 1.2, h: 0.28, fontSize: 8, color: footInk, fontFace: brand.body, align: "right",
    })
  }
}

function drawClosing(slide, s, ctx, meta) {
  if (s.background?.path) {
    if (s.style === "wash") { drawClosingWash(slide, s, ctx, meta); return }
    drawClosingBookend(slide, s, ctx, meta)
    return
  }
  drawClosingThemed(slide, s, ctx, meta)
}

function drawClosingBookend(slide, s, ctx, meta) {
  const { brand, marking, L, assets } = ctx
  slide.background = { color: PAPER }
  const box = fitBox(aspectOrThrow(s.background, "the closing photograph"), { x: 0, y: 0, w: L.wideW, h: L.wideH }, s.background.fit ?? "fill")
  slide.addImage({ path: s.background.path, ...box })

  const texts = [brand.primary, MUTED, marking.colour]
  const g = multiTextPanelGuarantee(texts, PAPER)
  if (!g.ok) throw new Error(`deckcore: the closing page's panel ${g.reason}`)

  const panelW = s.panelWidth ?? L.wideW * COVER_PANEL_FALLBACK_RATIO
  const panelBox = { x: 0, y: 0, w: panelW, h: L.wideH }
  drawPanel(slide, { colour: PAPER, opacity: g.opacity }, panelBox)

  for (const { where, logo, box: lbox } of logoBoxes(assets, L, s.logoStyle)) {
    if (where === "cover.logoCard" || where === "cover.logoSecondary") drawLogo(slide, logo, ctx, lbox, false)
  }

  const innerW = panelW - L.marginL - COVER_PANEL_RIGHT_PAD_IN
  const titleH = 0.9
  const titleY = (L.wideH - titleH) / 2
  slide.addText(s.title, {
    x: L.marginL, y: titleY, w: innerW, h: titleH, valign: "middle",
    fontSize: 34, bold: true, color: brand.primary, fontFace: brand.heading,
  })
  if (s.credit) {
    slide.addText(s.credit, {
      x: L.marginL, y: titleY + titleH + 0.1, w: innerW, h: 0.4,
      fontSize: 13, color: MUTED, fontFace: brand.body,
    })
  }

  slide.addText(meta.classification.toUpperCase(), {
    x: L.marginL, y: marking.bottomY, w: innerW, h: 0.2, fontSize: marking.sizePt, bold: true,
    charSpacing: marking.tracking, color: marking.colour, fontFace: brand.body, align: "center",
  })
}

function closingWashLogoRow(assets, L) {
  const card = assets?.cover?.logoCard
  const secondary = assets?.cover?.logoSecondary
  const items = []
  if (card?.path) {
    const h = card.heightIn ?? 0.7
    items.push({ logo: card, w: h * aspectOrThrow(card, "the cover logo"), h })
  }
  if (secondary?.path) {
    const h = secondary.heightIn ?? 0.7 * 0.55
    items.push({ logo: secondary, w: h * aspectOrThrow(secondary, "the cover secondary logo"), h })
  }
  const gap = 0.35
  const totalW = items.reduce((sum, it) => sum + it.w, 0) + gap * Math.max(0, items.length - 1)
  const rowH = items.reduce((max, it) => Math.max(max, it.h), 0)
  let x = (L.wideW - totalW) / 2
  const boxes = items.map((it) => {
    const box = { logo: it.logo, x, w: it.w, h: it.h, dy: (rowH - it.h) / 2 }
    x += it.w + gap
    return box
  })
  return { boxes, rowH }
}

const CLOSING_WASH_START_OPACITY = 0.6

function drawClosingWash(slide, s, ctx, meta) {
  const { brand, marking, L, assets } = ctx
  slide.background = { color: PAPER }
  const box = fitBox(aspectOrThrow(s.background, "the closing photograph"), { x: 0, y: 0, w: L.wideW, h: L.wideH }, s.background.fit ?? "fill")
  slide.addImage({ path: s.background.path, ...box })

  const g = panelGuarantee({ text: brand.primary, panel: PAPER, opacity: CLOSING_WASH_START_OPACITY })
  if (!g.ok) throw new Error(`deckcore: the wash closing's title ${g.reason}`)
  drawPanel(slide, { colour: PAPER, opacity: g.opacity }, { x: 0, y: 0, w: L.wideW, h: L.wideH })

  const { boxes: logoRow, rowH } = closingWashLogoRow(assets, L)
  const titleH = 0.9
  const rowGap = 0.25
  const creditH = s.credit ? 0.4 : 0
  const blockH = titleH + rowGap + rowH + (s.credit ? rowGap + creditH : 0)
  let y = (L.wideH - blockH) / 2

  slide.addText(s.title, {
    x: 0, y, w: L.wideW, h: titleH, valign: "middle", align: "center",
    fontSize: 34, bold: true, color: brand.primary, fontFace: brand.heading,
  })
  y += titleH + rowGap

  for (const { logo, x, w, h, dy } of logoRow) {
    drawLogo(slide, logo, ctx, { x, y: y + dy, w, h }, false)
  }
  y += rowH

  if (s.credit) {
    y += rowGap
    slide.addText(s.credit, {
      x: 0, y, w: L.wideW, h: creditH, align: "center", fontSize: 13, color: MUTED, fontFace: brand.body,
    })
  }

  slide.addText(meta.classification.toUpperCase(), {
    x: L.marginL, y: marking.bottomY, w: L.contentW, h: 0.2, fontSize: marking.sizePt, bold: true,
    charSpacing: marking.tracking, color: marking.colour, fontFace: brand.body, align: "center",
  })
}

function drawClosingThemed(slide, s, ctx, meta) {
  const { brand, marking, L, assets } = ctx
  slide.background = { color: brand.primary }
  const zoneW = L.wideW * 0.55

  slide.addText(s.title, {
    x: L.marginL, y: L.wideH - 1.8, w: zoneW - L.marginL, h: 0.9,
    fontSize: 34, bold: true, color: brand.onPrimary, fontFace: brand.heading,
  })
  if (s.credit) {
    slide.addText(s.credit, {
      x: L.marginL, y: L.wideH - 0.9, w: zoneW - L.marginL, h: 0.4,
      fontSize: 13, color: brand.onPrimary, fontFace: brand.body,
    })
  }

  for (const { where, logo, box } of logoBoxes(assets, L, s.logoStyle)) {
    if (where === "cover.logoCard" || where === "cover.logoSecondary") drawLogo(slide, logo, ctx, box, false)
  }

  slide.addText(meta.classification.toUpperCase(), {
    x: L.marginL, y: marking.bottomY, w: L.contentW, h: 0.2, fontSize: marking.sizePt, bold: true,
    charSpacing: marking.tracking, color: brand.onPrimary, fontFace: brand.body, align: "center",
  })
}

const HEADER_ROW_IN = 0.34
const LEAD_LINE_H_IN = 0.3
const LEAD_LINE_BLOCK_IN = 0.4

const CHART_PLOT_INSET_IN = 0.55

function tableColumnWidths(headerCount, boxW, wrapWidthByColumn) {
  const share = headerCount >= 6 ? 0.26 : headerCount === 5 ? 0.32 : 0.4
  const first = Math.min(boxW * share, 4.4)
  const rest = headerCount > 1 ? (boxW - first) / (headerCount - 1) : 0
  const defaults = headerCount > 1 ? [first, ...Array(headerCount - 1).fill(rest)] : [boxW]
  if (!wrapWidthByColumn) return defaults
  const explicit = defaults.map((_, i) => wrapWidthByColumn[i])
  const explicitTotal = explicit.reduce((sum, w) => sum + (w ?? 0), 0)
  const remainderDefaultTotal = defaults.reduce((sum, d, i) => sum + (explicit[i] == null ? d : 0), 0)
  const remainderBoxW = Math.max(0, boxW - explicitTotal)
  return defaults.map((d, i) => {
    if (explicit[i] != null) return explicit[i]
    if (remainderDefaultTotal <= 0) return 0
    return remainderBoxW * (d / remainderDefaultTotal)
  })
}

function tableFontSize(tableStyle) {
  return Math.max(9, tableStyle?.fontSize ?? 11)
}

function tableHeaderHeightIn(headers, colWidths, fontSizePt) {
  const lines = Math.max(1, ...headers.map((h, i) => Math.ceil(measureBoldTextWidthIn(h, fontSizePt) / Math.max(0.3, colWidths[i] - TABLE_CELL_PAD_IN * 2))))
  return Math.max(HEADER_ROW_IN, lines * ((fontSizePt * TABLE_LINE_HEIGHT_FACTOR) / 72) + TABLE_CELL_VPAD_IN * 2)
}

function normaliseCell(c) {
  return typeof c === "object" && c !== null ? c : { text: c }
}

const PILL_MAX_H_IN = 0.26
const PILL_MIN_H_IN = 0.12
const PILL_ROW_MARGIN_IN = 0.05
const PILL_TEXT_PAD_IN = 0.3
const PILL_MIN_W_IN = 0.6
const PILL_FONT_SHARE = 0.58
function pillGeometry(text, rowH, colW) {
  const h = Math.max(PILL_MIN_H_IN, Math.min(PILL_MAX_H_IN, rowH - 2 * PILL_ROW_MARGIN_IN))
  const fontSize = Math.max(8, Math.min(11, Math.floor(h * 72 * PILL_FONT_SHARE)))
  const w = Math.min(colW - 0.08, Math.max(PILL_MIN_W_IN, measureBoldTextWidthIn(text, fontSize) + PILL_TEXT_PAD_IN))
  return { h, w, fontSize }
}

function drawPillOverlays(slide, cells, colWidths, box) {
  if (!box.rowH) return
  const colXs = []
  let x = box.x
  for (const w of colWidths) { colXs.push(x); x += w }
  cells.forEach((r, ri) => {
    const rowY = box.y + (box.headerH ?? HEADER_ROW_IN) + ri * box.rowH
    r.forEach((c, ci) => {
      if (!c.pill) return
      const { w: pillW, h: pillH, fontSize } = pillGeometry(c.text, box.rowH, colWidths[ci])
      const px = colXs[ci] + (colWidths[ci] - pillW) / 2
      const py = rowY + (box.rowH - pillH) / 2
      drawChip(slide, c.text, px, py, pillW, c.pill.fill, { h: pillH, fontSize })
    })
  })
}

function drawTable(slide, headers, rows, ctx, box, tableStyle) {
  const { brand } = ctx
  const header = headers.map((h) => ({
    text: h,
    options: { bold: true, color: brand.onPrimary, fill: { color: brand.primary }, valign: "middle" },
  }))
  const cellValign = box.rowH ? "middle" : "top"
  const cells = rows.map((r) => r.map(normaliseCell))
  const body = cells.map((r, i) =>
    r.map((c) => {
      const pillFallback = c.pill && !box.rowH ? c.pill.fill : undefined
      return {
        text: c.pill && box.rowH ? "" : c.text,
        options: {
          color: c.color ?? INK,
          fill: { color: c.fill ?? pillFallback ?? (i % 2 === 1 ? brand.band : PAPER) },
          valign: cellValign,
          ...(c.bold !== undefined ? { bold: c.bold } : {}),
          ...(c.align !== undefined ? { align: c.align } : {}),
        },
      }
    }),
  )
  const colWidths = tableColumnWidths(headers.length, box.w, tableStyle?.wrapWidthByColumn)
  const rowHeights = box.rowH ? [box.headerH ?? HEADER_ROW_IN, ...Array(rows.length).fill(box.rowH)] : undefined
  slide.addTable([header, ...body], {
    x: box.x,
    y: box.y,
    w: box.w,
    ...(rowHeights ? { rowH: rowHeights } : {}),
    colW: colWidths,
    fontSize: tableFontSize(tableStyle),
    fontFace: brand.body,
    border: [
      { type: "none" },
      { type: "none" },
      { type: "solid", color: RULE, pt: 0.5 },
      { type: "none" },
    ],
    autoPage: false,
    valign: cellValign,
  })
  drawPillOverlays(slide, cells, colWidths, box)
}

const TABLE_AVG_CHAR_WIDTH_EM = 0.5
const TABLE_LINE_HEIGHT_FACTOR = 1.25
const TABLE_CELL_PAD_IN = 0.1
const TABLE_CELL_VPAD_IN = 0.05

export function estimateTableRowsPerPage(rows, headers, availableHeightIn, box, tableStyle) {
  const fontSizePt = tableFontSize(tableStyle)
  const colWidths = tableColumnWidths(headers.length, box.w, tableStyle?.wrapWidthByColumn)
  const avgCharWidthIn = (fontSizePt * TABLE_AVG_CHAR_WIDTH_EM) / 72
  const lineHeightIn = (fontSizePt * TABLE_LINE_HEIGHT_FACTOR) / 72
  const rowHeightIn = (row) =>
    Math.max(
      1,
      ...row.map((cellText, i) => {
        const widthIn = colWidths[i] - TABLE_CELL_PAD_IN * 2
        const charsPerLine = Math.max(1, Math.floor(widthIn / avgCharWidthIn))
        return Math.ceil((cellText ?? "").length / charsPerLine)
      }),
    ) * lineHeightIn
  let used = HEADER_ROW_IN
  let count = 0
  for (const row of rows) {
    const next = used + rowHeightIn(row)
    if (next > availableHeightIn) break
    used = next
    count++
  }
  return count
}

export function computeFilledTableRows(rows, headers, opts = {}) {
  const layout = { ...DEFAULT_LAYOUT, ...(opts.layout ?? {}) }
  const top = (opts.titleRuleY ?? DEFAULT_TITLE_RULE_Y) + layout.contentTopGapIn + (opts.leadLineIn ?? 0)
  const bottom = layout.footRuleY - layout.contentTopGapIn
  const boxW = opts.boxW ?? layout.wideW - layout.marginL - layout.marginR
  const tableStyle = opts.tableStyle
  const fontSizePt = tableFontSize(tableStyle)
  const colWidths = tableColumnWidths(headers.length, boxW, tableStyle?.wrapWidthByColumn)
  const avgCharWidthIn = (fontSizePt * TABLE_AVG_CHAR_WIDTH_EM) / 72
  const lineHeightIn = (fontSizePt * TABLE_LINE_HEIGHT_FACTOR) / 72
  const cellLines = (cell, i) => {
    const text = typeof cell === "object" && cell !== null ? cell.text ?? "" : cell ?? ""
    const charsPerLine = Math.max(1, Math.floor((colWidths[i] - TABLE_CELL_PAD_IN * 2) / avgCharWidthIn))
    return String(text).split("\n").reduce((sum, para) => sum + Math.max(1, Math.ceil(para.length / charsPerLine)), 0)
  }
  const rowHeightIn = (row) => Math.max(1, ...row.map(cellLines)) * lineHeightIn + TABLE_CELL_VPAD_IN * 2
  const tallest = rows.reduce((m, r) => Math.max(m, rowHeightIn(r)), lineHeightIn + TABLE_CELL_VPAD_IN * 2)
  const headerH = tableHeaderHeightIn(headers, colWidths, fontSizePt)
  const rowsPerPage = Math.max(1, Math.floor((bottom - top - headerH) / tallest))
  return { rowsPerPage, rowH: (bottom - top - headerH) / rowsPerPage, headerH, top, bottom }
}

const CORNER_RADIUS_MULT = 3.5
const CORNER_RADIUS_MIN_MULT = 1.5
const ROUTE_STROKE_PT = 1.5

function roundedGeomPoints(pts, strokeWidthPt) {
  const n = pts.length
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1])
  const box = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }
  box.w = Math.max(box.w, 0.01)
  box.h = Math.max(box.h, 0.01)
  const strokeIn = strokeWidthPt / 72
  const desired = strokeIn * CORNER_RADIUS_MULT
  const minAcceptable = strokeIn * CORNER_RADIUS_MIN_MULT
  const rel = (p) => ({ x: p[0] - box.x, y: p[1] - box.y })
  const points = [rel(pts[0])]
  const tight = []
  for (let i = 1; i < n - 1; i++) {
    const prev = pts[i - 1], cur = pts[i], next = pts[i + 1]
    const lenBefore = Math.hypot(cur[0] - prev[0], cur[1] - prev[1])
    const lenAfter = Math.hypot(next[0] - cur[0], next[1] - cur[1])
    const r = Math.min(desired, lenBefore / 2, lenAfter / 2)
    if (r < minAcceptable - 1e-9) tight.push(i)
    if (r < 1e-6 || lenBefore < 1e-6 || lenAfter < 1e-6) {
      points.push(rel(cur))
      continue
    }
    const ub = [(cur[0] - prev[0]) / lenBefore, (cur[1] - prev[1]) / lenBefore]
    const ua = [(next[0] - cur[0]) / lenAfter, (next[1] - cur[1]) / lenAfter]
    const inPt = [cur[0] - ub[0] * r, cur[1] - ub[1] * r]
    const outPt = [cur[0] + ua[0] * r, cur[1] + ua[1] * r]
    points.push(rel(inPt))
    const o = rel(outPt), c = rel(cur)
    points.push({ x: o.x, y: o.y, curve: { type: "quadratic", x1: c.x, y1: c.y } })
  }
  points.push(rel(pts[n - 1]))
  return { x: box.x, y: box.y, w: box.w, h: box.h, points, tight }
}

export function pptxTightCorners(ops, strokeWidthPt = ROUTE_STROKE_PT) {
  const out = []
  for (const o of ops ?? []) {
    if (o.op !== "polyline" || !o.points || o.points.length < 3) continue
    const { tight } = roundedGeomPoints(o.points, strokeWidthPt)
    if (tight.length) out.push({ id: o.id, bends: tight.length })
  }
  return out
}

function drawDiagramOps(slide, ops, ctx, origin) {
  const { brand } = ctx
  const ALIGN = { centre: "center", left: "left", right: "right" }
  const X = (v) => origin.x + v
  const Y = (v) => origin.y + v

  const segment = (from, to, colour, head, dashed, tailMark) => {
    const [x1, y1] = from, [x2, y2] = to
    slide.addShape("line", {
      x: X(Math.min(x1, x2)), y: Y(Math.min(y1, y2)),
      w: Math.abs(x2 - x1), h: Math.abs(y2 - y1),
      ...(x2 < x1 ? { flipH: true } : {}),
      ...(y2 < y1 ? { flipV: true } : {}),
      line: {
        color: colour, width: ROUTE_STROKE_PT,
        ...(tailMark ? { beginArrowType: "oval" } : {}),
        ...(head ? { endArrowType: "triangle" } : {}),
        ...(dashed ? { dashType: "dash" } : {}),
      },
    })
  }

  const roundedArrowFrom = new Map()

  for (const o of ops) {
    if (o.op === "rect") {
      slide.addShape(o.radius ? "roundRect" : "rect", {
        x: X(o.x), y: Y(o.y), w: o.w, h: o.h,
        ...(o.radius ? { rectRadius: o.radius } : {}),
        fill: { color: o.fill },
        line: { color: o.line, width: o.role === "item" ? 0.5 : o.role === "legend-swatch" ? 2 : 1 },
      })
    } else if (o.op === "text") {
      slide.addText(o.text, {
        x: X(o.x), y: Y(o.y), w: o.w, h: o.h,
        fontSize: o.pt,
        bold: !!o.bold,
        color: o.colour,
        fontFace: o.bold ? brand.heading : brand.body,
        align: ALIGN[o.align] ?? "left",
        valign: "middle",
        margin: 0,
        ...(o.outline ? { outline: { color: o.outline.colour, size: o.outline.pt } } : {}),
      })
    } else if (o.op === "polyline") {
      const pts = o.points ?? []
      if (pts.length > 2) {
        const abs = pts.map(([px, py]) => [X(px), Y(py)])
        const geom = roundedGeomPoints(abs, ROUTE_STROKE_PT)
        slide.addShape("custGeom", {
          x: geom.x, y: geom.y, w: geom.w, h: geom.h,
          points: geom.points,
          fill: { type: "none" },
          line: { color: o.colour, width: ROUTE_STROKE_PT, ...(o.dashed ? { dashType: "dash" } : {}) },
        })
        const exitPt = geom.points[geom.points.length - 2]
        if (exitPt) {
          roundedArrowFrom.set(o.id, [exitPt.x + geom.x - origin.x, exitPt.y + geom.y - origin.y])
        }
      }
      if (o.tailMark === true && pts.length) {
        const [tx, ty] = pts[0]
        slide.addShape("ellipse", {
          x: X(tx) - TAIL_MARK_RADIUS, y: Y(ty) - TAIL_MARK_RADIUS,
          w: TAIL_MARK_RADIUS * 2, h: TAIL_MARK_RADIUS * 2,
          fill: { color: o.colour }, line: { type: "none" },
        })
      }
    } else if (o.op === "arrow") {
      segment(roundedArrowFrom.get(o.id) ?? o.from, o.at, o.colour, true, o.dashed)
    }
  }
}

const SCORE_TABLE_RIGHT_IN = 7.6

function drawSlide(pptx, s, ctx, meta, page, total, slideIndex) {
  const { brand, register, L, type: T } = ctx
  const slide = pptx.addSlide()

  if (s.archetype === "cover") {
    drawCover(slide, s, ctx)
    return
  }
  if (s.archetype === "divider") {
    drawDivider(slide, s, ctx, meta, page, total, slideIndex)
    return
  }
  if (s.archetype === "closing") {
    drawClosing(slide, s, ctx, meta)
    return
  }

  const titleFit = drawChrome(slide, s, ctx, meta, page, total)
  const bodyTop = titleFit.ruleY + L.contentTopGapIn
  const top = s.stats ? drawStats(slide, s.stats, ctx, bodyTop) : bodyTop
  const hasChart = !!s.chart
  const textW = hasChart ? L.leftW : L.contentW
  const barChartTypes = new Set(["bar", "barStacked", "barPercentStacked"])
  const rowsAlignArchetypes = new Set(["table-with-chart", "assertion", "composition", "ranking", "trend"])
  const rowsAligned =
    hasChart && barChartTypes.has(s.chart.type) && rowsAlignArchetypes.has(s.archetype) && (s.chart.align ?? "rows") === "rows"
  const rowsChartBox = rowsAligned
    ? { x: L.chartX, y: top, w: L.rightEdge - L.chartX, h: L.bodyBottom - top }
    : null
  const rowsLegendBand = rowsAligned ? rowsChartLegendBandIn(s.chart) : 0
  if (s.chart && !rowsAligned) {
    drawChart(slide, s.chart, ctx, { x: L.chartX, y: top, w: L.chartW, h: L.bodyBottom - top })
  }

  if (s.archetype === "summary") {
    const h = L.bodyBottom - top
    if (s.lines.length > 5 && !hasChart) {
      const half = Math.ceil(s.lines.length / 2)
      const colW = (L.contentW - 0.5) / 2
      const size = s.lines.length > 10 ? 11 : 13
      bodyText(slide, s.lines.slice(0, half), ctx, { y: top, w: colW, h, bullet: false, fontSize: size })
      bodyText(slide, s.lines.slice(half), ctx, { x: L.marginL + colW + 0.5, y: top, w: colW, h, bullet: false, fontSize: size })
      return
    }
    bodyText(slide, s.lines, ctx, { y: top, w: textW, h, bullet: false, fontSize: 15 })
    return
  }
  if (s.archetype === "decisions") {
    const rowH = Math.min(1.05, (L.bodyBottom - top) / s.items.length)
    s.items.forEach((item, i) => {
      const y = top + i * rowH
      slide.addText(String(i + 1).padStart(2, "0"), {
        x: L.marginL, y, w: 0.7, h: 0.5, fontSize: T.ordinal, bold: true, color: brand.primary, fontFace: brand.heading,
      })
      slide.addText(item, {
        x: L.marginL + 0.8, y: y + 0.04, w: textW - 0.8, h: rowH - 0.2, fontSize: T.detail, color: INK, fontFace: brand.body, valign: "top",
      })
      if (i < s.items.length - 1) rule(slide, ctx, y + rowH - 0.12, L.marginL, textW)
    })
    return
  }
  if (s.archetype === "assertion" || s.archetype === "composition" || s.archetype === "ranking" || s.archetype === "trend") {
    if (s.items?.length) {
      const itemFontSize = s.stats ? 12 : T.detail
      bodyText(slide, s.items, ctx, { y: top, w: textW, h: L.bodyBottom - top, fontSize: itemFontSize })
      if (rowsChartBox) {
        const n = chartBarCount(s.chart)
        const { first, last } = itemCentresIn(s.items.length, top, itemFontSize)
        const anchors = n <= 1 ? [first] : Array.from({ length: n }, (_, i) => first + (i / (n - 1)) * (last - first))
        drawRowAlignedBarChart(slide, s.chart, ctx, rowsChartBox, anchors)
      }
    } else if (rowsChartBox) {
      const n = chartBarCount(s.chart)
      const pitch = (rowsChartBox.h - rowsLegendBand) / n
      const anchors = Array.from({ length: n }, (_, i) => rowsChartBox.y + i * pitch + pitch / 2)
      drawRowAlignedBarChart(slide, s.chart, ctx, rowsChartBox, anchors)
    }
    return
  }
  if (s.archetype === "score") {
    slide.addText(String(s.score), {
      x: L.marginL, y: top, w: 2.6, h: 1.5, fontSize: T.score, bold: true, color: INK, fontFace: brand.heading,
    })
    slide.addText(register.scoreOutOf, {
      x: L.marginL, y: top + 1.45, w: 2.6, h: 0.3, fontSize: T.caption, color: MUTED, fontFace: brand.body,
    })
    drawChip(slide, s.verdict, L.marginL, top + 1.85, Math.min(2.8, 1.1 + s.verdict.length * 0.09), toneHex(s.tone, brand))
    drawTable(
      slide,
      ["Status", "Devices"],
      s.distribution.map((d) => [d.label, d.value.toLocaleString("en-AU")]),
      ctx,
      { x: L.marginL + 2.9, y: top, w: SCORE_TABLE_RIGHT_IN - L.marginL - 2.9 },
    )
    return
  }
  if (s.archetype === "comparison" || s.archetype === "table-with-chart") {
    const leadLine = s.archetype === "comparison" ? s.leadLine : undefined
    if (leadLine) {
      slide.addText(leadLine, { x: L.marginL, y: top, w: L.contentW, h: LEAD_LINE_H_IN, fontSize: 12, color: INK, fontFace: brand.body, valign: "middle", margin: [0, 0, 0, 0] })
    }
    const tableTop = leadLine ? top + LEAD_LINE_BLOCK_IN : top
    const fillRows = s.archetype === "comparison" && Number.isInteger(s.table?.rowsPerPage) && s.table.rowsPerPage > 0 ? s.table.rowsPerPage : 0
    const fillHeaderH = fillRows
      ? tableHeaderHeightIn(s.headers, tableColumnWidths(s.headers.length, textW, s.table?.wrapWidthByColumn), tableFontSize(s.table))
      : HEADER_ROW_IN
    const rowH =
      s.archetype === "table-with-chart"
        ? Math.max(0.28, (L.bodyBottom - top - rowsLegendBand - (rowsChartBox ? 0 : CHART_PLOT_INSET_IN) - HEADER_ROW_IN) / Math.max(1, s.rows.length))
        : fillRows ? (L.footRuleY - L.contentTopGapIn - tableTop - fillHeaderH) / fillRows : undefined
    const band = rowH !== undefined ? { rowH, ...(fillRows ? { headerH: fillHeaderH } : {}) } : {}
    if (rowsChartBox && s.archetype === "table-with-chart") {
      if (s.chart.labels.length !== s.rows.length) {
        throw new Error(
          `deckcore: a table-with-chart with row alignment needs one chart category per table row — ` +
          `${s.rows.length} row(s), ${s.chart.labels.length} label(s). Match the two arrays, or set ` +
          `chart.align: "free" to draw the native chart instead.`,
        )
      }
      const anchors = s.rows.map((_, i) => top + HEADER_ROW_IN + i * rowH + rowH / 2)
      drawRowAlignedBarChart(slide, s.chart, ctx, rowsChartBox, anchors)
    }
    drawTable(slide, s.headers, s.rows, ctx, { x: L.marginL, y: tableTop, w: textW, ...band }, s.table)
    return
  }

  if (s.archetype === "status-grid") {
    if (!ctx.thresholds.length) {
      throw new Error(
        "deckcore: a status-grid needs printed thresholds. A status colour without the boundary it " +
          "was judged against is an opinion presented as a measurement — settle a style with `thresholds`.",
      )
    }
    const cols = s.columns
    const rows = s.rows
    const header = ["", ...cols].map((h) => ({
      text: h, options: { bold: true, color: brand.onPrimary, fill: { color: brand.primary }, valign: "middle" },
    }))
    const body = rows.map((r) => [
      { text: r.label, options: { color: INK, fill: { color: PAPER }, bold: true, valign: "middle" } },
      ...r.cells.map((c) => {
        const tone = toneHex(c.status, brand)
        return {
          text: `${c.value}\n${c.label ?? c.status}`,
          options: { color: safeTextOn(tone), fill: { color: tone }, align: "center", valign: "middle", fontSize: 10 },
        }
      }),
    ])
    const gridW = L.contentW
    const firstW = Math.min(gridW * 0.28, 3.2)
    slide.addTable([header, ...body], {
      x: L.marginL, y: top, w: gridW,
      colW: [firstW, ...Array(cols.length).fill((gridW - firstW) / cols.length)],
      rowH: [0.34, ...Array(rows.length).fill(Math.min(0.62, (L.bodyBottom - top - 0.9) / Math.max(1, rows.length)))],
      fontSize: 11, fontFace: brand.body, autoPage: false, valign: "middle",
      border: [{ type: "solid", color: PAPER, pt: 1 }, { type: "solid", color: PAPER, pt: 1 },
        { type: "solid", color: PAPER, pt: 1 }, { type: "solid", color: PAPER, pt: 1 }],
    })
    slide.addText(`${register.bandsPrefix}: ${ctx.thresholds.map((t) => `${t.label} ${t.range}`).join("  ·  ")}`, {
      x: L.marginL, y: L.bodyBottom - 0.3, w: L.contentW, h: 0.28,
      fontSize: 9, color: MUTED, fontFace: brand.body,
    })
    return
  }


  if (s.archetype === "diagram") {
    const art = ctx.assets?.imageBySlide?.[slideIndex]
    const geo = ctx.diagramBySlide?.[slideIndex]
    if (art?.path && geo) {
      throw new Error(
        `deckcore: slide ${slideIndex} supplies BOTH an inline image and a laid-out diagram. A ` +
        "diagram page carries one drawing — drop whichever is not the one you meant.",
      )
    }
    if (art?.path) {
      const box = fitBox(aspectOrThrow(art, "an inline diagram image"),
        { x: L.marginL, y: top, w: L.contentW, h: L.bodyBottom - top }, "fit")
      slide.addImage({ path: art.path, ...box })
      return
    }
    if (geo) {
      if (geo.band || geo.footerBand) {
        const which = geo.band && geo.footerBand ? "a band and a footerBand" : geo.band ? "a band" : "a footerBand"
        throw new Error(
          `deckcore: slide ${slideIndex}'s diagram carries ${which}, which this PPTX renderer does ` +
          "not draw — it has no path that grows a slide's fixed picture area to hold a band's own " +
          "extra canvas. Render this diagram to the SVG target instead (diagram-svg.mjs's toSvg, as a " +
          "committed asset), or drop the band(s) until this renderer supports one.",
        )
      }
      const frame = { w: L.contentW, h: L.bodyBottom - top }
      const notes = ctx.diagramNotesBySlide?.[slideIndex] ?? null
      const { ops, fit, noteOverflow, unkeyedNotes } = toDrawOps(geo, { frame, style: { accent: brand.primary }, notes })
      if (unkeyedNotes?.length) {
        throw new Error(
          `deckcore: slide ${slideIndex} has ${unkeyedNotes.length} note(s) whose flow is too short ` +
          `to carry a chip (${unkeyedNotes.join(", ")}), so the card would sit in the column with ` +
          "nothing on the drawing pointing at it. Give the diagram more room (the rank separation " +
          "search maximises keys placed), shorten the diagram, or drop the note.",
        )
      }
      if (noteOverflow?.length) {
        throw new Error(
          `deckcore: slide ${slideIndex}'s side column cannot hold ${noteOverflow.length} of its ` +
          `notes (${noteOverflow.join(", ")}). Shorten them, split the diagram, or move the detail ` +
          "into the body — this renderer will not draw a key that points at a note nobody can read.",
        )
      }
      const smallest = typeAtScale(9, fit.scale)
      if (smallest < T.floor) {
        throw new Error(
          `deckcore: slide ${slideIndex}'s diagram only fits at ${fit.scale.toFixed(2)}x, which puts ` +
          `its smallest type at ${smallest}pt against a floor of ${T.floor}pt. Shorten the flow ` +
          "labels, split the diagram, or give it fewer zones — this renderer will not draw a diagram " +
          "nobody can read.",
        )
      }
      drawDiagramOps(slide, ops, ctx, { x: L.marginL, y: top })
      return
    }
    const zones = s.zones
    const gap = 0.24
    const w = (L.contentW - gap * (zones.length - 1)) / zones.length
    const h = Math.min(3.6, L.bodyBottom - top - 0.5)
    zones.forEach((z, i) => {
      const x = L.marginL + i * (w + gap)
      const fill = z.tone ? toneHex(z.tone, brand) : WASH
      slide.addShape("rect", { x, y: top, w, h, fill: { color: fill }, line: { color: RULE, width: 1 } })
      slide.addText(z.label, {
        x: x + 0.12, y: top + 0.1, w: w - 0.24, h: 0.34,
        fontSize: 12, bold: true, color: INK, fontFace: brand.heading,
      })
      z.items.forEach((item, j) => {
        slide.addShape("rect", {
          x: x + 0.16, y: top + 0.52 + j * 0.46, w: w - 0.32, h: 0.36,
          fill: { color: PAPER }, line: { color: RULE, width: 0.5 },
        })
        slide.addText(item, {
          x: x + 0.24, y: top + 0.56 + j * 0.46, w: w - 0.48, h: 0.28,
          fontSize: 10, color: INK, fontFace: brand.body, valign: "middle",
        })
      })
    })
    ;(s.flows ?? []).forEach((f, i) => {
      const fromX = L.marginL + f.from * (w + gap) + w
      const toX = L.marginL + f.to * (w + gap)
      const y = top + h + 0.28 + i * 0.3
      slide.addShape("line", { x: fromX, y, w: Math.max(0.1, toX - fromX), h: 0, line: { color: brand.primary, width: 1.5, endArrowType: "triangle" } })
      slide.addText(f.label, {
        x: Math.min(fromX, toX), y: y - 0.22, w: Math.max(0.6, Math.abs(toX - fromX)), h: 0.2,
        fontSize: 9, color: MUTED, fontFace: brand.body, align: "center",
      })
    })
    return
  }


  if (s.archetype === "control-walk") {
    drawTable(
      slide,
      [s.itemHeading ?? "Control domain", "What is required", "How this design meets it"],
      s.items.map((i) => [i.item, i.required, i.met]),
      ctx,
      { x: L.marginL, y: top, w: L.contentW },
    )
    return
  }

  if (s.archetype === "alignment-table") {
    drawTable(
      slide,
      ["Pattern", "Aligned", "Where it differs"],
      s.patterns.map((p) => [p.pattern, p.aligned ? "Yes" : "No", p.note ?? "—"]),
      ctx,
      { x: L.marginL, y: top, w: L.contentW },
    )
    return
  }

  if (s.archetype === "operational-considerations") {
    drawTable(
      slide,
      ["Consideration", "Impact on operations", "Owner"],
      s.considerations.map((c) => [c.consideration, c.impact, c.owner]),
      ctx,
      { x: L.marginL, y: top, w: L.contentW },
    )
    return
  }

  if (s.archetype === "vendor-profile") {
    const half = (L.contentW - 0.3) / 2
    drawTable(slide, ["Company", ""], s.company.map((f) => [f.label, f.value]), ctx,
      { x: L.marginL, y: top, w: half })
    drawTable(slide, ["Product features", ""], s.features.map((f) => [f.label, f.value]), ctx,
      { x: L.marginL + half + 0.3, y: top, w: half })
    return
  }

  if (s.archetype === "threat-model") {
    if (!s.scale?.length) {
      throw new Error(
        "deckcore: a threat-model needs its own `scale` — the risk ratings it judges against, printed " +
          "on the page. It does NOT inherit the pack's RAG thresholds: those measure a different " +
          "quantity, and a colour printed beside the wrong boundary is worse than one printed beside " +
          "none, because it invites the reader to check a verdict against a scale that does not apply.",
      )
    }
    const framework = s.framework ?? "stride"
    const isAi = framework === "stride-ai"
    const headers = [
      isAi ? register.strideAiCategory : register.strideCategory,
      "Threat", "Description",
      register.inherentRisk,
      "Controls",
      register.residualRisk,
    ]
    slide.addText(isAi ? register.strideAiLegend : register.strideLegend, {
      x: L.marginL, y: top, w: L.contentW, h: 0.3,
      fontSize: 9, italic: true, color: MUTED, fontFace: brand.body,
    })
    const tableTop = top + 0.38
    const header = headers.map((h) => ({
      text: h, options: { bold: true, color: brand.onPrimary, fill: { color: brand.primary }, valign: "middle" },
    }))
    const riskCell = (r) => {
      const tone = toneHex(r.status, brand)
      const word = r.label
      return {
        text: !word || word === r.rating ? r.rating : `${r.rating}\n${word}`,
        options: { color: safeTextOn(tone), fill: { color: tone }, align: "center", valign: "middle", fontSize: 10 },
      }
    }
    const body = s.threats.map((t) => {
      if (!t.inherent || !t.residual) {
        throw new Error(
          "deckcore: every threat needs BOTH an inherent and a residual risk. A register that states " +
            "only the residual has removed the disclosure the page exists to make — the reader cannot " +
            "see how much of the reduction is delivered and how much is claimed.",
        )
      }
      return [
        { text: t.category, options: { color: INK, fill: { color: WASH }, bold: true, valign: "middle" } },
        { text: t.threat, options: { color: INK, fill: { color: PAPER }, bold: true, valign: "top" } },
        { text: t.description, options: { color: INK, fill: { color: PAPER }, valign: "top", fontSize: 9 } },
        riskCell(t.inherent),
        { text: (t.controls ?? []).join("\n"), options: { color: INK, fill: { color: PAPER }, valign: "top", fontSize: 9 } },
        riskCell(t.residual),
      ]
    })
    const w = L.contentW
    const colW = [w * 0.13, w * 0.15, w * 0.26, w * 0.11, w * 0.24, w * 0.11]
    slide.addTable([header, ...body], {
      x: L.marginL, y: tableTop, w,
      colW,
      rowH: [0.34, ...Array(body.length).fill(Math.min(0.9, (L.bodyBottom - tableTop - 0.62) / Math.max(1, body.length)))],
      fontSize: 10, fontFace: brand.body, autoPage: false, valign: "top",
      border: [{ type: "solid", color: PAPER, pt: 1 }, { type: "solid", color: PAPER, pt: 1 },
        { type: "solid", color: PAPER, pt: 1 }, { type: "solid", color: PAPER, pt: 1 }],
    })
    slide.addText(`${register.riskScalePrefix}: ${s.scale.map((b) => `${b.label} ${b.meaning}`).join("  ·  ")}`, {
      x: L.marginL, y: L.bodyBottom - 0.3, w: L.contentW, h: 0.28,
      fontSize: 9, color: MUTED, fontFace: brand.body,
    })
    return
  }

  if (s.archetype === "agenda") {
    const rowH = Math.min(0.62, (L.bodyBottom - top) / Math.max(1, s.items.length))
    s.items.forEach((item, i) => {
      const y = top + i * rowH
      slide.addText(String(i + 1).padStart(2, "0"), {
        x: L.marginL, y, w: 0.6, h: rowH, fontSize: 15, bold: true,
        color: brand.primary, fontFace: brand.heading, valign: "middle",
      })
      slide.addText(item.title, {
        x: L.marginL + 0.7, y, w: L.contentW - 2.6, h: rowH,
        fontSize: 15, color: INK, fontFace: brand.body, valign: "middle",
      })
      if (item.owner) {
        slide.addText(item.owner, {
          x: L.rightEdge - 1.8, y, w: 1.8, h: rowH,
          fontSize: 11, color: MUTED, fontFace: brand.body, align: "right", valign: "middle",
        })
      }
      rule(slide, ctx, y + rowH - 0.02, L.marginL, L.contentW)
    })
    return
  }

  if (s.archetype === "project-status-page") {
    const tone = toneHex(s.status, brand)
    slide.addShape("rect", { x: L.marginL, y: top, w: L.contentW, h: 0.5, fill: { color: tone }, line: { width: 0 } })
    slide.addText(`${s.statusLabel ?? s.status}  —  ${s.headline}`, {
      x: L.marginL + 0.16, y: top, w: L.contentW - 0.32, h: 0.5,
      fontSize: 13, bold: true, color: safeTextOn(tone), fontFace: brand.body, valign: "middle",
    })
    const bodyTop = top + 0.7
    const half = (L.contentW - 0.3) / 2
    drawTable(slide, ["Milestone", "When", "Moved from"],
      s.milestones.map((m) => [m.what, m.when, m.moved || "—"]), ctx,
      { x: L.marginL, y: bodyTop, w: half })
    drawTable(slide, ["Measure", "Value"],
      s.measures.map((m) => [m.label, String(m.value)]), ctx,
      { x: L.marginL + half + 0.3, y: bodyTop, w: half })
    if (s.commentary) {
      slide.addText(s.commentary, {
        x: L.marginL, y: L.bodyBottom - 1.0, w: L.contentW, h: 0.95,
        fontSize: 11, color: INK, fontFace: brand.body, valign: "top",
      })
    }
    return
  }

  if (s.archetype === "exceptions") {
    drawTable(
      slide,
      ["Cannot be patched", "Reason", "Scope", "Approved", "Expires"],
      s.items.map((e) => [e.item, e.reason, e.scope, e.approval, e.expiry]),
      ctx,
      { x: L.marginL, y: top, w: textW },
    )
    return
  }

  if (s.archetype === "timeline") {
    drawTable(
      slide,
      ["When", "What", "Owner", "Moved from"],
      s.milestones.map((m) => [m.when, m.what, m.owner, m.moved || "—"]),
      ctx,
      { x: L.marginL, y: top, w: textW },
    )
    return
  }

  if (s.archetype === "options") {
    const rowH = Math.min(1.15, (L.bodyBottom - top) / s.options.length)
    const costW = 0.95
    const chipW = 1.35
    const costX = L.marginL + textW - costW
    const chipX = costX - chipW - 0.2
    s.options.forEach((o, i) => {
      const y = top + i * rowH
      if (o.recommended) {
        slide.addShape("rect", {
          x: L.marginL - 0.16, y, w: 0.05, h: rowH - 0.18, fill: { color: brand.primary }, line: { width: 0 },
        })
      }
      slide.addText(o.name, {
        x: L.marginL, y, w: chipX - L.marginL - 0.2, h: 0.32, fontSize: T.detail, bold: true, color: INK, fontFace: brand.heading,
      })
      if (o.recommended) {
        drawChip(slide, register.recommendedLabel, chipX, y - 0.02, chipW, brand.primary)
      }
      slide.addText(o.cost, {
        x: costX, y: y + 0.02, w: costW, h: 0.3, fontSize: T.statLabel, color: MUTED,
        fontFace: brand.body, align: "right",
      })
      slide.addText(o.note, {
        x: L.marginL, y: y + 0.34, w: textW - 0.2, h: rowH - 0.5, fontSize: T.statLabel, color: MUTED,
        fontFace: brand.body, valign: "top",
      })
      if (i < s.options.length - 1) rule(slide, ctx, y + rowH - 0.12, L.marginL, textW)
    })
  }
}

export function checkThreatModelRequired(spec) {
  const findings = []
  if (spec.meta?.packType !== "secure-by-design") return findings
  const frameworks = spec.slides.filter((s) => s.archetype === "threat-model").map((s) => s.framework ?? "stride")
  if (!frameworks.includes("stride")) {
    findings.push({
      rule: "threat-model-required",
      level: "error",
      message:
        "a Secure by Design pack must carry a STRIDE threat-model slide. Threat modelling is required " +
        "for a Secure by Design pack, and a pack without one is incomplete, not merely plainer.",
    })
  }
  if (typeof spec.meta?.usesStrideAi !== "boolean") {
    findings.push({
      rule: "stride-ai-undeclared",
      level: "error",
      message:
        "a Secure by Design pack must declare `meta.usesStrideAi`. The host application answers it, " +
        "for example by calling `runUsesStrideAi(offered, ctx)`; an ad-hoc run asks the workflow's own " +
        "question. Leaving it unanswered and defaulting to false would assert the solution has no AI " +
        "components.",
    })
  } else if (spec.meta.usesStrideAi && !frameworks.includes("stride-ai")) {
    findings.push({
      rule: "stride-ai-required",
      level: "error",
      message:
        "this run declares AI components, so the pack must carry a STRIDE-AI threat-model slide in " +
        "ADDITION to the STRIDE one. Two tables are needed when the solution has AI components, " +
        "mirroring the two lenses a security review applies to one: STRIDE, and the " +
        "OWASP Top-10 for LLM Applications.",
    })
  }
  return findings
}

export async function buildDeck(spec, opts = {}) {
  const required = checkThreatModelRequired(spec)
  if (required.length) throw new Error(`deckcore: ${required.map((f) => f.message).join(" — also: ")}`)
  const grid = spec.slides.find((s) => rhythmOf(s) === "breathing" && s.stats?.length)
  if (grid) {
    throw new Error(
      "deckcore: a `breathing` page cannot carry a card grid. Breathing is a deliberate low-density " +
        "page — one large figure and the line that reads it — and stat cards make it a dense page " +
        "with fewer cards. Either drop the cards or call the page `dense`; the label has to mean " +
        "something or it means nothing.",
    )
  }
  const ctx = opts.style ?? settleStyle(opts)
  const PptxGen = opts.pptxgen ?? (await import("pptxgenjs")).default
  const pptx = new PptxGen()
  pptx.layout = "LAYOUT_WIDE"
  let slides = spec.slides
  if (spec.closing !== false) {
    const closingOverride = spec.closing ?? {}
    const coverSlide = spec.slides.find((sl) => sl.archetype === "cover")
    const closingSlide = {
      archetype: "closing",
      footer: spec.meta.classification,
      title: closingOverride.title ?? "Thank you",
      background: closingOverride.background ?? null,
      credit: closingOverride.credit,
      style: closingOverride.style,
      logoStyle: resolveCoverStyle(coverSlide ?? {}, ctx.assets),
      panelWidth: coverSlide ? coverPanelGeometry(coverSlide, ctx.L).width : undefined,
    }
    const appendixAt = spec.slides.findLastIndex((sl) => sl.archetype === "divider" && sl.appendix)
    slides = spec.slides.slice()
    slides.splice(appendixAt === -1 ? slides.length : appendixAt, 0, closingSlide)
  }
  const numbered = slides.filter((s) => s.archetype !== "cover" && s.archetype !== "closing").length
  let page = 0
  for (const [i, s] of slides.entries()) {
    const n = s.archetype === "cover" || s.archetype === "closing" ? null : ++page
    drawSlide(pptx, s, ctx, spec.meta, n, numbered, i + 1)
  }
  return pptx
}

export function slideChart(slide) {
  return slide.chart
}

export const NAVIGATION_ARCHETYPES = ["cover", "divider", "agenda", "closing"]

export const VARIETY = { maxShare: 0.5, maxRun: 3 }

export const RHYTHM = ["anchor", "dense", "breathing"]

export function rhythmOf(slide) {
  if (slide.rhythm) return slide.rhythm
  return NAVIGATION_ARCHETYPES.includes(slide.archetype) ? "anchor" : "dense"
}

export const RHYTHM_MIN_PAGES_FOR_BREATHING = 10
export const CARD_GRID_CEILING = 1 / 3

export function statesAFigure(slide) {
  if (slide.chart) return true
  if (slide.stats?.length) return true
  if (slide.measures?.length) return true
  if (slide.archetype === "status-grid") return (slide.rows ?? []).some((r) => r.cells?.length)
  return false
}

export function varietyReport(spec) {
  const content = spec.slides
    .map((s, i) => ({ archetype: s.archetype, page: i + 1, section: s.section }))
    .filter((s) => !NAVIGATION_ARCHETYPES.includes(s.archetype))
  const findings = []
  if (content.length === 0) return findings

  const counts = new Map()
  for (const s of content) counts.set(s.archetype, (counts.get(s.archetype) ?? 0) + 1)
  for (const [archetype, n] of counts) {
    const share = n / content.length
    if (share > VARIETY.maxShare) {
      findings.push({
        level: "warn", rule: "variety-dominant",
        message: `${archetype} is ${Math.round(share * 100)}% of the ${content.length} content pages (over ${Math.round(VARIETY.maxShare * 100)}%) — ${n} of them`,
      })
    }
  }

  let runStart = 0
  for (let i = 1; i <= content.length; i++) {
    if (i < content.length && content[i].archetype === content[runStart].archetype) continue
    const len = i - runStart
    if (len > VARIETY.maxRun) {
      const pages = content.slice(runStart, i).map((s) => s.page)
      findings.push({
        level: "warn", rule: "variety-run",
        message: `${len} consecutive ${content[runStart].archetype} pages (over ${VARIETY.maxRun}) — pages ${pages[0]}–${pages[pages.length - 1]}`,
      })
    }
    runStart = i
  }

  const withFigures = new Set()
  const sections = new Set()
  for (const s of spec.slides) {
    if (NAVIGATION_ARCHETYPES.includes(s.archetype)) continue
    const key = s.section ?? "—"
    sections.add(key)
    if (statesAFigure(s)) withFigures.add(key)
  }
  for (const key of sections) {
    if (!withFigures.has(key)) {
      findings.push({
        level: "warn", rule: "variety-no-figure",
        message: `section ${key} carries no figure — no chart and no stat card on any of its pages`,
      })
    }
  }

  const contentSlides = spec.slides.filter((s) => !NAVIGATION_ARCHETYPES.includes(s.archetype))
  if (contentSlides.length > RHYTHM_MIN_PAGES_FOR_BREATHING &&
      !contentSlides.some((s) => rhythmOf(s) === "breathing")) {
    findings.push({
      level: "warn", rule: "rhythm-no-breathing",
      message:
        `${contentSlides.length} content pages and not one of them breathes — every page is dense, so ` +
        "none of them reads as the one that matters. Emphasis is relative.",
    })
  }

  const withCards = contentSlides.filter((s) => s.stats?.length)
  if (contentSlides.length && withCards.length / contentSlides.length > CARD_GRID_CEILING) {
    findings.push({
      level: "warn", rule: "rhythm-card-grid-ceiling",
      message:
        `card grids are on ${withCards.length} of ${contentSlides.length} content pages ` +
        `(over ${Math.round(CARD_GRID_CEILING * 100)}%) — the form stops being emphasis and becomes ` +
        "the house style. ⓘ The threshold is a guess at n=1, like D4's, until mining says otherwise.",
    })
  }
  return findings
}
