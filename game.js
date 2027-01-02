// «Снежки»: penguins on a conveyor throw snowballs at ice blocks of their own colour.
'use strict';
(function () {

// ---------- settings & progress ----------
var SAVE_KEY = 'snezhki-save';
var SPEEDS = [0.85, 1.25];              // conveyor speed in "field sizes" per second (same feel on any field)
var SPEED_NAMES = ['Обычно', 'Быстро'];
var BLOCK_NAMES = ['Широкие', 'Тонкие', 'Нет'];   // save.blocks
var FINAL_SPEED = 2.5;                  // when only a few penguins are left
var NSLOTS = 5;                         // waiting spots
var NLANES = 4;                         // queues
var CAP = 5;                            // penguins on the conveyor at once

var save = (function () {
  try { var s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && s.max) return s; } catch (e) {}
  return { cur: 1, max: 1, speed: 0, v: 2 };
})();
if (save.v !== 2) { save.speed = save.speed === 2 ? 1 : 0; save.v = 2; }   // old three-speed setting
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }

// ---------- colours ----------
var PAL = [
  { c: '#e8434b', l: '#ff9ca0', d: '#9c1f27' }, // 0 red
  { c: '#2f7de1', l: '#8cc0ff', d: '#184a92' }, // 1 blue
  { c: '#35b357', l: '#95e8a8', d: '#1d7535' }, // 2 green
  { c: '#f6c21c', l: '#fff0a0', d: '#a77f00' }, // 3 yellow
  { c: '#9a4fd6', l: '#d0a6f4', d: '#5d248f' }, // 4 purple
  { c: '#ff8a1f', l: '#ffc98c', d: '#a85500' }, // 5 orange
  { c: '#ff5fa8', l: '#ffb3d6', d: '#ad2b67' }, // 6 pink
  { c: '#18bfc6', l: '#8af0f3', d: '#0a7c81' }, // 7 teal
  { c: '#f2f5f8', l: '#ffffff', d: '#b4c0cc' }, // 8 snow
  { c: '#16181d', l: '#4a505c', d: '#000000' }, // 9 black
  { c: '#c0743a', l: '#e6a473', d: '#7c4317' }, // 10 brown
  { c: '#b5e61d', l: '#e1ff8a', d: '#6f8f00' }, // 11 lime
  { c: '#f0d3a0', l: '#fff0d6', d: '#b08f55' }, // 12 beige
  { c: '#ffc4de', l: '#ffe6f1', d: '#d47ea6' }, // 13 light pink
  { c: '#9fd6ff', l: '#d9efff', d: '#5a9ccc' }  // 14 sky
  // no greys: nothing may look like the grey background
];
var Rd = 0, Bl = 1, Gr = 2, Ye = 3, Pu = 4, Or = 5, Pk = 6, Te = 7, Sn = 8, Dk = 9, Br = 10, Li = 11, Be = 12, Lp = 13, Sk = 14, BG = -2;

// ---------- seeded random ----------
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

// ---------- pictures (drawn from shapes, so they work at any field size) ----------
function E(x, y, rx, ry, c) { return { t: 'e', x: x, y: y, rx: rx, ry: ry, c: c }; }
function Hf(x, y, rx, ry, c) { return { t: 'h', x: x, y: y, rx: rx, ry: ry, c: c }; }   // upper half of an ellipse
function Rc(x0, y0, x1, y1, c) { return { t: 'r', x0: x0, y0: y0, x1: x1, y1: y1, c: c }; }
function Pg(c, p) { return { t: 'p', p: p, c: c }; }
function sunRays(c) {
  var out = [];
  for (var k = 0; k < 10; k++) {
    var a = k * Math.PI / 5;
    out.push(Pg(c, [0.5 + Math.cos(a - 0.17) * 0.24, 0.5 + Math.sin(a - 0.17) * 0.24, 0.5 + Math.cos(a) * 0.46, 0.5 + Math.sin(a) * 0.46,
      0.5 + Math.cos(a + 0.17) * 0.24, 0.5 + Math.sin(a + 0.17) * 0.24]));
  }
  return out;
}
function petals(c) {
  var out = [];
  for (var k = 0; k < 6; k++) { var a = k * Math.PI / 3; out.push(E(0.5 + Math.cos(a) * 0.13, 0.33 + Math.sin(a) * 0.13, 0.09, 0.09, c)); }
  return out;
}
var SCENES = [
  { name: 'penguin', bg: [Te, Bl, Pk, Gr], s: [
    E(0.2, 0.6, 0.07, 0.18, Dk), E(0.8, 0.6, 0.07, 0.18, Dk),
    E(0.5, 0.56, 0.3, 0.38, Dk), E(0.5, 0.64, 0.2, 0.27, Sn),
    E(0.41, 0.35, 0.05, 0.06, Sn), E(0.59, 0.35, 0.05, 0.06, Sn), E(0.42, 0.36, 0.025, 0.03, Dk), E(0.58, 0.36, 0.025, 0.03, Dk),
    Pg(Or, [0.43, 0.43, 0.57, 0.43, 0.5, 0.52]), Rc(0.25, 0.5, 0.75, 0.55, Rd), Rc(0.6, 0.5, 0.67, 0.68, Rd),
    E(0.38, 0.94, 0.1, 0.04, Or), E(0.62, 0.94, 0.1, 0.04, Or)] },
  { name: 'fish', easy: 1, bg: [Bl, Te, Sn], s: [
    Pg(Or, [0.7, 0.5, 0.95, 0.27, 0.95, 0.73]), E(0.45, 0.5, 0.32, 0.21, Or), E(0.4, 0.5, 0.035, 0.2, Sn), E(0.56, 0.5, 0.035, 0.18, Sn),
    E(0.26, 0.45, 0.045, 0.045, Dk), Pg(Ye, [0.38, 0.31, 0.55, 0.16, 0.6, 0.31]), E(0.85, 0.15, 0.03, 0.03, Sn), E(0.78, 0.08, 0.02, 0.02, Sn)] },
  { name: 'snowman', bg: [Bl, Dk, Te], s: [
    Rc(0, 0.9, 1, 1, Sn), E(0.5, 0.73, 0.25, 0.2, Sn), E(0.5, 0.45, 0.18, 0.15, Sn), E(0.5, 0.22, 0.13, 0.11, Sn),
    Rc(0.39, 0.02, 0.61, 0.13, Dk), Rc(0.33, 0.11, 0.67, 0.15, Dk), Pg(Or, [0.5, 0.21, 0.5, 0.26, 0.67, 0.24]),
    E(0.45, 0.19, 0.02, 0.02, Dk), E(0.55, 0.19, 0.02, 0.02, Dk), E(0.5, 0.42, 0.025, 0.025, Dk), E(0.5, 0.5, 0.025, 0.025, Dk),
    Rc(0.36, 0.31, 0.64, 0.35, Rd), Rc(0.55, 0.31, 0.6, 0.44, Rd), Rc(0.08, 0.42, 0.32, 0.445, Br), Rc(0.68, 0.42, 0.92, 0.445, Br)] },
  { name: 'tree', bg: [Dk, Bl, Te], s: [
    Pg(Gr, [0.5, 0.07, 0.24, 0.38, 0.76, 0.38]), Pg(Gr, [0.5, 0.24, 0.17, 0.62, 0.83, 0.62]), Pg(Gr, [0.5, 0.44, 0.09, 0.87, 0.91, 0.87]),
    Rc(0.44, 0.86, 0.56, 0.98, Br), Pg(Ye, [0.5, 0.0, 0.44, 0.11, 0.56, 0.11]),
    E(0.42, 0.5, 0.035, 0.035, Rd), E(0.6, 0.66, 0.035, 0.035, Ye), E(0.44, 0.76, 0.035, 0.035, Bl), E(0.57, 0.33, 0.03, 0.03, Rd),
    E(0.3, 0.8, 0.035, 0.035, Pu), E(0.7, 0.8, 0.035, 0.035, Rd), E(0.36, 0.62, 0.03, 0.03, Ye)] },
  { name: 'house', bg: [Bl, Te], s: [
    Rc(0, 0.86, 1, 1, Sn), Rc(0.66, 0.16, 0.75, 0.36, Br), Rc(0.2, 0.45, 0.8, 0.88, Ye), Pg(Rd, [0.1, 0.47, 0.5, 0.14, 0.9, 0.47]),
    Rc(0.43, 0.62, 0.57, 0.88, Br), Rc(0.25, 0.55, 0.38, 0.68, Te), Rc(0.62, 0.55, 0.75, 0.68, Te), E(0.13, 0.13, 0.08, 0.08, Ye)] },
  { name: 'sun', easy: 1, bg: [Bl, Te, Pk], s: sunRays(Or).concat([E(0.5, 0.5, 0.26, 0.26, Ye),
    E(0.42, 0.45, 0.035, 0.045, Dk), E(0.58, 0.45, 0.035, 0.045, Dk), Rc(0.4, 0.58, 0.6, 0.61, Dk), E(0.35, 0.55, 0.05, 0.03, Pk), E(0.65, 0.55, 0.05, 0.03, Pk)]) },
  { name: 'heart', easy: 1, bg: [Pk, Sn, Pu], s: [
    E(0.33, 0.36, 0.2, 0.19, Rd), E(0.67, 0.36, 0.2, 0.19, Rd), Pg(Rd, [0.135, 0.42, 0.865, 0.42, 0.5, 0.88]), E(0.3, 0.3, 0.07, 0.05, Sn)] },
  { name: 'mushroom', easy: 1, bg: [Gr, Te, Bl], s: [
    Rc(0, 0.9, 1, 1, Gr), Rc(0.38, 0.5, 0.62, 0.9, Sn), Hf(0.5, 0.52, 0.42, 0.38, Rd),
    E(0.35, 0.33, 0.06, 0.05, Sn), E(0.6, 0.25, 0.07, 0.06, Sn), E(0.72, 0.42, 0.05, 0.04, Sn), E(0.25, 0.46, 0.04, 0.035, Sn)] },
  { name: 'flower', bg: [Bl, Te, Sn], s: [
    Rc(0.48, 0.45, 0.52, 0.96, Gr), E(0.37, 0.75, 0.11, 0.045, Gr), E(0.63, 0.66, 0.11, 0.045, Gr)].concat(petals(Pk), [E(0.5, 0.33, 0.08, 0.08, Ye)]) },
  { name: 'igloo', bg: [Bl, Dk], s: [
    Rc(0, 0.8, 1, 1, Sn), Hf(0.5, 0.8, 0.4, 0.45, Sn), Rc(0.13, 0.7, 0.87, 0.715, Te), Rc(0.18, 0.58, 0.82, 0.595, Te),
    Rc(0.3, 0.47, 0.7, 0.485, Te), Hf(0.5, 0.8, 0.11, 0.17, Dk), E(0.8, 0.15, 0.05, 0.05, Ye)] },
  { name: 'whale', bg: [Te, Sn], s: [
    Pg(Bl, [0.72, 0.55, 0.96, 0.35, 0.93, 0.66]), E(0.43, 0.6, 0.35, 0.22, Bl), E(0.43, 0.7, 0.27, 0.1, Sn), E(0.24, 0.55, 0.03, 0.03, Dk),
    Rc(0.37, 0.22, 0.4, 0.38, Sn), E(0.31, 0.2, 0.07, 0.04, Sn), E(0.46, 0.2, 0.07, 0.04, Sn)] },
  { name: 'icecream', easy: 1, bg: [Te, Bl, Pu], s: [
    Pg(Or, [0.32, 0.5, 0.68, 0.5, 0.5, 0.96]), E(0.5, 0.46, 0.2, 0.12, Pk), E(0.41, 0.34, 0.15, 0.12, Sn), E(0.59, 0.31, 0.15, 0.12, Br), E(0.5, 0.17, 0.055, 0.055, Rd)] },
  { name: 'moon', bg: [Dk, Pu, Bl], s: [
    E(0.45, 0.47, 0.31, 0.31, Ye), E(0.6, 0.38, 0.27, 0.27, BG), E(0.8, 0.72, 0.03, 0.03, Ye), E(0.86, 0.2, 0.025, 0.025, Sn),
    E(0.2, 0.88, 0.03, 0.03, Sn), E(0.7, 0.9, 0.025, 0.025, Ye)] },
  { name: 'rocket', bg: [Dk, Pu], s: [
    Pg(Rd, [0.36, 0.55, 0.36, 0.8, 0.18, 0.86]), Pg(Rd, [0.64, 0.55, 0.64, 0.8, 0.82, 0.86]), Pg(Or, [0.41, 0.78, 0.59, 0.78, 0.5, 0.99]),
    Pg(Ye, [0.45, 0.78, 0.55, 0.78, 0.5, 0.9]), E(0.5, 0.47, 0.15, 0.33, Sn), Pg(Rd, [0.37, 0.27, 0.63, 0.27, 0.5, 0.04]),
    E(0.5, 0.44, 0.07, 0.07, Bl), E(0.18, 0.2, 0.025, 0.025, Ye), E(0.85, 0.35, 0.025, 0.025, Sn)] },
  { name: 'bear', bg: [Gr, Te, Pk], s: [
    E(0.28, 0.22, 0.11, 0.11, Br), E(0.72, 0.22, 0.11, 0.11, Br), E(0.28, 0.22, 0.055, 0.055, Or), E(0.72, 0.22, 0.055, 0.055, Or),
    E(0.5, 0.52, 0.33, 0.31, Br), E(0.5, 0.63, 0.15, 0.11, Or), E(0.5, 0.57, 0.055, 0.04, Dk), E(0.39, 0.43, 0.035, 0.04, Dk), E(0.61, 0.43, 0.035, 0.04, Dk)] },
  { name: 'boat', bg: [Te, Bl], s: [
    Rc(0, 0.76, 1, 1, Bl), Pg(Br, [0.18, 0.7, 0.82, 0.7, 0.71, 0.83, 0.29, 0.83]), Rc(0.49, 0.18, 0.52, 0.7, Dk),
    Pg(Sn, [0.53, 0.2, 0.53, 0.66, 0.8, 0.66]), Pg(Rd, [0.48, 0.3, 0.48, 0.66, 0.24, 0.66]), E(0.14, 0.14, 0.08, 0.08, Ye)] },
  { name: 'balloons', bg: [Te, Bl, Sn], s: [
    Rc(0.33, 0.5, 0.345, 0.95, Dk), Rc(0.6, 0.45, 0.615, 0.95, Dk), Rc(0.47, 0.6, 0.485, 0.95, Dk),
    E(0.33, 0.35, 0.15, 0.18, Rd), E(0.61, 0.3, 0.15, 0.18, Ye), E(0.48, 0.47, 0.14, 0.17, Pu), E(0.28, 0.29, 0.03, 0.04, Sn)] }
];

function inShape(sh, u, v) {
  if (sh.t === 'e') { var a = (u - sh.x) / sh.rx, b = (v - sh.y) / sh.ry; return a * a + b * b <= 1; }
  if (sh.t === 'h') { if (v > sh.y) return false; var a2 = (u - sh.x) / sh.rx, b2 = (v - sh.y) / sh.ry; return a2 * a2 + b2 * b2 <= 1; }
  if (sh.t === 'r') return u >= sh.x0 && u <= sh.x1 && v >= sh.y0 && v <= sh.y1;
  var p = sh.p, inside = false;
  for (var i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    var xi = p[i], yi = p[i + 1], xj = p[j], yj = p[j + 1];
    if (((yi > v) !== (yj > v)) && (u < (xj - xi) * (v - yi) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}

// ---------- level generator ----------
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
  var d = Math.min(1, (n - 1) / 30);                // difficulty 0..1, grows until level 31
  var W, H;
  if (n <= 2) { W = 14; H = 14; }
  else { W = clamp(Math.round(14 + d * 24) + ri(-2, 2), 12, 40); H = clamp(W + ri(0, 3), 12, 42); }
  // number of colours: 3 at the start, up to 8-10 after level 30
  var maxC = n <= 2 ? 3 : n <= 10 ? 4 + ri(0, 1) : n <= 20 ? 5 + ri(0, 2) : n <= 30 ? 7 + ri(0, 2) : 8 + ri(0, 2);
  var sc = W / 14;                                  // pattern scale follows the field size
  var grid = new Array(W * H), bgc = -1;
  var put = function (fn) { for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) grid[y * W + x] = fn(x, y); };
  var dist = function (m, dx, dy) { dx = Math.abs(dx); dy = Math.abs(dy); return m === 0 ? Math.sqrt(dx * dx + dy * dy) : m === 1 ? dx + dy : Math.max(dx, dy); };
  var cols = function (k) { return shuffle(range(PAL.length), R).slice(0, k); };

  var abstract = {
    cells: function (o) {
      var k = o.length + ri(1, Math.round(o.length * (2 + 3 * d))), mirror = R() < 0.7, m = ri(0, 2), hw = mirror ? Math.ceil(W / 2) : W;
      var cc = shuffle(range(k).map(function (i) { return o[i % o.length]; }), R), pts = [];
      for (var i = 0; i < k; i++) pts.push([R() * hw, R() * H, cc[i]]);
      put(function (x, y) {
        var xx = mirror ? Math.min(x, W - 1 - x) : x, best = 1e9, c = 0;
        for (var i = 0; i < k; i++) { var dd = dist(m, xx - pts[i][0], y - pts[i][1]); if (dd < best) { best = dd; c = pts[i][2]; } }
        return c;
      });
    },
    rings: function (o) {
      var cx = (W - 1) / 2 + rf(-2, 2) * sc, cy = (H - 1) / 2 + rf(-2, 2) * sc, m = ri(0, 2), band = rf(1, 2.4 - d) * sc;
      put(function (x, y) { return o[Math.floor(dist(m, x - cx, y - cy) / band) % o.length]; });
    },
    stripes: function (o) {
      var a = pick([0, 45, 90, 135, rf(0, 180)]) * Math.PI / 180, w = rf(1, 2.6 - 1.2 * d) * sc, zig = R() < 0.45 ? rf(0.8, 2.2) * sc : 0, f = rf(0.5, 1.2) / sc;
      var ca = Math.cos(a), sa = Math.sin(a);
      put(function (x, y) {
        var v = x * ca + y * sa + zig * Math.sin((-x * sa + y * ca) * f);
        return o[((Math.floor(v / w) % o.length) + o.length) % o.length];
      });
    },
    noise: function (o) {
      var s = rf(2, 4.5 - 2 * d) * sc, gw = Math.ceil(W / s) + 2, gh = Math.ceil(H / s) + 2, g = [], mirror = R() < 0.5;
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
      var sorted = vals.slice().sort(function (p, q) { return p - q; });
      var th = range(o.length - 1).map(function (i) { return sorted[Math.floor((i + 1) * vals.length / o.length)]; });
      for (var j = 0; j < vals.length; j++) { var c = 0; while (c < th.length && vals[j] >= th[c]) c++; grid[j] = o[c]; }
    },
    tiles: function (o) {
      var t = Math.max(1, Math.round(rf(1, 3) * sc * (1 - 0.5 * d))), mx = R() < 0.7, my = R() < 0.5, memo = {};
      put(function (x, y) {
        var xx = mx ? Math.min(x, W - 1 - x) : x, yy = my ? Math.min(y, H - 1 - y) : y;
        var key = Math.floor(xx / t) + ',' + Math.floor(yy / t);
        if (memo[key] === undefined) memo[key] = pick(o);
        return memo[key];
      });
    }
  };

  function scene(list) {
    var sc0 = pick(list), mirror = R() < 0.5, s = rf(0.84, 1), dx = rf(-0.06, 0.06), dy = rf(-0.04, 0.04);
    var sub = {}, taken = {};                            // some colours are swapped for variety
    bgc = pick(sc0.bg); taken[bgc] = 1;
    var outline = W >= 18 && R() < 0.65, oc = bgc === Dk ? Br : Dk;
    if (outline) taken[oc] = 1;
    var freeCol = function () { var f = range(PAL.length).filter(function (c) { return !taken[c]; }); return f.length ? pick(f) : -1; };
    var colorOf = function (c) {
      if (c === BG) return bgc;
      if (sub[c] === undefined) {
        var to = c;
        if (taken[c] || R() < 0.3) { var alt = freeCol(); if (alt >= 0) to = alt; }
        sub[c] = to; taken[to] = 1;
      }
      return sub[c];
    };
    // which colours the figure uses
    sc0.s.forEach(function (sh) { colorOf(sh.c); });
    var figCols = Object.keys(taken).length;
    // background: if the level needs more colours, it becomes patches of several colours
    var bgCols = [bgc];
    while (figCols + bgCols.length - 1 < maxC) { var fc = freeCol(); if (fc < 0) break; taken[fc] = 1; bgCols.push(fc); }
    var bgGrid = null;
    if (bgCols.length > 1) {
      abstract[pick(['cells', 'cells', 'noise', 'rings', 'tiles'])](bgCols);
      bgGrid = grid.slice();
    } else if (n > 3 && R() < 0.3) {                   // occasional snowflakes on a plain background
      var dots = rf(0.02, 0.05), dc = freeCol();
      if (dc >= 0) { bgGrid = []; for (var q = 0; q < W * H; q++) bgGrid.push(R() < dots ? dc : bgc); bgCols.push(dc); }
    }
    put(function (x, y) {
      var u = ((x + 0.5) / W - 0.5 - dx) / s + 0.5, v = ((y + 0.5) / H - 0.5 - dy) / s + 0.5;
      if (mirror) u = 1 - u;
      var c = -1;
      for (var i = 0; i < sc0.s.length; i++) if (inShape(sc0.s[i], u, v)) c = sc0.s[i].c === BG ? bgc : sub[sc0.s[i].c];
      if (c >= 0) return c;
      return bgGrid ? bgGrid[y * W + x] : bgc;
    });
    // dark outline around the figure on bigger fields: looks like pixel art and adds layers
    if (outline) {
      var copy = grid.slice(), bgSet = {};
      bgCols.forEach(function (c) { bgSet[c] = 1; });
      var isBg = function (k) { return bgSet[copy[k]] === 1; };
      for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
        var k = y * W + x;
        if (isBg(k)) continue;
        if ((x > 0 && isBg(k - 1)) || (x < W - 1 && isBg(k + 1)) || (y > 0 && isBg(k - W)) || (y < H - 1 && isBg(k + W))) grid[k] = oc;
      }
    }
  }

  var easy = SCENES.filter(function (s) { return s.easy; });
  if (n <= 2) scene(easy);
  else if (R() < 0.65) scene(n <= 8 ? easy.concat(SCENES.slice(0, 3)) : SCENES);
  else abstract[pick(['cells', 'rings', 'noise', 'tiles'])](cols(maxC));

  // limit the number of colours on early levels
  var count = function () { var c = {}; grid.forEach(function (v) { if (v >= 0) c[v] = (c[v] || 0) + 1; }); return c; };
  var cnt = count(), used = Object.keys(cnt).map(Number).sort(function (a, b) { return cnt[b] - cnt[a]; });
  if (used.length > maxC) {
    var keep = used.slice(0, maxC), remap = {};
    used.slice(maxC).forEach(function (c) { remap[c] = keep[1 + Math.floor(R() * (keep.length - 1))]; });
    grid = grid.map(function (v) { return remap[v] !== undefined ? remap[v] : v; });
    cnt = count(); used = keep;
  }
  if (used.length < 2) return null;
  if (bgc < 0 || !cnt[bgc]) bgc = used[0];

  // make every colour's block count a multiple of 10 by moving a few edge blocks to/from the background
  var nb = function (k, col) {
    var x = k % W, y = (k / W) | 0;
    return (x > 0 && grid[k - 1] === col) || (x < W - 1 && grid[k + 1] === col) || (y > 0 && grid[k - W] === col) || (y < H - 1 && grid[k + W] === col);
  };
  used.forEach(function (c) {
    if (c === bgc) return;
    var r = cnt[c] % 10;
    if (!r) return;
    var shrink = r <= 5 && cnt[c] > 10, need = shrink ? r : 10 - r, from = shrink ? c : bgc, to = shrink ? bgc : c;
    // prefer cells touching the other colour (barely visible), otherwise any cell
    var near = [], any = [];
    for (var k = 0; k < grid.length; k++) if (grid[k] === from) (nb(k, to) ? near : any).push(k);
    var cand = shuffle(near, R).concat(shuffle(any, R));
    for (var i = 0; i < need && i < cand.length; i++) grid[cand[i]] = to;
  });
  cnt = count();

  // penguins: a fixed set for the level (numbers mostly 10..50); the order is shuffled on every attempt
  var sizes = d < 0.15 ? [10, 20, 20] : d < 0.45 ? [10, 20, 30, 30] : [20, 30, 40, 50, 50];
  return { n: n, W: W, H: H, grid: grid, pengs: makePengs(cnt, sizes, pick) };
}

function makePengs(cnt, sizes, pick) {
  var pengs = [];
  Object.keys(cnt).map(Number).forEach(function (c) {
    var r = cnt[c] % 10, T = cnt[c] - r, mine = [];
    while (T > 0) { var s = Math.min(pick(sizes), T); mine.push({ color: c, ammo: s }); T -= s; }
    if (r) {                      // the rare odd number: added to one penguin
      var small = mine.filter(function (q) { return q.ammo <= 40; });
      if (small.length) pick(small).ammo += r; else mine.push({ color: c, ammo: r });
    }
    pengs = pengs.concat(mine);
  });
  return pengs;
}

// ---------- "my levels": files from the levels/ folder of the repository ----------
// Text: one letter per block (see LETTERS), '.' = empty, blank line between levels, "# name" before a level.
// Pictures (png, jpg, webp, gif): fitted to the field and to the game's colours.
var LETTERS = 'RBGYPOKTWXNLEIS';         // same order as PAL
var MINE_KEY = 'snezhki-levels', MAX_SIDE = 44, MIN_SIDE = 6;
var mine = (function () {
  try { var m = JSON.parse(localStorage.getItem(MINE_KEY)); if (Array.isArray(m)) return m; } catch (e) {}
  return [];
})();

function checkLevel(rows, title) {       // rows of letters -> level, or throws a message for the player
  var W = Math.max.apply(null, rows.map(function (r) { return r.length; })), H = rows.length;
  if (W < MIN_SIDE || H < MIN_SIDE) throw new Error('слишком маленький (' + W + '×' + H + '), нужно хотя бы ' + MIN_SIDE + '×' + MIN_SIDE);
  if (W > MAX_SIDE || H > MAX_SIDE) throw new Error('слишком большой (' + W + '×' + H + '), максимум ' + MAX_SIDE + '×' + MAX_SIDE);
  // a row that is too short is continued with its last colour
  var g = rows.map(function (r) { while (r.length < W) r += r.charAt(r.length - 1); return r; }).join('');
  if (g.replace(/\./g, '').length < 10) throw new Error('почти нет льдинок');
  return { title: title, W: W, H: H, g: g };
}

function parseText(text, name) {
  var levels = [], errors = [], rows = [], title = '', bad = '', num = 0;
  var flush = function () {
    if (!rows.length && !bad) return;
    num++;
    var t = title || (num > 1 ? name + ' ' + num : name);
    try { if (bad) throw new Error(bad); levels.push(checkLevel(rows, t)); }
    catch (e) { errors.push(t + ': ' + e.message); }
    rows = []; title = ''; bad = '';
  };
  text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/).forEach(function (line, i) {
    line = line.trim();
    if (line.indexOf('```') === 0) return;
    if (!line) { flush(); return; }
    if (line.charAt(0) === '#') { flush(); title = line.replace(/^#+\s*/, '').slice(0, 40); return; }
    var r = line.toUpperCase().replace(/[\s,;|"']/g, '').replace(/[-_]/g, '.');
    for (var k = 0; k < r.length; k++) if (r.charAt(k) !== '.' && LETTERS.indexOf(r.charAt(k)) < 0) {
      bad = bad || 'строка ' + (i + 1) + ', непонятный знак «' + r.charAt(k) + '»'; return;
    }
    if (r) rows.push(r);
  });
  flush();
  if (!levels.length && !errors.length) errors.push(name + ': в файле нет уровней');
  return { levels: levels, errors: errors };
}

function toLab(r, g, b) {
  var f = function (v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  var h = function (t) { return t > 0.008856 ? Math.pow(t, 1 / 3) : 7.787 * t + 16 / 116; };
  r = f(r); g = f(g); b = f(b);
  var x = h((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505), y = h(0.2126 * r + 0.7152 * g + 0.0722 * b), z = h((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
var PAL_LAB = PAL.map(function (p) { var n = parseInt(p.c.slice(1), 16); return toLab(n >> 16, n >> 8 & 255, n & 255); });
function nearestColor(lab, allowed) {
  var best = -1, bd = 1e9;
  allowed.forEach(function (c) {
    var q = PAL_LAB[c], d = Math.pow(lab[0] - q[0], 2) + Math.pow(lab[1] - q[1], 2) + Math.pow(lab[2] - q[2], 2);
    if (d < bd) { bd = d; best = c; }
  });
  return best;
}
function parseImage(img, name) {
  var iw = img.naturalWidth, ih = img.naturalHeight, exact = iw <= MAX_SIDE && ih <= MAX_SIDE;
  var k = exact ? 1 : 40 / Math.max(iw, ih), W = Math.max(1, Math.round(iw * k)), H = Math.max(1, Math.round(ih * k)), m = exact ? 1 : 5;
  var c = document.createElement('canvas'); c.width = W * m; c.height = H * m;
  var x = c.getContext('2d'); x.drawImage(img, 0, 0, W * m, H * m);
  var px = x.getImageData(0, 0, W * m, H * m).data, all = range(PAL.length), cells = [], cnt = {};
  for (var cy = 0; cy < H; cy++) for (var cx = 0; cx < W; cx++) {
    var votes = {}, top = -1;             // each block takes the colour most of its area has
    for (var sy = 0; sy < m; sy++) for (var sx = 0; sx < m; sx++) {
      var o = ((cy * m + sy) * W * m + cx * m + sx) * 4;
      var v = px[o + 3] < 128 ? -1 : nearestColor(toLab(px[o], px[o + 1], px[o + 2]), all);
      votes[v] = (votes[v] || 0) + 1;
      if (votes[top] === undefined || votes[v] > votes[top]) top = v;
    }
    cells.push(top); if (top >= 0) cnt[top] = (cnt[top] || 0) + 1;
  }
  // at most 10 colours, and no stray specks: rare colours become the closest of the main ones
  var used = Object.keys(cnt).map(Number).sort(function (a, b) { return cnt[b] - cnt[a]; });
  var keep = used.filter(function (q, i) { return i < 10 && (i < 2 || exact || cnt[q] >= 10); });
  var rows = [];
  for (var y = 0; y < H; y++) rows.push(cells.slice(y * W, (y + 1) * W).map(function (q) {
    return q < 0 ? '.' : LETTERS.charAt(keep.indexOf(q) >= 0 ? q : nearestColor(PAL_LAB[q], keep));
  }).join(''));
  return checkLevel(rows, name);
}

function getFile(path) {
  return new Promise(function (ok, fail) {
    setTimeout(function () { fail(new Error('сайт не отвечает')); }, 15000);
    fetch(path).then(function (r) {
      // offline, the game's own page may come back instead of the file
      if (!r.ok || (r.headers.get('content-type') || '').indexOf('html') >= 0) throw new Error('файл не загрузился');
      ok(r);
    }).catch(fail);
  });
}
function loadMine() {                     // -> { errors: [...] }, updates `mine`
  return getFile('levels/list.json').then(function (r) { return r.json(); }).then(function (files) {
    files = files.filter(function (f) { return /\.(txt|png|jpe?g|webp|gif)$/i.test(f); })
      .sort(function (a, b) { return a.localeCompare(b, 'ru', { numeric: true }); });
    return Promise.all(files.map(function (f) {
      var name = f.replace(/^.*\//, '').replace(/\.[^.]+$/, ''), path = 'levels/' + f.split('/').map(encodeURIComponent).join('/');
      return getFile(path).then(function (r) {
        if (/\.txt$/i.test(f)) return r.arrayBuffer().then(function (b) {
          var t;                          // old Windows editors save Russian text as windows-1251
          try { t = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { t = new TextDecoder('windows-1251').decode(b); }
          return parseText(t, name);
        });
        return r.blob().then(function (b) {
          return new Promise(function (ok, fail) {
            var img = new Image(), url = URL.createObjectURL(b);
            img.onload = function () { URL.revokeObjectURL(url); try { ok({ levels: [parseImage(img, name)], errors: [] }); } catch (e) { fail(e); } };
            img.onerror = function () { URL.revokeObjectURL(url); fail(new Error('картинка не открывается')); };
            img.src = url;
          });
        });
      }).catch(function (e) {
        return { levels: [], errors: [f + ': ' + e.message] };
      });
    }));
  }).then(function (res) {
    var errors = [], all = [];
    res.forEach(function (q) { all = all.concat(q.levels); errors = errors.concat(q.errors); });
    mine = all;
    try { localStorage.setItem(MINE_KEY, JSON.stringify(mine)); } catch (e) {}
    return errors;
  });
}

function mineKey(m) {                     // a level is recognised by its picture, so renaming keeps the "done" mark
  var h = m.W; for (var i = 0; i < m.g.length; i++) h = (Math.imul(h, 31) + m.g.charCodeAt(i)) | 0;
  return String(h >>> 0);
}
function mineLevel(i) {
  var m = mine[i], R = mulberry32(+mineKey(m)), cnt = {}, total = 0;
  var grid = m.g.split('').map(function (ch) { var c = LETTERS.indexOf(ch); if (c >= 0) { cnt[c] = (cnt[c] || 0) + 1; total++; } return c; });
  var sizes = total < 400 ? [10, 20, 20] : total < 900 ? [10, 20, 30, 30] : [20, 30, 40, 50, 50];
  return { mine: true, index: i, key: mineKey(m), title: m.title, W: m.W, H: m.H, grid: grid,
    pengs: makePengs(cnt, sizes, function (arr) { return arr[Math.floor(R() * arr.length)]; }) };
}

// ---------- game state ----------
var cv = document.getElementById('cv'), ctx = cv.getContext('2d');
var fcv = document.createElement('canvas'), fctx = fcv.getContext('2d');   // the ice field is drawn once, then only changed cells
var G = null, LY = null, paused = true, time = 0;

function startLevel(n) {                  // a number, or a level object from mineLevel()
  var lv = typeof n === 'object' ? n : genLevel(n);
  if (!lv.mine) { save.cur = n; persist(); }
  G = {
    lv: lv, W: lv.W, H: lv.H, P: 2 * lv.W + 2 * lv.H,
    grid: lv.grid.slice(), ghost: {}, left: 0,
    lanes: [], slots: [], belt: [], pending: [], shots: [], fx: [],
    state: 'play', endT: 0, moves: 0
  };
  G.grid.forEach(function (c) { if (c >= 0) G.left++; });
  for (var i = 0; i < NSLOTS; i++) G.slots.push(null);
  dealLanes();
  document.getElementById('lvl').textContent = lv.mine ? '' : levelName();
  layout();
  updateInfo();
}

// Statistics: save.st[key] = [rounds played, rounds won]. A round counts from its first penguin.
function statKey(lv) { return lv.mine ? lv.key : 'L' + lv.n; }      // keys of "my levels" are plain numbers
function countRound(k) {                  // k: 0 played, 1 won
  var key = statKey(G.lv), st = save.st = save.st || {};
  st[key] = st[key] || [0, 0]; st[key][k]++; persist();
}
function statLine() {
  var q = (save.st || {})[statKey(G.lv)] || [0, 0];
  return '<p class="small">Этот уровень: сыграно ' + q[0] + ', выиграно ' + q[1] + '</p>';
}

// "My levels" in random order, in circles: save.seen holds the levels already given in this circle,
// so nothing repeats until all have been played. Newly uploaded levels join the current circle.
// The level stays (save.rnd) until it is won or the player asks for another one.
function seenLevels() {                   // the first circle skips what was won before circles existed
  if (!save.seen) { save.seen = {}; for (var k in save.done || {}) save.seen[k] = 1; }
  return save.seen;
}
function leftInCircle() { var s = seenLevels(); return mine.filter(function (m) { return !s[mineKey(m)]; }).length; }
function startRandom(other) {
  if (!mine.length) { showMine(true); return; }
  var keys = mine.map(mineKey), i = other === true ? -1 : keys.indexOf(save.rnd);
  if (i >= 0 && G && G.lv.random && G.lv.key === save.rnd && G.state === 'play') { resume(); return; }   // still being played
  if (i < 0) {
    var last = G && G.lv.mine ? G.lv.key : '', all = range(mine.length);
    var seen = seenLevels(), left = all.filter(function (q) { return !seen[keys[q]] && keys[q] !== save.rnd; });
    if (!left.length) {                   // a new circle; it does not begin with the level just played
      save.seen = {};
      left = all.filter(function (q) { return keys[q] !== last && keys[q] !== save.rnd; });
      if (!left.length) left = all;
    }
    i = left[Math.floor(Math.random() * left.length)];
  }
  var lv = mineLevel(i);
  save.rnd = keys[i]; seenLevels()[keys[i]] = 1; persist();
  lv.random = true;
  startLevel(lv); resume();
}
function levelName() { return G.lv.mine ? 'Мой уровень' : 'Уровень ' + G.lv.n; }
function again() { startLevel(G.lv.mine ? G.lv : G.lv.n); resume(); }

// The order of penguins is new on every attempt (Math.random, not the level seed).
function dealLanes() {
  var lv = G.lv, best = null;
  for (var tries = 0; tries < 40; tries++) {
    var p = shuffle(lv.pengs.map(function (q) { return { color: q.color, ammo: q.ammo }; }), Math.random);
    var lanes = [];
    for (var i = 0; i < NLANES; i++) lanes.push([]);
    p.forEach(function (q, i) { lanes[i % NLANES].push(q); });
    best = lanes;
    var ok = lanes.some(function (l) { return l.length && canHitNow(l[0].color); });
    if (ok) break;
  }
  G.lanes = best.map(function (l) { return { q: l, shake: 0 }; });
}

function canHitNow(color) {
  for (var i = 0; i < G.P; i++) { var c = firstInLine(i); if (c >= 0 && G.grid[c] === color) return true; }
  return false;
}

// Perimeter cell i -> first block along its line (from the edge inwards).
function firstInLine(i) {
  var W = G.W, H = G.H, x, y, k;
  if (i < W) { x = i; for (y = H - 1; y >= 0; y--) { k = y * W + x; if (G.grid[k] >= 0) return k; } }
  else if (i < W + H) { y = H - 1 - (i - W); for (x = W - 1; x >= 0; x--) { k = y * W + x; if (G.grid[k] >= 0) return k; } }
  else if (i < 2 * W + H) { x = W - 1 - (i - W - H); for (y = 0; y < H; y++) { k = y * W + x; if (G.grid[k] >= 0) return k; } }
  else { y = i - (2 * W + H); for (x = 0; x < W; x++) { k = y * W + x; if (G.grid[k] >= 0) return k; } }
  return -1;
}

function entryFree() {
  var gap = LY.pr * 2.1 / LY.total;
  for (var i = 0; i < G.belt.length; i++) if (G.belt[i].u < gap) return false;
  return true;
}

function penguinsLeft() {
  var n = G.belt.length + G.pending.length;
  for (var i = 0; i < NLANES; i++) n += G.lanes[i].q.length;
  for (var j = 0; j < NSLOTS; j++) if (G.slots[j]) n++;
  return n;
}
function compactSlots() {           // parked penguins always move to the left, no gaps
  var a = G.slots.filter(function (p) { return p; });
  while (a.length < NSLOTS) a.push(null);
  G.slots = a;
}
function hasRoom() { return G.belt.length + G.pending.length < CAP; }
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
  compactSlots();
  enter(p);
}
function enter(p) {
  p.u = 0; p.next = 0; p.shake = 0; p.pop = 0;
  if (!G.pending.length && entryFree()) G.belt.push(p); else G.pending.push(p);
  if (++G.moves === 1) countRound(0);
  updateInfo();
}

function updateInfo() {
  if (!G) return;
  document.getElementById('beltInfo').textContent = 'Конвейер ' + (G.belt.length + G.pending.length) + '/' + CAP;
}

// ---------- simulation ----------
function update(dt) {
  var du = (penguinsLeft() <= CAP ? FINAL_SPEED : (SPEEDS[save.speed] || SPEEDS[0])) * LY.span * dt / LY.total;
  var changed = false;
  if (penguinsLeft() <= CAP) {      // endgame: the last penguins all go on the conveyor by themselves
    for (var si = 0; si < NSLOTS; si++) if (G.slots[si] && hasRoom()) { var sp = G.slots[si]; G.slots[si] = null; enter(sp); }
    compactSlots();
    for (var li = 0; li < NLANES; li++) while (G.lanes[li].q.length && hasRoom()) enter(G.lanes[li].q.shift());
  }
  while (G.pending.length && entryFree()) { G.belt.push(G.pending.shift()); }
  for (var b = 0; b < G.belt.length; b++) {
    var p = G.belt[b];
    p.u += du;
    while (p.next < G.P && p.u >= LY.cellU[p.next] && p.ammo > 0) { throwAt(p, p.next); p.next++; }
    if (p.ammo <= 0) {               // all snowballs thrown: penguin is done
      puff(beltPos(p.u), '#ffffff', 8);
      G.belt.splice(b--, 1); changed = true;
      continue;
    }
    if (p.u >= 1 && penguinsLeft() <= CAP) { p.u -= 1; p.next = 0; continue; }   // endgame: just keep going
    if (p.u >= 1) {                   // full lap with snowballs left -> waiting spot
      G.belt.splice(b--, 1); changed = true;
      var free = G.slots.indexOf(null);
      if (free < 0) { lose(p); return; }
      p.shake = 0; G.slots[free] = p;
    }
  }
  if (changed) updateInfo();
  if (G.left === 0 && G.shots.length === 0 && G.state === 'play') { G.state = 'won'; G.endT = 0.55; }
}

function cellRect(k) {
  var x = k % G.W, y = (k / G.W) | 0, cs = LY.cs;
  var R = LY.dpr, snap = function (v) { return Math.round(v * R) / R; };     // whole screen pixels, so no seams between blocks
  var x0 = snap(LY.fx + x * cs), y0 = snap(LY.fy + y * cs);
  return { x: x0, y: y0, w: snap(LY.fx + (x + 1) * cs) - x0, h: snap(LY.fy + (y + 1) * cs) - y0 };
}

function throwAt(p, i) {
  var k = firstInLine(i);
  if (k < 0 || G.grid[k] !== p.color) return;
  G.grid[k] = -1; G.ghost[k] = p.color; G.left--; p.ammo--; p.pop = 0.12;
  var r = cellRect(k);
  fctx.clearRect(r.x, r.y, r.w, r.h);
  var from = LY.pts[LY.cellPt[i]], to = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  var dist = Math.sqrt((to.x - from.x) * (to.x - from.x) + (to.y - from.y) * (to.y - from.y));
  G.shots.push({ from: from, to: to, k: k, color: p.color, t: 0, dur: 0.05 + dist / (LY.span * 2.5) });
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
  if (G.fx.length > 260) return;
  var cs = Math.max(LY.cs, 7);
  for (var i = 0; i < 5; i++) {
    var a = Math.random() * Math.PI * 2, v = cs * (2 + Math.random() * 4);
    G.fx.push({ x: pt.x, y: pt.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - cs * 2, g: cs * 14, life: 0.4 + Math.random() * 0.2,
      max: 0.6, size: cs * (0.2 + Math.random() * 0.2), col: PAL[color].c, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12, sq: true });
  }
  puff(pt, '#ffffff', 2);
}
function puff(pt, col, n) {
  var cs = Math.max(LY.cs, 7);
  for (var i = 0; i < n; i++) {
    var a = Math.random() * Math.PI * 2, v = cs * (1 + Math.random() * 2.5);
    G.fx.push({ x: pt.x, y: pt.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 0, life: 0.35 + Math.random() * 0.2, max: 0.55,
      size: cs * (0.12 + Math.random() * 0.12), col: col, rot: 0, vr: 0, sq: false });
  }
}

function lose(p) {
  G.state = 'lost';
  updateInfo();
  showLose();
}
function win() {
  var n = G.lv.n;
  if (G.lv.mine) { save.done = save.done || {}; save.done[G.lv.key] = 1; seenLevels()[G.lv.key] = 1; if (save.rnd === G.lv.key) save.rnd = ''; }
  else if (n >= save.max) save.max = n + 1;
  countRound(1);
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
  fcv.width = cv.width; fcv.height = cv.height;
  fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // hats in the queues and on the parking spots are the same size ("M": radius 26)
  var laneR = Math.min(26, ((w - 16) / NSLOTS - 6 - 8) / 2, h * 0.034);
  var laneH = laneR * 8 + 40;
  var ss = laneR * 2 + 8;
  var slotH = ss + 18;
  var fh = h - laneH - slotH - 10;
  var B = 36, cs = 10;
  for (var pass = 0; pass < 2; pass++) {
    cs = Math.min((w - 2 * (B + 4) - 8) / G.W, (fh - 2 * (B + 4)) / G.H);
    cs = Math.max(4, cs);
    B = clamp(cs * 1.75, 44, 52);
  }
  var off = 4 + B / 2;
  var fx = Math.round((w - G.W * cs) / 2), fy = Math.round(8 + B + 4 + (fh - 2 * (B + 4) - G.H * cs) / 2);
  var fieldBottom = fy + G.H * cs + 4 + B;
  var slotY = fieldBottom + 10 + ss / 2;
  var sgap = 6, slotX = [], sx0 = (w - NSLOTS * ss - (NSLOTS - 1) * sgap) / 2;
  for (var i = 0; i < NSLOTS; i++) slotX.push(sx0 + ss / 2 + i * (ss + sgap));
  var laneY = slotY + ss / 2 + 14 + laneR;
  var laneX = [], lsp = laneR * 2 + 12;
  for (var j = 0; j < NLANES; j++) laneX.push(w / 2 + (j - (NLANES - 1) / 2) * lsp);
  var used = laneY + laneR * 7 + 40, extra = Math.max(0, h - used);
  fy += Math.round(extra * 0.35); slotY += extra * 0.55; laneY += extra * 0.7;
  LY = { w: w, h: h, dpr: dpr, cs: cs, B: B, off: off, fx: fx, fy: fy, ss: ss, slotX: slotX, slotY: slotY, laneR: laneR, laneX: laneX, laneY: laneY,
    lsp: lsp, pr: laneR /* conveyor hats: same size as in the queues */, span: (G.W + G.H) * cs / 2 };
  buildPath();
  drawField();
}

// The conveyor is one closed path: corner, bottom cells, corner, right cells, corner, top, corner, left, back to start.
// Penguins move along it at the same speed everywhere (corners included).
function cellCenter(i) {
  var W = G.W, H = G.H, cs = LY.cs, o = LY.off;
  if (i < W) return { x: LY.fx + (i + 0.5) * cs, y: LY.fy + H * cs + o };
  if (i < W + H) return { x: LY.fx + W * cs + o, y: LY.fy + (H - 1 - (i - W) + 0.5) * cs };
  if (i < 2 * W + H) return { x: LY.fx + (W - 1 - (i - W - H) + 0.5) * cs, y: LY.fy - o };
  return { x: LY.fx - o, y: LY.fy + (i - 2 * W - H + 0.5) * cs };
}
function buildPath() {
  var W = G.W, H = G.H, o = LY.off;
  var l = LY.fx - o, r = LY.fx + W * LY.cs + o, t = LY.fy - o, b = LY.fy + H * LY.cs + o;
  var pts = [{ x: l, y: b }], cellPt = [];
  for (var i = 0; i < G.P; i++) {
    if (i === W) pts.push({ x: r, y: b });
    if (i === W + H) pts.push({ x: r, y: t });
    if (i === 2 * W + H) pts.push({ x: l, y: t });
    cellPt.push(pts.length); pts.push(cellCenter(i));
  }
  pts.push({ x: l, y: b });
  var cum = [0];
  for (var k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.sqrt(Math.pow(pts[k].x - pts[k - 1].x, 2) + Math.pow(pts[k].y - pts[k - 1].y, 2)));
  var total = cum[cum.length - 1];
  LY.pts = pts; LY.cum = cum; LY.total = total; LY.cellPt = cellPt;
  LY.cellU = cellPt.map(function (pi) { return cum[pi] / total; });
}
function beltPos(u) {
  var s = clamp(u, 0, 1) * LY.total, cum = LY.cum, lo = 0, hi = cum.length - 1;
  while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (cum[mid] <= s) lo = mid; else hi = mid; }
  var a = LY.pts[lo], b = LY.pts[hi], seg = cum[hi] - cum[lo], f = seg > 0 ? (s - cum[lo]) / seg : 0;
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
}

// ---------- drawing ----------
function rrect(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
  c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r);
  c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
}
function ellipse(x, y, rx, ry, col) {
  ctx.beginPath(); ctx.save(); ctx.translate(x, y); ctx.scale(rx, ry); ctx.arc(0, 0, 1, 0, Math.PI * 2); ctx.restore();
  ctx.fillStyle = col; ctx.fill();
}

function drawBlock(c, k, color) {
  var p = PAL[color], r = cellRect(k), x = r.x, y = r.y, w = r.w, h = r.h;
  if (save.blocks) {                                    // 1: one-pixel gaps, 2: no gaps
    var px = 1 / LY.dpr, gap = save.blocks === 1 ? px : 0, u = Math.max(1, Math.round(LY.cs / 14 * LY.dpr)) * px;
    c.fillStyle = p.c; c.fillRect(x, y, w - gap, h - gap);
    c.globalAlpha = gap ? 0.6 : 0.45;
    c.fillStyle = p.d; c.fillRect(x, y + h - gap - u, w - gap, u);
    if (!gap) c.fillRect(x + w - u, y, u, h - u);
    c.globalAlpha = 0.6;
    c.fillStyle = p.l; c.fillRect(x + u, y + u, w - gap - 2 * u, Math.max(u, h * 0.16));
    c.globalAlpha = 1;
    return;
  }
  if (LY.cs < 11) {                                     // small cells: simple and fast
    c.fillStyle = p.d; c.fillRect(x + 0.5, y + 0.5, w - 1, h - 1);
    c.fillStyle = p.c; c.fillRect(x + 0.5, y + 0.5, w - 1, h - 1.6);
    c.fillStyle = p.l; c.fillRect(x + 1.2, y + 1.2, w - 2.4, Math.max(1, h * 0.25));
    return;
  }
  rrect(c, x + 1, y + 1, w - 2, h - 2, w * 0.2);
  c.fillStyle = p.c; c.fill();
  c.lineWidth = 1; c.strokeStyle = p.d; c.stroke();
  c.globalAlpha = 0.55;
  rrect(c, x + 2.5, y + 2.5, w - 5, h * 0.38, w * 0.15);
  c.fillStyle = p.l; c.fill();
  c.globalAlpha = 0.9;
  c.fillStyle = '#fff';
  c.fillRect(x + w * 0.22, y + h * 0.2, w * 0.2, Math.max(1, h * 0.09));
  c.globalAlpha = 1;
}
function drawField() {
  fctx.clearRect(0, 0, LY.w, LY.h);
  for (var k = 0; k < G.grid.length; k++) if (G.grid[k] >= 0) drawBlock(fctx, k, G.grid[k]);
}

function circle(x, y, r, fill) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); }
function pompom(x, y, r) {
  circle(x, y, r, '#ffffff');
  for (var k = 0; k < 7; k++) { var a = k * 2.4; circle(x + Math.cos(a) * r * 0.45, y + Math.sin(a) * r * 0.45, r * 0.16, 'rgba(160,175,190,.45)'); }
  ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(0,0,0,.15)'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
}
// A penguin seen from above: knitted hat in its colour, pompom, white number with a black outline.
function drawHat(x, y, r, color, ammo, alpha) {
  var p = PAL[color];
  ctx.globalAlpha = 0.35 * (alpha == null ? 1 : alpha); circle(x + r * 0.08, y + r * 0.12, r * 1.02, '#000');
  ctx.globalAlpha = alpha == null ? 1 : alpha;
  circle(x, y, r, p.d);
  circle(x, y, r * 0.82, p.c);
  ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.lineWidth = Math.max(1, r * 0.05);
  ctx.beginPath();
  for (var k = 0; k < 12; k++) {
    var a = k * Math.PI / 6;
    ctx.moveTo(x + Math.cos(a) * r * 0.3, y + Math.sin(a) * r * 0.3); ctx.lineTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
  }
  ctx.stroke();
  pompom(x, y - r * 0.78, r * 0.3);
  var fs = Math.max(9, r * 0.8);
  ctx.font = '900 ' + fs + 'px system-ui,"Segoe UI",sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(2.5, r * 0.15); ctx.strokeStyle = '#000';
  ctx.strokeText(String(ammo), x, y + r * 0.06);
  ctx.fillStyle = '#fff'; ctx.fillText(String(ammo), x, y + r * 0.06);
  ctx.globalAlpha = 1;
}
// Standing penguin, only as decoration beside the queues.
function drawPenguin(x, y, r, color, flip) {
  var p = PAL[color], sd = flip ? -1 : 1;
  ellipse(x, y + r * 1.05, r * 0.7, r * 0.12, 'rgba(0,0,0,.3)');
  ellipse(x - r * 0.3, y + r * 0.98, r * 0.24, r * 0.1, '#ff9d1c'); ellipse(x + r * 0.3, y + r * 0.98, r * 0.24, r * 0.1, '#ff9d1c');
  ellipse(x + sd * r * 0.62, y + r * 0.2, r * 0.16, r * 0.42, '#1f2633');
  ellipse(x, y + r * 0.15, r * 0.62, r * 0.88, '#1f2633');
  ellipse(x, y + r * 0.32, r * 0.44, r * 0.64, '#fff');
  ellipse(x - r * 0.18, y - r * 0.3, r * 0.1, r * 0.11, '#fff'); ellipse(x + r * 0.18, y - r * 0.3, r * 0.1, r * 0.11, '#fff');
  ellipse(x - r * 0.16, y - r * 0.29, r * 0.05, r * 0.06, '#111'); ellipse(x + r * 0.2, y - r * 0.29, r * 0.05, r * 0.06, '#111');
  ctx.beginPath(); ctx.moveTo(x - r * 0.12, y - r * 0.16); ctx.lineTo(x + r * 0.12, y - r * 0.16); ctx.lineTo(x, y); ctx.closePath(); ctx.fillStyle = '#ff9d1c'; ctx.fill();
  ctx.beginPath(); ctx.arc(x, y - r * 0.5, r * 0.46, Math.PI, 0); ctx.closePath(); ctx.fillStyle = p.c; ctx.fill();
  ctx.fillStyle = p.d; ctx.fillRect(x - r * 0.5, y - r * 0.55, r, r * 0.15);
  pompom(x, y - r * 0.98, r * 0.17);
  circle(x + sd * r * 0.75, y + r * 0.55, r * 0.17, '#fff');
}
function render() {
  if (!G || !LY) return;
  var w = LY.w, h = LY.h, cs = LY.cs, B = LY.B, o = LY.off;
  ctx.clearRect(0, 0, w, h);

  // conveyor track
  var left = LY.fx - o, top = LY.fy - o, rw = G.W * cs + 2 * o, rh = G.H * cs + 2 * o;
  rrect(ctx, left, top, rw, rh, B * 0.45);
  ctx.lineWidth = B; ctx.strokeStyle = '#6a737e'; ctx.stroke();
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,.18)';
  rrect(ctx, left - B / 2 + 1, top - B / 2 + 1, rw + B - 2, rh + B - 2, B * 0.8); ctx.stroke();
  if (ctx.setLineDash) {        // slow marks: they only show the direction
    ctx.save();
    var m = 14;
    ctx.setLineDash([m * 0.4, m * 0.6]);
    ctx.lineDashOffset = -((time * 8) % m);
    ctx.lineWidth = Math.max(2, B * 0.1); ctx.strokeStyle = 'rgba(255,255,255,.16)';
    ctx.beginPath();
    ctx.moveTo(left, top + rh); ctx.lineTo(left + rw, top + rh); ctx.lineTo(left + rw, top); ctx.lineTo(left, top); ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }
  var st = LY.pts[0];
  ctx.fillStyle = 'rgba(255,255,255,.55)';
  ctx.beginPath(); ctx.moveTo(st.x - B * 0.15, st.y - B * 0.28); ctx.lineTo(st.x + B * 0.2, st.y); ctx.lineTo(st.x - B * 0.15, st.y + B * 0.28); ctx.fill();

  // ice field
  rrect(ctx, LY.fx - 3, LY.fy - 3, G.W * cs + 6, G.H * cs + 6, 6);
  ctx.fillStyle = '#3e454e'; ctx.fill();
  ctx.drawImage(fcv, 0, 0, fcv.width, fcv.height, 0, 0, w, h);
  for (var gk in G.ghost) drawBlock(ctx, +gk, G.ghost[gk]);

  if (G.moves === 0 && !G.lv.mine && G.lv.n <= 2) {
    var cx = LY.fx + G.W * cs / 2, cy = LY.fy + G.H * cs / 2;
    ctx.fillStyle = 'rgba(22,50,79,.85)';
    rrect(ctx, LY.fx + 4, cy - 34, G.W * cs - 8, 68, 12); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 ' + Math.max(12, Math.min(16, G.W * cs / 20)) + 'px system-ui,sans-serif';
    ctx.fillText('Нажмите на пингвина внизу —', cx, cy - 11);
    ctx.fillText('он кидает снежки в свой цвет', cx, cy + 11);
  }

  // snowballs
  var sr = Math.max(3, Math.min(cs * 0.3, 6));
  G.shots.forEach(function (s) {
    var f = Math.min(1, s.t / s.dur), sx = s.from.x + (s.to.x - s.from.x) * f, sy = s.from.y + (s.to.y - s.from.y) * f;
    ellipse(sx, sy, sr, sr, '#ffffff');
    ctx.lineWidth = 1; ctx.strokeStyle = '#9cc7e8'; ctx.stroke();
  });

  var pr = LY.pr;
  G.belt.forEach(function (p) {
    var pos = beltPos(p.u), s = p.pop > 0 ? 1 + p.pop : 1;
    drawHat(pos.x, pos.y, pr * s, p.color, p.ammo);
  });
  if (G.pending.length) {
    var e0 = LY.pts[0];
    drawHat(e0.x, e0.y, pr * 0.8, G.pending[0].color, G.pending[0].ammo, 0.6);
  }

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
    rrect(ctx, sx - ss / 2, sy - ss / 2, ss, ss, ss * 0.25);
    ctx.fillStyle = p ? '#6a737e' : 'rgba(0,0,0,.16)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = full ? '#e8434b' : 'rgba(255,255,255,.18)'; ctx.stroke();
    if (p) {
      var shx = p.shake > 0 ? Math.sin(p.shake * 60) * 4 : 0;
      drawHat(sx + shx, sy, LY.laneR, p.color, p.ammo);
    }
  }

  // queues
  for (var li = 0; li < NLANES; li++) {
    var lane = G.lanes[li], lx = LY.laneX[li], ly = LY.laneY, r = LY.laneR;
    if (!lane.q.length) { ellipse(lx, ly, r, r, 'rgba(0,0,0,.12)'); continue; }
    var shk = lane.shake > 0 ? Math.sin(lane.shake * 60) * 5 : 0;
    for (var qi = Math.min(3, lane.q.length - 1); qi >= 1; qi--) {
      drawHat(lx, ly + qi * (2 * r + 6), r, lane.q[qi].color, lane.q[qi].ammo);
    }
    drawHat(lx + shk, ly, r, lane.q[0].color, lane.q[0].ammo);
    if (lane.q.length > 4) {
      ctx.fillStyle = '#e6eaee'; ctx.font = '700 12px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('+' + (lane.q.length - 4), lx, ly + 3 * (2 * r + 6) + r + 14);
    }
  }
  // decorative penguins beside the queues, so the theme stays visible
  var qx0 = LY.laneX[0] - LY.laneR, dpr0 = Math.min(28, (qx0 - 8) / 1.15);
  if (dpr0 >= 12) {
    var dy0 = LY.laneY + LY.laneR * 0.6;
    drawPenguin(dpr0 * 0.95 + 4, dy0 + dpr0, dpr0, 0, false);
    drawPenguin(LY.w - dpr0 * 0.95 - 4, dy0 + dpr0, dpr0, 1, true);
    drawPenguin(dpr0 * 0.95 + 4, dy0 + dpr0 * 3.6, dpr0 * 0.9, 11, false);
    drawPenguin(LY.w - dpr0 * 0.95 - 4, dy0 + dpr0 * 3.6, dpr0 * 0.9, 6, true);
  }
}

// ---------- input ----------
function onPointer(e) {
  if (!G || !LY) return;
  var rect = cv.getBoundingClientRect(), x = e.clientX - rect.left, y = e.clientY - rect.top;
  var ss = LY.ss;
  for (var i = 0; i < NSLOTS; i++) {
    if (Math.abs(x - LY.slotX[i]) <= ss / 2 + 3 && Math.abs(y - LY.slotY) <= ss / 2 + 4) { sendSlot(i); return; }
  }
  if (y > LY.slotY + ss / 2 + 4) {
    for (var j = 0; j < NLANES; j++) if (Math.abs(x - LY.laneX[j]) <= LY.lsp / 2) { sendLane(j); return; }
  }
}
if (window.PointerEvent) cv.addEventListener('pointerdown', onPointer);
else cv.addEventListener('mousedown', onPointer);

document.addEventListener('keydown', function (e) {
  if (e.key >= '1' && e.key <= '4') sendLane(+e.key - 1);
  else if (e.key === ' ' || e.key === 'Escape') { e.preventDefault(); if (paused) { if (G && G.state === 'play') resume(); } else showPause(); }
  else if (e.key === 'r' || e.key === 'R' || e.key === 'к' || e.key === 'К') { if (G) again(); }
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
  show('<div class="big">🐧</div><h2>Снежки</h2><p>' + esc(G && G.state === 'play' && G.moves ? levelName() : 'Уровень ' + save.cur) + '</p>' +
    '<button class="btn main" id="b1">' + (G && G.state === 'play' && G.moves ? 'Продолжить' : 'Играть') + '</button>' +
    (mine.length ? '<button class="btn" id="b6">Мои вперемешку</button>' : '') +
    '<button class="btn" id="b2">Уровни</button><button class="btn" id="b5">Мои уровни</button><button class="btn" id="b3">Настройки</button>' +
    '<button class="btn" id="b4">Как играть</button>', {
    b1: function () { if (!G || G.state !== 'play' || (G.lv.mine && !G.moves)) startLevel(save.cur); resume(); },
    b2: function () { showLevels(); },
    b5: function () { showMine(true); },
    b6: function () { startRandom(); loadMine().catch(function () {}); },   // newly uploaded levels join from the next one
    b3: function () { showSettings(showMenu); },
    b4: function () { showHelp(); }
  });
}
function otherBtn() { return G.lv.random && mine.length > 1 ? '<button class="btn" id="b9">Другой уровень</button>' : ''; }
function showPause() {
  if (!G) return;
  show('<h2>Пауза</h2><p>' + esc(levelName()) + '</p>' + statLine() + '<button class="btn main" id="b1">Продолжить</button>' +
    '<button class="btn" id="b2">Начать заново</button>' + otherBtn() + '<button class="btn" id="b3">Меню</button>', {
    b9: function () { startRandom(true); }, b1: resume, b2: function () { again(); }, b3: showMenu
  });
}
function showWin() {
  if (G.lv.random) {
    var rest = leftInCircle();
    show('<div class="big">🎉</div><h2>Пройдено!</h2>' + statLine() +
      '<p>' + (rest ? 'До конца круга осталось уровней: ' + rest : 'Круг закончен, все уровни сыграны! Дальше начнётся новый.') + '</p>' +
      '<button class="btn main" id="b1">Следующий</button><button class="btn" id="b2">Меню</button>', { b1: startRandom, b2: showMenu });
    return;
  }
  if (G.lv.mine) {
    var nx = mine.map(mineKey).indexOf(G.lv.key) + 1, more = nx < mine.length;
    show('<div class="big">🎉</div><h2>Пройдено!</h2><p>Все льдинки разбиты.</p>' + statLine() +
      (more ? '<button class="btn main" id="b1">Следующий</button>' : '') +
      '<button class="btn" id="b2">Мои уровни</button>', {
      b1: function () { startLevel(mineLevel(nx)); resume(); }, b2: function () { showMine(false); }
    });
    return;
  }
  var n = G.lv.n;
  show('<div class="big">🎉</div><h2>Уровень ' + n + ' пройден!</h2><p>Все льдинки разбиты.</p>' + statLine() +
    '<button class="btn main" id="b1">Уровень ' + (n + 1) + '</button><button class="btn" id="b2">Меню</button>', {
    b1: function () { startLevel(n + 1); resume(); }, b2: showMenu
  });
}
function showLose() {
  show('<div class="big">🥶</div><h2>Нет места</h2><p>Все места ожидания заняты, а пингвину со снежками некуда встать.</p>' + statLine() +
    '<button class="btn main" id="b1">Ещё раз</button>' + otherBtn() + '<button class="btn" id="b2">Меню</button>', {
    b9: function () { startRandom(true); },
    b1: function () { again(); }, b2: showMenu
  });
}
function showHelp() {
  show('<h2>Как играть</h2><p style="text-align:left">Нажмите на пингвина в очереди — он встанет на конвейер и поедет вокруг поля. ' +
    'По пути он кидает снежки в <b>первую</b> льдинку на своей линии, но только если она его цвета. Число на животе — сколько у него снежков.</p>' +
    '<p style="text-align:left">Если после круга снежки остались, пингвин встаёт на место ожидания — нажмите на него, чтобы отправить снова. ' +
    'Мест всего ' + NSLOTS + ': если пингвину некуда встать, уровень проигран. На конвейере одновременно не больше ' + CAP + ' пингвинов.</p>' +
    '<p class="small" style="text-align:left">На компьютере: клавиши 1–4 — очереди, пробел — пауза, R — заново.</p>' +
    '<button class="btn main" id="b1">Понятно</button>', { b1: showMenu });
}
function showSettings(back) {
  var chips = function (names, key) {
    return '<div class="chips">' + names.map(function (nm, i) {
      return '<button class="chip' + ((save[key] || 0) === i ? ' on' : '') + '" data-k="' + key + '" data-s="' + i + '">' + nm + '</button>';
    }).join('') + '</div>';
  };
  show('<h2>Настройки</h2><p>Скорость конвейера</p>' + chips(SPEED_NAMES, 'speed') + '<p>Щели между льдинками</p>' + chips(BLOCK_NAMES, 'blocks') +
    '<canvas id="bprev" style="display:block;margin:10px auto 14px"></canvas><button class="btn main" id="b1">Готово</button>', { b1: back });
  Array.prototype.forEach.call(card.querySelectorAll('.chip'), function (b) {
    b.onclick = function () { save[b.getAttribute('data-k')] = +b.getAttribute('data-s'); persist(); if (G) drawField(); showSettings(back); };
  });
  blockPreview(document.getElementById('bprev'));
}
function blockPreview(el) {               // a piece of a field in the chosen style, drawn by the game itself
  var n = 24, m = 9, cs = 8, g0 = G, l0 = LY, R = window.devicePixelRatio || 1, c = el.getContext('2d');
  el.width = Math.round(n * cs * R); el.height = Math.round(m * cs * R);
  el.style.width = n * cs + 'px'; el.style.height = m * cs + 'px'; el.style.background = '#3e454e';
  c.setTransform(R, 0, 0, R, 0, 0);
  G = { W: n }; LY = { fx: 0, fy: 0, cs: cs, dpr: R };
  try {
    for (var k = 0; k < n * m; k++) {
      var x = k % n, y = (k / n) | 0, d = Math.abs(x - 11.5) / 2 + Math.abs(y - 4);
      drawBlock(c, k, d < 2 ? 3 : d < 4 ? 0 : y > 6 ? 2 : x < 4 ? 8 : 14);
    }
  } finally { G = g0; LY = l0; }
}
function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
function thumb(m) {                       // small picture of a level
  var c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = m.W; c.height = m.H;
  for (var i = 0; i < m.g.length; i++) { var q = LETTERS.indexOf(m.g.charAt(i)); if (q >= 0) { x.fillStyle = PAL[q].c; x.fillRect(i % m.W, (i / m.W) | 0, 1, 1); } }
  return c.toDataURL();
}
var minePage = -1;
var mineNote = '', mineErrors = [], mineBusy = false;
function showMine(refresh) {              // refresh: also look for new files; the page is redrawn when they arrive
  if (refresh) checkMine();
  var note = mineNote, errors = mineErrors, done = save.done || {}, keys = mine.map(mineKey), nDone = keys.filter(function (k) { return done[k]; }).length;
  var cur = G && G.lv.mine && G.state === 'play' ? G.lv.key : save.rnd;        // the level being played
  // 4 pictures in a row, as many rows as fit on the screen without scrolling
  var per = 4 * clamp(Math.floor((ov.clientHeight || window.innerHeight) / 90 - 4.5), 2, 6), pages = Math.max(1, Math.ceil(mine.length / per));
  if (minePage < 0) minePage = Math.floor(Math.max(0, keys.indexOf(cur)) / per);
  minePage = clamp(minePage, 0, pages - 1);
  var tiles = '', st = save.st || {}, sum = [0, 0];
  keys.forEach(function (k, i) { if (st[k] && keys.indexOf(k) === i) { sum[0] += st[k][0]; sum[1] += st[k][1]; } });
  for (var i = minePage * per; i < Math.min(mine.length, (minePage + 1) * per); i++) {
    var ok = done[keys[i]], q = st[keys[i]];
    tiles += '<button data-i="' + i + '" class="' + (keys[i] === cur ? 'cur' : '') + '" aria-label="Уровень ' + (i + 1) + (ok ? ', пройден' : '') + (q ? ', выиграно ' + q[1] + ' из ' + q[0] : '') + '">' +
      '<span><img alt="" src="' + thumb(mine[i]) + '">' + (ok ? '<i>✓</i>' : '') + '</span><b>' + (q ? q[1] + ' / ' + q[0] : '–') + '</b></button>';
  }
  show('<h2>Мои уровни</h2><p class="small">' + esc(note || (mine.length || !mineBusy ? 'Пройдено: ' + nDone + ' из ' + mine.length : 'Загружаю…')) +
    (mine.length ? '<br>Раундов: выиграно ' + sum[1] + ' / сыграно ' + sum[0] : '') + '</p>' +
    (errors.length ? '<p class="errs">' + errors.map(esc).join('<br>') + '</p>' : '') +
    (mine.length ? '<button class="btn main" id="b3">Играть вперемешку</button>' : '') +
    '<div class="mine">' + tiles + '</div>' +
    (pages > 1 ? '<div class="pager"><button id="pp" aria-label="Назад"' + (minePage === 0 ? ' disabled' : '') + '>‹</button><span>' + (minePage + 1) + ' из ' + pages +
      '</span><button id="pn" aria-label="Вперёд"' + (minePage === pages - 1 ? ' disabled' : '') + '>›</button></div>' : '') +
    (note || errors.length ? '<button class="btn" id="b2">Проверить ещё раз</button>' : '') + '<button class="btn" id="b1">Меню</button>', {
    b1: showMenu, b2: function () { showMine(true); }, b3: function () { startRandom(); },
    pp: function () { minePage--; showMine(false); }, pn: function () { minePage++; showMine(false); }
  });
  Array.prototype.forEach.call(card.querySelectorAll('.mine button'), function (b) {
    b.onclick = function () { startLevel(mineLevel(+b.getAttribute('data-i'))); resume(); };
  });
}
function checkMine() {
  mineNote = ''; mineErrors = [];
  if (mineBusy) return;
  mineBusy = true;
  var end = function (note, errors) {
    mineBusy = false; mineNote = note; mineErrors = errors;
    if (ov.className === 'on' && card.querySelector('.mine')) showMine(false);
  };
  loadMine().then(function (errs) { end(mine.length ? '' : 'Пока пусто. Загрузите файл в папку levels на GitHub.', errs); },
    function () { end('Не удалось проверить новые: нет связи с сайтом.', []); });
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
document.getElementById('restartBtn').onclick = function () { if (G) again(); };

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
window.__snezhki = { genLevel: genLevel, update: update, stepFx: stepFx, sendLane: sendLane, sendSlot: sendSlot, firstInLine: firstInLine,
  resume: resume, get G() { return G; }, startLevel: startLevel, save: save, parseText: parseText, loadMine: loadMine, startRandom: startRandom, mineLevel: mineLevel, get mine() { return mine; } };
})();
