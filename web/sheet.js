// sheet.js -- a big sheet is many gardens, each at flor's own size and from a seed of its own,
// growing into one another; the ones in front hide what is behind them. And the file at the end:
// one layer for each pen, in millimetres.
// Part of this fork's plotter page (plotter.html). MIT License: see LICENSE.

export function dice(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

// which gardens, where: front first. Each has a territory with wandering borders; a garden is
// grown a little larger than its own, so that it reaches them. A fuller sheet has more layers
// of gardens, one behind the other, their borders in other places
const BASE_LAP = 34
export function plan({ w, h, seed, full = 1, scale = 1 }) {
  const R = dice(seed), out = [], s = scale, LAP = BASE_LAP * s
  for (let z = 0; z < full; z++) {
    const cols = Math.max(1, Math.round(w / (205 * s))), rows = Math.max(1, Math.round(h / (290 * s))), n0 = out.length, odd = z % 2
    const cw = w / cols, ch = h / rows, warp = [R(), R(), R(), R(), R(), R()].map((v) => v * 6.28), cells = []
    for (let j = 0; j < rows + odd; j++) for (let i = 0; i < cols + odd; i++) {
      const c = { cx: (i + (odd ? 0 : 0.5) + (R() - 0.5) * 0.34) * cw, cy: (j + (odd ? 0 : 0.5) + (R() - 0.5) * 0.26) * ch }
      const x0 = Math.max(0, (i - odd / 2) * cw - LAP), x1 = Math.min(w, (i + 1 - odd / 2) * cw + LAP), y0 = Math.max(0, (j - odd / 2) * ch - (j ? LAP + 18 * s : 0)), y1 = Math.min(h, (j + 1 - odd / 2) * ch + LAP)
      cells.push(Object.assign(c, { seed: 1 + Math.floor(R() * 999998), w: Math.round(x1 - x0), h: Math.round(y1 - y0), x: Math.floor(x0), y: Math.floor(y0), flip: R() < 0.5, row: j, k: R(), layer: z }))
    }
    const all = cells.map((c) => [c.cx, c.cy]); cells.forEach((c, i) => { c.land = { i, all, cw, ch, warp, z: s } })
    cells.sort((a, b) => a.row - b.row || a.k - b.k); out.push(...cells)
  }
  return out
}
// is a place on this garden's own ground, or no more than `reach` mm past it? (garden's coordinates)
export function ground(g) {
  const { i, all, cw, ch, warp: q, z = 1 } = g.land; if (all.length === 1) return null
  const far = (c, x, y) => Math.hypot((x - c[0]) / cw, (y - c[1]) / ch) * Math.min(cw, ch)
  return (u, v, reach) => {
    let x = g.flip ? g.x + g.w - u : g.x + u, y = g.y + v
    const u0 = x / z, v0 = y / z, X = x + z * (13 * Math.sin(v0 * 0.038 + q[0]) + 8 * Math.sin(v0 * 0.091 + u0 * 0.03 + q[1]) + 4 * Math.sin(v0 * 0.21 + q[2])), Y = y + z * (13 * Math.sin(u0 * 0.041 + q[3]) + 8 * Math.sin(u0 * 0.087 + v0 * 0.03 + q[4]) + 4 * Math.sin(u0 * 0.2 + q[5]))
    const d = far(all[i], X, Y) - reach * 2; for (let k = 0; k < all.length; k++) if (k !== i && far(all[k], X, Y) < d) return false
    return true
  }
}

// everything laid so far, at a fifth of a millimetre
export class Cover {
  constructor(w, h, r = 0.2) { this.r = r; this.w = Math.ceil(w / r) + 4; this.h = Math.ceil(h / r) + 4; this.m = new Uint8Array(this.w * this.h); this.W = w; this.H = h }
  // a garden's strokes at their place on the sheet, less what the gardens before it hide
  add(g, at, edge) {
    const { r, w, h, m } = this, out = [], D = [0, 1, -1, w, -w, 2, -2, 2 * w, -2 * w]; let count = 0, ink = 0
    for (const [key, list] of g.groups) {
      const keep = []
      for (const a of list) {
        let run = null, len = 0, cut = false
        const end = () => { if (run && len > (cut ? 1.1 : 0.3)) { keep.push(Float32Array.from(run)); count++; ink += len } run = null; len = 0 }
        const X = (i) => at.flip ? at.x + g.w - a[i] : at.x + a[i], Y = (i) => at.y + a[i + 1]
        const free = (x, y) => { if (x < edge || y < edge || x > this.W - edge || y > this.H - edge) return false; const c = ((y / r | 0) + 1) * w + (x / r | 0) + 1; for (const d of D) if (m[c + d]) return false; return true }
        for (let i = 0; i < a.length; i += 2) {
          const x1 = X(i), y1 = Y(i); if (!i) { if (free(x1, y1)) run = [x1, y1]; else cut = true; continue }
          const x0 = X(i - 2), y0 = Y(i - 2), d = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(d / (r * 1.2))); let px = x0, py = y0
          for (let k = 1; k <= n; k++) { const x = x0 + (x1 - x0) * k / n, y = y0 + (y1 - y0) * k / n; if (free(x, y)) { if (run) len += d / n; else run = [x, y] } else if (run) { run.push(px, py); cut = true; end() } else cut = true; px = x; py = y }
          if (run) run.push(x1, y1)
        }
        end()
      }
      if (keep.length) out.push([key, keep])
    }
    const c = g.cover, n = Math.max(1, Math.ceil(c.r / r))     // a coarse cell covers all the fine ones under it
    for (let j = 0; j < c.h; j++) for (let i = 0; i < c.w; i++) if (c.m[j * c.w + i]) for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const u = (i + (a + 0.5) / n) * c.r, x = (at.flip ? at.x + g.w - u : at.x + u) / r | 0, y = (at.y + (j + (b + 0.5) / n) * c.r) / r | 0; if (x >= 0 && y >= 0 && x + 1 < w && y + 1 < h) m[(y + 1) * w + x + 1] = 1 }
    return { groups: out, count, ink }
  }
}

// the pens: flor's own four inks, or each plant in its own colours
const lum = (h) => { const n = parseInt(h.slice(1), 16); return 0.3 * (n >> 16) + 0.59 * (n >> 8 & 255) + 0.11 * (n & 255) }
export function svg(sheet, pieces, pick, pen) {       // pick(key) -> [pen's name, hex]
  const by = new Map()
  for (const p of pieces) for (const [key, list] of p.groups) { const [name, hex] = pick(key); let e = by.get(name); if (!e) by.set(name, e = { hex, d: [] }); for (const a of list) { let s = 'M' + a[0].toFixed(2) + ' ' + (sheet.h - a[1]).toFixed(2) + 'L'; for (let i = 2; i < a.length; i += 2) s += (i > 2 ? ' ' : '') + a[i].toFixed(2) + ' ' + (sheet.h - a[i + 1]).toFixed(2); e.d.push(s) } }
  const o = [`<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${sheet.w}mm" height="${sheet.h}mm" viewBox="0 0 ${sheet.w} ${sheet.h}">\n`]
  ;[...by].sort((a, b) => lum(b[1].hex) - lum(a[1].hex)).forEach(([name, e], i) => { o.push(`<g inkscape:groupmode="layer" inkscape:label="${i + 1} ${name}" id="layer${i + 1}" fill="none" stroke="${e.hex}" stroke-width="${pen}" stroke-linecap="round" stroke-linejoin="round">\n`); for (const d of e.d) o.push(`<path d="${d}"/>\n`); o.push('</g>\n') })
  o.push('</svg>\n'); return o
}
// the plot script's estimate: 1000 mm a minute, and 0.6 s each time the pen lifts
export const hours = (ink, count) => ink / 60000 + count * 0.6 / 3600
