// plotter-worker.js -- grows one garden of the sheet (the package's Lua under wasmoon, its paint
// recorded by pen.lua) and lays it down as pen strokes (strokes.js), off the main thread.
// Part of this fork's plotter page (plotter.html). MIT License: see LICENSE.

// the same pinned files as worker.js: the browser refuses any other bytes
const LIB = ['https://cdn.jsdelivr.net/npm/wasmoon@1.16.0/dist/index.js', 'sha384-5L/cu3YcvA5cVntTMFaEw24CrZg2ka3UYPm+hXLjp3jKXUSROddLvOhoBky9PtwG']
const WASM = ['https://cdn.jsdelivr.net/npm/wasmoon@1.16.0/dist/glue.wasm', 'sha384-txHgNrBRsW+tcBOWQ42NC3sHL0NyMefsw2VSSB2jZUnQ02jMHmPAxS0cPzDbEjQ/']
async function pinned([url, integrity], type) {
  const r = await fetch(url, { integrity })
  if (!r.ok) throw new Error('cannot load ' + url)
  return URL.createObjectURL(new Blob([await r.arrayBuffer()], { type }))
}
const MODULES = ['florilegium', 'florilegium-ink', 'florilegium-flora', 'florilegium-grow', 'florilegium-authored',
  'florilegium-figures', 'florilegium-theme-geometric', 'florilegium-theme-math', 'florilegium-theme-shells', 'florilegium-svg',
  'florilegium-species', 'florilegium-pgfmath', 'florilegium-native', 'florilegium-tracery', 'florilegium-shell',
  'florilegium-chemistry', 'florilegium-theme-chemistry', 'florilegium-theme-glass']
// the published site has the .lua files beside this one; the repository has them one up
async function fetchLua(name) {
  for (const base of ['./', '../']) { const r = await fetch(base + name + '.lua'); if (r.ok) return r.text() }
  throw new Error('cannot load ' + name + '.lua')
}
const tools = Promise.all([import('./strokes.js'), import('./sheet.js')])
const ready = (async () => {
  const [lib, wasm] = await Promise.all([pinned(LIB, 'text/javascript'), pinned(WASM, 'application/wasm')])
  importScripts(lib)
  const factory = new self.wasmoon.LuaFactory(wasm), sources = await Promise.all([...MODULES.map(fetchLua), fetch('./pen.lua').then((r) => r.text())])
  await Promise.all([...MODULES, 'pen'].map((m, i) => factory.mountFile('/florilegium/' + m + '.lua', sources[i])))
  const lua = await factory.createEngine()
  await lua.doString('package.path = "/florilegium/?.lua;" .. package.path')
  URL.revokeObjectURL(lib); URL.revokeObjectURL(wasm)
  return lua
})()
ready.catch(() => {})

// a recording runs to tens of megabytes of numbers, and a sheet keeps one for every garden: zipped
const zip = (text) => typeof CompressionStream === 'undefined' ? new TextEncoder().encode(text).buffer : new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()
const unzip = (b) => typeof CompressionStream === 'undefined' ? new TextDecoder().decode(b) : new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
let held = [null, null]                            // the last one unzipped, for trying pens on it

self.onmessage = async (e) => {
  const { id, grow, lay } = e.data
  try {
    if (grow) {
      const lua = await ready, w = +grow.w, h = +grow.h, z = Math.min(4, Math.max(1, +grow.scale || 1)), seed = Math.round(+grow.seed), season = /^(spring|summer|autumn)$/.test(grow.season) ? grow.season : 'summer'
      try {
        const text = await lua.doString(`return require("pen").grow(${w}, ${h}, { scale = ${z}, fern = true, seed = ${seed}, visitors = ${!!grow.visitors}${season === 'summer' ? '' : `, season = "${season}"`} })`)
        const b = await zip(text); self.postMessage({ id, text: b }, [b])
      } finally { lua.global.setTop(0) }           // or every page stays in memory
    } else {
      const [{ compose }, { ground }] = await tools
      if (held[0] !== lay.key) held = [lay.key, await unzip(lay.text)]
      const r = compose(held[1], { pen: lay.pen, spacing: lay.spacing, seed: lay.garden.seed, scale: lay.garden.z || 1, mine: ground(lay.garden) })
      if (lay.measure) return self.postMessage({ id, count: r.count, ink: r.ink })
      const buffers = [r.cover.m.buffer]; for (const [, l] of r.groups) for (const a of l) buffers.push(a.buffer)
      self.postMessage({ id, piece: r }, buffers)
    }
  } catch (err) { self.postMessage({ id, error: String(err && err.message || err) }) }
}
