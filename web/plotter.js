// plotter.js -- a whole sheet of flor's flowers, up to A1, for a pen plotter. As on the margin's
// page every copper word is a control and the sentence says what the sheet is. A bigger sheet
// gets more gardens, never bigger flowers.
// Part of this fork's plotter page (plotter.html). MIT License: see LICENSE.
import { plan, Cover, svg, hours } from './sheet.js'

const $ = (s) => document.querySelector(s)
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))

// ---------------------------------------------------------------- the choices
const PAPERS = { a1: ['A1', 594, 841], a2: ['A2', 420, 594], bed: ['23 × 29 inch', 584, 737], a3: ['A3', 297, 420], '11x14': ['11 × 14 inch', 279, 356], '9x12': ['9 × 12 inch', 229, 305] }
const FULL = [[1, 'one garden deep'], [2, 'two gardens deep']]
// how big the plants are drawn: 0 sizes one garden to the whole sheet, as flor grows one to its page
const SIZES = [[0, 'sized to the sheet', 'one garden fills it, as flor fills a page'], [1, 'at their own size', 'the most plants, the smallest'], [1.5, 'half again their size'], [2, 'twice their size'], [3, 'three times their size', 'a few big ones']]
const fitted = (w, h) => Math.max(1, Math.min(w / 205, h / 290))
const plantSize = () => { const [w, h] = size(); return state.scale || fitted(w, h) }
const PENS = [0.1, 0.2, 0.3, 0.4, 0.5]
const HOURS = [0, 12, 24, 36, 48, 72, 96]
const INKS = { black: '#1a1a1a', 'dark grey': '#4a4a4a', grey: '#8a8a8a', sepia: '#4b3621', brown: '#8b5a2b', ochre: '#c8962e', yellow: '#f2c230', orange: '#ec7a1c', red: '#d42a2a', 'dark red': '#8e1b25', pink: '#e8729a', magenta: '#c2297e', purple: '#6c3a9c', lavender: '#a58fd0', navy: '#1f2f6b', blue: '#2156c7', 'light blue': '#5aa9e6', turquoise: '#22a7b4', teal: '#137a6e', 'dark green': '#1e5a32', green: '#2f9a44', 'light green': '#8cc44a', olive: '#6b7a2a', sand: '#d8c08e' }
const MRPEN = { navy: '#14183e', plum: '#6b3b5f', brick: '#932f31', rust: '#b8603f', mustard: '#af6e2f', olive: '#71763c', cobalt: '#143c75', magenta: '#a21f62' }
const TO_MRPEN = { black: 'navy', 'dark grey': 'navy', grey: 'plum', sepia: 'brick', brown: 'rust', ochre: 'mustard', yellow: 'mustard', orange: 'rust', red: 'brick', 'dark red': 'brick', pink: 'magenta', magenta: 'magenta', purple: 'plum', lavender: 'plum', navy: 'navy', blue: 'cobalt', 'light blue': 'cobalt', turquoise: 'cobalt', teal: 'olive', 'dark green': 'olive', green: 'olive', 'light green': 'olive', olive: 'olive', sand: 'mustard' }
const BOXES = { ref: ['any inks', INKS], mrpen: ['the Mr. Pen box of eight', MRPEN] }
const DELFT = { dark: 'navy', mid: 'blue', pale: 'light blue', accent: 'brown' }
const OWN = { stem: 'dark green', leaf: 'green', ochre: 'ochre', earth: 'sepia',
  'petal-blue': 'blue', 'petal-violet': 'purple', 'petal-pink': 'pink', 'petal-red': 'red', 'petal-orange': 'orange', 'petal-yellow': 'yellow', 'petal-green': 'light green', 'petal-white': 'lavender',
  'petal-blue+': 'navy', 'petal-violet+': 'navy', 'petal-pink+': 'magenta', 'petal-red+': 'dark red', 'petal-orange+': 'red', 'petal-yellow+': 'ochre', 'petal-green+': 'dark green', 'petal-white+': 'purple' }
const DEFAULTS = { seed: 2, paper: 'a1', w: 594, h: 841, land: false, full: 1, scale: 0, season: 'summer', visitors: true, pen: 0.3, hours: 0, colours: 'delft', box: 'ref', most: 0, swap: '' }
const state = { ...DEFAULTS }
let swaps = {}                                   // pens the reader has changed: { 'navy': 'black', … }

const size = () => { const [, a, b] = state.paper === 'own' ? ['', state.w, state.h] : PAPERS[state.paper]; return state.land ? [Math.max(a, b), Math.min(a, b)] : [Math.min(a, b), Math.max(a, b)] }
const paperName = () => state.paper === 'own' ? `${state.w} × ${state.h} mm` : PAPERS[state.paper][0]

// ---------------------------------------------------------------- state and the address bar
function readHash() {
  const p = new URLSearchParams(location.hash.slice(1))
  for (const [k, d] of Object.entries(DEFAULTS)) { if (!p.has(k)) continue; const v = p.get(k); if (typeof d === 'number') { if (isFinite(+v)) state[k] = +v } else if (typeof d === 'boolean') state[k] = v === '1'; else if (v.length < 600) state[k] = v }
  if (state.paper !== 'own' && !Object.hasOwn(PAPERS, state.paper)) state.paper = 'a1'
  state.w = clamp(Math.round(state.w), 100, 900); state.h = clamp(Math.round(state.h), 100, 1200)
  state.seed = clamp(Math.round(state.seed) || 1, 1, 999999); state.full = clamp(Math.round(state.full), 1, 2); if (!SIZES.some(([v]) => v === state.scale)) state.scale = 0; state.hours = clamp(state.hours, 0, 200); state.pen = state.pen ? clamp(state.pen, 0.05, 1) : state.hours ? 0 : 0.3
  if (!['spring', 'summer', 'autumn'].includes(state.season)) state.season = 'summer'
  if (!['delft', 'own'].includes(state.colours)) state.colours = 'delft'
  if (!Object.hasOwn(BOXES, state.box)) state.box = 'ref'
  swaps = {}; for (const s of state.swap.split('~')) { const [a, b] = s.split('>'); if (a && b && /^[\w #-]+$/.test(a + b)) swaps[a] = b }
}
function writeHash() {
  state.swap = Object.entries(swaps).map(([a, b]) => a + '>' + b).join('~')
  const p = new URLSearchParams(); for (const [k, d] of Object.entries(DEFAULTS)) if (k === 'seed' || state[k] !== d) p.set(k, typeof d === 'boolean' ? (state[k] ? '1' : '0') : state[k])
  history.replaceState(null, '', '#' + p)
}

// ---------------------------------------------------------------- the colophon
const term = (k, text) => `<button class="term" data-k="${k}" aria-haspopup="listbox" aria-expanded="false">${esc(text)}</button>`
const word = (v, list) => (list.find(([x]) => x === v) || [, String(v)])[1]
const COLOURS = [['delft', 'Delft blue, with copper'], ['own', 'the plants’ own colours']]
const MOST = [[0, 'as many pens as it needs'], [12, 'twelve pens at most'], [8, 'eight pens at most'], [6, 'six pens at most'], [5, 'five pens at most'], [4, 'four pens at most'], [3, 'three pens at most'], [2, 'two pens at most']]
function colophon() {
  const s = state
  $('#colophon').innerHTML = `This sheet is ${term('paper', paperName())}, ${term('land', s.land ? 'sideways' : 'upright')}, and it grows ${term('full', word(s.full, FULL))}, its plants ${term('scale', word(s.scale, SIZES))},
    from seed <span class="nowrap"><button class="stepper" data-step="-1" aria-label="Previous seed">‹</button>${term('seed', s.seed)}<button class="stepper" data-step="1" aria-label="Next seed">›</button></span>
    in ${term('season', s.season)}. It is drawn in ${term('colours', word(s.colours, COLOURS))}, with ${term('box', BOXES[s.box][0])} and ${term('most', word(s.most, MOST))},
    ${s.hours ? `to take about ${term('hours', s.hours + ' hours')}` : term('hours', 'for as long as it takes')}, with ${s.pen ? `a ${term('pen', s.pen + ' mm')} pen` : term('pen', 'whichever pen suits that')}.
    ${term('visitors', s.visitors ? 'Visitors are welcome' : 'No visitors come')}.`
}
function choices(k) {
  switch (k) {
    case 'paper': return Object.entries(PAPERS).map(([v, [n, w, h]]) => [v, n, `${w} × ${h} mm`])
    case 'land': return [[false, 'upright'], [true, 'sideways']]
    case 'full': return [[1, 'one garden deep', 'paper shows between the plants'], [2, 'two gardens deep', 'a second one fills the gaps from behind']]
    case 'scale': return SIZES
    case 'season': return [['spring', 'spring', 'more buds'], ['summer', 'summer'], ['autumn', 'autumn', 'turned leaves, falling petals']]
    case 'colours': return COLOURS
    case 'box': return Object.entries(BOXES).map(([v, [n]]) => [v, n])
    case 'most': return MOST
    case 'pen': return [...(state.hours ? [[0, 'whichever suits that', 'a fine pen for many hours']] : []), ...PENS.map((v) => [v, v + ' mm'])]
    case 'hours': return HOURS.map((v) => [v, v ? `about ${v} hours` : 'for as long as it takes', ''])
    case 'visitors': return [[true, 'Visitors are welcome', 'birds, bees, beetles'], [false, 'No visitors come']]
  }
  return []
}
const LOOKS = ['colours', 'box', 'most']          // these only change the pens, not the strokes
let picked = false                                 // a pen chosen by hand stays when the hours change
function set(k, v) {
  state[k] = v; if (k === 'hours' && !v && !state.pen) state.pen = 0.3; if (k === 'hours' && v && !picked) state.pen = 0; if (k === 'pen') picked = !!v; if (LOOKS.includes(k)) swaps = {}
  writeHash(); colophon(); closeChooser()
  LOOKS.includes(k) ? repaint() : render()
}

// ---------------------------------------------------------------- the chooser
const chooser = $('#chooser'); let openTerm = null
function option(label, note, on, dot, act) {
  const b = document.createElement('button'); b.setAttribute('role', 'option'); b.setAttribute('aria-selected', String(on))
  b.innerHTML = `<span class="mark">${on ? '☞' : ''}</span><span>${dot ? `<span class="dot" style="background:${esc(dot)}"></span>` : ''}${esc(label)}</span>` + (note ? `<small>${esc(note)}</small>` : ''); b.onclick = act; chooser.appendChild(b)
}
function openChooser(t) {
  if (openTerm === t) return closeChooser(true)
  closeChooser(); openTerm = t; t.setAttribute('aria-expanded', 'true'); chooser.innerHTML = ''
  const k = t.dataset.k, form = (html, go) => { const f = document.createElement('form'); f.innerHTML = html; f.onsubmit = (e) => { e.preventDefault(); go(f) }; chooser.appendChild(f) }
  if (t.dataset.pen) {
    const was = t.dataset.pen, now = swaps[was] || was
    for (const [n, hex] of Object.entries(BOXES[state.box][1])) option(n, n === was && n !== now ? 'as it was' : '', n === now, hex, () => { n === was ? delete swaps[was] : swaps[was] = n; writeHash(); closeChooser(); repaint() })
    option('any colour…', '', now[0] === '#', now[0] === '#' ? now : '#fff', () => { const p = $('#picker'); p.dataset.pen = was; p.value = penHex(now); closeChooser(); p.click() })
  } else if (k === 'seed') {
    form(`<input type="number" min="1" max="999999" value="${state.seed}" aria-label="Seed"><button class="term" type="submit">grow it</button>`, (f) => set('seed', clamp(Math.round(+f[0].value) || 1, 1, 999999)))
    option('a seed at random', '', false, '', () => set('seed', 1 + Math.floor(Math.random() * 99999)))
  } else {
    for (const [v, label, note] of choices(k)) option(label, note, v === state[k], '', () => set(k, v))
    if (k === 'paper') form(`<input type="number" min="100" max="900" value="${state.w}" aria-label="Width in mm"><input type="number" min="100" max="1200" value="${state.h}" aria-label="Height in mm"><button class="term" type="submit">mm</button>`, (f) => { state.w = clamp(Math.round(+f[0].value) || 594, 100, 900); state.h = clamp(Math.round(+f[1].value) || 841, 100, 1200); set('paper', 'own') })
    if (k === 'hours') form(`<input type="number" min="1" max="200" value="${state.hours || 60}" aria-label="Hours"><button class="term" type="submit">hours</button>`, (f) => set('hours', clamp(Math.round(+f[0].value) || 24, 1, 200)))
  }
  chooser.hidden = false; const r = t.getBoundingClientRect()
  chooser.style.left = clamp(scrollX + r.left - 10, 8, Math.max(8, scrollX + innerWidth - chooser.offsetWidth - 12)) + 'px'
  const below = scrollY + r.bottom + 6; chooser.style.top = (r.bottom + chooser.offsetHeight + 12 > innerHeight && r.top > chooser.offsetHeight + 12 ? scrollY + r.top - chooser.offsetHeight - 6 : below) + 'px'
  ;(chooser.querySelector('[aria-selected=true]') || chooser.querySelector('input') || chooser.querySelector('button'))?.focus({ preventScroll: true })
}
function closeChooser(back) { if (!openTerm) return; const t = openTerm; openTerm = null; t.setAttribute('aria-expanded', 'false'); chooser.hidden = true; if (back) t.focus() }
document.addEventListener('click', (e) => {
  const t = e.target.closest('.term, .pens button'); if (t && (t.dataset.k || t.dataset.pen) && !chooser.contains(t)) { openChooser(t); return }
  const st = e.target.closest('.stepper'); if (st) { set('seed', clamp(state.seed + +st.dataset.step, 1, 999999)); $(`.stepper[data-step="${st.dataset.step}"]`)?.focus(); return }
  if (openTerm && !chooser.contains(e.target)) closeChooser()
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeChooser(true); if (!openTerm || !chooser.contains(document.activeElement)) return
  const o = [...chooser.querySelectorAll('[role=option]')], i = o.indexOf(document.activeElement)
  if (e.key === 'ArrowDown') { e.preventDefault(); o[Math.min(o.length - 1, i + 1)]?.focus() } if (e.key === 'ArrowUp') { e.preventDefault(); o[Math.max(0, i - 1)]?.focus() } if (e.key === 'Tab') closeChooser()
})
$('#picker').addEventListener('input', (e) => { swaps[e.target.dataset.pen] = e.target.value; writeHash(); repaint() })

// ---------------------------------------------------------------- the pens
const penHex = (n) => n[0] === '#' ? n : BOXES[state.box][1][n] || INKS[n] || '#1a1a1a'
function oklab(h) { const f = (i) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }, r = f(1), g = f(3), b = f(5), l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b); return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s] }
const apart = (a, b) => { a = oklab(a); b = oklab(b); return Math.hypot((a[0] - b[0]) * 0.7, a[1] - b[1], a[2] - b[2]) }
let fold = {}                                    // pens given up to keep the count, and what stands in for each
function first(key, layer) {                      // the pen a stroke asks for, before any swap
  const [d, o] = key.split(' '); let n
  if (state.colours === 'own') n = OWN[o] || OWN[o.replace(/-$/, '')] || (o.endsWith('+') ? 'dark green' : 'blue')
  else n = DELFT[layer && d !== 'pale' ? (d === 'accent' ? 'accent' : 'pale') : d]
  return state.box === 'mrpen' ? TO_MRPEN[n] : n
}
const pick = (key, layer) => { let n = first(key, layer); n = fold[n] || n; const m = swaps[n] || n; return [m, penHex(m), n] }
function tally() {
  const use = new Map(); for (const p of pieces) for (const [k, l] of p.groups) { const n = first(k, p.layer), u = use.get(n) || { ink: 0, count: 0 }; u.ink += l.ink; u.count += l.length; use.set(n, u) }
  fold = {}; const live = new Map([...use].map(([n, u]) => [n, { ...u }]))
  let all = 0; for (const [, u] of live) all += u.ink
  while (live.size > 1) {                          // and no pen comes out for a stroke or two
    const [n, u] = [...live].sort((a, b) => a[1].ink - b[1].ink)[0]; if (!(state.most && live.size > state.most) && u.ink > all * 0.004) break
    live.delete(n); const to = [...live.keys()].sort((a, b) => apart(penHex(n), penHex(a)) - apart(penHex(n), penHex(b)))[0]
    fold[n] = to; for (const k in fold) if (fold[k] === n) fold[k] = to; live.get(to).ink += u.ink; live.get(to).count += u.count
  }
  return [...live].sort((a, b) => b[1].ink - a[1].ink)
}
const fmtH = (h) => h < 10 ? h.toFixed(1) : String(Math.round(h))
function showPens() {
  const l = tally(); let ink = 0, count = 0; for (const [, u] of l) { ink += u.ink; count += u.count }
  $('#time').innerHTML = pieces.length ? `<b>${fmtH(hours(ink, count))}</b>hours on the plotter<small>${fmtH(ink / 60000)} with the pen down, ${fmtH(count * 0.6 / 3600)} lifting it. ${Math.round(ink / 1000).toLocaleString()} m of ink, ${count.toLocaleString()} strokes, ${used.pen} mm pen.</small>` : ''
  $('#pens').innerHTML = l.map(([n, u]) => { const m = swaps[n] || n; return `<button data-pen="${esc(n)}" aria-haspopup="listbox"><i style="background:${esc(penHex(m))}"></i><span>${esc(m)}</span><small>${Math.round(u.ink / 1000)} m, ${fmtH(hours(u.ink, u.count))} h</small></button>` }).join('')
}

// ---------------------------------------------------------------- the workers
let pool = [], queue = [], jobs = new Map(), serial = 0
function hand() { for (const w of pool) if (w.free && queue.length) { const j = queue.shift(); w.free = false; w.job = j; w.postMessage({ id: j.id, ...j.ask }) } }
function worker() { const w = new Worker('plotter-worker.js'); w.free = true; w.onmessage = (e) => { const j = jobs.get(e.data.id); w.free = true; jobs.delete(e.data.id); if (j) e.data.error ? j.no(new Error(e.data.error)) : j.ok(e.data); hand() }; w.onerror = (e) => { w.free = true; if (w.job) { jobs.delete(w.job.id); w.job.no(new Error(e.message || 'a worker stopped')) } hand() }; return w }
const ask = (a) => new Promise((ok, no) => { const j = { id: ++serial, ask: a, ok, no }; jobs.set(j.id, j); queue.push(j); if (!pool.length) for (let i = clamp((navigator.hardwareConcurrency || 4) - 1, 2, matchMedia('(pointer: coarse)').matches ? 3 : 8); i > 0; i--) pool.push(worker()); hand() })
function drop() { queue = []; pool = pool.map((w) => { if (w.free) return w; jobs.delete(w.job.id); w.terminate(); return worker() }) }

// ---------------------------------------------------------------- growing and drawing the sheet
let gardens = [], pieces = [], sheet = { w: 594, h: 841 }, used = { pen: 0.3 }, turn = 0, grownKey = ''
const recordings = new Map()                     // a garden once grown is kept: another pen or colour needs no regrowing
const say = (t, bad) => { $('#grown').textContent = t; $('#grown').className = 'grown' + (bad ? ' error' : '') }
const bar = (f) => { $('#bar').style.transform = `scaleX(${f})` }
let trim = [null, 1]                              // how far the guess of the hours was out on this sheet, once it has been laid
async function render(again) {
  const my = ++turn; drop(); const [w, h] = size(), t0 = again || performance.now(); sheet = { w, h }; $('#download').disabled = true
  const z = plantSize(), key = [w, h, state.seed, state.full, z, state.season, state.visitors].join('|'); if (key !== grownKey) { grownKey = key; gardens = plan({ w, h, seed: state.seed, full: state.full, scale: z }); gardens.forEach((g) => { g.z = z }); const keep = new Set(gardens.map(gkey)); for (const k of recordings.keys()) if (!keep.has(k)) recordings.delete(k) }
  const tkey = [key, state.hours, state.pen].join('|'); if (trim[0] !== tkey) trim = [tkey, 1]
  const G = gardens, plants = G.length === 1 ? 'the garden' : `${G.length} gardens`
  try {
    let pen = state.pen, spacing = state.pen * 1.08, end = ''; const goal = state.hours
    pieces = []; blank(); showPens(); say(`Growing ${plants}…`); bar(0.01)
    const text = G.map((g) => { const k = gkey(g); if (!recordings.has(k)) recordings.set(k, null); return recordings.get(k) ? Promise.resolve(recordings.get(k)) : ask({ grow: { w: g.w, h: g.h, scale: g.z, seed: g.seed, season: state.season, visitors: state.visitors } }).then((r) => { recordings.set(k, r.text); return r.text }) })
    let grown = 0; text.forEach((p) => p.then(() => { if (my === turn) { grown++; bar(grown / G.length * (goal ? 0.6 : 0.8)); if (grown < G.length) say(`Growing ${plants}: ${grown} of ${G.length}…`) } }, () => {}))
    if (goal) { await Promise.all(text); if (my !== turn) return; say('Finding the pen and the spacing that take that long…'); [pen, spacing, end] = await suit(G, text, goal); if (my !== turn) return }
    used = { pen, spacing }; const cover = new Cover(w, h), wait = []; let next = 0, done = 0, missed = 0
    await Promise.all(G.map(async (g, i) => {
      let p = null; try { p = (await ask({ lay: { text: await text[i], key: gkey(g), pen, spacing, garden: g } })).piece } catch (e) { if (my !== turn) return; missed++; console.warn(e) }
      if (my !== turn) return; wait[i] = p || 'none'; done++; bar((goal ? 0.65 : 0.8) + done / G.length * (goal ? 0.35 : 0.2))
      while (wait[next]) { if (wait[next] !== 'none') { const q = cover.add(wait[next], G[next], 5); q.layer = G[next].layer; for (const [, l] of q.groups) { l.ink = 0; for (const a of l) for (let k = 2; k < a.length; k += 2) l.ink += Math.hypot(a[k] - a[k - 2], a[k + 1] - a[k - 1]) } pieces.push(q); paint(q) } wait[next++] = 1 }
      showPens(); show()
    }))
    if (my !== turn) return
    const got = hours(pieces.reduce((s, p) => s + p.ink, 0), pieces.reduce((s, p) => s + p.count, 0))
    if (goal && !end && !again && !missed && Math.abs(got / goal - 1) > 0.06) { trim[1] *= got / goal; return render(t0) }
    bar(0); repaint(); $('#download').disabled = !pieces.length
    const secs = ((performance.now() - t0) / 1000).toFixed(0)
    say((missed ? `${missed} of the gardens did not grow. ` : '') + (end === 'full' && got < goal * 0.9 ? `${state.pen ? `A ${state.pen} mm pen` : 'Even the finest pen'} fills this sheet in ${fmtH(got)} hours. ${[state.pen > 0.1 ? 'A finer pen' : '', plantSize() > 1.05 ? 'smaller plants, so more of them,' : ''].filter(Boolean).join(' or ').replace(/^s/, 'S') || 'Bigger paper'} would take longer.` : end === 'bare' && got > goal * 1.1 ? `Even drawn lightly it takes ${fmtH(got)} hours. Smaller paper${state.full > 1 ? ' or fewer gardens deep' : ''} would take less.` : `Grown here in ${secs} s from ${G.length === 1 ? 'one seed' : G.length + ' seeds'}.`), !!missed)
  } catch (e) { if (my === turn) { bar(0); say('It would not grow: ' + e.message, true) } }
}
const gkey = (g) => [g.seed, g.w, g.h, g.z, state.season, state.visitors].join('|')
// the thickest pen that can fill the hours, and how close its strokes must lie: tried on a few of the gardens
async function suit(G, text, goal) {
  const pickN = Math.min(G.length, 4), S = Array.from({ length: pickN }, (_, i) => Math.floor((i + 0.5) * G.length / pickN)), want = goal, share = { 1: 1, 2: 0.66 }[state.full]
  const H = async (pen, sp) => { const R = await Promise.all(S.map(async (i) => ask({ lay: { text: await text[i], key: gkey(G[i]), pen, spacing: sp, garden: G[i], measure: true } }))); return R.reduce((s, r) => s + hours(r.ink, r.count), 0) * G.length / pickN * (state.full === 1 ? 0.98 : share) * trim[1] }
  let pen = 0.1, h = 0; for (const p of state.pen ? [state.pen] : [0.5, 0.3, 0.2, 0.1]) { pen = p; h = await H(p, p * 0.95); if (h >= want) break }
  if (h <= want) return [pen, pen * 0.95, 'full']
  let a = pen * 0.95, b = pen * 3, hb = await H(pen, b); if (hb >= want) return [pen, b, 'bare']
  let ha = h; for (let k = 0; k < 4; k++) { const u = (1 / a) + (want - ha) / (hb - ha) * (1 / b - 1 / a), m = clamp(1 / u, a * 1.01, b * 0.99), hm = await H(pen, m); if (Math.abs(hm / want - 1) < 0.04) return [pen, m]; if (hm > want) { a = m; ha = hm } else { b = m; hb = hm } }
  return [pen, (a + b) / 2]
}

// ---------------------------------------------------------------- the picture: the whole sheet as it fills, and the true lines once you are close
const view = $('#view'), V = view.getContext('2d'), over = document.createElement('canvas'), O = over.getContext('2d'); let R = 1, tf = { x: 0, y: 0, k: 1 }, fitK = 1, crisp = null, raf = 0, seen = '', later = 0
const PAPER = '#fffdf8'
function blank() { R = Math.min(3400 / Math.max(sheet.w, sheet.h), 10); over.width = Math.round(sheet.w * R); over.height = Math.round(sheet.h * R); O.fillStyle = PAPER; O.fillRect(0, 0, over.width, over.height); O.setTransform(R, 0, 0, -R, 0, over.height); O.lineCap = O.lineJoin = 'round'; crisp = null; const k = sheet.w + 'x' + sheet.h; if (seen !== k) { seen = k; fit() } else show() }
function strokes(C, p, w, box) {
  for (const [key, list] of p.groups) { C.strokeStyle = pick(key, p.layer)[1]; C.lineWidth = w; let n = 0; C.beginPath()
    for (const a of list) { if (box) { const x = a[0], y = a[1], z = a[a.length - 2], t = a[a.length - 1]; if ((x < box[0] && z < box[0]) || (x > box[2] && z > box[2]) || (y < box[1] && t < box[1]) || (y > box[3] && t > box[3])) continue } C.moveTo(a[0], a[1]); for (let i = 2; i < a.length; i += 2) C.lineTo(a[i], a[i + 1]); if (++n % 1500 === 0) { C.stroke(); C.beginPath() } }
    C.stroke() }
}
const paint = (p) => strokes(O, p, Math.max(used.pen, 0.5 / R))
function repaint() { showPens(); blank(); for (const p of [...pieces].reverse()) paint(p); crisp = null; show(); sharpen() }
function fit() { const d = Math.min(2, devicePixelRatio || 1), r = view.getBoundingClientRect(); view.width = Math.max(1, r.width * d); view.height = Math.max(1, r.height * d); view.d = d; const p = 10 * d; fitK = Math.min((view.width - 2 * p) / sheet.w, (view.height - 2 * p) / sheet.h); tf = { k: fitK, x: (view.width - sheet.w * fitK) / 2, y: (view.height - sheet.h * fitK) / 2 }; crisp = null; show() }
function show() { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; V.setTransform(1, 0, 0, 1, 0, 0); V.clearRect(0, 0, view.width, view.height); V.save(); V.shadowColor = 'rgba(40,30,10,.28)'; V.shadowBlur = 22 * view.d; V.shadowOffsetY = 8 * view.d; V.fillStyle = PAPER; V.fillRect(tf.x, tf.y, sheet.w * tf.k, sheet.h * tf.k); V.restore(); V.imageSmoothingQuality = 'high'; crisp && crisp.k === tf.k && crisp.x === tf.x && crisp.y === tf.y ? V.drawImage(crisp.c, 0, 0) : V.drawImage(over, tf.x, tf.y, sheet.w * tf.k, sheet.h * tf.k) }) }
function sharpen() { clearTimeout(later); if (tf.k < R * 1.1) return; later = setTimeout(() => { const c = document.createElement('canvas'); c.width = view.width; c.height = view.height; const C = c.getContext('2d'); C.beginPath(); C.rect(tf.x, tf.y, sheet.w * tf.k, sheet.h * tf.k); C.clip(); C.fillStyle = PAPER; C.fillRect(0, 0, c.width, c.height); C.setTransform(tf.k, 0, 0, -tf.k, tf.x, tf.y + sheet.h * tf.k); C.lineCap = C.lineJoin = 'round'; const x0 = -tf.x / tf.k - 4, x1 = x0 + view.width / tf.k + 8, y1 = sheet.h + tf.y / tf.k + 4, y0 = y1 - view.height / tf.k - 8; for (const p of [...pieces].reverse()) strokes(C, p, Math.max(used.pen, 0.6 / tf.k), [x0, y0, x1, y1]); crisp = { c, ...tf }; show() }, 120) }
function zoom(f, x, y) { const k = clamp(tf.k * f, fitK * 0.8, 70 * view.d); f = k / tf.k; tf.x = x - (x - tf.x) * f; tf.y = y - (y - tf.y) * f; tf.k = k; show(); sharpen() }
const held = new Map(); let gap = 0
view.addEventListener('pointerdown', (e) => { view.setPointerCapture(e.pointerId); held.set(e.pointerId, [e.offsetX * view.d, e.offsetY * view.d]) })
view.addEventListener('pointermove', (e) => { const o = held.get(e.pointerId); if (!o) return; const n = [e.offsetX * view.d, e.offsetY * view.d]; held.set(e.pointerId, n); if (held.size === 1) { tf.x += n[0] - o[0]; tf.y += n[1] - o[1]; show(); sharpen() } else { const [a, b] = [...held.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoom(d / gap, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); gap = d } })
for (const t of ['pointerup', 'pointercancel']) view.addEventListener(t, (e) => { held.delete(e.pointerId); gap = 0 })
view.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), e.offsetX * view.d, e.offsetY * view.d) }, { passive: false })
view.addEventListener('dblclick', (e) => tf.k > fitK * 1.5 ? fit() : zoom(5, e.offsetX * view.d, e.offsetY * view.d))
$('#zin').onclick = () => zoom(1.8, view.width / 2, view.height / 2); $('#zout').onclick = () => zoom(1 / 1.8, view.width / 2, view.height / 2); $('#zfit').onclick = fit
new ResizeObserver(() => { const d = Math.min(2, devicePixelRatio || 1), r = view.getBoundingClientRect(); if (Math.abs(r.width * d - view.width) > 1 || Math.abs(r.height * d - view.height) > 1) fit() }).observe(view)

// ---------------------------------------------------------------- taking it home
$('#download').onclick = () => {
  const parts = svgParts(), a = document.createElement('a'), u = URL.createObjectURL(new Blob(parts, { type: 'image/svg+xml' })), h = hours(pieces.reduce((s, p) => s + p.ink, 0), pieces.reduce((s, p) => s + p.count, 0))
  a.href = u; a.download = `florilegium-${state.paper === 'own' ? state.w + 'x' + state.h : state.paper}-seed${state.seed}-${Math.max(1, Math.round(h))}h.svg`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000)
}
function svgParts() { const ps = pieces.map((p) => ({ groups: p.groups.map(([k, l]) => [k + ' ' + p.layer, l]) })); return svg(sheet, ps, (k) => { const i = k.lastIndexOf(' '); return pick(k.slice(0, i), +k.slice(i + 1)) }, used.pen) }

addEventListener('hashchange', () => { readHash(); colophon(); closeChooser(); render() })
readHash(); writeHash(); colophon(); render()
