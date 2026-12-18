// strokes.js -- flor's paint as pen strokes. pen.lua records every fill, clip and stroke the
// garden makes (painter's order, mm on paper); this lays them down again as lines a plotter can
// draw: each petal and leaf in strokes that follow its form, white streaks and veins left as bare
// paper, stems solid, and nothing drawn that lies under something else.
// Part of this fork's plotter page (plotter.html). MIT License: see LICENSE.

const PI = Math.PI, hyp = Math.hypot
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const lin = (c) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
function light([r, g, b]) {                        // Oklab lightness
  r = lin(r); g = lin(g); b = lin(b)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
}

// ---------------------------------------------------------------- what pen.lua wrote
export function parse(text) {
  const ev = [], at = []; let page = null, e = null
  for (const ln of text.split('\n')) {
    const t = ln[0]
    if (t === 'P') page = ln.slice(2).split(' ').map(Number)
    else if (t === 'E') { const q = ln.split(' '); e = { k: q[1], rgb: [+q[3], +q[4], +q[5]], op: +q[6], w: +q[8], ax: +q[9], tag: q[10], organ: +q[11] || 0, subs: [] }; ev.push(e) }
    else if (t === 'G') { const q = ln.split(' '); at[+q[1]] = [+q[2], +q[3]] }
    else if (t === 'C' || t === 'O') e.subs.push({ a: Float64Array.from(ln.slice(2).split(' '), Number), closed: t === 'C', mid: null })
    else if (t === 'M') e.subs[e.subs.length - 1].mid = Float64Array.from(ln.slice(2).split(' '), Number)
  }
  return { page, ev, at }
}

// ---------------------------------------------------------------- polygons: flat arrays x, y, x, y …
function shape(a) {
  const n = a.length / 2; if (n < 4) return null
  let A = 0, L = 0, cx = 0, cy = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const x = a[2 * i], y = a[2 * i + 1], u = a[2 * j], v = a[2 * j + 1], c = u * y - x * v
    A += c; cx += (x + u) * c; cy += (y + v) * c; L += hyp(x - u, y - v)
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y
  }
  if (Math.abs(A) < 2e-4) return null
  return { a, n, sign: Math.sign(A), area: Math.abs(A) / 2, len: L, cx: cx / (3 * A), cy: cy / (3 * A), x0, y0, x1, y1 }
}
function inside(p, x, y) {
  if (x < p.x0 || x > p.x1 || y < p.y0 || y > p.y1) return false
  const a = p.a; let c = false
  for (let i = 0, j = p.n - 1; i < p.n; j = i++) { const yi = a[2 * i + 1], yj = a[2 * j + 1]; if ((yi > y) !== (yj > y) && x < (a[2 * j] - a[2 * i]) * (y - yi) / (yj - yi) + a[2 * i]) c = !c }
  return c
}
const any = (ps, x, y) => { for (const p of ps) if (inside(p, x, y)) return true; return false }
function ring(p) { const o = new Float64Array(p.a.length + 2); o.set(p.a); o[p.a.length] = p.a[0]; o[p.a.length + 1] = p.a[1]; return o }
// all lobes of one leaf touch: then they are one shape
function joined(ps) {
  const seen = [ps[0]], rest = ps.slice(1)
  for (let hit = true; hit && rest.length;) { hit = false
    for (let i = rest.length - 1; i >= 0; i--) { const q = rest[i]; if (seen.some((p) => { for (let k = 0; k < q.n; k++) if (inside(p, q.a[2 * k], q.a[2 * k + 1])) return true; for (let k = 0; k < p.n; k++) if (inside(q, p.a[2 * k], p.a[2 * k + 1])) return true; return false })) { seen.push(q); rest.splice(i, 1); hit = true } } }
  return !rest.length
}
// the outline moved inward by d, where there is room for it
function inset(p, d) {
  const pts = [], a = p.a, n = p.n, out = []
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, l = hyp(a[2 * j] - a[2 * i], a[2 * j + 1] - a[2 * i + 1]), m = Math.max(1, Math.min(40, Math.round(l / 0.5))); for (let k = 0; k < m; k++) pts.push([a[2 * i] + (a[2 * j] - a[2 * i]) * k / m, a[2 * i + 1] + (a[2 * j + 1] - a[2 * i + 1]) * k / m]) }
  const N = pts.length; if (N < 4) return out
  let run = []
  const end = () => { if (run.length > 5) out.push(Float64Array.from(run)); run = [] }
  for (let i = 0; i <= N; i++) {
    const q = pts[i % N], u = pts[(i + N - 1) % N], v = pts[(i + 1) % N]; let dx = v[0] - u[0], dy = v[1] - u[1]; const l = hyp(dx, dy) || 1; dx /= l; dy /= l
    const x = q[0] - dy * d * p.sign, y = q[1] + dx * d * p.sign; let ok = inside(p, x, y)
    if (ok) for (let j = 0; j < N; j++) { const s = pts[j]; if ((s[0] - x) ** 2 + (s[1] - y) ** 2 < d * d * 0.8) { ok = false; break } }
    if (ok) run.push(x, y); else end()
  }
  end(); return out
}

// ---------------------------------------------------------------- brush strokes: they run the length of a petal or
// leaf, spread with it, and keep one spacing on the paper
function places(k) { k = Math.max(1, k); const m = Math.max(1, Math.ceil(Math.log2(k + 1))), r = (i) => { let v = 0; for (let b = 0; b < m; b++) if (i & (1 << b)) v |= 1 << (m - 1 - b); return v }; return Array.from({ length: k }, (_, i) => i).sort((a, b) => r(a + 1) - r(b + 1)).map((i) => (i + 0.5) / k) }
function soft(x, n) {
  const N = x.length, y = new Float64Array(N); let c = 0, last = -1; for (let i = 0; i < N; i++) if (x[i] === x[i]) c++; if (c < 5) return x
  let i0 = 0; while (x[i0] !== x[i0]) i0++; for (let i = 0; i < i0; i++) y[i] = x[i0]; last = i0
  for (let i = i0; i < N; i++) if (x[i] === x[i]) { for (let k = last; k <= i; k++) y[k] = last === i ? x[i] : x[last] + (x[i] - x[last]) * (k - last) / (i - last); last = i } for (let i = last; i < N; i++) y[i] = x[last]
  const o = new Float64Array(N), h = n >> 1; for (let i = 0; i < N; i++) { if (x[i] !== x[i]) { o[i] = NaN; continue } let s = 0; for (let k = -h; k <= h; k++) s += y[clamp(i + k, 0, N - 1)]; o[i] = s / n } return o
}
function brush(ps, ax, sp, R, edge, glow) {
  const th = (90 - ax) * PI / 180, c = Math.cos(th), s = Math.sin(th), out = []
  let v0 = 1e9, v1 = -1e9; const Q = ps.map((p) => { const q = new Float64Array(p.a.length); for (let i = 0; i < p.n; i++) { const x = p.a[2 * i], y = p.a[2 * i + 1]; q[2 * i] = x * c - y * s; const v = q[2 * i + 1] = x * s + y * c; if (v < v0) v0 = v; if (v > v1) v1 = v } return q })
  const H = v1 - v0; if (H < 0.7) return out
  const n = Math.floor(clamp(H / 0.45, 6, 110)), vs = new Float64Array(n); let lo = new Float64Array(n).fill(NaN), hi = new Float64Array(n).fill(NaN)
  for (let i = 0; i < n; i++) vs[i] = v0 + 0.01 * H + 0.98 * H * i / (n - 1)
  for (const q of Q) { const N = q.length / 2; for (let k = 0, j = N - 1; k < N; j = k++) { const ya = q[2 * j + 1], yb = q[2 * k + 1]; if (ya === yb) continue; const a = Math.min(ya, yb), b = Math.max(ya, yb), st = 0.98 * H / (n - 1); for (let i = Math.max(0, Math.floor((a - vs[0]) / st)); i < n && vs[i] < b; i++) { if (vs[i] < a) continue; const x = q[2 * j] + (vs[i] - ya) / (yb - ya) * (q[2 * k] - q[2 * j]); if (!(x >= lo[i])) lo[i] = x; if (!(x <= hi[i])) hi[i] = x } } }
  const k5 = n > 14 ? 5 : 3, l2 = soft(lo, k5), h2 = soft(hi, k5), w = new Float64Array(n); let W = 0
  for (let i = 0; i < n; i++) { lo[i] = Math.max(lo[i], l2[i]) + edge; hi[i] = Math.min(hi[i], h2[i]) - edge; w[i] = hi[i] - lo[i]; if (!(w[i] > 0)) w[i] = NaN; else if (w[i] > W) W = w[i] }
  if (!W) return out
  places(Math.round(W / sp)).forEach((f, r) => {
    const j = (R() * 2 - 1) * 0.12 * sp; let run = []
    const end = () => { const m = run.length; if (m > 2 && hyp(run[0] - run[m - 2], run[1] - run[m - 1]) > 0.9) out.push(Float64Array.from(run)); run = [] }
    for (let i = 0; i < n; i++) {
      const g = glow ? clamp(glow((vs[i] - v0) / H), 0, 1) : 1
      if (w[i] === w[i] && w[i] / sp * g * (0.95 + 0.1 * R()) >= r + 0.2) { const x = lo[i] + f * w[i] + j, y = vs[i]; run.push(x * c + y * s, -x * s + y * c) } else end()
    }
    end()
  })
  return out
}

// ---------------------------------------------------------------- which pen: one name for flor's own inks, one for the plant's
function names(what, p, z2 = 1) {
  const L = p.L, [r, g, b] = p.rgb, warm = r > b * 1.02, i = p.tag.indexOf(':'), kind = i < 0 ? '-' : p.tag.slice(0, i), col = i < 0 ? '' : p.tag.slice(i + 1), line = what === 'line' || what === 'rim' || what === 'deep'
  const fr = kind === 'frond', delft = warm || kind === 'visitor' ? 'accent' : line ? (what === 'rim' && ((L >= 0.65 && !p.stem && !fr) || p.ghost) ? 'pale' : 'dark') : (p.ghost || L > 0.7 || what === 'wash') && !fr ? 'pale' : L < 0.37 ? 'dark' : 'mid'
  let own
  if (kind === 'visitor') own = warm ? 'ochre' : 'earth'
  else if (kind === 'shell' || kind === 'tracery') own = 'earth'
  else if (p.half || p.stem || p.raw || kind === 'leaf' || kind === 'frond' || kind === 'tendril' || kind === '-') own = warm && (p.raw || !p.half) && kind !== 'leaf' ? 'ochre' : line ? 'stem' : 'leaf'
  else if (warm && col !== 'red' && col !== 'orange') own = 'ochre'
  else if (L < 0.36 && p.area < 40 * z2 && col !== 'violet') own = line ? 'stem' : 'leaf'
  else own = 'petal-' + (col || 'blue') + (line ? '+' : what === 'wash' || p.ghost ? '-' : '')
  return delft + ' ' + own
}

// ---------------------------------------------------------------- a garden: its recording in, its strokes out
export function compose(text, o) {
  const pen = o.pen, sp = o.spacing || pen * 1.08, { page, ev, at } = parse(text), [PW, PH] = page, z = o.scale || 1, z2 = z * z, sheet = PW * PH, R = rng(o.seed || 1), parts = [], stack = []
  let last = null
  const make = (ps, e, x) => { const p = Object.assign({ ps, rgb: e.rgb, ax: e.ax, tag: e.tag, organ: e.organ || 0, L: light(e.rgb), bare: [], dark: [], blot: [], S: [], white: Math.min(...e.rgb) > 0.97 }, x); p.area = ps ? ps.reduce((s, q) => s + q.area, 0) : 0; p.ghost = e.tag.startsWith('ghost'); parts.push(p); return p }
  const mid = (ps) => { let A = 0, x = 0, y = 0; for (const p of ps) { A += p.area; x += p.cx * p.area; y += p.cy * p.area } return [x / A, y / A] }
  for (const e of ev) {
    const top = stack.length && typeof stack[stack.length - 1] === 'object' ? stack[stack.length - 1] : null
    if (e.k === 'W') {
      const ps = e.subs.map((s) => shape(s.a)).filter(Boolean), A = ps.reduce((s, q) => s + q.area, 0)
      if (!ps.length) { stack.push('none'); continue } if (A > 0.2 * sheet) { stack.push('page'); continue }
      if (last && last.ps && Math.abs(last.area - A) < 0.03 * A) { const a = mid(last.ps), b = mid(ps); if (hyp(a[0] - b[0], a[1] - b[1]) < 0.3 * z) { last.ax = e.ax; stack.push(last); continue } }
      stack.push(make(ps, { rgb: [1, 1, 1], ax: e.ax, tag: e.tag, organ: e.organ }, { pending: true })); continue
    }
    if (e.k === 'U') { last = stack.pop(); if (typeof last !== 'object') last = null; continue }
    if (stack.length && stack[stack.length - 1] === 'none') continue
    const white = Math.min(...e.rgb) > 0.97
    if (e.k === 'S') {
      if (top) { if (e.w >= 0.45 * z) top.rim = true; else if (!white && top.area > 30) for (const s of e.subs) if (s.a.length > 2) top.dark.push(s.a) }
      else if (e.op >= 0.3) make(null, e, { raw: true, lines: e.subs.filter((s) => s.a.length > 2).map((s) => s.closed ? ring({ a: s.a }) : s.a) })
      continue
    }
    if (e.k === 'H' || e.k === 'B') { if (top && e.subs[0]) { const q = shape(e.subs[0].a); if (q) e.k === 'H' ? top.half = q : top.blot.push(q) } continue }
    if (top) {
      if (e.op >= 0.95 && top.pending) { top.rgb = e.rgb; top.L = light(e.rgb); top.white = white; top.pending = false; continue }
      for (const s of e.subs) { const q = shape(s.a); if (s.mid && q) { if (white) top.bare.push(q); else if (e.op > 0.1) top.dark.push(s.mid) } else if (e.op >= 0.95 && q && q.area > 1.5 && q.area < top.area * 0.8) make([q], e, { within: top.ps }) }
      continue
    }
    if (e.op < 0.7) continue
    const qs = e.subs.map((s) => [shape(s.a), s.mid]).filter((q) => q[0])
    if (qs.length > 1 && !white && qs.reduce((s, q) => s + q[0].area, 0) > 3 * z2 && joined(qs.map((q) => q[0]))) { last = make(qs.map((q) => q[0]), e); continue }
    for (const [q, m] of qs) {
      const mw = 2 * q.area / q.len
      if (mw < pen * 1.15 && m && !white) { make([q], e, { raw: true, lines: [m] }); last = null; continue }
      if (q.area < 0.25) { if (!white && q.area > 0.03) { const r = Math.max(0.06, Math.sqrt(q.area / PI) - pen / 2), c = new Float64Array(18); for (let i = 0; i < 9; i++) { c[2 * i] = q.cx + r * Math.cos(i * PI / 4); c[2 * i + 1] = q.cy + r * Math.sin(i * PI / 4) } make([q], e, { raw: true, lines: [c] }) } continue }
      last = make([q], e); if (m && mw < (e.tag === '-' ? 3 : 1.1) * z && q.len / 2 > 7 * mw) { last.stem = m; last.mw = mw }
    }
  }
  // only what grows on this garden's own ground: a flower is in or out whole, by where it stands; a
  // long stem runs on until it has crossed over (o.mine(x, y, reach))
  if (o.mine) {
    const ok = at.map((q) => q ? o.mine(q[0], q[1], 0) : true)
    for (const p of parts) {
      if (p.organ) { if (!ok[p.organ]) p.gone = true; continue }
      if (p.stem || (p.raw && p.lines.length === 1 && p.lines[0].length > 18)) { p.cross = true; continue }
      const q = p.ps ? mid(p.ps) : [p.lines[0][0], p.lines[0][1]]; if (!o.mine(q[0], q[1], 0)) p.gone = true
    }
    for (let i = parts.length - 1; i >= 0; i--) if (parts[i].gone) parts.splice(i, 1)
  }
  // what is on top, at a tenth of a millimetre
  const r = o.res || Math.max(0.1, Math.sqrt(PW * PH / 1.3e7)), GW = Math.ceil(PW / r) + 2, GH = Math.ceil(PH / r) + 2, own = new (parts.length < 65000 ? Uint16Array : Uint32Array)(GW * GH), bare = new own.constructor(GW * GH)
  const xs = []
  function fill(map, ps, id, within, keep) {
    let y0 = 1e9, y1 = -1e9; for (const p of ps) { y0 = Math.min(y0, p.y0); y1 = Math.max(y1, p.y1) }
    for (const p of ps) for (let j = Math.max(0, Math.ceil(p.y0 / r - 0.5)); j <= Math.min(GH - 1, Math.floor(p.y1 / r - 0.5)); j++) {
      const y = (j + 0.5) * r, a = p.a; xs.length = 0; for (let i = 0, k = p.n - 1; i < p.n; k = i++) { const yi = a[2 * i + 1], yk = a[2 * k + 1]; if ((yi > y) !== (yk > y)) xs.push(a[2 * i] + (y - yi) / (yk - yi) * (a[2 * k] - a[2 * i])) }
      xs.sort((u, v) => u - v); for (let q = 0; q + 1 < xs.length; q += 2) for (let i = Math.max(0, Math.ceil(xs[q] / r - 0.5)), e = Math.min(GW - 1, Math.floor(xs[q + 1] / r - 0.5)); i <= e; i++) if ((!within || any(within, (i + 0.5) * r, y)) && (!keep || keep((i + 0.5) * r, y, 9 * z))) map[j * GW + i] = id }
  }
  function trace(map, a, id, rad, closed, keep) { const n = a.length / 2, k = Math.ceil(rad / r); for (let i = closed ? 0 : 1; i < n; i++) { const j = (i + n - 1) % n, x0 = a[2 * j], y0 = a[2 * j + 1], x1 = a[2 * i], y1 = a[2 * i + 1], m = Math.max(1, Math.ceil(hyp(x1 - x0, y1 - y0) / r)); for (let q = 0; q <= m; q++) { const cx = (x0 + (x1 - x0) * q / m) / r, cy = (y0 + (y1 - y0) * q / m) / r, u = cx | 0, v = cy | 0; for (let dy = -k; dy <= k; dy++) for (let dx = -k; dx <= k; dx++) { if (k && (u + dx + 0.5 - cx) ** 2 + (v + dy + 0.5 - cy) ** 2 > (rad / r) ** 2) continue; const X = u + dx, Y = v + dy; if (X >= 0 && Y >= 0 && X < GW && Y < GH && (!keep || keep(cx * r, cy * r, 9 * z))) map[Y * GW + X] = id } } } }
  parts.forEach((p, i) => { if (p.ps) fill(own, p.ps, i + 1, p.within, p.cross && o.mine); if (p.raw) for (const l of p.lines) trace(own, l, i + 1, 0, false, p.cross && o.mine); if (!p.raw) for (const b of p.bare) if (b.area > 0.08) { fill(bare, [b], i + 1); trace(bare, b.a, i + 1, pen * 0.5 + 0.04, true) } })
  const israw = Uint8Array.from([0, ...parts.map((p) => p.raw ? 1 : 0)]), D = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]], h2 = Math.max(1, Math.round((o.halo || 0.2) / r))
  const near = D.map(([x, y]) => Math.round(y) * GW + Math.round(x)), far = D.map(([x, y]) => Math.round(y * h2) * GW + Math.round(x * h2)), edge = o.edge == null ? 3 : o.edge
  // strokes, kept where they show
  const out = new Map(); let count = 0, ink = 0
  function lay(key, a, p, id, f) {
    let run = null, len = 0, g = out.get(key); if (!g) out.set(key, g = [])
    const end = () => { if (run && len > 0.3) { const a = thin(run); a.id = id; g.push(a) } run = null; len = 0 }
    const see = (x, y) => {
      if (x < edge || y < edge || x > PW - edge || y > PH - edge) return false
      const c = (y / r | 0) * GW + (x / r | 0), w = own[c]; if (w > id || (f.in && w !== id) || (f.bare && bare[c] === id)) return false
      for (let k = 0; k < 8; k++) { if (own[c + near[k]] > id) return false; const q = own[c + far[k]]; if (q > id && !israw[q]) return false }
      if (f.half && !inside(f.half, x, y)) return false; if (f.blot && !any(f.blot, x, y)) return false
      if (p.within && !any(p.within, x, y)) return false; if (p.cross && o.mine && !o.mine(x, y, 9 * z)) return false; if (p.cut && any(p.cut, x, y)) return false
      if (f.self && p.ps.length > 1) for (const q of p.ps) if (q !== f.self && inside(q, x, y)) return false
      return true }
    for (let i = 0; i + 1 < a.length; i += 2) {
      const x1 = a[i], y1 = a[i + 1]; if (!i) { if (see(x1, y1)) run = [x1, y1]; continue }
      const x0 = a[i - 2], y0 = a[i - 1], d = hyp(x1 - x0, y1 - y0), m = Math.max(1, Math.ceil(d / (r * 1.2))); let px = x0, py = y0
      for (let k = 1; k <= m; k++) { const x = x0 + (x1 - x0) * k / m, y = y0 + (y1 - y0) * k / m, v = see(x, y); if (v) { if (run) len += d / m; else run = [x, y] } else if (run) { run.push(px, py); end() } px = x; py = y }
      if (run) run.push(x1, y1)
    }
    end()
  }
  const stems = parts.filter((p) => p.stem)
  parts.forEach((p, i) => {
    const id = i + 1, K = (w) => names(w, p, z2), put = (w, a, f) => lay(K(w), a, p, id, f || {})
    const start = p.stem || (p.raw && p.lines.length === 1 && p.lines[0].length > 18 ? p.lines[0] : null)
    if (start) { const c = stems.filter((q) => q !== p && inside(q.ps[0], start[0], start[1])).map((q) => q.ps[0]); if (c.length) p.cut = c }    // a branch grows out of its stem, not over it
    if (p.raw) { for (const l of p.lines) put('line', l); return }
    if (p.pending || p.white) return
    for (const q of p.ps) put('rim', ring(q), { self: q })
    if (p.stem) { for (let k = 1; k <= p.mw / (pen * 0.95) + 0.5; k++) for (const l of inset(p.ps[0], k * pen * 0.92)) put('rim', l, { in: 1 }); return }
    const t = clamp((p.L - 0.25) / 0.67, 0, p.tag.startsWith('frond') ? 0.35 : 1), B = p.bare.length ? 1 : 0, petal = !p.half && p.bare.length > 2, pale = p.ghost || t > 0.6, s1 = sp * (pale ? 2.2 : t < 0.3 ? 1 : 1.1), e = pen * 0.55
    const glow = petal && p.area > 60 ? (v) => clamp((v - 0.1) / 0.34, 0, 1) ** 0.8 : null
    for (const l of brush(p.ps, p.ax, s1, R, e, glow)) put('body', l, { in: 1, bare: B })
    if (glow) for (const l of brush(p.ps, p.ax, sp * 1.5, R, e, (v) => v > 0.56 ? 0 : clamp(1.15 - clamp((v - 0.1) / 0.34, 0, 1), 0, 1))) put('wash', l, { in: 1, bare: B })
    if (pale) return
    if (p.half && p.area > 12) for (const l of brush(p.ps, p.ax, sp * 1.7, R, e)) put('deep', l, { in: 1, bare: B, half: p.half })
    if (p.blot.length && p.area > 90) { const bl = p.blot.sort((a, b) => b.area - a.area).slice(0, 4); for (const l of brush(p.ps, p.ax, sp * 2.4, R, e)) put('deep', l, { in: 1, bare: B, blot: bl }) }
    if (p.area > 60) for (const v of p.dark.slice(0, 14)) put('deep', v, { in: 1, bare: B })
    if (p.rim && p.area > 25) for (const d of p.area > 250 ? [0.8, 1.5] : [0.8]) for (const q of p.ps) for (const l of inset(q, pen * d)) put('rim', l, { in: 1, bare: B, self: q })
  })
  // one stroke runs on into the next where their ends meet, so the pen lifts less: anywhere if the two
  // already touch, a little farther inside one petal or leaf, never across its bare paper
  const reach = o.reach == null ? Math.max(pen * 2.6, sp * 2.1) : o.reach, clear = (a, b, id) => { const m = Math.ceil(hyp(b[0] - a[0], b[1] - a[1]) / r); for (let k = 0; k <= m; k++) { const c = ((a[1] + (b[1] - a[1]) * k / m) / r | 0) * GW + ((a[0] + (b[0] - a[0]) * k / m) / r | 0); if (own[c] !== id || bare[c] === id) return false } return true }
  for (const [key, g] of out) {
    const l = run(g, pen * 0.9, reach, clear); out.set(key, l); count += l.length
    for (const a of l) for (let i = 2; i < a.length; i += 2) ink += hyp(a[i] - a[i - 2], a[i + 1] - a[i - 1])
  }
  // what it covers, for the gardens behind it, at a fifth of a millimetre
  const CW = GW >> 1, CH = GH >> 1, cover = new Uint8Array(CW * CH); for (let j = 0; j < CH; j++) for (let i = 0; i < CW; i++) { const c = 2 * j * GW + 2 * i; if (own[c] || own[c + 1] || own[c + GW] || own[c + GW + 1]) cover[j * CW + i] = 1 }
  return { w: PW, h: PH, groups: [...out].filter(([, g]) => g.length), cover: { m: cover, w: CW, h: CH, r: r * 2 }, count, ink, parts: parts.length }
}
// strokes into longer ones, end to nearest end
function run(g, touch, reach, clear) {
  const q = Math.max(touch, reach), H = new Map(), k = (x, y) => Math.floor(x / q) * 65536 + Math.floor(y / q), used = new Uint8Array(g.length), out = []
  g.forEach((a, i) => { for (const e of [0, a.length - 2]) { const c = k(a[e], a[e + 1]); let l = H.get(c); if (!l) H.set(c, l = []); l.push(i, e) } })
  const next = (x, y, id) => { let b = null, bd = 1e9; for (let dx = -1; dx < 2; dx++) for (let dy = -1; dy < 2; dy++) { const l = H.get(k(x + dx * q, y + dy * q)); if (l) for (let i = 0; i < l.length; i += 2) { const j = l[i]; if (used[j]) continue; const a = g[j], e = l[i + 1], d = hyp(a[e] - x, a[e + 1] - y); if (d < bd && (d <= touch || (d <= reach && a.id === id && clear([x, y], [a[e], a[e + 1]], id)))) { bd = d; b = [j, e] } } } return b }
  const turned = (a) => { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i += 2) { o[i] = a[a.length - 2 - i]; o[i + 1] = a[a.length - 1 - i] } return o }
  for (let i = 0; i < g.length; i++) {
    if (used[i]) continue; used[i] = 1; let parts = [g[i]], n = g[i].length
    for (const way of [0, 1]) {
      let id = g[i].id, last = parts[parts.length - 1]
      for (let b; (b = next(last[last.length - 2], last[last.length - 1], id));) { const a = g[b[0]]; used[b[0]] = 1; id = a.id; last = b[1] ? turned(a) : a; parts.push(last); n += a.length }
      if (!way) { parts = parts.reverse().map(turned) }
    }
    const a = new Float32Array(n); let c = 0; for (const p of parts) { a.set(p, c); c += p.length } out.push(a)
  }
  return out
}
// straight runs need no points in the middle
function thin(a) {
  const n = a.length / 2; if (n < 3) return Float32Array.from(a); const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1; const st = [[0, n - 1]]
  while (st.length) { const [i, j] = st.pop(); let b = 0.0009, m = -1; const x0 = a[2 * i], y0 = a[2 * i + 1], dx = a[2 * j] - x0, dy = a[2 * j + 1] - y0, L = dx * dx + dy * dy; for (let k = i + 1; k < j; k++) { const x = a[2 * k] - x0, y = a[2 * k + 1] - y0, u = L ? clamp((x * dx + y * dy) / L, 0, 1) : 0, d = (x - u * dx) ** 2 + (y - u * dy) ** 2; if (d > b) { b = d; m = k } } if (m > 0) { keep[m] = 1; st.push([i, m], [m, j]) } }
  const o = []; for (let i = 0; i < n; i++) if (keep[i]) o.push(a[2 * i], a[2 * i + 1]); return Float32Array.from(o)
}
