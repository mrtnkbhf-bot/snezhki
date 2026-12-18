// «Снежки»: penguins on a conveyor throw snowballs at ice blocks of their own colour.
'use strict';
(function () {

// ---------- settings & progress ----------
var SAVE_KEY = 'snezhki-save';
var SPEEDS = [7, 10, 14];               // conveyor speed, cells per second
var SPEED_NAMES = ['Обычно', 'Быстро', 'Очень быстро'];
var NSLOTS = 5;                         // waiting spots

var save = (function () {
  try { var s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && s.max) return s; } catch (e) {}
  return { cur: 1, max: 1, speed: 1 };
})();
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }

// ---------- colours ----------
var PAL = [
  { c: '#e8434b', l: '#ff9ca0', d: '#9c1f27' }, // red
  { c: '#2f7de1', l: '#8cc0ff', d: '#184a92' }, // blue
  { c: '#35b357', l: '#95e8a8', d: '#1d7535' }, // green
  { c: '#f6c21c', l: '#fff0a0', d: '#a77f00' }, // yellow
  { c: '#9a4fd6', l: '#d0a6f4', d: '#5d248f' }, // purple
  { c: '#ff8a1f', l: '#ffc98c', d: '#a85500' }, // orange
  { c: '#ff5fa8', l: '#ffb3d6', d: '#ad2b67' }, // pink
  { c: '#18bfc6', l: '#8af0f3', d: '#0a7c81' }  // teal
];

// ---------- seeded random (levels are the same picture every time, but every level differs) ----------
function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    var t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function hash(n) {
  var h = Math.imul(n, 2654435761) >>> 0;
  h ^= h >>> 16; h = Math.imul(h, 0x45d9f3b) >>> 0; h ^= h >>> 16; h = Math.imul(h, 0x45d9f3b) >>> 0; h ^= h >>> 16;
  return h;
}
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function shuffle(a, rnd) {
  for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}
function range(n) { var a = []; for (var i = 0; i < n; i++) a.push(i); return a; }

// ---------- pixel pictures ----------
var SPRITES = [
  ['....aaaa....', '..aaaaaaa..b', '.aaaaaaaaabb', 'aaccaaaaaabb', 'aaaaaaaaaabb', '.aaaaaaaaabb', '..aaaaaaa..b', '....aaaa....'],
  ['.aaa...aaa.', 'aaaaa.aaaaa', 'aabaaaaaaaa', 'abaaaaaaaaa', 'aaaaaaaaaaa', '.aaaaaaaaa.', '..aaaaaaa..', '...aaaaa...', '....aaa....', '.....a.....'],
  ['.....a.....', '....aaa....', '....aba....', 'aaaaabaaaaa', '.aaabbbaaa.', '..aaabaaa..', '...aaaaa...', '..aaaaaaa..', '..aaa.aaa..', '.aaa...aaa.', '.a.......a.'],
  ['a....a....a', '.a...a...a.', '..a..a..a..', '...a.a.a...', '....aaa....', 'aaaaabaaaaa', '....aaa....', '...a.a.a...', '..a..a..a..', '.a...a...a.', 'a....a....a'],
  ['...aaaaa...', '..aaaaaaa..', '.aabbabbaa.', '.abcbabcba.', '.abbbdbbba.', '.aabbbbbaa.', 'aaabbbbbaaa', 'aabbbbbbbaa', '.abbbbbbba.', '.abbbbbbba.', '..abbbbba..', '.dd.....dd.'],
  ['.....a.....', '....aaa....', '...aaaaa...', '....aaa....', '...aabaa...', '..aaaaaaa..', '....aaa....', '..aaaaaaa..', '.aaaaabaaa.', 'aaaaaaaaaaa', '....cc.....', '....cc.....'],
  ['...aaaaa...', '.aabaaabaa.', 'aaaaaaaaaaa', 'abaaabaaaba', 'aaaaaaaaaaa', '...ccccc...', '...ccccc...', '...ccbcc...', '...ccccc...'],
  ['....aaaa....', '..aaaaaaaa..', '.aabaabaabaa', 'aaaaaaaaaaaa', 'abaabaabaaba', 'aaaaaaaaaaaa', 'aaaacccaaaaa', 'aaaacccaaaaa'],
  ['..a.....a..', '..aa...aa..', '..aaaaaaa..', '.aabaaabaa.', '.aaaaaaaaa.', '.aaaacaaaa.', '..aaaaaaa..', '...aaaaa...'],
  ['.....aa.....', '....abba....', '...abbbba...', '..abbccbba..', '.abbcddcbba.', '.abbcddcbba.', '..abbccbba..', '...abbbba...', '....abba....', '.....aa.....']
];

function genLevel(n) {
  for (var attempt = 0; ; attempt++) {
    var lv = genTry(n, hash(n * 7 + attempt * 101 + 13));
    if (lv) return lv;
  }
}

function genTry(n, seed) {
  var R = mulberry32(seed);
  var ri = function (a, b) { return a + Math.floor(R() * (b - a + 1)); };
  var rf = function (a, b) { return a + R() * (b - a); };
  var pick = function (arr) { return arr[Math.floor(R() * arr.length)]; };
  var d = Math.min(1, (n - 1) / 50);                // difficulty 0..1, keeps growing until level 51
  var W, H, nc;
  if (n <= 2) { W = 9; H = 10; nc = 2; }
  else {
    W = clamp(10 + Math.round(d * 6) + ri(-1, 0), 10, 16);
    H = clamp(W + ri(1, 4), 10, 20);
    nc = n <= 5 ? 3 : clamp(3 + Math.round(d * 4) + ri(-1, 0), 3, 7);
  }
  var grid = new Array(W * H);
  var order = function () { return shuffle(range(nc), R); };
  var put = function (fn) { for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) grid[y * W + x] = fn(x, y); };
  var dist = function (m, dx, dy) { dx = Math.abs(dx); dy = Math.abs(dy); return m === 0 ? Math.sqrt(dx * dx + dy * dy) : m === 1 ? dx + dy : Math.max(dx, dy); };

  var gens = {
    cells: function () {
      var k = nc + ri(1, Math.round(nc * (2 + 3 * d))), mirror = R() < 0.7, m = ri(0, 2), hw = mirror ? Math.ceil(W / 2) : W;
      var cols = shuffle(range(k).map(function (i) { return i % nc; }), R), pts = [];
      for (var i = 0; i < k; i++) pts.push([R() * hw, R() * H, cols[i]]);
      put(function (x, y) {
        var xx = mirror ? Math.min(x, W - 1 - x) : x, best = 1e9, c = 0;
        for (var i = 0; i < k; i++) { var dd = dist(m, xx - pts[i][0], y - pts[i][1]); if (dd < best) { best = dd; c = pts[i][2]; } }
        return c;
      });
    },
    rings: function () {
      var cx = (W - 1) / 2 + rf(-1.5, 1.5), cy = (H - 1) / 2 + rf(-1.5, 1.5), m = ri(0, 2), band = rf(1, 2.4 - d);
      var o = order().concat(R() < 0.5 ? [ri(0, nc - 1)] : []);
      put(function (x, y) { return o[Math.floor(dist(m, x - cx, y - cy) / band) % o.length]; });
    },
    stripes: function () {
      var a = pick([0, 45, 90, 135, rf(0, 180)]) * Math.PI / 180, w = rf(1, 2.6 - 1.2 * d), zig = R() < 0.45 ? rf(0.8, 2.2) : 0, f = rf(0.5, 1.2);
      var o = order(), ca = Math.cos(a), sa = Math.sin(a);
      put(function (x, y) {
        var v = x * ca + y * sa + zig * Math.sin((-x * sa + y * ca) * f);
        return o[((Math.floor(v / w) % nc) + nc) % nc];
      });
    },
    noise: function () {
      var s = rf(2, 4.5 - 2 * d), gw = Math.ceil(W / s) + 2, gh = Math.ceil(H / s) + 2, g = [], mirror = R() < 0.5;
      for (var i = 0; i < gw * gh; i++) g.push(R());
      var val = function (x, y) {
        if (mirror) x = Math.min(x, W - 1 - x);
        var fx = x / s, fy = y / s, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
        tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
        var a = g[iy * gw + ix], b = g[iy * gw + ix + 1], c = g[(iy + 1) * gw + ix], e = g[(iy + 1) * gw + ix + 1];
        return (a + (b - a) * tx) + ((c + (e - c) * tx) - (a + (b - a) * tx)) * ty;
      };
      var vals = [];
      for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) vals.push(val(x, y));
      var sorted = vals.slice().sort(function (p, q) { return p - q; }), o = order();
      var th = range(nc - 1).map(function (i) { return sorted[Math.floor((i + 1) * vals.length / nc)]; });
      for (var j = 0; j < vals.length; j++) { var c = 0; while (c < th.length && vals[j] >= th[c]) c++; grid[j] = o[c]; }
    },
    tiles: function () {
      var t = d > 0.5 && R() < 0.5 ? 1 : ri(2, 3), mx = R() < 0.7, my = R() < 0.5, memo = {};
      put(function (x, y) {
        var xx = mx ? Math.min(x, W - 1 - x) : x, yy = my ? Math.min(y, H - 1 - y) : y;
        var key = Math.floor(xx / t) + ',' + Math.floor(yy / t);
        if (memo[key] === undefined) memo[key] = ri(0, nc - 1);
        return memo[key];
      });
    },
    sprite: function () {
      var fits = SPRITES.filter(function (s) { return s[0].length <= W && s.length <= H; });
      if (!fits.length) { gens.cells(); return; }
      var sp = pick(fits).slice();
      if (R() < 0.5) sp = sp.map(function (r) { return r.split('').reverse().join(''); });
      var bg = R() < 0.3 * (1 - d) ? null : pick(['cells', 'rings', 'stripes', 'noise', 'tiles']);
      if (bg) gens[bg](); else put(function () { return -1; });
      var letters = {}, o = order();
      var ox = Math.floor((W - sp[0].length) / 2) + (W - sp[0].length >= 2 ? ri(-1, 1) : 0);
      var oy = Math.floor((H - sp.length) / 2) + (H - sp.length >= 2 ? ri(-1, 1) : 0);
      ox = clamp(ox, 0, W - sp[0].length); oy = clamp(oy, 0, H - sp.length);
      for (var y = 0; y < sp.length; y++) for (var x = 0; x < sp[y].length; x++) {
        var ch = sp[y][x];
        if (ch === '.') continue;
        if (letters[ch] === undefined) letters[ch] = o[Object.keys(letters).length % nc];
        grid[(y + oy) * W + x + ox] = letters[ch];
      }
    }
  };
  var kinds = n <= 2 ? ['stripes', 'rings', 'cells'] : d < 0.3 ? ['cells', 'rings', 'stripes', 'noise', 'tiles', 'sprite', 'sprite']
    : ['cells', 'rings', 'rings', 'stripes', 'noise', 'noise', 'tiles', 'sprite', 'sprite'];
  gens[pick(kinds)]();

  // shape mask: sometimes the picture is not a full rectangle
  var cx = (W - 1) / 2, cy = (H - 1) / 2;
  if (n > 3 && R() < 0.45) {
    var mask = pick(['circle', 'diamond', 'corners', 'holes', 'frame']);
    var cc = ri(2, 3), holes = {}, fw = ri(1, Math.max(1, Math.floor(W / 4))), fh = ri(1, Math.max(1, Math.floor(H / 4)));
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      var dx = Math.abs(x - cx) / (W / 2), dy = Math.abs(y - cy) / (H / 2), cut = false;
      if (mask === 'circle') cut = dx * dx + dy * dy > 1.08;
      else if (mask === 'diamond') cut = dx + dy > 1.3;
      else if (mask === 'corners') cut = Math.min(x, W - 1 - x) + Math.min(y, H - 1 - y) < cc;
      else if (mask === 'frame') cut = Math.abs(x - cx) < fw && Math.abs(y - cy) < fh;
      else { var key = Math.min(x, W - 1 - x) + ',' + y; if (holes[key] === undefined) holes[key] = R() < 0.07; cut = holes[key]; }
      if (cut) grid[y * W + x] = -1;
    }
  }
  if (R() < 0.5) { // random vertical flip for more variety
    for (var yy = 0; yy < H / 2 | 0; yy++) for (var xx = 0; xx < W; xx++) {
      var a = yy * W + xx, b = (H - 1 - yy) * W + xx, t = grid[a]; grid[a] = grid[b]; grid[b] = t;
    }
  }

  // colours actually used -> real palette entries
  var count = {}, total = 0;
  grid.forEach(function (c) { if (c >= 0) { count[c] = (count[c] || 0) + 1; total++; } });
  var used = Object.keys(count).map(Number);
  if (total < 24 || used.length < Math.min(2, nc)) return null;
  var pal = shuffle(range(PAL.length), R).slice(0, used.length), map = {};
  used.forEach(function (c, i) { map[c] = pal[i]; });
  grid = grid.map(function (c) { return c < 0 ? -1 : map[c]; });

  // penguins: every colour's blocks are split between several penguins
  var sizes = d < 0.1 ? [10, 15, 20] : d < 0.35 ? [15, 20, 25, 30] : [20, 25, 30, 40, 50];
  var pengs = [];
  used.forEach(function (c) {
    var T = count[c];
    while (T > 0) {
      var s = pick(sizes);
      if (s >= T || T - s < 5) s = T;
      pengs.push({ color: map[c], ammo: s });
      T -= s;
    }
  });
  var lanes = n <= 2 ? 2 : (d < 0.5 ? 3 : (R() < 0.5 ? 3 : 4));
  var cap = n <= 3 ? 5 : d < 0.25 ? 4 : 3;      // penguins on the conveyor at once
  return { n: n, W: W, H: H, grid: grid, pengs: pengs, lanes: lanes, cap: cap };
}

// ---------- game state ----------
var cv = document.getElementById('cv'), ctx = cv.getContext('2d');
var G = null, LY = null, paused = true, time = 0;

function startLevel(n) {
  save.cur = n; persist();
  var lv = genLevel(n);
  G = {
    lv: lv, W: lv.W, H: lv.H, P: 2 * lv.W + 2 * lv.H,
    grid: lv.grid.slice(), ghost: {}, left: 0,
    lanes: [], slots: [], belt: [], pending: [], shots: [], fx: [],
    state: 'play', endT: 0, moves: 0
  };
  G.grid.forEach(function (c) { if (c >= 0) G.left++; });
  for (var i = 0; i < NSLOTS; i++) G.slots.push(null);
  dealLanes();
  document.getElementById('lvl').textContent = 'Уровень ' + n;
  layout();
  updateBeltInfo();
}

// The order of penguins is new on every attempt (Math.random, not the level seed).
function dealLanes() {
  var lv = G.lv, best = null;
  for (var tries = 0; tries < 40; tries++) {
    var p = shuffle(lv.pengs.map(function (q) { return { color: q.color, ammo: q.ammo }; }), Math.random);
    var lanes = [];
    for (var i = 0; i < lv.lanes; i++) lanes.push([]);
    p.forEach(function (q, i) { lanes[i % lv.lanes].push(q); });
    best = lanes;
    // fair start: at least one front penguin can hit something right away
    var ok = lanes.some(function (l) { return l.length && canHitNow(l[0].color); });
    if (ok) break;
  }
  G.lanes = best.map(function (l) { return { q: l, shake: 0 }; });
}

function canHitNow(color) {
  for (var i = 0; i < G.P; i++) { var c = firstInLine(i); if (c >= 0 && G.grid[c] === color) return true; }
  return false;
}

// Perimeter cell i -> the line of grid cells it looks along (from the edge inwards).
function firstInLine(i) {
  var W = G.W, H = G.H, x, y, k;
  if (i < W) { x = i; for (y = H - 1; y >= 0; y--) { k = y * W + x; if (G.grid[k] >= 0) return k; } }
  else if (i < W + H) { y = H - 1 - (i - W); for (x = W - 1; x >= 0; x--) { k = y * W + x; if (G.grid[k] >= 0) return k; } }
  else if (i < 2 * W + H) { x = W - 1 - (i - W - H); for (y = 0; y < H; y++) { k = y * W + x; if (G.grid[k] >= 0) return k; } }
  else { y = i - (2 * W + H); for (x = 0; x < W; x++) { k = y * W + x; if (G.grid[k] >= 0) return k; } }
  return -1;
}

function hasRoom() { return G.belt.length + G.pending.length < G.lv.cap; }
function entryFree() {
  for (var i = 0; i < G.belt.length; i++) if (G.belt[i].t < 1.1) return false;
  return true;
}

function sendLane(li) {
  if (!G || G.state !== 'play' || paused) return;
  var lane = G.lanes[li];
  if (!lane || !lane.q.length) return;
  if (!hasRoom()) { lane.shake = 0.3; return; }
  enter(lane.q.shift());
}
function sendSlot(si) {
  if (!G || G.state !== 'play' || paused) return;
  var p = G.slots[si];
  if (!p) return;
  if (!hasRoom()) { p.shake = 0.3; return; }
  G.slots[si] = null;
  enter(p);
}
function enter(p) {
  p.t = 0; p.cell = -1; p.shake = 0; p.pop = 0;
  if (entryFree() && !G.pending.length) G.belt.push(p); else G.pending.push(p);
  G.moves++;
  updateBeltInfo();
}

function updateBeltInfo() {
  document.getElementById('beltInfo').textContent = G ? '🐧 ' + (G.belt.length + G.pending.length) + '/' + G.lv.cap : '';
}

// ---------- simulation ----------
function update(dt) {
  var speed = SPEEDS[save.speed] || SPEEDS[1];
  var changed = false;
  while (G.pending.length && entryFree()) { G.belt.push(G.pending.shift()); changed = true; }
  for (var b = 0; b < G.belt.length; b++) {
    var p = G.belt[b];
    p.t += speed * dt;
    while (p.cell < Math.floor(p.t) && p.cell < G.P - 1 && p.ammo > 0) {
      p.cell++;
      throwAt(p, p.cell);
    }
    if (p.ammo <= 0) {               // all snowballs thrown: penguin is done
      puff(beltPos(p.t), '#ffffff', 8);
      G.belt.splice(b--, 1); changed = true;
      continue;
    }
    if (p.t >= G.P) {                 // full lap with snowballs left -> waiting spot
      G.belt.splice(b--, 1); changed = true;
      var free = G.slots.indexOf(null);
      if (free < 0) { lose(p); return; }
      p.shake = 0; G.slots[free] = p;
    }
  }
  if (changed) updateBeltInfo();
  if (G.left === 0 && G.shots.length === 0 && G.state === 'play') { G.state = 'won'; G.endT = 0.55; }
}

function throwAt(p, i) {
  var k = firstInLine(i);
  if (k < 0 || G.grid[k] !== p.color) return;
  G.grid[k] = -1; G.ghost[k] = p.color; G.left--; p.ammo--; p.pop = 0.15;
  var from = beltPos(i), x = k % G.W, y = (k / G.W) | 0;
  var to = { x: LY.fx + (x + 0.5) * LY.cs, y: LY.fy + (y + 0.5) * LY.cs };
  var dist = Math.sqrt((to.x - from.x) * (to.x - from.x) + (to.y - from.y) * (to.y - from.y));
  G.shots.push({ from: from, to: to, k: k, color: p.color, t: 0, dur: 0.06 + dist / (LY.cs * 40) });
}

function stepFx(dt) {
  for (var i = 0; i < G.shots.length; i++) {
    var s = G.shots[i];
    s.t += dt;
    if (s.t >= s.dur) {
      delete G.ghost[s.k];
      shatter(s.to, s.color);
      G.shots.splice(i--, 1);
    }
  }
  for (var j = 0; j < G.fx.length; j++) {
    var f = G.fx[j];
    f.life -= dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vy += f.g * dt; f.rot += f.vr * dt;
    if (f.life <= 0) G.fx.splice(j--, 1);
  }
  G.lanes.forEach(function (l) { if (l.shake > 0) l.shake -= dt; });
  G.slots.forEach(function (p) { if (p && p.shake > 0) p.shake -= dt; });
  G.belt.forEach(function (p) { if (p.pop > 0) p.pop -= dt; });
  if (G.state === 'won' && G.endT > 0) { G.endT -= dt; if (G.endT <= 0) win(); }
}

function shatter(pt, color) {
  var cs = LY.cs;
  for (var i = 0; i < 7; i++) {
    var a = Math.random() * Math.PI * 2, v = cs * (2 + Math.random() * 4);
    G.fx.push({ x: pt.x, y: pt.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - cs * 2, g: cs * 14, life: 0.45 + Math.random() * 0.2,
      max: 0.6, size: cs * (0.15 + Math.random() * 0.18), col: PAL[color].c, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12, sq: true });
  }
  puff(pt, '#ffffff', 4);
}
function puff(pt, col, n) {
  var cs = LY.cs;
  for (var i = 0; i < n; i++) {
    var a = Math.random() * Math.PI * 2, v = cs * (1 + Math.random() * 2.5);
    G.fx.push({ x: pt.x, y: pt.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 0, life: 0.35 + Math.random() * 0.2, max: 0.55,
      size: cs * (0.1 + Math.random() * 0.12), col: col, rot: 0, vr: 0, sq: false });
  }
}

function lose(p) {
  G.state = 'lost';
  G.lostP = p;
  updateBeltInfo();
  showLose();
}
function win() {
  var n = G.lv.n;
  if (n >= save.max) save.max = n + 1;
  persist();
  showWin();
}

// ---------- layout ----------
function layout() {
  if (!G) return;
  var app = document.getElementById('app');
  app.style.maxWidth = Math.round(Math.max(320, window.innerHeight * 0.68)) + 'px';
  var dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  var nl = G.lanes.length;
  var laneR = Math.min(36, w / nl * 0.3, h * 0.05);
  var laneH = laneR * 2 + laneR * 0.7 * 2 * 1.5 + 22;
  var ss = Math.min(54, (w - 24) / NSLOTS - 8, h * 0.075);
  var slotH = ss + 18;
  var fh = h - laneH - slotH - 10;
  var B = 36, cs = 10;
  for (var pass = 0; pass < 2; pass++) {
    cs = Math.floor(Math.min((w - 2 * (B + 4) - 8) / G.W, (fh - 2 * (B + 4)) / G.H));
    cs = Math.max(8, cs);
    B = clamp(cs * 1.75, 34, 48);
  }
  var off = 4 + B / 2;
  var fx = Math.round((w - G.W * cs) / 2), fy = Math.round(8 + B + 4 + (fh - 2 * (B + 4) - G.H * cs) / 2);
  var fieldBottom = fy + G.H * cs + 4 + B;
  var slotY = fieldBottom + 10 + ss / 2;
  var slotX = [], gap = (w - NSLOTS * ss) / (NSLOTS + 1);
  for (var i = 0; i < NSLOTS; i++) slotX.push(gap + ss / 2 + i * (ss + gap));
  var laneY = slotY + ss / 2 + 14 + laneR;
  var laneX = [];
  for (var j = 0; j < nl; j++) laneX.push((j + 0.5) * w / nl);
  // spread leftover height so nothing is crammed at the top
  var used = laneY + laneR + laneR * 0.7 * 3.4 + 8, extra = Math.max(0, h - used);
  fy += Math.round(extra * 0.35); slotY += extra * 0.55; laneY += extra * 0.7;
  LY = { w: w, h: h, cs: cs, B: B, off: off, fx: fx, fy: fy, ss: ss, slotX: slotX, slotY: slotY, laneR: laneR, laneX: laneX, laneY: laneY };
}

// position along the conveyor (t in cells, 0 = start at bottom-left, goes right, up, left, down)
function cellCenter(i) {
  var W = G.W, H = G.H, cs = LY.cs, o = LY.off;
  i = ((i % G.P) + G.P) % G.P;
  if (i < W) return { x: LY.fx + (i + 0.5) * cs, y: LY.fy + H * cs + o };
  if (i < W + H) return { x: LY.fx + W * cs + o, y: LY.fy + (H - 1 - (i - W) + 0.5) * cs };
  if (i < 2 * W + H) return { x: LY.fx + (W - 1 - (i - W - H) + 0.5) * cs, y: LY.fy - o };
  return { x: LY.fx - o, y: LY.fy + (i - 2 * W - H + 0.5) * cs };
}
function corner(k) { // corners in travel order: bottom-right, top-right, top-left, bottom-left
  var o = LY.off, r = LY.fx + G.W * LY.cs + o, l = LY.fx - o, b = LY.fy + G.H * LY.cs + o, t = LY.fy - o;
  return [{ x: r, y: b }, { x: r, y: t }, { x: l, y: t }, { x: l, y: b }][k];
}
function beltPos(t) {
  var i = Math.floor(t), f = t - i, a = cellCenter(i), b;
  var W = G.W, H = G.H;
  var ends = [W - 1, W + H - 1, 2 * W + H - 1, G.P - 1];
  var k = ends.indexOf(i);
  if (k >= 0) { // turn through the corner instead of cutting across it
    var c = corner(k);
    if (k === 3 && i === G.P - 1) b = c; else b = cellCenter(i + 1);
    if (f < 0.5) return { x: a.x + (c.x - a.x) * f * 2, y: a.y + (c.y - a.y) * f * 2 };
    return { x: c.x + (b.x - c.x) * (f - 0.5) * 2, y: c.y + (b.y - c.y) * (f - 0.5) * 2 };
  }
  b = cellCenter(i + 1);
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
}

// ---------- drawing ----------
function rrect(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}
function ellipse(x, y, rx, ry, col) {
  ctx.beginPath(); ctx.save(); ctx.translate(x, y); ctx.scale(rx, ry); ctx.arc(0, 0, 1, 0, Math.PI * 2); ctx.restore();
  ctx.fillStyle = col; ctx.fill();
}

function drawBlock(x, y, cs, color) {
  var p = PAL[color];
  rrect(x + 1, y + 1, cs - 2, cs - 2, cs * 0.2);
  ctx.fillStyle = p.c; ctx.fill();
  ctx.lineWidth = 1; ctx.strokeStyle = p.d; ctx.stroke();
  ctx.globalAlpha = 0.55;
  rrect(x + 2.5, y + 2.5, cs - 5, cs * 0.38, cs * 0.15);
  ctx.fillStyle = p.l; ctx.fill();
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = '#fff';
  ctx.fillRect(x + cs * 0.22, y + cs * 0.2, cs * 0.2, Math.max(1, cs * 0.09));
  ctx.globalAlpha = 1;
}

function drawPenguin(x, y, r, color, ammo, alpha) {
  var p = PAL[color];
  ctx.globalAlpha = alpha == null ? 1 : alpha;
  // coloured base so the colour is easy to see
  ellipse(x, y + r * 0.05, r * 1.0, r * 1.02, p.c);
  ellipse(x, y + r * 0.05, r * 0.86, r * 0.88, p.l);
  // feet
  ellipse(x - r * 0.28, y + r * 0.78, r * 0.2, r * 0.1, '#ff9d1c');
  ellipse(x + r * 0.28, y + r * 0.78, r * 0.2, r * 0.1, '#ff9d1c');
  // body & belly
  ellipse(x, y + r * 0.05, r * 0.66, r * 0.8, '#1f2633');
  ellipse(x, y + r * 0.22, r * 0.48, r * 0.58, '#ffffff');
  // eyes & beak
  ellipse(x - r * 0.18, y - r * 0.36, r * 0.1, r * 0.11, '#fff');
  ellipse(x + r * 0.18, y - r * 0.36, r * 0.1, r * 0.11, '#fff');
  ellipse(x - r * 0.16, y - r * 0.35, r * 0.05, r * 0.06, '#111');
  ellipse(x + r * 0.2, y - r * 0.35, r * 0.05, r * 0.06, '#111');
  ctx.beginPath(); ctx.moveTo(x - r * 0.12, y - r * 0.22); ctx.lineTo(x + r * 0.12, y - r * 0.22); ctx.lineTo(x, y - r * 0.06);
  ctx.closePath(); ctx.fillStyle = '#ff9d1c'; ctx.fill();
  // hat in the penguin's colour
  ctx.beginPath(); ctx.arc(x, y - r * 0.52, r * 0.42, Math.PI, 0); ctx.closePath(); ctx.fillStyle = p.c; ctx.fill();
  ctx.fillStyle = p.d; ctx.fillRect(x - r * 0.46, y - r * 0.56, r * 0.92, r * 0.13);
  ellipse(x, y - r * 0.98, r * 0.13, r * 0.13, '#fff');
  // number of snowballs
  ctx.fillStyle = '#16324f';
  var fs = Math.max(9, r * (ammo >= 10 ? 0.5 : 0.6));
  ctx.font = '800 ' + fs + 'px system-ui,sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(ammo), x, y + r * 0.3);
  ctx.globalAlpha = 1;
}

function render() {
  if (!G || !LY) return;
  var w = LY.w, h = LY.h, cs = LY.cs, B = LY.B, o = LY.off;
  ctx.clearRect(0, 0, w, h);

  // conveyor track
  var left = LY.fx - o, top = LY.fy - o, rw = G.W * cs + 2 * o, rh = G.H * cs + 2 * o;
  rrect(left, top, rw, rh, B * 0.45);
  ctx.lineWidth = B; ctx.strokeStyle = '#3c5878'; ctx.stroke();
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,.18)';
  rrect(left - B / 2 + 1, top - B / 2 + 1, rw + B - 2, rh + B - 2, B * 0.8); ctx.stroke();
  // moving marks show the direction
  if (ctx.setLineDash) {
    ctx.save();
    ctx.setLineDash([cs * 0.35, cs * 0.65]);
    ctx.lineDashOffset = -((time * 0.6 * cs) % cs);   // slow on purpose: only shows the direction
    ctx.lineWidth = Math.max(2, B * 0.1); ctx.strokeStyle = 'rgba(255,255,255,.16)';
    // path drawn in travel direction: from bottom-left going right
    ctx.beginPath();
    ctx.moveTo(left, top + rh); ctx.lineTo(left + rw, top + rh); ctx.lineTo(left + rw, top); ctx.lineTo(left, top); ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }
  // start marker
  var st = cellCenter(0);
  ctx.fillStyle = 'rgba(255,255,255,.55)';
  ctx.beginPath(); ctx.moveTo(st.x - cs * 0.9, st.y - B * 0.28); ctx.lineTo(st.x - cs * 0.9 + B * 0.3, st.y); ctx.lineTo(st.x - cs * 0.9, st.y + B * 0.28); ctx.fill();

  // ice field
  rrect(LY.fx - 3, LY.fy - 3, G.W * cs + 6, G.H * cs + 6, 8);
  ctx.fillStyle = 'rgba(255,255,255,.65)'; ctx.fill();
  for (var y = 0; y < G.H; y++) for (var x = 0; x < G.W; x++) {
    var k = y * G.W + x, c = G.grid[k];
    if (c < 0 && G.ghost[k] !== undefined) c = G.ghost[k];
    if (c >= 0) drawBlock(LY.fx + x * cs, LY.fy + y * cs, cs, c);
  }

  // hint on the very first levels
  if (G.moves === 0 && G.lv.n <= 2) {
    ctx.fillStyle = 'rgba(22,50,79,.85)';
    rrect(LY.fx + 4, LY.fy + G.H * cs / 2 - 34, G.W * cs - 8, 68, 12); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 ' + Math.max(12, Math.min(16, cs * 0.5)) + 'px system-ui,sans-serif';
    ctx.fillText('Нажмите на пингвина внизу —', LY.fx + G.W * cs / 2, LY.fy + G.H * cs / 2 - 11);
    ctx.fillText('он кидает снежки в свой цвет', LY.fx + G.W * cs / 2, LY.fy + G.H * cs / 2 + 11);
  }

  // snowballs
  G.shots.forEach(function (s) {
    var f = Math.min(1, s.t / s.dur), sx = s.from.x + (s.to.x - s.from.x) * f, sy = s.from.y + (s.to.y - s.from.y) * f;
    ellipse(sx, sy, cs * 0.24, cs * 0.24, '#ffffff');
    ctx.lineWidth = 1; ctx.strokeStyle = '#9cc7e8'; ctx.stroke();
  });

  // penguins on the conveyor
  var pr = B * 0.42;
  G.belt.forEach(function (p) {
    var pos = beltPos(p.t), bob = Math.sin(p.t * 3.2) * pr * 0.06, s = p.pop > 0 ? 1 + p.pop : 1;
    drawPenguin(pos.x, pos.y + bob, pr * s, p.color, p.ammo);
  });

  // penguins waiting to get onto the conveyor
  if (G.pending.length) {
    var e0 = cellCenter(0);
    drawPenguin(e0.x - cs * 0.9, e0.y, pr * 0.8, G.pending[0].color, G.pending[0].ammo, 0.6);
  }

  // particles
  G.fx.forEach(function (f) {
    ctx.globalAlpha = clamp(f.life / f.max * 1.6, 0, 1);
    if (f.sq) {
      ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot); ctx.fillStyle = f.col;
      ctx.fillRect(-f.size / 2, -f.size / 2, f.size, f.size); ctx.restore();
    } else ellipse(f.x, f.y, f.size, f.size, f.col);
  });
  ctx.globalAlpha = 1;

  // waiting spots
  var ss = LY.ss, full = G.slots.indexOf(null) < 0;
  for (var i = 0; i < NSLOTS; i++) {
    var sx = LY.slotX[i], sy = LY.slotY, p = G.slots[i];
    rrect(sx - ss / 2, sy - ss / 2, ss, ss, ss * 0.25);
    ctx.fillStyle = p ? 'rgba(255,255,255,.9)' : 'rgba(60,88,120,.18)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = full ? '#e8434b' : 'rgba(60,88,120,.35)'; ctx.stroke();
    if (p) {
      var shx = p.shake > 0 ? Math.sin(p.shake * 60) * 4 : 0;
      drawPenguin(sx + shx, sy, ss * 0.4, p.color, p.ammo);
    }
  }

  // queues
  for (var li = 0; li < G.lanes.length; li++) {
    var lane = G.lanes[li], lx = LY.laneX[li], ly = LY.laneY, r = LY.laneR;
    var sh = lane.shake > 0 ? Math.sin(lane.shake * 60) * 5 : 0;
    if (!lane.q.length) {
      ellipse(lx, ly, r, r, 'rgba(60,88,120,.12)');
      continue;
    }
    for (var qi = Math.min(2, lane.q.length - 1); qi >= 1; qi--) {
      drawPenguin(lx, ly + r + r * 0.7 * (qi * 1.5 - 0.3), r * 0.7, lane.q[qi].color, lane.q[qi].ammo, 0.55);
    }
    drawPenguin(lx + sh, ly, r, lane.q[0].color, lane.q[0].ammo);
    if (lane.q.length > 3) {
      ctx.fillStyle = '#3c5878'; ctx.font = '700 13px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('+' + (lane.q.length - 3), lx + r * 1.15, ly + r * 1.6);
    }
  }
}

// ---------- input ----------
function onPointer(e) {
  if (!G || !LY) return;
  var rect = cv.getBoundingClientRect(), x = e.clientX - rect.left, y = e.clientY - rect.top;
  var ss = LY.ss;
  for (var i = 0; i < NSLOTS; i++) {
    if (Math.abs(x - LY.slotX[i]) <= ss / 2 + 4 && Math.abs(y - LY.slotY) <= ss / 2 + 4) { sendSlot(i); return; }
  }
  var lw = LY.w / G.lanes.length;
  if (y > LY.slotY + ss / 2 + 4) { sendLane(Math.floor(x / lw)); }
}
if (window.PointerEvent) cv.addEventListener('pointerdown', onPointer);
else cv.addEventListener('mousedown', onPointer);

document.addEventListener('keydown', function (e) {
  if (e.key >= '1' && e.key <= '4') sendLane(+e.key - 1);
  else if (e.key === ' ' || e.key === 'Escape') { e.preventDefault(); if (paused) { if (G && G.state === 'play') resume(); } else showPause(); }
  else if (e.key === 'r' || e.key === 'R' || e.key === 'к' || e.key === 'К') { if (G) { startLevel(G.lv.n); resume(); } }
});

// ---------- screens ----------
var ov = document.getElementById('ov'), card = document.getElementById('card');
function show(html, handlers) {
  paused = true;
  card.innerHTML = html;
  ov.className = 'on';
  Object.keys(handlers || {}).forEach(function (id) {
    var el = document.getElementById(id);
    if (el) el.onclick = handlers[id];
  });
}
function resume() { ov.className = ''; paused = false; }

function showMenu() {
  show('<div class="big">🐧</div><h2>Снежки</h2><p>Уровень ' + save.cur + '</p>' +
    '<button class="btn main" id="b1">' + (G && G.state === 'play' && G.moves ? 'Продолжить' : 'Играть') + '</button>' +
    '<button class="btn" id="b2">Уровни</button><button class="btn" id="b3">Настройки</button>' +
    '<button class="btn" id="b4">Как играть</button>', {
    b1: function () { if (!G || G.state !== 'play') startLevel(save.cur); resume(); },
    b2: function () { showLevels(); },
    b3: function () { showSettings(showMenu); },
    b4: function () { showHelp(); }
  });
}
function showPause() {
  if (!G) return;
  show('<h2>Пауза</h2><p>Уровень ' + G.lv.n + '</p><button class="btn main" id="b1">Продолжить</button>' +
    '<button class="btn" id="b2">Начать заново</button><button class="btn" id="b3">Меню</button>', {
    b1: resume, b2: function () { startLevel(G.lv.n); resume(); }, b3: showMenu
  });
}
function showWin() {
  var n = G.lv.n;
  show('<div class="big">🎉</div><h2>Уровень ' + n + ' пройден!</h2><p>Все льдинки разбиты.</p>' +
    '<button class="btn main" id="b1">Уровень ' + (n + 1) + '</button><button class="btn" id="b2">Меню</button>', {
    b1: function () { startLevel(n + 1); resume(); }, b2: showMenu
  });
}
function showLose() {
  show('<div class="big">🥶</div><h2>Нет места</h2><p>Все места ожидания заняты, а пингвину со снежками некуда встать.</p>' +
    '<button class="btn main" id="b1">Ещё раз</button><button class="btn" id="b2">Меню</button>', {
    b1: function () { startLevel(G.lv.n); resume(); }, b2: showMenu
  });
}
function showHelp() {
  show('<h2>Как играть</h2><p style="text-align:left">Нажмите на пингвина в очереди — он встанет на конвейер и поедет вокруг поля. ' +
    'По пути он кидает снежки в <b>первую</b> льдинку на своей линии, но только если она его цвета. Число на животе — сколько у него снежков.</p>' +
    '<p style="text-align:left">Если после круга снежки остались, пингвин встаёт на место ожидания — нажмите на него, чтобы отправить снова. ' +
    'Мест всего ' + NSLOTS + ': если пингвину некуда встать, уровень проигран. Сколько пингвинов может ехать по конвейеру одновременно, показано вверху (🐧 0/5).</p>' +
    '<p class="small" style="text-align:left">На компьютере: клавиши 1–4 — очереди, пробел — пауза, R — заново.</p>' +
    '<button class="btn main" id="b1">Понятно</button>', { b1: showMenu });
}
function showSettings(back) {
  var chips = SPEED_NAMES.map(function (nm, i) { return '<button class="chip' + (save.speed === i ? ' on' : '') + '" data-s="' + i + '">' + nm + '</button>'; }).join('');
  show('<h2>Настройки</h2><p>Скорость конвейера</p><div class="chips">' + chips + '</div>' +
    '<button class="btn main" id="b1">Готово</button>', { b1: back });
  Array.prototype.forEach.call(card.querySelectorAll('.chip'), function (b) {
    b.onclick = function () { save.speed = +b.getAttribute('data-s'); persist(); showSettings(back); };
  });
}
var levelPage = -1;
function showLevels() {
  var per = 60, maxPage = Math.floor((save.max - 1) / per);
  if (levelPage < 0 || levelPage > maxPage) levelPage = Math.floor((save.cur - 1) / per);
  levelPage = clamp(levelPage, 0, maxPage);
  var from = levelPage * per + 1, to = Math.min(save.max, from + per - 1), btns = '';
  for (var i = from; i <= to; i++) btns += '<button data-l="' + i + '" class="' + (i === save.cur ? 'cur' : i < save.max ? 'done' : '') + '">' + i + '</button>';
  show('<h2>Уровни</h2><p class="small">Пройдено: ' + (save.max - 1) + '</p>' +
    (maxPage > 0 ? '<div class="pager"><button id="pp"' + (levelPage === 0 ? ' disabled' : '') + '>‹</button><span>' + from + '–' + (from + per - 1) + '</span><button id="pn"' + (levelPage === maxPage ? ' disabled' : '') + '>›</button></div>' : '') +
    '<div class="grid">' + btns + '</div><button class="btn" id="b1">Назад</button>', {
    b1: showMenu,
    pp: function () { levelPage--; showLevels(); },
    pn: function () { levelPage++; showLevels(); }
  });
  Array.prototype.forEach.call(card.querySelectorAll('.grid button'), function (b) {
    b.onclick = function () { startLevel(+b.getAttribute('data-l')); resume(); };
  });
}

document.getElementById('menuBtn').onclick = showMenu;
document.getElementById('pauseBtn').onclick = function () { if (G && G.state === 'play') showPause(); };
document.getElementById('restartBtn').onclick = function () { if (G) { startLevel(G.lv.n); resume(); } };

// pause automatically when the app is hidden (call, switching apps, locking the phone)
document.addEventListener('visibilitychange', function () { if (document.hidden && !paused && G && G.state === 'play') showPause(); });
window.addEventListener('blur', function () { if (!paused && G && G.state === 'play') showPause(); });
window.addEventListener('resize', layout);

// ---------- main loop ----------
var last = 0;
function frame(ts) {
  requestAnimationFrame(frame);
  var dt = last ? Math.min(0.05, (ts - last) / 1000) : 0;
  last = ts;
  if (G && !paused) {
    time += dt;
    if (G.state === 'play') update(dt);
    stepFx(dt);
  }
  render();
}

startLevel(save.cur);
showMenu();
requestAnimationFrame(frame);

// for testing from the console
window.__snezhki = { genLevel: genLevel, update: update, stepFx: stepFx, sendLane: sendLane, sendSlot: sendSlot, firstInLine: firstInLine, resume: resume, get G() { return G; }, startLevel: startLevel, save: save };
})();
