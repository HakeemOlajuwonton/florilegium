-- pen.lua -- runs florilegium's own Lua, but records every paint call as geometry (mm on paper,
-- in painter's order) in place of writing filled paths; strokes.js turns the recording into pen
-- strokes. The package's files are used as they are. Part of this fork's plotter page
-- (plotter.html). MIT License: see LICENSE.
local ink = require("florilegium-ink")
local sqrt, fmt, concat = math.sqrt, string.format, table.concat
local S = 25.4 / 72                              -- bp -> mm, times the plants' size on paper (grow's scale)
local subs, cur = {}, nil
local Z = S
local function P(x, y) local T = ink.get_transform() return (T[1]*x + T[3]*y + T[5]) * Z, (T[2]*x + T[4]*y + T[6]) * Z end
local function start(x, y) cur = { x, y, ops = "m" } subs[#subs + 1] = cur end
local function add(x, y) cur[#cur + 1] = x cur[#cur + 1] = y end
local function bez(x1, y1, x2, y2, x3, y3)
  local n = #cur local x0, y0 = cur[n - 1], cur[n]
  local L = sqrt((x1-x0)^2+(y1-y0)^2) + sqrt((x2-x1)^2+(y2-y1)^2) + sqrt((x3-x2)^2+(y3-y2)^2)
  local m = math.max(2, math.min(24, math.ceil(sqrt(L) * 2.2)))
  for i = 1, m do local t = i / m local u = 1 - t
    add(u*u*u*x0 + 3*u*u*t*x1 + 3*u*t*t*x2 + t*t*t*x3, u*u*u*y0 + 3*u*u*t*y1 + 3*u*t*t*y2 + t*t*t*y3) end
end
function ink.moveto(x, y) start(P(x, y)) end
function ink.lineto(x, y) add(P(x, y)) cur.ops = cur.ops .. "l" cur.c2 = cur.c and { P(x, y) } end
function ink.curveto(x1, y1, x2, y2, x3, y3)
  local a, b = P(x1, y1) local c, d = P(x2, y2) local e, f = P(x3, y3)
  local n = #cur
  cur.cs = cur.cs or {} cur.cs[#cur.cs + 1] = { cur[n - 1], cur[n], a, b, c, d, e, f }
  cur.ops = cur.ops .. "c" bez(a, b, c, d, e, f)
end
function ink.close()
  cur.closed = true
  if cur.ops == "mclc" then                      -- a taper: its centerline is the mean of its two sides
    local A, B = cur.cs[1], cur.cs[2]
    local m = {} for i = 1, 4 do m[i] = { (A[2*i-1] + B[9-2*i]) / 2, (A[2*i] + B[10-2*i]) / 2 } end
    local mid = {} local n = 8
    for i = 0, n do local t = i / n local u = 1 - t local q = { u*u*u, 3*u*u*t, 3*u*t*t, t*t*t }
      mid[#mid+1] = q[1]*m[1][1]+q[2]*m[2][1]+q[3]*m[3][1]+q[4]*m[4][1]
      mid[#mid+1] = q[1]*m[1][2]+q[2]*m[2][2]+q[3]*m[3][2]+q[4]*m[4][2] end
    cur.mid = mid
  end
end
function ink.poly(pts, closed) start(P(pts[1][1], pts[1][2])) for i = 2, #pts do add(P(pts[i][1], pts[i][2])) end cur.closed = closed end
function ink.smooth(pts, closed, tension)
  local n = #pts if n < 3 then return ink.poly(pts, closed) end
  local k = (tension or 1) / 6
  local q = {} for i = 1, n do q[i] = { P(pts[i][1], pts[i][2]) } end
  local function at(i) if closed then return q[(i - 1) % n + 1] end return q[math.max(1, math.min(n, i))] end
  start(q[1][1], q[1][2])
  for i = 1, closed and n or n - 1 do
    local a, b, c, d = at(i - 1), at(i), at(i + 1), at(i + 2)
    bez(b[1] + (c[1]-a[1])*k, b[2] + (c[2]-a[2])*k, c[1] - (d[1]-b[1])*k, c[2] - (d[2]-b[2])*k, c[1], c[2])
  end
  cur.closed = closed cur.smooth = true
  if closed and n % 2 == 0 and n >= 6 then local m = {} for i = 1, n // 2 do local a, b = q[i], q[n + 1 - i]
    m[#m+1] = (a[1]+b[1])/2 m[#m+1] = (a[2]+b[2])/2 end cur.mid = m end
end
function ink.circle(x, y, r)
  local n = 20 for i = 0, n - 1 do local a = 2*math.pi*i/n local u, v = P(x + r*math.cos(a), y + r*math.sin(a)) if i == 0 then start(u, v) else add(u, v) end end
  cur.closed = true cur.ops = "o"
end
function ink.taper(x0, y0, x1, y1, x2, y2, x3, y3, w0, w1)
  local function nrm(dx, dy) local L = sqrt(dx*dx+dy*dy) if L < 1e-9 then return 0, 0 end return -dy/L, dx/L end
  local ax, ay = nrm(x1-x0, y1-y0) local bx, by = nrm(x2-x0, y2-y0) local cx, cy = nrm(x3-x1, y3-y1) local dx, dy = nrm(x3-x2, y3-y2)
  local a, b, c, d = w0/2, (2*w0+w1)/6, (w0+2*w1)/6, w1/2
  ink.moveto(x0+ax*a, y0+ay*a) ink.curveto(x1+bx*b, y1+by*b, x2+cx*c, y2+cy*c, x3+dx*d, y3+dy*d)
  ink.lineto(x3-dx*d, y3-dy*d) ink.curveto(x2-cx*c, y2-cy*c, x1-bx*b, y1-by*b, x0-ax*a, y0-ay*a) ink.close()
end
-- ---- events
local groups, group, lay, tag, organ, organs, places = {}, {}, 5, "-", 0, 0, {}
local depth = 0
local function nums(t) local o = {} for i = 1, #t do o[i] = fmt("%.3f", t[i]) end return concat(o, " ") end
local function emit(kind, c, op, mult, w)
  local T = ink.get_transform()
  local o = { fmt("E %s %d %.3f %.3f %.3f %.2f %d %.3f %.2f %s %d", kind, lay, c and c[1] or 0, c and c[2] or 0, c and c[3] or 0, op or 1, mult and 1 or 0, (w or 0) * Z, math.deg(math.atan(T[4], T[3])), tag, organ) }
  for _, s in ipairs(subs) do
    o[#o + 1] = (s.closed and "C " or "O ") .. nums(s)
    if s.mid then o[#o + 1] = "M " .. nums(s.mid) end
  end
  subs, cur = {}, nil
  local L = group[lay] if not L then L = {} group[lay] = L end
  L[#L + 1] = concat(o, "\n")
end
function ink.fill(c, op, mult)
  op = op or 1
  if depth > 0 and op < 0.95 and not (subs[1] and subs[1].mid) then      -- mottle: tone only, left out;
    local a = subs[1]                                                     -- a leaf's darker half is kept
    if #subs == 1 and mult and op > 0.25 and #a > 16 and not a.smooth then emit("H", c, op, mult) elseif mult and #subs == 1 and a.smooth and op > 0.1 then emit("B", c, op, mult) else subs, cur = {}, nil end
    return
  end
  emit("F", c, op, mult)
end
function ink.stroke(c, w, op, mult, dash) emit("S", c, op, mult, w) end
function ink.clip() emit("W") depth = depth + 1 end
function ink.unclip() subs = {} emit("U") depth = depth - 1 end
function ink.discard() subs, cur = {}, nil end
function ink.drop() subs, cur, group, depth = {}, nil, {}, 0 end
function ink.layer(n) local old = lay lay = n return old end
function ink.flood(c, x0, y0, x1, y1) ink.poly({ {x0,y0},{x1,y0},{x1,y1},{x0,y1} }, true) ink.fill(c) end
function ink.flush() groups[#groups + 1] = group group = {} return 0 end
-- every organ is tagged with its kind and its species' own color (which upstream samples and
-- never paints), numbered, and its place noted, so that a whole flower can be kept or left out
local native = require("florilegium-native")
local species = require("florilegium-species")
local ndraw = native.draw
function native.draw(kind, s, z, o)
  local t, n = tag, organ
  if n == 0 then organs = organs + 1 organ = organs local x, y = P(0, 0) places[#places + 1] = fmt("G %d %.2f %.2f", organ, x, y) end
  tag = kind == "visitor" and "visitor:-" or kind .. ":" .. ((s and s.color) or (s and s.seed and s.seed > 0 and species.sample(s.seed, s.role).color) or "blue")
  local r = ndraw(kind, s, z, o) tag, organ = t, n return r
end

local M = {}
-- one garden, w by h mm on paper, grown over its whole page. o: seed, scale (the plants at that many
-- times their own size: the page they grow on is that much smaller), and florilegium-svg's other options
function M.grow(w, h, o)
  local z = tonumber(o.scale) or 1 o.scale = nil Z = S * z
  -- the fern at the root, which flor grows on two pages in five, on every page with fern = true: the
  -- same draw is made from its stream, only its answer is yes, so the rest of the page is as it was
  local fern = o.fern o.fern = nil
  local rng0 = ink.rng
  if fern then
    local want = (math.floor(tonumber(o.seed) or 1) * 7919 + 131) * 7919 + 401     -- page 1's seed (florilegium.seed), then the fern's stream
    ink.rng = function(s) local r = rng0(s) if s == want then local c, first = r.chance, true
      r.chance = function(p) local v = c(p) if first then first = false return true end return v end end return r end
  end
  local pw, ph = w / z, h / z
  groups, group, subs, cur, depth, lay, tag, organ, organs, places = {}, {}, {}, nil, 0, 5, "-", 0, 0, {}
  local q = { head = false, paper = { fmt("%.3fmm", pw), fmt("%.3fmm", ph) }, left = fmt("%.3fmm", pw - 5), right = "4mm", top = "8mm", bottom = "10mm", headsep = "1mm", footskip = "5mm" }
  for k, v in pairs(o) do q[k] = v end
  local _, _, more = require("florilegium-svg").page(q)
  ink.rng = rng0
  groups[#groups] = nil                          -- the head rule, flushed last
  local out = { fmt("P %.2f %.2f", w, h), concat(places, "\n") }
  for _, G in ipairs(groups) do
    local keys = {} for k in pairs(G) do keys[#keys + 1] = k end table.sort(keys)
    for _, k in ipairs(keys) do out[#out + 1] = concat(G[k], "\n") end
  end
  groups = {}
  return concat(out, "\n")
end
return M
