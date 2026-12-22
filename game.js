/* Glow Cave - a lantern-light survival game. Plain JS, no build step. */
(function () {
'use strict';

// ---------------------------------------------------------------- setup
var FONT = '"Courier New", Courier, monospace';
var cvs = document.getElementById('game');
var ctx = cvs && cvs.getContext('2d');
if (!ctx) throw new Error('This browser could not create a drawing canvas (2D canvas unavailable).');
function mk(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
var buf = mk(16, 16), b = buf.getContext('2d');
var dark = mk(16, 16), dk = dark.getContext('2d');
var params = new URLSearchParams(location.search);
var isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
var W = 0, H = 0, DPR = 1, S = 2, BW = 0, BH = 0, U = 1;
var SAFE = { t: 0, r: 0, b: 0, l: 0 };
var safeProbe = document.getElementById('safe');

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 3);
  W = window.innerWidth; H = window.innerHeight;
  cvs.width = Math.max(1, Math.floor(W * DPR));
  cvs.height = Math.max(1, Math.floor(H * DPR));
  cvs.style.width = W + 'px'; cvs.style.height = H + 'px';
  var shortSide = Math.min(cvs.width, cvs.height);
  S = Math.max(1, Math.floor(shortSide / 240));
  BW = Math.ceil(cvs.width / S); BH = Math.ceil(cvs.height / S);
  buf.width = BW; buf.height = BH; dark.width = BW; dark.height = BH;
  U = DPR * Math.max(0.72, Math.min(2.2, Math.min(W, H) / 430));
  if (safeProbe) {
    var cs = getComputedStyle(safeProbe);
    SAFE = {
      t: (parseFloat(cs.paddingTop) || 0) * DPR, r: (parseFloat(cs.paddingRight) || 0) * DPR,
      b: (parseFloat(cs.paddingBottom) || 0) * DPR, l: (parseFloat(cs.paddingLeft) || 0) * DPR
    };
  }
}

// ---------------------------------------------------------------- utils
function rand(a, b2) { return a + Math.random() * (b2 - a); }
function clamp(v, a, b2) { return v < a ? a : v > b2 ? b2 : v; }
function hash(x, y) {
  var h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function fmtTime(t) {
  t = Math.max(0, Math.floor(t));
  var m = Math.floor(t / 60), s = t % 60;
  return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
}
var MEM = {}, LS = (function () { try { var s = window.localStorage; if (s) { s.getItem('glowcave.probe'); return s; } } catch (e) {} return null; })();
function store(k, v) { var s = JSON.stringify(v); MEM[k] = s; if (LS) { try { LS.setItem('glowcave.' + k, s); } catch (e) {} } }
function load(k, d) { try { var v = LS ? LS.getItem('glowcave.' + k) : (k in MEM ? MEM[k] : null); if (v === null || v === undefined) v = k in MEM ? MEM[k] : null; if (v === null || v === undefined) return d; var p = JSON.parse(v); if (p === null || p === undefined) return d; if (d && typeof d === 'object' && !Array.isArray(d) && (typeof p !== 'object' || p === null || Array.isArray(p))) return d; return p; } catch (e) { return d; } }
// player options (settings screen). shake: 1 full, 0.5 low, 0 off. motion: reduce motion (no shake, fades or pops). nums: damage numbers on foes.
var OPT = (function () { var d = { shake: 1, motion: false, nums: true, fx: 1 }, o, k; try { if (isTouch || Math.min(screen.width || 9999, screen.height || 9999) < 600) d.fx = 0.5; } catch (e) {} try { d.motion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) {} o = load('opts', {}); for (k in o) if (k in d) d[k] = o[k]; return d; })();
function saveOpts() { store('opts', OPT); }
function fxLo() { return OPT.fx < 1; } // v19: EFFECTS Low trims the costlier presentation extras (never gameplay)
var canFull = !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen), fullReq = false;
function isFull() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
function toggleFull() {
  try {
    if (isFull()) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
    var el = document.documentElement, rq = el.requestFullscreen || el.webkitRequestFullscreen;
    if (rq) { var p = rq.call(el, { navigationUI: 'hide' }); if (p && p.catch) p.catch(function () {}); }
  } catch (e) {}
}

// ---------------------------------------------------------------- sprites
function sprite(rows, pal) {
  var h = rows.length, w = 0, i, j;
  for (j = 0; j < h; j++) w = Math.max(w, rows[j].length);
  var c = mk(w, h), x = c.getContext('2d');
  for (j = 0; j < h; j++) for (i = 0; i < rows[j].length; i++) {
    var col = pal[rows[j][i]];
    if (col) { x.fillStyle = col; x.fillRect(i, j, 1, 1); }
  }
  return c;
}
function silhouette(c, col) {
  var o = mk(c.width, c.height), x = o.getContext('2d');
  x.drawImage(c, 0, 0);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = col; x.fillRect(0, 0, o.width, o.height);
  return o;
}
function flipped(c) {
  var o = mk(c.width, c.height), x = o.getContext('2d');
  x.translate(c.width, 0); x.scale(-1, 1); x.drawImage(c, 0, 0);
  return o;
}
function outlined(c) {
  var o = mk(c.width + 2, c.height + 2), x = o.getContext('2d'), s = silhouette(c, '#0b0714');
  x.drawImage(s, 0, 1); x.drawImage(s, 2, 1); x.drawImage(s, 1, 0); x.drawImage(s, 1, 2); x.drawImage(c, 1, 1);
  return o;
}
function withVariants(frames) {
  return {
    frames: frames, r: frames, l: frames.map(flipped),
    or: frames.map(outlined), ol: frames.map(function (f) { return outlined(flipped(f)); }),
    wr: frames.map(function (f) { return silhouette(f, '#ffffff'); }),
    wl: frames.map(function (f) { return silhouette(flipped(f), '#ffffff'); }),
    cr: frames.map(function (f) { return silhouette(f, '#80e8ff'); }),
    cl: frames.map(function (f) { return silhouette(flipped(f), '#80e8ff'); })
  };
}


// ---------------------------------------------------------------- v18 Blender art (glow-cave-art18: characters, enemies, environment, fx).
// Loaded from characters_atlas.js, enemies_atlas.js, environment_atlas.js and fx_atlas.js (window.GC_ART). Every procedural sprite stays as the
// fallback: if a slice is missing or fails, the v17 drawing is used for that slice. GlowCave.art(false) switches back to v17 art at run time.
var ART = { ok: false, on: true, err: null, S: {}, applied: {}, fails: {}, pf: null }, ARTC = {}, ARTSET = [], ARTMAP = typeof Map === 'function' ? new Map() : null, ARTGLOW = typeof Map === 'function' ? new Map() : null;
var artGlow = [], ofx = [], chestOpen = [], paura = null, ARTT = {}, ARTTSRC = {}, ARTWALL = null, PA = {}, ATINT = typeof Map === 'function' ? new Map() : null, ANIMC = {}, TANIM = {}, ARTVAR = {};
var WATERT = { wat: true, width: 16, height: 16 };
function artLoad() {
  try {
    var G = window.GC_ART; if (!G) { ART.err = 'art scripts missing'; return; }
    if (!ARTMAP || !ATINT) { ART.err = 'Map unsupported'; return; }
    var jobs = [];
    ['characters', 'enemies', 'environment', 'fx'].forEach(function (n) {
      var A = G[n]; if (!A || !A.image || !A.frames) { ART.fails[n] = 'missing'; return; }
      jobs.push([n, A.image, A.frames, A]);
      if (n === 'enemies' && A.image1x && A.frames1x) jobs.push(['enemies1x', A.image1x, A.frames1x, A]);
    });
    var left = jobs.length; if (!left) { ART.err = 'no art slices'; return; }
    jobs.forEach(function (j) {
      var im = new Image();
      im.onload = function () {
        try { if (im.naturalWidth) { var cv = mk(im.naturalWidth, im.naturalHeight); cv.getContext('2d').drawImage(im, 0, 0); ART.S[j[0]] = { img: cv, F: j[2], A: j[3].anims || {}, raw: j[3] }; } }
        catch (e) { ART.fails[j[0]] = String(e && e.message || e); }
        if (--left === 0) artApply();
      };
      im.onerror = function () { ART.fails[j[0]] = 'image failed to decode'; if (--left === 0) artApply(); };
      im.src = j[1];
    });
  } catch (e) { ART.err = String(e && e.message || e); }
}
function artOn() { return ART.ok && ART.on; }
// cut one atlas frame into its own canvas (cached). centre: pad so the anchor lands on the canvas centre, for drawSpriteSet.
function acut(sl, key, centre) {
  var ck = sl + '|' + key + (centre ? '|c' : ''), c = ARTC[ck]; if (c) return c;
  var S0 = ART.S[sl]; if (!S0) return null; var f = S0.F[key]; if (!f) return null;
  if (centre) {
    var hw = Math.ceil(Math.max(f.ax, f.w - f.ax)), hh = Math.ceil(Math.max(f.ay, f.h - f.ay));
    c = mk(hw * 2, hh * 2); c.getContext('2d').drawImage(S0.img, f.x, f.y, f.w, f.h, Math.round(hw - f.ax), Math.round(hh - f.ay), f.w, f.h); c.ax = hw; c.ay = hh;
  } else { c = mk(f.w, f.h); c.getContext('2d').drawImage(S0.img, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h); c.ax = f.ax; c.ay = f.ay; }
  c.f = f; ARTC[ck] = c; return c;
}
function aanim(sl, name, centre) {
  var ck = sl + '|' + name + (centre ? '|c' : ''); if (ck in ANIMC) return ANIMC[ck];
  var S0 = ART.S[sl], A = S0 && S0.A[name], out = null;
  if (A && A.frames && A.frames.length) {
    out = A.frames.map(function (k) { return acut(sl, k, centre); });
    if (out.some(function (q) { return !q; })) out = null; else { out.fps = A.fps || 8; out.loop = A.loop !== false; }
  }
  ANIMC[ck] = out; return out;
}
var FXC = {}, ENC = {}, CHC = {};
// per-name fast caches (same null-caching as aanim; slices load once)
function fxa(n) { var a = FXC[n]; return a !== undefined ? a : (FXC[n] = aanim('fx', n)); }
function ena(n) { var a = ENC[n]; return a !== undefined ? a : (ENC[n] = aanim('enemies1x', n)); }
function cha(n) { var a = CHC[n]; return a !== undefined ? a : (CHC[n] = aanim('characters', n)); }
function efr(k) { return acut('environment', k); }
function adraw(c, x, y) { if (c) b.drawImage(c, Math.round(x - c.ax), Math.round(y - c.ay)); }
function adrawS(c, x, y, s) { if (!c) return; var w = Math.round(c.width * s), h = Math.round(c.height * s); b.drawImage(c, Math.round(x - c.ax * s), Math.round(y - c.ay * s), w, h); }
function aframe(arr, t) { return arr[((Math.floor(t * arr.fps) % arr.length) + arr.length) % arr.length]; }
function adir(arr, ang) { var n = arr.length; return arr[((Math.round(ang / 6.2832 * n) % n) + n) % n]; }
function atint(c, col) {
  var m = ATINT.get(c); if (!m) { m = {}; ATINT.set(c, m); }
  var t = m[col];
  if (!t) {
    t = mk(c.width, c.height); var g = t.getContext('2d'); g.drawImage(c, 0, 0);
    g.globalCompositeOperation = 'multiply'; g.fillStyle = col; g.fillRect(0, 0, t.width, t.height);
    g.globalCompositeOperation = 'destination-in'; g.drawImage(c, 0, 0); t.ax = c.ax; t.ay = c.ay; m[col] = t;
  }
  return t;
}
function atintA(arr, col, key) { var k = key + '|' + col, a = TANIM[k]; if (!a) { a = TANIM[k] = arr.map(function (c) { return atint(c, col); }); a.fps = arr.fps; a.loop = arr.loop; } return a; }
// variants of an environment key (key_0, key_1, ...), picked by a hash
function artVar(prefix) { var v = ARTVAR[prefix]; if (v) return v; v = []; for (var i = 0; i < 16; i++) { var c = efr(prefix + '_' + i); if (!c) break; v.push(c); } return (ARTVAR[prefix] = v); }
function artMap(c) { return (c && artOn() && ARTMAP.get(c)) || c; }
function artGlowPush(img, x, y) { if (!artOn()) return; var g = ARTGLOW.get(img); if (g) artGlow.push({ img: g, x: x, y: y }); }
function artSet(obj, key, val) { if (!val) return; ARTSET.push([obj, key, obj[key]]); obj[key] = val; }
function artRevert() { for (var i = ARTSET.length - 1; i >= 0; i--) ARTSET[i][0][ARTSET[i][1]] = ARTSET[i][2]; ARTSET = []; }
function artPortrait(id) { var P = artOn() && PA[id]; return P && P.por ? P.por : null; }
function artApply() {
  artRevert();
  [['characters', artChars], ['enemies', artEnemies], ['environment', artEnv], ['fx', artFx]].forEach(function (s) {
    if (!ART.S[s[0]] || (s[0] === 'enemies' && !ART.S.enemies1x)) { ART.fails[s[0]] = ART.fails[s[0]] || 'not loaded'; return; }
    try { s[1](); ART.applied[s[0]] = true; } catch (e) { ART.applied[s[0]] = false; ART.fails[s[0]] = String(e && e.message || e); }
  });
  ART.ok = Object.keys(ART.applied).some(function (k) { return ART.applied[k]; });
  try { chunkCache.clear(); silCache = {}; if (MAPN && ENEMY_SPR.shade && typeof refreshShadeSprite === 'function' && ART.applied.characters) refreshShadeSprite(); } catch (e) {}
}
function artChars() {
  var n = 0;
  CHARS.forEach(function (c) {
    var id = c.id, idle = aanim('characters', id + '_idle', true), walk = aanim('characters', id + '_walk', true), hurt = aanim('characters', id + '_hurt', true), death = aanim('characters', id + '_death', true);
    if (!idle || !walk || !hurt || !death) return;
    PA[id] = PA[id] || { idle: withVariants(idle), walk: withVariants(walk), hurt: withVariants(hurt), death: withVariants(death), fi: idle.fps, fw: walk.fps, fd: death.fps, nd: death.length, por: acut('characters', id + '_portrait') };
    artSet(PLAYERS, id, PA[id].walk); n++;
  });
  if (!n) throw new Error('no character frames');
  v20ShadowArt();
}
function artEnemies() {
  var A = ART.S.enemies1x.A, n = 0, t;
  for (var name in A) {
    if (name.slice(-5) !== '_move') continue; t = name.slice(0, -5);
    if (!ENEMY_SPR[t] && !(ET && ET[t])) continue;
    var key = 'E|' + t, set = ARTC[key];
    if (!set) {
      var fr = aanim('enemies1x', name, true); if (!fr) continue;
      set = withVariants(fr); set.hiSrc = aanim('enemies', name, true); set.bake = fr[0].f.bake || 0;
      ['tele', 'atk'].forEach(function (k) { var a = aanim('enemies1x', t + '_' + k, true); if (a) { set[k] = withVariants(a); set[k].hiSrc = aanim('enemies', t + '_' + k, true); set[k].bake = set.bake; } });
      ARTC[key] = set;
    }
    artSet(ENEMY_SPR, t, set); n++;
  }
  if (!n) throw new Error('no enemy frames');
}
function artEnv() {
  var E = ART.S.environment, F = E.F, k, z;
  ARTT = {}; ARTTSRC = {};
  // walls: sample the wall textures in buildChunk
  ARTWALL = new Map();
  var texCache = {};
  function tex(name) { if (texCache[name]) return texCache[name]; var c = efr(name); if (!c) return null; var d = c.getContext('2d').getImageData(0, 0, c.width, c.height); return (texCache[name] = new Uint32Array(d.data.buffer.slice(0))); }
  for (k in ROCKPAL) {
    var wn = E.raw.walls && (E.raw.walls[k] || E.raw.walls[k.replace(/(_h|\d)$/, '')]); if (!wn) continue;
    var top = tex(wn.top), face = tex(wn.face); if (top && face && top.length >= 1024 && face.length >= 160) ARTWALL.set(ROCKPAL[k], { top: top, face: face });
  }
  // props: old canvas -> new canvas (+ glow layer)
  function m(old, key) { var c = F[key] && efr(key); if (!old || !c) return; ARTMAP.set(old, c); var g = F[key + '_glow'] && efr(key + '_glow'); if (g) ARTGLOW.set(c, g); }
  for (k in DECO) {
    var v = DECO[k];
    if (k === 'rocksZ') { for (z in v) v[z].forEach(function (o, i) { m(o, 'deco_rock_' + z + '_' + i); }); }
    else if (k === 'rocks') v.forEach(function (o, i) { m(o, 'deco_rock_hollow_' + i); });
    else if (Array.isArray(v)) v.forEach(function (o, i) { m(o, 'deco_' + k + '_' + i); });
    else m(v, 'deco_' + k);
  }
  MAPS.forEach(function (M, mi) {
    if (!mi) return; var Z = ZONES[M.id + '_h']; if (!Z || !Z.deco) return;
    Z.deco.forEach(function (d) { if (Array.isArray(d.img) && d.img.length === 4 && !ARTMAP.has(d.img[0])) d.img.forEach(function (o, i) { m(o, 'deco_rock_' + M.id + '_' + i); }); });
  });
  for (k in F) if (k.slice(-5) !== '_glow' && F[k + '_glow']) { var c0 = efr(k), g0 = efr(k + '_glow'); if (c0 && g0) ARTGLOW.set(c0, g0); }
  // quest objects, beacons, landmarks
  function q(obj, key, fk) { var c = efr(fk); if (!c) return; artSet(obj, key, c); var g = efr(fk + '_glow'); if (g) ARTGLOW.set(c, g); }
  for (k in QS) { if (Array.isArray(QS[k])) QS[k].forEach(function (o, i) { q(QS[k], i, 'q_' + k + '_' + i); }); else q(QS, k, 'q_' + k); }
  q(BEACON, 0, 'q_beacon_0'); q(BEACON, 1, 'q_beacon_1');
  ['crystal', 'statue', 'heart', 'anvil', 'star'].forEach(function (t) { q(LMIMG, t, 'lm_' + t); });
  if (!F.floor_hollow_0 && !F.wall_hollow_top) throw new Error('environment frames missing');
}
function artFx() { if (!fxa('spark') || !fxa('gem_s')) throw new Error('fx frames missing'); }
// floor tiles for a TILESZ key: the Blender set, with the old water slots kept as animated water
function artTiles(z) {
  var src = TILESZ[z]; if (ARTTSRC[z] === src && ARTT[z]) return ARTT[z];
  ARTTSRC[z] = src;
  var E = ART.S.environment, L = E && E.raw.sets && E.raw.sets[z];
  if (!L || !ART.applied.environment) return (ARTT[z] = src);
  var out = L.map(function (k) { return efr(k); });
  if (out.some(function (c) { return !c; })) return (ARTT[z] = src);
  var nw = 0; if (src) for (var i = 0; i < src.length; i++) if (src[i] && src[i].alt) nw++;
  if (nw && src) { var slots = Math.max(1, Math.round(nw / src.length * out.length)); for (var j = 0; j < slots; j++) out[(3 + j * 2) % out.length] = WATERT; }
  return (ARTT[z] = out);
}
function artWater() { var w = ART.applied.environment && aanim('environment', 'water'); return w ? aframe(w, realT) : null; }
// one-shot effects (hit sparks, puffs, bursts, slam dust, pickup pops)
function ofxAdd(a, x, y, o) {
  if (!a || !artOn()) return;
  o = o || {};
  if (o.cap) { var nAlive = 0; for (var i = 0; i < ofx.length; i++) if (ofx[i].g === o.cap) nAlive++; if (nAlive >= (o.max || 8)) return; }
  if (ofx.length > 90) ofx.shift();
  ofx.push({ a: a, x: x, y: y, t0: realT, g: o.cap || null, rise: o.rise || 0, s: o.s || 1 });
}
function ofxDraw(cx, cy) {
  for (var i = ofx.length - 1; i >= 0; i--) {
    var q = ofx[i], f = Math.floor((realT - q.t0) * q.a.fps);
    if (f >= q.a.length || f < 0 || realT - q.t0 > 4) { ofx.splice(i, 1); continue; }
    var u = (realT - q.t0) * q.a.fps / q.a.length;
    if (q.s !== 1) adrawS(q.a[f], q.x - cx, q.y - cy - q.rise * u, q.s); else adraw(q.a[f], q.x - cx, q.y - cy - q.rise * u);
  }
}
function artKill(e) {
  if (!artOn() || !ART.applied.enemies) return;
  var col = (ET[e.type] && ET[e.type].burst && ET[e.type].burst[0]) || '#ffffff', a = e.isBoss ? ena('fx_bossdeath') : ena('fx_puff');
  if (a) ofxAdd(atintA(a, col, e.isBoss ? 'bd' : 'puff'), e.x, e.y);
}
function artChoiceFx(c) {
  if (!artOn()) return;
  var evo = c && c.kind === 'evo';
  if (ART.applied.characters) { var a = cha(evo ? 'evolve' : 'levelup'); if (a) paura = { a: a, t0: realT }; }
  if (ART.applied.fx) ofxAdd(fxa(evo ? 'evo_burst' : 'levelup_burst'), player.x, player.y - 3);
}
function artPlayer(P, cx, cy) {
  var x = player.x - cx, y = player.y - cy, left = player.facing < 0, set, fr;
  if (state === 'dying') { set = P.death; fr = Math.min(P.nd - 1, Math.floor(stateT * P.fd)); ART.pf = null; drawSpriteSet(set, fr, x, y, left, false); return; }
  adraw(acut('characters', 'player_shadow'), x, y + 7); g19BeforePlayer(cx, cy);
  if (paura) { var pf2 = Math.floor((realT - paura.t0) * paura.a.fps); if (pf2 >= 0 && pf2 < paura.a.length) adraw(paura.a[pf2], x, y); else paura = null; }
  var hurtNow = player.hurtT !== undefined && realT - player.hurtT < 0.2 && player.inv > 0;
  if (hurtNow) { set = P.hurt; fr = 0; } else if (player.moving) { set = P.walk; fr = Math.floor(player.anim * P.fw); } else { set = P.idle; fr = Math.floor(realT * P.fi); }
  var blink = player.inv > 0 && !hurtNow && Math.floor(realT * 20) % 2 === 0;
  drawSpriteSet(set, fr, x, y, left, blink); g19AfterPlayer(x, y);
  ART.pf = set.r[fr % set.r.length].f;
}
function artLantern(cx, cy, sw) {
  var f = ART.pf, L = ART.applied.characters && cha('lantern');
  if (!f || f.hx === undefined || !L) return false;
  var hx = player.facing > 0 ? f.hx - f.ax : f.ax - f.hx, hy = f.hy - f.ay;
  adraw(aframe(L, realT), player.x - cx + hx, player.y - cy + hy + sw * 0.5);
  return true;
}
var RSET = { '#ffd070': 'gold', '#9ae8ff': 'frost', '#80e8ff': 'frost', '#ffb070': 'warm', '#ffb040': 'warm', '#ffd060': 'warm', '#fff0c0': 'warm', '#ffe070': 'warm', '#ffe080': 'warm', '#e0c0ff': 'violet', '#ff90ff': 'violet', '#c080ff': 'violet', '#80e0ff': 'violet' };
var RRAD = [6, 10, 16, 24, 32, 44, 58, 72, 96, 120];
function artRing(rg, cx, cy) {
  var set = RSET[rg.c]; if (!set) return false;
  if (set === 'gold' && weapons.pulse.lvl > MAXLV) set = 'solar';
  else if (set === 'frost' && weapons.frost.lvl > MAXLV) set = 'zero';
  else if (rg.c === '#ffb040' && rg.max > 100) set = 'solar';
  var top = set === 'warm' || set === 'violet' ? 72 : 120, best = 6, bd = 1e9;
  for (var i = 0; i < RRAD.length && RRAD[i] <= top; i++) { var d = Math.abs(RRAD[i] - rg.r); if (d < bd) { bd = d; best = RRAD[i]; } }
  var a = fxa('ring_' + set + '_r' + best); if (!a) return false;
  if (rg.r > top * 1.08) adrawS(a[0], rg.x - cx, rg.y - cy, rg.r / top); else adraw(a[0], rg.x - cx, rg.y - cy);
  return true;
}
function artNear(prefix, r, list) { var best = list[0], bd = 1e9; for (var i = 0; i < list.length; i++) { var d = Math.abs(list[i] - r); if (d < bd) { bd = d; best = list[i]; } } return fxa(prefix + best); }
var SHOTMAP = { '#d8ff50': 'spit', '#c0ff60': 'spit', '#a0e050': 'spit', '#ff60ff': 'magic', '#ff80ff': 'magic', '#d080ff': 'void', '#c080ff': 'void', '#80f0ff': 'ice', '#c0f0ff': 'ice', '#7ad8ff': 'ice', '#c8f4ff': 'ice', '#9ae8ff': 'ice', '#e0d8ff': 'ice', '#80ffe0': 'water', '#80f0f0': 'water', '#80ffd0': 'water', '#a0e8ff': 'water', '#ff9030': 'fire', '#ffa040': 'fire', '#ffb040': 'fire', '#ff7020': 'fire', '#ff80d0': 'spore' };
function artShot(ep, x, y) {
  var k = SHOTMAP[ep.col], a;
  if (k) a = ena('shot_' + k); else { a = ena('shot_orb'); if (a) a = atintA(a, ep.col || '#ff6060', 'orb'); }
  if (!a) return false;
  var c = aframe(a, realT + (ep.x % 1));
  if (k === 'fire') { b.save(); b.translate(x, y); b.rotate(Math.atan2(ep.vy || 0, ep.vx || 1)); b.drawImage(c, -Math.round(c.ax), -Math.round(c.ay)); b.restore(); }
  else adraw(c, x, y);
  return true;
}
function artRingT(x, y, r, col, ph) { var a = ART.applied.enemies && ena('tele_ring'); if (!a) return false; var c = atint(a[ph ? 1 : 0], col); var s = (2 * r) / c.width; adrawS(c, x, y, s); return true; }
function artStrip(c, x0, y0, x1, y1, stretch) {
  var L = Math.hypot(x1 - x0, y1 - y0); if (L < 1) return;
  b.save(); b.translate(Math.round(x0), Math.round(y0)); b.rotate(Math.atan2(y1 - y0, x1 - x0));
  if (stretch) { var s = L / 16; b.drawImage(c, -c.ax * s, -c.ay, c.width * s, c.height); }
  else { var step = c.width - c.ax - 2; for (var d = 0; d < L; d += step) { var w = Math.min(c.width, L - d + c.ax); if (w > 0) b.drawImage(c, 0, 0, w, c.height, d - c.ax, -c.ay, w, c.height); } }
  b.restore();
}
var ITEMFX = { magnet: 'pk_magnet', bomb: 'pk_bomb', freeze: 'pk_freeze', r_prism: 'relic_prism', r_tide: 'relic_tide', r_spore: 'relic_spore', r_ember: 'relic_ember', k_tide: 'key_tide', k_moss: 'key_moss', k_magma: 'key_magma', k_sigil: 'key_sigil' };
var BEAMFX = { r_prism: 'prism', r_tide: 'tide', r_spore: 'spore', r_ember: 'ember', k_tide: 'ktide', k_moss: 'moss', k_magma: 'magma', k_sigil: 'sigil' };

function artTileHaz(prefix, tx, ty) { if (!artOn() || !ART.applied.environment) return null; var v = artVar(prefix); return v.length ? v[Math.floor(hash(tx * 5 + 1, ty * 3 + 7) * v.length)] : null; }
function artHazIdle(h, x, y, ice) { var c = efr(ice ? 'haz_icemark' : 'haz_geyser_hole'); if (!c) return false; if (ice) { b.globalAlpha = 0.8; adrawS(c, x, y, h.r / 30); b.globalAlpha = 1; } else adraw(c, x, y); return true; }
function artHazErupt(h, x, y, ice) {
  if (ice) { var c = efr('haz_iceshatter'); if (!c) return false; adraw(c, x, y); artGlowPush(c, Math.round(x - c.ax), Math.round(y - c.ay)); return true; }
  var G2 = aanim('environment', 'geyser'); if (!G2) return false;
  var u = clamp(h.sT / 0.45, 0, 1), fr = G2[Math.min(G2.length - 1, Math.floor((1 - u) * G2.length))], hh = Math.max(1, Math.round(fr.height * u));
  b.drawImage(fr, 0, 0, fr.width, hh, Math.round(x - fr.ax), y - hh, fr.width, hh); return true;
}
function artRail(x, y, ex, ey) { var c = efr('haz_rail'); if (!c) return false; var L = 2 * Math.hypot(ex, ey); b.save(); b.translate(Math.round(x - ex), Math.round(y - ey)); b.rotate(Math.atan2(ey, ex)); for (var d = 0; d < L; d += c.width) { var w = Math.min(c.width, L - d); b.drawImage(c, 0, 0, w, c.height, d, -Math.round(c.ay), w, c.height); } b.restore(); return true; }
function artPit(h, x, y) { if (!ART.applied.environment) return false; var c = efr('haz_pit'); if (!c) return false; var s = h.r / 46; if (Math.abs(s - 1) < 0.05) { adraw(c, x, y); artGlowPush(c, Math.round(x - c.ax), Math.round(y - c.ay)); } else adrawS(c, x, y, s); return true; }
function artCrack(h, x, y) { if (!ART.applied.environment) return false; var c = efr('haz_collapse_' + (h.st === 1 ? 1 : h.st === 3 ? 2 : 0)); if (!c) return false; var s = h.r / 46; if (Math.abs(s - 1) < 0.05) { adraw(c, x, y); artGlowPush(c, Math.round(x - c.ax), Math.round(y - c.ay)); } else adrawS(c, x, y, s); return true; }
function artGatePosts(x0, y0, g, horiz) {
  if (!ART.applied.environment) return false;
  var P = efr(horiz ? 'gate_post_v' : 'gate_post_h'); if (!P) return false;
  var k, n;
  if (horiz) [x0 - 6, x0 + g.w - 2].forEach(function (px) { for (k = 0; k < g.h + 8; k += 16) { n = Math.min(16, g.h + 8 - k); b.drawImage(P, 0, 0, 8, n, px, y0 - 4 + k, 8, n); } });
  else [y0 - 6, y0 + g.h - 2].forEach(function (py) { for (k = 0; k < g.w + 8; k += 16) { n = Math.min(16, g.w + 8 - k); b.drawImage(P, 0, 0, n, 8, x0 - 4 + k, py, n, 8); } });
  return true;
}
function artGateBars(x0, y0, g, horiz) {
  if (!ART.applied.environment) return false;
  var B = efr(horiz ? 'gate_bars_h' : 'gate_bars_v'); if (!B) return false;
  var k, n;
  if (horiz) for (k = 0; k < g.w; k += 7) { n = Math.min(7, g.w - k); b.drawImage(B, 0, 0, n, B.height, x0 + k, y0, n, g.h); }
  else for (k = 0; k < g.h; k += 7) { n = Math.min(7, g.h - k); b.drawImage(B, 0, 0, B.width, n, x0, y0 + k, g.w, n); }
  return true;
}
function artBridge(S, L, grow, cx, cy) {
  if (!ART.applied.environment) return false;
  var c = efr('q_bridge'); if (!c) return false;
  var u0 = Math.max(0, S.cut), u1 = grow; if (u1 <= u0) return true;
  b.save(); b.translate(Math.round(S.ax + (S.bx - S.ax) * u0 - cx), Math.round(S.ay + (S.by - S.ay) * u0 - cy)); b.rotate(Math.atan2(S.by - S.ay, S.bx - S.ax));
  var LL = (u1 - u0) * L; for (var d = 0; d < LL; d += c.width) { var w = Math.min(c.width, LL - d); b.drawImage(c, 0, 0, w, c.height, d, -Math.round(c.ay), w, c.height); }
  b.restore(); return true;
}
function artSlag(C, L, w) {
  if (!ART.applied.environment) return false;
  var d, n;
  if (C.hot) {
    var A = aanim('environment', 'slag_hot'); if (!A) return false; var c = aframe(A, realT);
    b.fillStyle = '#3a1008'; b.fillRect(0, -w - 3, L, w * 2 + 6);
    for (d = 0; d < L; d += 16) { n = Math.min(16, L - d); b.drawImage(c, 0, 0, n, 16, d, -w, n, w * 2); }
    if (C.sw > 0 && Math.floor(realT * 10) % 2) { b.fillStyle = 'rgba(255,240,160,0.5)'; b.fillRect(0, -C.hw * 1.7, L, 2); b.fillRect(0, C.hw * 1.7 - 2, L, 2); }
  } else {
    var k = efr('slag_cool'); if (!k) return false;
    b.fillStyle = '#1a1210'; b.fillRect(0, -C.hw - 2, L, C.hw * 2 + 4);
    for (d = 0; d < L; d += 16) { n = Math.min(16, L - d); b.drawImage(k, 0, 0, n, 16, d, -C.hw, n, C.hw * 2); }
  }
  return true;
}

function rgb2hsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, h = 0, sat = 0, d = mx - mn;
  if (d > 0) {
    sat = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    if (mx === r) h = ((g - b) / d + (g < b ? 6 : 0)); else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
    h *= 60;
  }
  return [h, sat, l];
}
function hsl2rgb(h, sat, l) {
  h = ((h % 360) + 360) % 360 / 360;
  if (sat === 0) { var v = Math.round(l * 255); return [v, v, v]; }
  var q = l < 0.5 ? l * (1 + sat) : l + sat - l * sat, p2 = 2 * l - q;
  function f(t) { if (t < 0) t += 1; if (t > 1) t -= 1; if (t < 1 / 6) return p2 + (q - p2) * 6 * t; if (t < 1 / 2) return q; if (t < 2 / 3) return p2 + (q - p2) * (2 / 3 - t) * 6; return p2; }
  return [Math.round(f(h + 1 / 3) * 255), Math.round(f(h) * 255), Math.round(f(h - 1 / 3) * 255)];
}
function recolor(frames, dh, ds, dl, rng) {
  return frames.map(function (f) {
    var o = mk(f.width, f.height), x = o.getContext('2d');
    x.drawImage(f, 0, 0);
    var im = x.getImageData(0, 0, o.width, o.height), d = im.data;
    for (var i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      var hsl = rgb2hsl(d[i], d[i + 1], d[i + 2]);
      if (rng && (hsl[0] < rng[0] || hsl[0] > rng[1] || hsl[1] < 0.15)) continue;
      var rgb = hsl2rgb(hsl[0] + dh, clamp(hsl[1] * ds, 0, 1), clamp(hsl[2] * dl, 0, 1));
      d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2];
    }
    x.putImageData(im, 0, 0);
    return o;
  });
}
var PPAL = { k: '#140c1c', H: '#9a6ad0', h: '#62408f', s: '#f0c49a', e: '#140c1c', C: '#55418a', c: '#352860', b: '#d0983c', f: '#5a3424', l: '#241a30' };
var PTOP = [
  '....kkkk....',
  '...kHHHHk...',
  '..kHHhhhhk..',
  '..kHhssssk..',
  '..khhssesk..',
  '..khhssssk..',
  '...kkhhkk...',
  '..kCCcccck..',
  '.kCCcccccck.',
  '.kCcbbbbcck.',
  '.kCcccccck..',
  '..kcccccck..'
];
var PLAYER = withVariants([
  sprite(PTOP.concat(['...kl..lk...', '...kf..fk...']), PPAL),
  sprite(PTOP.concat(['..kl....lk..', '..kf....fk..']), PPAL),
  sprite(PTOP.concat(['....kllk....', '....kffk....']), PPAL)
]);
var PLAYERS = { wick: PLAYER };
PLAYERS.sparrow = withVariants(recolor(PLAYER.frames, 105, 1, 1, [225, 310]));
PLAYERS.ember = withVariants(recolor(PLAYER.frames, 95, 1.2, 1.05, [225, 310]));
PLAYERS.marrow = withVariants(recolor(PLAYER.frames, -75, 0.9, 1, [225, 310]));
PLAYERS.voltra = withVariants(recolor(PLAYER.frames, 150, 1.1, 1.1, [225, 310]));
(function () {
  var BASE = { k: '#140c1c', s: '#f0c49a', e: '#140c1c', b: '#d0983c', f: '#5a3424', l: '#241a30' };
  function mk3(top, extra) {
    var pal = {}, q; for (q in BASE) pal[q] = BASE[q]; for (q in extra) pal[q] = extra[q];
    var legs = [['...kl..lk...', '...kf..fk...'], ['..kl....lk..', '..kf....fk..'], ['....kllk....', '....kffk....']];
    return withVariants(legs.map(function (lg) { return sprite(top.concat(lg), pal); }));
  }
  PLAYERS.tarn = mk3([".k.kk..kk.k.", ".kkHHkkHHkk.", "..kHHHHHHk..", "..kyyyyyyk..", "..kssssssk..", "..kssesesk..", "...kssssk...", "..kGGGGGGk..", ".kGGggggGGk.", ".kGgbbbbgGk.", ".kGggggggGk.", "..kggggggk.."], { H: '#7a4a22', y: '#ffd040', G: '#3a9a48', g: '#2a6a34' });
  PLAYERS.rime = mk3([".....kk.....", "....kWWk....", "...kWWwWk...", ".kkkWWWWkkk.", "..kWssssWk..", "..kWsesesWk.", "..kWsssssWk.", "..kBBBBBBk..", ".kBBbbbbBBk.", ".kBbIIIIbBk.", ".kBBbbbbBBk.", "..kBBBBBBk.."], { W: '#e8f4ff', w: '#a8c8e8', B: '#3a6ab0', b: '#2a4a88', I: '#9ae8ff' });
  PLAYERS.quartz = mk3(["...kkkkkk...", "..kMMMMMMk..", ".kMMMMMMMMk.", ".kmGGmmGGmk.", ".kmmssssmmk.", "..kssssssk..", "...kssssk...", "..kQQQQQQk..", ".kQQqqqqQQk.", ".kQqddddqQk.", ".kQQqqqqQQk.", "..kqqqqqqk.."], { M: '#9aa0b8', m: '#5a5e72', G: '#40e0f0', Q: '#c04080', q: '#8a2a5a', d: '#ffd84a' });
  PLAYERS.mira = mk3([".kk..ww..kk.", ".kTk.kk.kTk.", "..kTTTTTTk..", "..kTTTTTTk..", "..kTssssTk..", "..kTsesesk..", "..kTsssssk..", "..kPPPPPPk..", ".kPPppppPPk.", ".kPpbbbbpPk.", ".kPPppppPPk.", "..kppppppk.."], { T: '#2ab0a0', w: '#c8fff0', P: '#e8f4f0', p: '#8abcb4' });
  PLAYERS.nova = mk3([".....yy.....", "....kNNk....", "...kNNNNk...", ".kkkNNNNkkk.", "..kssssssk..", "..kssesesk..", "...kssssk...", "..kOOOOOOk..", ".kOOooooOOk.", ".kOoyyyyoOk.", ".kOOooooOOk.", "..kooooook.."], { N: '#3a2a7a', O: '#6a2a9a', o: '#3a1a5a', y: '#ffd84a' });
})();

var LANTERN = sprite(['.k.', 'kyk', 'yYy', 'kyk'], { k: '#2a1a10', y: '#ffb040', Y: '#fff6c8' });

var BATPAL = { k: '#120818', p: '#4a2a6a', P: '#7448a8', r: '#ff3050' };
var SLIMEPAL = { k: '#0c1a10', g: '#3aa050', G: '#7ae080', d: '#1f6030', e: '#08140a', w: '#d8ffd8' };
var SPIDPAL = { k: '#160806', s: '#5a2418', S: '#8e3c2a', r: '#ffcc30' };
var GOLPAL = { k: '#111116', r: '#5c5c6a', R: '#84849a', d: '#3a3a46', o: '#ff8a20' };

var ENEMY_SPR = {
  bat: withVariants([
    sprite(['k..........k', 'pk........kp', 'Ppk.kkkk.kpP', '.Ppppprrppp.', '..pppppppp..', '....kppk....', '............'], BATPAL),
    sprite(['............', '....kkkk....', '..kppprrpk..', '.kPppppppPk.', 'kPpk.pp.kpPk', 'Pk..kppk..kP', 'k..........k'], BATPAL)
  ]),
  slime: withVariants([
    sprite(['...kkkk...', '..kGwggk..', '.kGwggggk.', '.kgeggegk.', 'kgggggggdk', 'kgggggggdk', 'kddddddddk', '.kkkkkkkk.'], SLIMEPAL),
    sprite(['..........', '...kkkk...', '.kkGwggkk.', 'kGwggggggk', 'kggeggeggk', 'kgggggggdk', 'kddddddddk', '.kkkkkkkk.'], SLIMEPAL)
  ]),
  spider: withVariants([
    sprite(['..k......k..', 'k..k.kk.k..k', '.k.kSSSSk.k.', '..kSsrrsSk..', '.kksssssskk.', 'k..kssssk..k', '..k.kkkk.k..', '.k........k.'], SPIDPAL),
    sprite(['k........k..', '.k.k.kk.k.k.', '..kkSSSSkk..', 'k.kSsrrsSk.k', '.kksssssskk.', '..kkssssk...', '.k..kkkk..k.', 'k........k..'], SPIDPAL)
  ]),
  golem: withVariants([
    sprite(['....kkkkkk....', '...kRRRRRRk...', '..kRRrrrrrdk..', '..kRoorroodk..', '..krrrrrrrdk..', '.kkkrrrrrdkkk.', 'kRRkrrorrrkRRk', 'kRrkrrorrrkrdk', 'krdkrrrrrdkrdk', 'kkkkrrrrrdkkkk', '...krrkkrrk...', '...krdk.krdk..', '..kkddk.kddkk.', '..kkkkk.kkkkk.'], GOLPAL),
    sprite(['....kkkkkk....', '...kRRRRRRk...', '..kRRrrrrrdk..', '..kRoorroodk..', '..krrrrrrrdk..', '.kkkrrrrrdkkk.', 'kRRkrrorrrkRRk', 'kRrkrrorrrkrdk', 'krdkrrrrrdkrdk', 'kkkkrrrrrdkkkk', '...krrkkrrk...', '..krdk..krdk..', '..kddk..kddk..', '..kkkk..kkkk..'], GOLPAL)
  ]),
  boss: withVariants([makeBoss(0), makeBoss(1)])
};

function makeBoss(phase) {
  var w = 32, h = 28, c = mk(w, h), x = c.getContext('2d'), i, j;
  for (j = 0; j < h; j++) for (i = 0; i < w; i++) {
    var nx = (i - 15.5) / 15, ny = (j - 15) / 12.5;
    var d = nx * nx + ny * ny;
    var edge = 0.86 + 0.1 * Math.sin(i * 1.3 + phase * 2.4) + 0.06 * Math.cos(j * 2.1 + phase);
    if (d < edge) {
      var col = d > edge - 0.12 ? '#1a0a24' : (ny < -0.35 ? '#6a3290' : (ny < 0.25 ? '#4a2068' : '#341650'));
      if (d < edge - 0.12 && hash(i * 3 + phase, j * 5) < 0.07) col = '#8a4ab8';
      x.fillStyle = col; x.fillRect(i, j, 1, 1);
    }
  }
  var eyes = [[9, 9], [21, 9], [15, 5], [5, 14], [26, 14], [12, 13], [19, 13]];
  eyes.forEach(function (e, k) {
    var big = k < 3;
    x.fillStyle = '#0a0410'; x.fillRect(e[0] - 1, e[1] - 1, big ? 4 : 3, big ? 4 : 3);
    x.fillStyle = '#ff40ff'; x.fillRect(e[0], e[1], big ? 2 : 1, big ? 2 : 1);
    if (big) { x.fillStyle = '#ffffff'; x.fillRect(e[0], e[1], 1, 1); }
  });
  var mo = phase ? 1 : 0;
  x.fillStyle = '#0a0410'; x.fillRect(8, 18, 16, 4 + mo);
  x.fillStyle = '#f0e0ff';
  for (i = 8; i < 24; i += 2) { x.fillRect(i, 18, 1, 1); x.fillRect(i + 1, 21 + mo, 1, 1); }
  return c;
}

var ICPAL = { k: '#140c1c', y: '#ffc040', Y: '#fff0a0', w: '#ffffff', o: '#ff7a20', r: '#e83040', R: '#ff9aa0', c: '#40d8ff', C: '#c0f4ff', g: '#707080', G: '#c8c8d8', b: '#9a6030', p: '#8a5cc0', n: '#50e0a0', i: '#7fdcf8', I: '#eafcff', m: '#c040e0', M: '#f0a0ff', l: '#80e040', L: '#3a9a28', s: '#8890b0', S: '#d0d8f0', a: '#ffe060' };
var ICONS = {
  pulse: sprite(['..yyyy..', '.y....y.', 'y..YY..y', 'y.YwwY.y', 'y.YwwY.y', 'y..YY..y', '.y....y.', '..yyyy..'], ICPAL),
  spark: sprite(['...w....', '...Y....', '..YwY...', 'wYwwwYw.', '..YwY...', '...Y....', '...w....', '........'], ICPAL),
  wisps: sprite(['.cc.....', 'cCCc....', 'cCCc..c.', '.cc..cCc', '......c.', '..c.....', '.cCc....', '..c.....'], ICPAL),
  trail: sprite(['...o....', '..oyo...', '..oyo.o.', '.oyYyoyo', '.oyYYyyo', 'oryYYyro', '.orrrro.', '........'], ICPAL),
  lantern: sprite(['...kk...', '..k..k..', '.kkkkkk.', '.kyYYyk.', '.kYwwYk.', '.kyYYyk.', '.kkkkkk.', '........'], { k: '#a07040', y: '#ffc040', Y: '#fff0a0', w: '#ffffff' }),
  boots: sprite(['..bb....', '..bb....', '..bb..w.', '..bbb...', '..bbbbb.', '.bbbbbb.', '.kkkkkk.', '........'], { b: '#b07040', k: '#5a3020', w: '#ffffff' }),
  might: sprite(['......GG', '.....GwG', '....GwG.', '.r.GwG..', '..rwG...', '..br....', '.b..r...', 'b.......'], ICPAL),
  haste: sprite(['.bbbbbb.', '..yyyy..', '...yy...', '...k....', '...yy...', '..y..y..', '..yyyy..', '.bbbbbb.'], { b: '#b07040', y: '#ffd860', k: '#ffd860' }),
  magnet: sprite(['.GG..GG.', '.rr..rr.', '.rr..rr.', '.rr..rr.', '.rr..rr.', '.rrrrrr.', '..rrrr..', '........'], ICPAL),
  heart: sprite(['.rr.rr..', 'rRrrrrr.', 'rRrrrrr.', 'rrrrrrr.', '.rrrrr..', '..rrr...', '...r....', '........'], ICPAL),
  heal: sprite(['.yy.yy..', 'yYyyyyy.', 'yYyyyyy.', 'yyyyyyy.', '.yyyyy..', '..yyy...', '...y....', '........'], ICPAL),
  skull: sprite(['.wwwww..', 'wwwwwww.', 'wkwwwkw.', 'wkwwwkw.', 'wwwkwww.', '.wwwww..', '.w.w.w..', '........'], ICPAL)
};

// ---- new enemies
ENEMY_SPR.imp = withVariants([
  sprite(['.k......k.', 'kRk....kRk', '.kRkkkkRk.', '..kRRRRk..', '.kRyRRyRk.', '.kRRRRRRk.', '..kRrrRk..', '..kr..rk..', '.kk....kk.'], { k: '#1a0606', R: '#e04a30', r: '#8a1c18', y: '#ffe060' }),
  sprite(['.k......k.', 'kRk....kRk', '.kRkkkkRk.', '..kRRRRk..', '.kRyRRyRk.', '.kRRRRRRk.', '..kRrrRk..', '.kr....rk.', '.kk....kk.'], { k: '#1a0606', R: '#e04a30', r: '#8a1c18', y: '#ffe060' })
]);
ENEMY_SPR.spitter = withVariants([
  sprite(['...kkkk...', '..kTTTTk..', '.kTTTTTTk.', '.kTyTTyTk.', 'kTTTTTTTTk', 'kTtmmmmtTk', 'kTtmmmmtTk', '.kTTTTTTk.', '..kt..tk..', '..kk..kk..'], { k: '#0a1a1c', T: '#3aa6a0', t: '#1f6a68', m: '#d8ff50', y: '#fff080' }),
  sprite(['...kkkk...', '..kTTTTk..', '.kTTTTTTk.', '.kTyTTyTk.', 'kTTTTTTTTk', 'kTtttttTTk', 'kTtmmmmtTk', '.kTTTTTTk.', '.kt....tk.', '.kk....kk.'], { k: '#0a1a1c', T: '#3aa6a0', t: '#1f6a68', m: '#d8ff50', y: '#fff080' })
]);
ENEMY_SPR.boar = withVariants([
  sprite(['...kkkkkkk....', '..kBBBBBBBk...', '.kBBbbbbBBBk..', 'kBBBbbbbBBBBk.', 'kBBBBBBBBBByk.', 'kwBBBBBBBBBBkk', 'kwBBBBBBBBBBk.', '.kkBBkkkBBkk..', '..kBk...kBk...', '..kkk...kkk...'], { k: '#1a0c06', B: '#9a6238', b: '#6a3e20', w: '#f4ecd0', y: '#ff4030' }),
  sprite(['...kkkkkkk....', '..kBBBBBBBk...', '.kBBbbbbBBBk..', 'kBBBbbbbBBBBk.', 'kBBBBBBBBBByk.', 'kwBBBBBBBBBBkk', 'kwBBBBBBBBBBk.', '.kkBBkkkBBkk..', '.kBk.....kBk..', '.kkk.....kkk..'], { k: '#1a0c06', B: '#9a6238', b: '#6a3e20', w: '#f4ecd0', y: '#ff4030' })
]);
ENEMY_SPR.mage = withVariants([
  sprite(['...kkkk...', '..kPPPPk..', '.kPkkkkPk.', '.kPkyykPk.', '..kPPPPk..', '.kPPPPPPk.', 'kPPpPPpPPk', 'kPpPPPPpPk', 'kPPPPPPPPk', '.kPPPPPPk.', '..kkkkkk..', '...k..k...'], { k: '#14041c', P: '#c04aa8', p: '#7a2468', y: '#70ffff' }),
  sprite(['...kkkk...', '..kPPPPk..', '.kPkkkkPk.', '.kPkyykPk.', '..kPPPPk..', '.kPPPPPPk.', 'kPPpPPpPPk', 'kPpPPPPpPk', 'kPPPPPPPPk', '.kPPPPPPk.', '.kkkkkkkk.', '..k....k..'], { k: '#14041c', P: '#c04aa8', p: '#7a2468', y: '#70ffff' })
]);
// ---- new icons
ICONS.meteor = sprite(['.....oo.', '....oYo.', '...oYo..', '..oYo...', '.rYYr...', 'rYwwYr..', '.rYYr...', '..rr....'], ICPAL);
ICONS.boomer = sprite(['yy......', 'yYy.....', '.yYy....', '..yYy...', '...yYyyy', '....yYYy', '.....yyy', '........'], ICPAL);
ICONS.chain = sprite(['....cC..', '...cC...', '..cC....', '.cCccC..', '..cCC...', '...cC...', '..cC....', '.c......'], ICPAL);
ICONS.frost = sprite(['...i....', '.i.i.i..', '..iIi...', 'iiIIIii.', '..iIi...', '.i.i.i..', '...i....', '........'], ICPAL);
ICONS.shield = sprite(['.sSSSs..', 'sSSwSSs.', 'sSwSSSs.', 'sSSSSSs.', '.sSSSs..', '..sSs...', '...s....', '........'], ICPAL);
ICONS.crystal = sprite(['...mm...', '..mMMm..', '.mMwMMm.', '.mMMMMm.', '..mMMm..', '...mm...', '........', '........'], ICPAL);
ICONS.armor = sprite(['.GG..GG.', 'GGGGGGGG', 'GggGGggG', 'GggGGggG', '.GggggG.', '.GggggG.', '..GggG..', '...GG...'].map(function (r) { return r.replace(/g/g, 's'); }), ICPAL);
ICONS.crit = sprite(['r..r..r.', '.r.r.r..', '..rRr...', 'rrRwRrr.', '..rRr...', '.r.r.r..', 'r..r..r.', '........'], ICPAL);
ICONS.luck = sprite(['.ll.ll..', 'lLLlLLl.', 'lLLlLLl.', '.llLll..', 'lLLlLLl.', 'lLLlLLl.', '.ll.llb.', '.....b..'], ICPAL);
ICONS.multi = sprite(['..y.....', '..yy....', 'yyyyy...', '..yy....', '..y..y..', '....yy..', '..yyyyy.', '....yy..'], ICPAL);
ICONS.xp = sprite(['..cc....', '.cCCc...', 'cCwCCc..', 'cCCCCc..', '.cCCc...', '..cc....', '........', '........'], ICPAL);

// ---- zone enemies (recolors of base sprites)
function rcSet(base, dh, ds, dl) { return withVariants(recolor(ENEMY_SPR[base].frames, dh, ds, dl)); }
ENEMY_SPR.prismbat = rcSet('bat', -83, 1.2, 1.15);
ENEMY_SPR.firebat = rcSet('bat', 112, 1.3, 1.05);
ENEMY_SPR.moth = rcSet('bat', 147, 1.1, 1.2);
ENEMY_SPR.sporeling = rcSet('slime', -55, 1, 1.05);
ENEMY_SPR.beetle = rcSet('slime', 70, 1.1, 0.9);
ENEMY_SPR.jelly = rcSet('slime', 190, 1.1, 1.15);
ENEMY_SPR.crack = (function () {
  function mkc(f) {
    var c = mk(22, 22), x = c.getContext('2d'), i;
    x.fillStyle = '#3a3248'; x.fillRect(1, 1, 20, 20);
    x.fillStyle = '#524a66'; x.fillRect(1, 1, 20, 3); x.fillRect(1, 1, 3, 20);
    x.fillStyle = '#221c2e'; x.fillRect(1, 19, 20, 2); x.fillRect(19, 1, 2, 20);
    for (i = 0; i < 50; i++) { x.fillStyle = hash(i, 3) < 0.5 ? '#463e58' : '#2c2638'; x.fillRect(2 + Math.floor(hash(i, 7) * 16), 2 + Math.floor(hash(7, i) * 16), 2, 1); }
    var pts = [[11, 1], [9, 5], [12, 8], [10, 12], [13, 15], [11, 19], [11, 21]];
    for (i = 0; i < pts.length - 1; i++) {
      var a = pts[i], b2 = pts[i + 1], st = Math.max(Math.abs(b2[0] - a[0]), Math.abs(b2[1] - a[1])), q;
      for (q = 0; q <= st; q++) { var px = Math.round(a[0] + (b2[0] - a[0]) * q / st), py = Math.round(a[1] + (b2[1] - a[1]) * q / st); x.fillStyle = f ? '#f4e0ff' : '#c090ff'; x.fillRect(px, py, 1, 1); x.fillStyle = f ? '#9a60d0' : '#6a3a9a'; x.fillRect(px + 1, py, 1, 1); }
    }
    return c;
  }
  return withVariants([mkc(0), mkc(1)]);
})();
ENEMY_SPR.lavaslug = rcSet('slime', -105, 1.4, 1.0);
ENEMY_SPR.eel = rcSet('imp', 172, 0.9, 0.9);
ENEMY_SPR.cinder = rcSet('imp', 36, 1.0, 1.25);
ENEMY_SPR.crab = rcSet('boar', -30, 1.4, 1.0);
ENEMY_SPR.sentinel = rcSet('mage', -120, 1.0, 1.1);
ENEMY_SPR.pyre = rcSet('mage', 75, 1.1, 1.1);
ENEMY_SPR.toadstool = rcSet('spitter', 144, 1.0, 1.1);
ENEMY_SPR.goblin = rcSet('spitter', -126, 1.3, 1.25);

// ---- zone bosses
function makeBossArt(kind, ph) {
  var w = 36, h = 32, c = mk(w, h), x = c.getContext('2d'), i, j, bob = ph ? 1 : 0;
  function P(a, b2, col, ww, hh) { x.fillStyle = col; x.fillRect(a, b2, ww || 1, hh || 1); }
  var nx, ny, dd, edge, col;
  if (kind === 'prism') {
    for (j = 0; j < h; j++) for (i = 0; i < w; i++) {
      nx = (i - 17.5) / 16; ny = (j - 15.5 - bob) / 14; dd = Math.abs(nx) * 0.9 + Math.abs(ny) * 0.75;
      if (dd < 0.95) {
        edge = dd > 0.84;
        col = edge ? '#0a1830' : (nx < 0 ? (ny < 0 ? '#c0f4ff' : '#74d4f4') : (ny < 0 ? '#80dcff' : '#3a94d4'));
        if (!edge && Math.abs(Math.abs(nx) - Math.abs(ny)) < 0.05) col = '#e8fcff';
        P(i, j, col);
      }
    }
    P(14, 14 + bob, '#0a0418', 8, 5); P(15, 15 + bob, '#ff40ff', 6, 3); P(17, 15 + bob, '#ffffff', 2, 2);
    (ph ? [[2, 6], [32, 24], [30, 4], [4, 26]] : [[3, 8], [31, 22], [31, 6], [3, 24]]).forEach(function (q) { P(q[0], q[1], '#9af0ff', 2, 4); P(q[0], q[1], '#ffffff', 1, 2); });
  } else if (kind === 'leviathan') {
    for (j = 0; j < h; j++) for (i = 0; i < w; i++) {
      nx = (i - 17.5) / 17; ny = (j - 16) / 13; dd = nx * nx * 0.8 + ny * ny * 1.15;
      if (dd < 0.92) {
        edge = dd > 0.74;
        col = edge ? '#06202a' : (ny > 0.25 ? '#b8ece0' : ny < -0.35 ? '#2a9aa0' : '#1d7080');
        if (!edge && hash(i + ph, j * 3) < 0.06) col = '#7adcd0';
        P(i, j, col);
      }
    }
    P(0, 10 + bob, '#28a8b0', 5, 3); P(1, 8 + bob, '#28a8b0', 3, 2); P(31, 10 + bob, '#28a8b0', 5, 3); P(32, 8 + bob, '#28a8b0', 3, 2);
    P(8, 20, '#06202a', 20, 3 + bob);
    for (i = 9; i < 27; i += 3) { P(i, 20, '#ffffff', 1, 2); P(i + 1, 22 + bob, '#ffffff', 1, 1); }
    P(10, 10, '#fff6a0', 5, 4); P(12, 11, '#101010', 2, 2); P(21, 10, '#fff6a0', 5, 4); P(22, 11, '#101010', 2, 2);
  } else if (kind === 'spore') {
    for (j = 0; j < 19; j++) for (i = 0; i < w; i++) {
      nx = (i - 17.5) / 17; ny = (j - 17) / 15;
      if (ny < 0.1 && nx * nx + ny * ny * 1.1 < 0.95) {
        edge = nx * nx + ny * ny * 1.1 > 0.78;
        col = edge ? '#3a0a2a' : (ny < -0.4 ? '#e060a8' : '#c04a90');
        if (!edge && hash((i >> 1) + 5, (j >> 1) + 9) < 0.14) col = '#ffd8ec';
        P(i, j, col);
      }
    }
    P(4, 16, '#7a2a60', 28, 3);
    for (j = 18; j < h; j++) { var hw = 6 + (j - 18) * 0.18; P(Math.round(17.5 - hw), j, '#e0d0b0', Math.round(hw * 2), 1); P(Math.round(17.5 + hw * 0.3), j, '#b8a888', Math.round(hw * 0.7), 1); P(Math.round(17.5 - hw) - 1, j, '#4a3a30', 1, 1); P(Math.round(17.5 + hw), j, '#4a3a30', 1, 1); }
    P(13, 22, '#2a0a20', 3, 4); P(21, 22, '#2a0a20', 3, 4); P(14, 23 + bob, '#ff80ff', 1, 2); P(22, 23 + bob, '#ff80ff', 1, 2); P(15, 28, '#2a0a20', 7, 2);
  } else {
    for (j = 0; j < h; j++) for (i = 0; i < w; i++) {
      nx = (i - 17.5) / 16; ny = (j - 18) / 12; dd = nx * nx + ny * ny;
      if (dd < 0.9) {
        edge = dd > 0.72;
        col = edge ? '#1a0604' : (ny < -0.3 ? '#a02a18' : '#701c10');
        if (!edge && hash(i * 3, j * 5) < 0.09) col = ph ? '#ffb030' : '#ff8a20';
        P(i, j, col);
      }
    }
    P(7, 4, '#e0d0b0', 2, 7); P(6, 2, '#e0d0b0', 2, 3); P(27, 4, '#e0d0b0', 2, 7); P(28, 2, '#e0d0b0', 2, 3);
    P(10, 13, '#1a0604', 7, 5); P(20, 13, '#1a0604', 7, 5); P(11, 14, '#ffe040', 5, 3); P(21, 14, '#ffe040', 5, 3); P(13, 14, '#101010', 1, 3); P(23, 14, '#101010', 1, 3);
    P(9, 22, '#1a0604', 18, 4 + bob); P(10, 23, ph ? '#ffa040' : '#ff6a20', 16, 2 + bob);
    for (i = 10; i < 27; i += 3) P(i, 22, '#fff0d0', 1, 2);
  }
  return c;
}
ENEMY_SPR.prism = withVariants([makeBossArt('prism', 0), makeBossArt('prism', 1)]);
ENEMY_SPR.leviathan = withVariants([makeBossArt('leviathan', 0), makeBossArt('leviathan', 1)]);
ENEMY_SPR.spore = withVariants([makeBossArt('spore', 0), makeBossArt('spore', 1)]);
ENEMY_SPR.cinderdrake = withVariants([makeBossArt('drake', 0), makeBossArt('drake', 1)]);

// ---- item icons
ICONS.r_prism = sprite(['...cc...', '..cCCc..', '.cCwCCc.', 'cCCCCCCc', '.cCCCCc.', '..cCCc..', '...cc...'], { c: '#40b8f0', C: '#a8ecff', w: '#ffffff' });
ICONS.r_tide = sprite(['..tttt..', '.tTTTTt.', 'tTwTTTTt', 'tTTTTTTt', 'tTTTTTtt', '.tTTTTt.', '..tttt..'], { t: '#20a8a0', T: '#90f0e0', w: '#ffffff' });
ICONS.r_spore = sprite(['..mmmm..', '.mMwMMm.', 'mMMMMwMm', 'mmmmmmmm', '..sSSs..', '..sSSs..', '..sSSs..'], { m: '#c0408a', M: '#f070b8', w: '#ffffff', s: '#b8a888', S: '#e0d0b0' });
ICONS.r_ember = sprite(['...o....', '..oo.o..', '.ooyoo..', '.oyYyoo.', 'ooyYYyoo', 'ooyYYyoo', '.oooooo.'], { o: '#e84818', y: '#ffb030', Y: '#fff0a0' });
function keyIcon(col) { return sprite(['.yyy....', 'y...y...', 'y...y...', '.yyy....', '..y.....', '..yy....', '..y.....', '..yy....'], { y: col }); }
ICONS.k_tide = keyIcon('#40d0ff'); ICONS.k_moss = keyIcon('#80e060'); ICONS.k_magma = keyIcon('#ff8030');
ICONS.k_sigil = sprite(['.pppppp.', 'pPPPPPPp', 'pPkPPkPp', 'pPPPPPPp', '.pPkkPp.', '..pPPp..', '...pp...', '........'], { p: '#6a3a9a', P: '#b070f0', k: '#14041c' });
ICONS.chest = sprite(['.kkkkkkkkkk.', 'kbbbbbbbbbbk', 'kbBBBBBBBBbk', 'kkkkkyykkkkk', 'kbbbbyybbbbk', 'kbBBByyBBBbk', 'kbBBBBBBBBbk', 'kbbbbbbbbbbk', '.kkkkkkkkkk.'], { k: '#2a1608', b: '#8a5a2a', B: '#b07a3a', y: '#ffd060' });
ICONS.bomb = sprite(['....o.y.', '...oo...', '..kkkk..', '.kkwkkk.', 'kkkkkkkk', 'kkkkkkkk', '.kkkkkk.', '..kkkk..'], { k: '#303040', w: '#9090b0', o: '#a06020', y: '#ffe060' });
ICONS.lock = sprite(['..kkk...', '.k...k..', '.k...k..', 'kkkkkkk.', 'kyyyyyk.', 'kyykyyk.', 'kyyyyyk.', 'kkkkkkk.'], { k: '#2a2030', y: '#c0a050' });
var HEART_PICKUP = sprite(['.rr.rr.', 'rRrrrrr', 'rRrrrrr', '.rrrrr.', '..rrr..', '...r...'], ICPAL);

// ground tiles
function makeTile(seed) {
  var c = mk(16, 16), x = c.getContext('2d'), i, j;
  var base = ['#2b2431', '#2f2735', '#28212e'];
  for (j = 0; j < 16; j++) for (i = 0; i < 16; i++) {
    var r = hash(i + seed * 31, j + seed * 17);
    var col = base[Math.floor(hash((i >> 2) + seed * 7, (j >> 2) + seed * 3) * 3)];
    if (r < 0.06) col = '#3b3243'; else if (r < 0.13) col = '#221c27';
    x.fillStyle = col; x.fillRect(i, j, 1, 1);
  }
  var kind = seed % 6;
  if (kind === 1) { // crack
    var cx = 3 + Math.floor(hash(seed, 9) * 10), cy = 0;
    x.fillStyle = '#17121b';
    while (cy < 16) { x.fillRect(cx, cy, 1, 1); cy++; cx += Math.floor(hash(seed, cy) * 3) - 1; cx = clamp(cx, 0, 15); }
  } else if (kind === 2) { // pebbles
    for (i = 0; i < 3; i++) {
      var px = Math.floor(hash(seed, i) * 14), py = Math.floor(hash(i, seed) * 14);
      x.fillStyle = '#463c4e'; x.fillRect(px, py, 2, 1);
      x.fillStyle = '#1c1620'; x.fillRect(px, py + 1, 2, 1);
    }
  }
  return c;
}
var TILES = [];
for (var ti = 0; ti < 12; ti++) TILES.push(makeTile(ti + 1));

function makeTileP(seed, P) {
  var c = mk(16, 16), x = c.getContext('2d'), i, j, k;
  for (j = 0; j < 16; j++) for (i = 0; i < 16; i++) {
    var r = hash(i + seed * 31 + P.seed, j + seed * 17);
    var col = P.base[Math.floor(hash((i >> 2) + seed * 7 + P.seed, (j >> 2) + seed * 3) * 3)];
    if (r < 0.06) col = P.hi; else if (r < 0.13) col = P.lo;
    x.fillStyle = col; x.fillRect(i, j, 1, 1);
  }
  var kind = seed % 6;
  if (kind === 1) {
    var cx = 3 + Math.floor(hash(seed, 9) * 10), cy = 0;
    x.fillStyle = P.crack;
    while (cy < 16) { x.fillRect(cx, cy, 1, 1); cy++; cx += Math.floor(hash(seed, cy) * 3) - 1; cx = clamp(cx, 0, 15); }
  } else if (kind === 2) {
    for (i = 0; i < 3; i++) {
      var px = Math.floor(hash(seed, i) * 14), py = Math.floor(hash(i, seed) * 14);
      x.fillStyle = P.peb[0]; x.fillRect(px, py, 2, 1); x.fillStyle = P.peb[1]; x.fillRect(px, py + 1, 2, 1);
    }
  }
  if (P.fx === 'moss' && kind === 3) {
    for (k = 0; k < 14; k++) { x.fillStyle = k % 3 ? '#35542c' : '#4e7a3c'; x.fillRect(Math.floor(hash(seed, k + 40) * 14), Math.floor(hash(k + 40, seed) * 15), 2, 1); }
  }
  if (P.fx === 'lava' && kind >= 4) {
    var lx = 2 + Math.floor(hash(seed, 3) * 11), ly = 0;
    while (ly < 16) { x.fillStyle = '#b8300c'; x.fillRect(lx, ly, 1, 1); if (hash(lx, ly + seed) < 0.3) { x.fillStyle = '#ff7a20'; x.fillRect(lx, ly, 1, 1); } ly++; lx += Math.floor(hash(seed + 7, ly) * 3) - 1; lx = clamp(lx, 0, 15); }
  }
  if (P.fx === 'water' && kind === 3) {
    var frames = [0, 1].map(function (f) {
      var wc = mk(16, 16), wx = wc.getContext('2d');
      for (var yy = 0; yy < 16; yy++) for (var xx = 0; xx < 16; xx++) {
        var wv = Math.sin((xx + f * 2 + seed) * 0.8 + yy * 0.55) + Math.sin(yy * 0.9 - xx * 0.3 + f);
        wx.fillStyle = wv > 1.4 ? '#4aa0b8' : wv > 0.4 ? '#24667c' : '#184a5c';
        wx.fillRect(xx, yy, 1, 1);
      }
      return wc;
    });
    frames[0].alt = frames[1];
    return frames[0];
  }
  return c;
}
function tileSet(P) { var a = []; for (var q = 0; q < 12; q++) a.push(makeTileP(q, P)); return a; }
var TILESZ = {
  hollow: TILES,
  crystal: tileSet({ seed: 11, base: ['#1e2640', '#222a48', '#1a2238'], hi: '#34406a', lo: '#141a2c', crack: '#0e1220', peb: ['#4a5a90', '#0c1020'] }),
  grotto: tileSet({ seed: 23, base: ['#1b3036', '#1e343a', '#182a30'], hi: '#2c4e56', lo: '#12222a', crack: '#0c1a20', peb: ['#3a6a70', '#0a1a20'], fx: 'water' }),
  mush: tileSet({ seed: 37, base: ['#2a2a1c', '#2e2c1e', '#262618'], hi: '#443f2a', lo: '#1c1c12', crack: '#14140c', peb: ['#5a5538', '#14140c'], fx: 'moss' }),
  lava: tileSet({ seed: 53, base: ['#241414', '#291616', '#201010'], hi: '#3c2020', lo: '#160a0a', crack: '#0c0404', peb: ['#4a2a28', '#0c0404'], fx: 'lava' })
};
TILESZ.cave = tileSet({ seed: 71, base: ['#2a1c3a', '#2e2040', '#261836'], hi: '#46306a', lo: '#180e24', crack: '#0c0612', peb: ['#6a4a9a', '#0c0612'] });
var WALLS = [];
(function () {
  for (var q = 0; q < 4; q++) {
    var c = mk(16, 16), x = c.getContext('2d');
    for (var j = 0; j < 16; j++) for (var i = 0; i < 16; i++) {
      var r = hash(i + q * 13, j + q * 7 + 500);
      x.fillStyle = r < 0.08 ? '#1d1528' : r < 0.3 ? '#150f1d' : '#0f0a16';
      x.fillRect(i, j, 1, 1);
    }
    WALLS.push(c);
  }
})();


function makeRock(w, h, seed, pal) {
  pal = pal || { mid: '#3e3646', lo: '#18111e', hi: '#5c5268', sh: '#29222f' };
  var c = mk(w, h), x = c.getContext('2d'), i, j;
  for (j = 0; j < h; j++) for (i = 0; i < w; i++) {
    var nx = (i - (w - 1) / 2) / (w / 2), ny = (j - (h - 1) / 2) / (h / 2);
    var d = nx * nx + ny * ny + (hash(i + seed, j) - 0.5) * 0.25;
    if (d < 0.95) {
      var col = pal.mid;
      if (d > 0.7) col = pal.lo;
      else if (nx + ny < -0.6) col = pal.hi;
      else if (nx + ny > 0.5) col = pal.sh;
      x.fillStyle = col; x.fillRect(i, j, 1, 1);
    }
  }
  return c;
}
var DECO = {
  rocks: [makeRock(12, 9, 1), makeRock(16, 12, 2), makeRock(8, 6, 3), makeRock(20, 14, 4)],
  crystal: [
    sprite(['...C...', '..cwc..', '..cCc.C', 'C.cCc.c', 'cccCccw', 'cwcCccc', 'ccccccc', '.ggggg.', 'gGggggg'], { c: '#2ab0e0', C: '#9af0ff', w: '#ffffff', g: '#3e3646', G: '#5c5268' }),
    sprite(['.m...', 'mMm.m', 'mwm.M', 'mMmmm', 'ggggg'], { m: '#c040e0', M: '#f0a0ff', w: '#ffffff', g: '#3e3646' })
  ],
  mush: sprite(['.NN....', 'NnnN.N.', '.ww.NnN', '.ww..w.', '.ww..w.'], { N: '#80ffd0', n: '#30c090', w: '#c8e8d8' }),
  bones: sprite(['w.....w.', '.wwwwww.', 'w......w', '...ww...', '..wkkw..', '..wwww..'], { w: '#c8c0b0', k: '#1a1418' })
};


var RPAL = {
  crystal: { mid: '#2a3558', lo: '#0c1224', hi: '#4a5c94', sh: '#1a2240' },
  grotto: { mid: '#2a4a50', lo: '#0c1c22', hi: '#4a7a82', sh: '#1a3238' },
  mush: { mid: '#3a3828', lo: '#14140c', hi: '#5a5a40', sh: '#26261a' },
  lava: { mid: '#3a2220', lo: '#120606', hi: '#5a3a34', sh: '#24100e' }
};
DECO.rocksZ = {};
['crystal', 'grotto', 'mush', 'lava'].forEach(function (k, n) { DECO.rocksZ[k] = [makeRock(12, 9, 5 + n, RPAL[k]), makeRock(16, 12, 9 + n, RPAL[k]), makeRock(8, 6, 13 + n, RPAL[k]), makeRock(14, 18, 17 + n, RPAL[k])]; });
function tallCrystal(c1, c2, c3) { return sprite(['....a....', '...aAa...', '...aAa.a.', '.a.aAa.Aa', '.Aa.A.aAa', '.AaaAaAAa', '.AAaAAAAa', '..AAAAAa.', '..gggggg.', '.gGgggggg'], { a: c1, A: c2, w: c3, g: '#3e3646', G: '#5c5268' }); }
DECO.tall = [tallCrystal('#2ab0e0', '#9af0ff'), tallCrystal('#c040e0', '#f0a0ff'), tallCrystal('#30d890', '#a0ffd0')];
function bigMush(c1, c2) { return sprite(['....ccccc....', '..ccCCCCCcc..', '.cCCwCCCCCCc.', 'cCCCCCCwCCCCc', 'cCCCCCCCCCCCc', '.dddddddddd..', '....sSSSs....', '....sSSSs....', '....sSSSs....', '...sSSSSSs...'], { c: c1, C: c2, w: '#ffffff', d: '#402040', s: '#b8a888', S: '#e0d0b0' }); }
DECO.bigmush = [bigMush('#c8408a', '#f070b8'), bigMush('#30a8c8', '#70e0f0'), bigMush('#8a50d0', '#c090ff')];
DECO.puddle = sprite(['...bbbbbb...', '.bbBBBBBBbb.', 'bBBBwBBBBBBb', '.bbBBBBBBbb.', '...bbbbbb...'], { b: '#184a5c', B: '#2a7a94', w: '#8ad0e0' });
DECO.algae = sprite(['.g..g.', 'gGg.gg', 'gGggGg', '.gGGg.', '..gg..'], { g: '#20a890', G: '#70ffd8' });
DECO.vent = sprite(['..oo..oo..', '.oyyooyyo.', 'oyYYyyYYyo', '.oyyooyyo.', '..oo..oo..'], { o: '#e04818', y: '#ffa030', Y: '#fff0a0' });
DECO.ember = sprite(['.o..', 'oyo.', '.oyo', '..o.'], { o: '#e04818', y: '#ffc040' });
// light sprite: dithered falloff for a pixel look
var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
function makeLight(size, full, levels) {
  var c = mk(size, size), x = c.getContext('2d');
  var img = x.createImageData(size, size), r = size / 2, i, j;
  for (j = 0; j < size; j++) for (i = 0; i < size; i++) {
    var d = Math.hypot(i + 0.5 - r, j + 0.5 - r) / r;
    var a = d <= full ? 1 : clamp((1 - d) / (1 - full), 0, 1);
    var th = (BAYER[(i & 3) + ((j & 3) << 2)] + 0.5) / 16;
    var q = Math.floor(a * levels + th) / levels;
    var p = (j * size + i) * 4;
    img.data[p] = 255; img.data[p + 1] = 255; img.data[p + 2] = 255; img.data[p + 3] = Math.round(clamp(q, 0, 1) * 255);
  }
  x.putImageData(img, 0, 0);
  return c;
}
var LIGHT = makeLight(192, 0.62, 4);
var LIGHT_SMALL = makeLight(32, 0.3, 3);
function makeTint(rgb, strength) {
  var c = mk(64, 64), x = c.getContext('2d');
  var g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(' + rgb + ',' + strength + ')');
  g.addColorStop(0.6, 'rgba(' + rgb + ',' + (strength * 0.45) + ')');
  g.addColorStop(1, 'rgba(' + rgb + ',0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return c;
}
var TINT = { warm: makeTint('255,150,60', 0.2), cyan: makeTint('70,210,255', 0.16), mag: makeTint('230,80,255', 0.2), teal: makeTint('80,255,190', 0.14), red: makeTint('255,60,40', 0.25) };

// ---------------------------------------------------------------- audio
var analyser = null, actx = null, master = null, noiseBuf = null, muted = !!load('muted', false), lastS = {}, pickPitch = 0, pickT = 0;
function ensureAudio() {
  if (!actx) {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      actx = new AC();
      master = actx.createGain(); master.gain.value = muted ? 0 : 0.45;
      analyser = actx.createAnalyser(); analyser.fftSize = 1024;
      master.connect(analyser); master.connect(actx.destination);
      noiseBuf = actx.createBuffer(1, actx.sampleRate * 0.5, actx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      // iOS unlock: play a silent buffer inside the gesture
      var sb = actx.createBuffer(1, 1, 22050), ss = actx.createBufferSource();
      ss.buffer = sb; ss.connect(actx.destination); ss.start(0);
      startMusic();
    } catch (e) { actx = null; }
  }
  if (actx && actx.state !== 'running') { try { actx.resume(); } catch (e2) {} }
}
function setMuted(m) {
  muted = m; store('muted', m);
  if (master && actx) master.gain.setTargetAtTime(m ? 0 : 0.45, actx.currentTime, 0.05);
}
function tone(f1, f2, dur, type, vol, delay) {
  if (!actx || !master) return;
  var t = actx.currentTime + (delay || 0);
  var o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.setValueAtTime(f1, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.03);
}
function noise(dur, vol, freq, q) {
  if (!actx || !master || !noiseBuf) return;
  var t = actx.currentTime;
  var s = actx.createBufferSource(); s.buffer = noiseBuf;
  var f = actx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q || 1;
  var g = actx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.02);
}
function startDrone() {
  var lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260;
  var g = actx.createGain(); g.gain.value = 0.05;
  [55, 82.4, 110.5].forEach(function (f, i) {
    var o = actx.createOscillator(); o.type = i === 2 ? 'triangle' : 'sine'; o.frequency.value = f;
    var og = actx.createGain(); og.gain.value = i === 2 ? 0.25 : 0.6;
    o.connect(og); og.connect(lp); o.start();
  });
  var lfo = actx.createOscillator(), lg = actx.createGain();
  lfo.frequency.value = 0.08; lg.gain.value = 0.025; lfo.connect(lg); lg.connect(g.gain); lfo.start();
  lp.connect(g); g.connect(master);
}
var SFX_GAP = { zap: 0.05, frost: 0.1, boom: 0.1, shoot: 0.06, warn: 0.1, block: 0.04, dash: 0.08, hit: 0.045, kill: 0.035, pickup: 0.03, spark: 0.07, pulse: 0.1, hurt: 0.15 };
function sfx(n) {
  if (!actx || muted) return;
  var now = actx.currentTime;
  if (lastS[n] && now - lastS[n] < (SFX_GAP[n] || 0.02)) return;
  lastS[n] = now;
  switch (n) {
    case 'hit': noise(0.05, 0.08, 1800, 2); break;
    case 'kill': noise(0.1, 0.12, 700, 1.2); tone(320, 90, 0.09, 'square', 0.03); break;
    case 'pickup':
      if (now - pickT > 0.4) pickPitch = 0;
      pickT = now; pickPitch = Math.min(pickPitch + 1, 14);
      tone(660 * Math.pow(1.06, pickPitch), 0, 0.06, 'sine', 0.06); break;
    case 'pulse': tone(210, 360, 0.26, 'sine', 0.048); tone(420, 520, 0.12, 'triangle', 0.018, 0.02); break;
    case 'spark': tone(880, 640, 0.1, 'sine', 0.024); break;
    case 'hurt': tone(170, 60, 0.22, 'sawtooth', 0.1); noise(0.15, 0.1, 300, 1); break;
    case 'level': [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0, 0.16, 'triangle', 0.045, i * 0.07); }); break;
    case 'select': tone(880, 1320, 0.08, 'sine', 0.045); break;
    case 'heal': tone(523, 1047, 0.25, 'sine', 0.08); break;
    case 'wave': tone(110, 70, 0.6, 'sawtooth', 0.06); noise(0.6, 0.05, 200, 0.6); break;
    case 'boss': tone(70, 40, 1.6, 'sawtooth', 0.14); tone(105, 52, 1.6, 'square', 0.06); noise(1.4, 0.12, 120, 0.5); break;
    case 'death': tone(300, 40, 1.0, 'sawtooth', 0.12); break;
    case 'victory': [392, 523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0, 0.3, 'triangle', 0.07, i * 0.11); }); break;
    case 'charge': tone(90, 200, 0.45, 'triangle', 0.05); break;
    case 'zap': tone(740, 300, 0.16, 'triangle', 0.028); tone(1100, 500, 0.08, 'sine', 0.014, 0.01); break;
    case 'frost': tone(680, 1280, 0.32, 'sine', 0.034); tone(980, 1600, 0.18, 'triangle', 0.016, 0.04); break;
    case 'boom': tone(220, 340, 0.22, 'sine', 0.036); tone(110, 180, 0.16, 'triangle', 0.02); break;
    case 'shoot': tone(380, 220, 0.14, 'triangle', 0.022); break;
    case 'warn': tone(420, 420, 0.1, 'triangle', 0.028); tone(630, 630, 0.1, 'sine', 0.022, 0.1); break;
    case 'block': tone(600, 920, 0.1, 'sine', 0.028); break;
    case 'dash': tone(150, 90, 0.12, 'sine', 0.02); tone(240, 120, 0.08, 'triangle', 0.012, 0.02); break;
  }
}


// ---------------------------------------------------------------- music (chiptune, generated)
var music = { timer: 0, step: 0, next: 0, mode: 'cave', level: 0, gain: null, steps: 0, mapId: -1 };
function mf(m) { return 440 * Math.pow(2, (m - 69) / 12); }
function musicBed() { return (MAPS[MAPN] && MAPS[MAPN].bed) ? MAPS[MAPN].bed : null; }
function musicResetPhrase() {
  music.step = 0; music.mapId = MAPN;
  if (actx) music.next = actx.currentTime + 0.08;
}
// Glow Hollow — warm lantern home bed (MAPN 0)
var CAVE_PROG = [{ r: 45, q: [0, 3, 7] }, { r: 43, q: [0, 4, 7] }, { r: 41, q: [0, 4, 7] }, { r: 40, q: [0, 4, 7] }];
var BOSS_PROG = [{ r: 45, q: [0, 3, 7] }, { r: 45, q: [0, 3, 7] }, { r: 41, q: [0, 4, 7] }, { r: 40, q: [0, 4, 7] }];
var CAVE_MEL = [
  [69, 0, 0, 0, 72, 0, 0, 0, 76, 0, 0, 0, 74, 0, 72, 0],
  [71, 0, 0, 0, 74, 0, 0, 0, 71, 0, 69, 0, 67, 0, 0, 0],
  [72, 0, 0, 0, 69, 0, 0, 0, 65, 0, 0, 0, 69, 0, 72, 0],
  [68, 0, 0, 0, 71, 0, 0, 0, 76, 0, 74, 0, 71, 0, 68, 0]
];
var BOSS_RIFF = [69, 0, 69, 72, 0, 69, 0, 67, 69, 0, 72, 74, 0, 72, 0, 69];
function mtone(f, t, dur, type, vol, atk) {
  if (!actx || !music.gain) return;
  var o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + (atk || 0.006));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(music.gain); o.start(t); o.stop(t + dur + 0.05);
}
function mnoise(t, dur, vol, ftype, freq, q) {
  if (!actx || !music.gain || !noiseBuf) return;
  var sr = actx.createBufferSource(); sr.buffer = noiseBuf;
  var f = actx.createBiquadFilter(); f.type = ftype; f.frequency.value = freq; f.Q.value = q || 1;
  var g = actx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  sr.connect(f); f.connect(g); g.connect(music.gain); sr.start(t, Math.random() * 0.3); sr.stop(t + dur + 0.02);
}
function mkick(t, vol) {
  if (!actx || !music.gain) return;
  var o = actx.createOscillator(), g = actx.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.13);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
  o.connect(g); g.connect(music.gain); o.start(t); o.stop(t + 0.2);
}
function musicStep(st, t, spb) {
  var boss = music.mode === 'boss', lv = music.level, ZM = ZONES[curZone] || ZONES[HUBK], bed = musicBed();
  var tr = ZM.tr, bar = Math.floor(st / 16) % 4, s = st % 16;
  var prog = boss ? BOSS_PROG : (MAPN && MAPS[MAPN].prog ? MAPS[MAPN].prog : CAVE_PROG);
  var ch = prog[bar], r = ch.r + tr + (boss && bed ? Math.round(bed.tr * 0.5) : 0);
  var padType = 'triangle', padVol = 0.03;
  if (!boss && bed) {
    if (bed.feel === 'ice') { padType = 'sine'; padVol = 0.024; }
    else if (bed.feel === 'tide') { padType = 'sine'; padVol = 0.028; }
    else if (bed.feel === 'forge') { padType = 'triangle'; padVol = 0.034; }
    else if (bed.feel === 'void') { padType = 'sine'; padVol = 0.022; }
  }
  if (s === 0) ch.q.forEach(function (q) { mtone(mf(r + 12 + q), t, spb * 16, padType, padVol, 0.35); });
  // arpeggio — density / wave shaped by descent feel
  var arpEvery = (!boss && bed && bed.feel === 'ice') ? 4 : (!boss && bed && bed.feel === 'tide') ? 4 : (!boss && bed && bed.feel === 'forge') ? 1 : 2;
  var arpWave = lv > 0 ? ZM.arp : (bed && bed.arp) || 'triangle';
  var arpVol = lv > 0 ? 0.012 : (bed && bed.feel === 'void' ? 0.022 : 0.028);
  if (lv > 0 || s % arpEvery === 0) {
    var idx = (bed && bed.feel === 'root') ? [0, 2, 1, 2][s % 4] : [0, 1, 2, 1][s % 4];
    mtone(mf(r + 12 + ch.q[idx % ch.q.length]), t, spb * (bed && bed.feel === 'tide' ? 2.2 : 1.4), arpWave, arpVol);
  }
  // melody / lead
  if (boss) {
    var rn = BOSS_RIFF[s];
    var bossLead = (bed && (bed.lead === 'sine' || bed.feel === 'ice' || bed.feel === 'tide')) ? 'triangle' : 'sawtooth';
    if (rn) mtone(mf(rn + (r - 45)), t, spb * 1.7, bossLead, 0.028);
  } else {
    var mel = (MAPN && MAPS[MAPN].mel) ? MAPS[MAPN].mel : CAVE_MEL;
    var n = mel[bar][s], lead = ZM.lead || (bed && bed.lead) || 'square';
    if (n) {
      var leadVol = bed && bed.feel === 'void' ? 0.026 : 0.032;
      mtone(mf(n + tr), t, spb * (bed && bed.feel === 'tide' ? 4.2 : 3.2), lead, leadVol);
      mtone(mf(n + tr), t + spb * 3, spb * 3, lead, leadVol * 0.35);
    }
  }
  // bass
  if (boss) {
    if (s % 2 === 0) mtone(mf(r + (s % 8 === 6 ? 12 : 0)), t, spb * 1.6, 'square', 0.07);
  } else if (bed && bed.feel === 'forge') {
    if (s % 2 === 0) mtone(mf(r + (s % 8 === 4 ? 7 : 0)), t, spb * 1.8, 'triangle', 0.14);
  } else if (bed && bed.feel === 'tide') {
    if (s === 0 || s === 8) mtone(mf(r), t, spb * 6, 'sine', 0.12);
  } else if (s % 4 === 0 || s === 6 || s === 14) {
    mtone(mf(r + (s === 6 ? 12 : s === 14 ? 7 : 0)), t, spb * 2.2, 'triangle', 0.14);
  }
  // drums
  if (boss) {
    if (s % 4 === 0 || s === 10) mkick(t, 0.48);
    if (s === 4 || s === 12) { mnoise(t, 0.14, 0.18, 'bandpass', 1600, 0.8); mtone(190, t, 0.09, 'triangle', 0.09); }
    mnoise(t, 0.03, s % 2 ? 0.025 : 0.05, 'highpass', 6000, 0.7);
    if (st === 0) mnoise(t, 0.9, 0.07, 'highpass', 4500, 0.5);
  } else if (lv >= 1) {
    var kickOn = (bed && bed.feel === 'forge') ? (s === 0 || s === 4 || s === 8 || s === 12) : (s === 0 || s === 8 || (lv >= 2 && s === 10));
    if (kickOn) mkick(t, bed && bed.feel === 'tide' ? 0.28 : 0.4);
    if (lv >= 2 && (s === 4 || s === 12) && !(bed && bed.feel === 'ice')) { mnoise(t, 0.12, 0.12, 'bandpass', 1600, 0.8); mtone(190, t, 0.08, 'triangle', 0.06); }
    if ((s % 2 === 0 || lv >= 3) && !(bed && bed.feel === 'void' && s % 4)) mnoise(t, 0.025, s % 4 === 2 ? 0.045 : 0.025, 'highpass', 6500, 0.7);
  }
}
function musicTarget() {
  if (state === 'title' || state === 'over' || state === 'mapselect' || state === 'charselect') return { mode: 'cave', level: 0 };
  if (state === 'won' || state === 'victory') return { mode: 'cave', level: 2 };
  var nb = hudBoss();
  if (bossSpawned || (nb && Math.hypot(nb.x - player.x, nb.y - player.y) < 450)) return { mode: 'boss', level: 3 };
  return { mode: 'cave', level: T > 400 ? 3 : T > 200 ? 2 : 1 };
}
function musicTick() {
  if (!actx || !music.gain) return;
  if (actx.state !== 'running') { music.next = actx.currentTime + 0.05; return; }
  if (music.mapId !== MAPN) musicResetPhrase();
  var tgt = musicTarget();
  if (tgt.mode !== music.mode) { music.mode = tgt.mode; music.step = 0; music.next = Math.max(music.next, actx.currentTime + 0.05); }
  music.level = tgt.level;
  var duck = (state === 'paused' || state === 'guide' || state === 'levelup') ? 0.35 : state === 'over' ? 0.5 : 1;
  music.gain.gain.setTargetAtTime(0.6 * duck, actx.currentTime, 0.12);
  var bed = musicBed(), zoneBpm = (ZONES[curZone] || ZONES[HUBK] || { bpm: 92 }).bpm, baseBpm = (bed && bed.bpm) ? Math.round(bed.bpm * 0.72 + zoneBpm * 0.28) : zoneBpm;
  var bossBpm = 142 + (bed ? Math.round((bed.bpm - 90) * 0.3) : 0);
  var spb = 60 / (music.mode === 'boss' ? bossBpm : baseBpm) / 4;
  if (music.next < actx.currentTime - 0.3) music.next = actx.currentTime + 0.05;
  while (music.next < actx.currentTime + 0.35) {
    musicStep(music.step, music.next, spb);
    music.next += spb; music.step = (music.step + 1) % 64; music.steps++;
  }
}
function startMusic() {
  if (!actx || music.timer) return;
  music.gain = actx.createGain(); music.gain.gain.value = 0.6; music.gain.connect(master);
  music.next = actx.currentTime + 0.1; music.step = 0; music.mapId = MAPN;
  music.timer = setInterval(musicTick, 40);
}
function audioLevel() {
  if (!analyser) return -1;
  var d = new Uint8Array(analyser.fftSize); analyser.getByteTimeDomainData(d);
  var sum = 0, pk = 0; for (var i = 0; i < d.length; i++) { var v = (d[i] - 128) / 128; sum += v * v; pk = Math.max(pk, Math.abs(v)); }
  return { rms: +Math.sqrt(sum / d.length).toFixed(4), peak: +pk.toFixed(3) };
}
['touchend', 'click', 'pointerup', 'pointerdown', 'keydown'].forEach(function (ev) { document.addEventListener(ev, function () { ensureAudio(); }, { passive: true, capture: true }); });

// ---------------------------------------------------------------- definitions
var WDEF = {
  pulse: { name: 'Lantern Pulse', desc: ['Hits every foe inside your light for 12 damage.', 'Damage +40%.', 'Damage +10%, cooldown -15%.', 'Damage +30%, double knockback.', 'Damage +35%, cooldown -15%.'] },
  spark: { name: 'Spark Shots', desc: ['Fires a spark at the nearest foe for 12 damage.', '+1 spark.', 'Damage +40%, sparks pierce 2, cooldown -10%.', '+1 spark.', '+1 spark, damage +40%, pierce 3, cooldown -25%.'] },
  wisps: { name: 'Orbiting Wisps', desc: ['Two wisps circle you, burning foes for 9 damage.', 'No bonus at this level.', '+1 wisp, damage +45%, wider orbit.', 'No bonus at this level.', '+1 wisp, damage +30%, faster spin.'] },
  trail: { name: 'Glow Trail', desc: ['You drop embers that burn foes for 12 damage per second.', 'Burn +50%.', 'Bigger embers.', 'Embers last 1s longer.', 'Burn +55%, bigger embers.'] }
};
var WSTAT = {
  pulse: { dmg: [0, 12, 17, 19, 25, 34], cd: [0, 1.6, 1.6, 1.35, 1.3, 1.1], kb: [0, 45, 45, 45, 95, 115] },
  spark: { count: [0, 1, 2, 2, 3, 4], dmg: [0, 12, 12, 17, 17, 24], pierce: [0, 1, 1, 2, 2, 3], cd: [0, 1.1, 1.1, 1.0, 1.0, 0.75] },
  wisps: { count: [0, 2, 2, 3, 3, 4], dmg: [0, 9, 9, 13, 13, 17], rad: [0, 26, 26, 32, 32, 36], spd: [0, 2.6, 2.6, 2.8, 2.8, 3.6] },
  trail: { dps: [0, 12, 18, 18, 18, 28], r: [0, 8, 8, 11, 11, 13], life: [0, 2.2, 2.2, 2.2, 3.2, 3.2] }
};

WDEF.boomer = { name: 'Lantern Boomerang', desc: ['Throws a lantern that flies out and back for 14 damage.', 'Damage +30%, reach +15%, cooldown -10%.', '+1 boomerang, reach +10%.', 'Damage +35%, reach +10%, cooldown -10%.', '+1 boomerang, damage +25%, reach +15%, cooldown -15%.'] };
WDEF.chain = { name: 'Chain Lightning', desc: ['Lightning strikes a foe and jumps 2 times for 16 damage.', '3 jumps, damage +10%.', 'Damage +20%, cooldown -10%.', '4 jumps, damage +20%, cooldown -10%.', '5 jumps, damage +15%.'] };
WDEF.frost = { name: 'Frost Nova', desc: ['Every 4s a frost ring hits nearby foes for 8 and slows them.', 'Damage +25%, wider ring, stronger slow.', 'Damage +40%, slow lasts longer.', 'Damage +30%, wider ring, much stronger slow.', 'Huge ring, damage +35%, fires faster.'] };
WDEF.shield = { name: 'Spirit Shield', desc: ['Two shields orbit you, block shots and hit for 7.', 'Damage +40%.', '+1 shield, faster spin.', 'Damage +30%, harder knockback.', '+1 shield, damage +30%, faster spin.'] };
WDEF.crystal = { name: 'Ricochet Crystal', desc: ['A crystal hits a foe for 11 damage, then bounces 2 times.', '3 bounces, damage +25%.', '+1 crystal.', '4 bounces, damage +30%, fires faster.', '+1 crystal, 5 bounces, damage +20%, fires faster.'] };
WSTAT.boomer = { count: [0, 1, 1, 2, 2, 3], dmg: [0, 14, 18, 18, 24, 30], range: [0, 100, 115, 125, 140, 160], cd: [0, 2.3, 2.1, 2.0, 1.8, 1.5] };
WSTAT.chain = { cd: [0, 2.0, 1.9, 1.7, 1.5, 1.4], jumps: [0, 2, 3, 3, 4, 5], dmg: [0, 16, 18, 22, 26, 30] };
WSTAT.frost = { cd: [0, 4.0, 3.8, 3.5, 3.2, 2.8], rad: [0, 58, 64, 70, 78, 88], dmg: [0, 8, 10, 14, 18, 24], dur: [0, 1.5, 1.8, 2.0, 2.4, 3.0], f: [0, 0.55, 0.5, 0.45, 0.35, 0.2] };
WSTAT.shield = { count: [0, 2, 2, 3, 3, 4], dmg: [0, 7, 10, 10, 13, 17], rad: [0, 22, 22, 24, 26, 28], spd: [0, 2.2, 2.2, 2.6, 2.6, 3.2], kb: [0, 60, 60, 60, 90, 90] };
WSTAT.crystal = { count: [0, 1, 1, 2, 2, 3], dmg: [0, 11, 14, 14, 18, 22], bounce: [0, 2, 3, 3, 4, 5], cd: [0, 1.5, 1.4, 1.4, 1.3, 1.1] };
// evolutions (index 6)
WSTAT.pulse.dmg.push(46); WSTAT.pulse.cd.push(0.85); WSTAT.pulse.kb.push(140); WSTAT.pulse.area = [1, 1, 1, 1, 1, 1, 1.3];
WSTAT.spark.count.push(6); WSTAT.spark.dmg.push(26); WSTAT.spark.pierce.push(4); WSTAT.spark.cd.push(0.5);
WSTAT.wisps.count.push(6); WSTAT.wisps.dmg.push(20); WSTAT.wisps.rad.push(42); WSTAT.wisps.spd.push(4.2);
WSTAT.chain.cd.push(1.0); WSTAT.chain.jumps.push(8); WSTAT.chain.dmg.push(42);
WDEF.meteor = { name: 'Falling Stars', desc: ['A star falls on a nearby foe for 26 damage.', '+1 star, damage +15%.', 'Damage +20%, wider blast.', '+1 star, damage +15%, wider blast.', 'Damage +25%, cooldown -12%.'] };
WSTAT.meteor = { cd: [0, 3.2, 3.0, 2.8, 2.5, 2.2], count: [0, 1, 2, 2, 3, 3], dmg: [0, 26, 30, 36, 42, 52], r: [0, 18, 18, 21, 23, 25] };
WSTAT.meteor.cd.push(1.5); WSTAT.meteor.count.push(6); WSTAT.meteor.dmg.push(70); WSTAT.meteor.r.push(30);
WSTAT.trail.dps.push(46); WSTAT.trail.r.push(17); WSTAT.trail.life.push(5);
WSTAT.boomer.count.push(4); WSTAT.boomer.dmg.push(38); WSTAT.boomer.range.push(190); WSTAT.boomer.cd.push(1.3);
WSTAT.shield.count.push(6); WSTAT.shield.dmg.push(22); WSTAT.shield.rad.push(31); WSTAT.shield.spd.push(3.6); WSTAT.shield.kb.push(120);
WSTAT.crystal.count.push(3); WSTAT.crystal.dmg.push(32); WSTAT.crystal.bounce.push(9); WSTAT.crystal.cd.push(0.95);
WSTAT.frost.cd.push(2.2); WSTAT.frost.rad.push(120); WSTAT.frost.dmg.push(38); WSTAT.frost.dur.push(4); WSTAT.frost.f.push(0.05);
var EVO = {
  pulse: { req: 'lantern', name: 'Solar Flare', desc: 'Pulse radius +30%, 46 damage, heavy knockback.' },
  spark: { req: 'haste', name: 'Storm Volley', desc: 'Six sparks that pierce 4, fired every 0.5s.' },
  wisps: { req: 'boots', name: 'Spirit Ring', desc: 'Six wisps in a wide, fast ring.' },
  chain: { req: 'might', name: 'Thunderstorm', desc: 'Lightning jumps 8 times for 42 damage.' },
  frost: { req: 'armor', name: 'Absolute Zero', desc: 'A vast nova that all but freezes foes.' },
  trail: { req: 'heart', name: 'Phoenix Wake', desc: 'Wide golden flames that heal you while you stand in them.' },
  boomer: { req: 'magnet', name: 'Lodestar Chakram', desc: 'Four huge discs that drag foes and shards along.' },
  shield: { req: 'multi', name: 'Mirror Aegis', desc: 'Six mirrored shields that reflect shots back at foes.' },
  crystal: { req: 'crit', name: 'Razor Prism', desc: 'Always-crit crystals, 9 bounces, blast on the last.' },
  meteor: { req: 'luck', name: 'Cataclysm', desc: 'Six huge stars that leave burning craters.' }
};
var PDEF = {
  lantern: { name: 'Bright Wick', desc: 'Light radius +12%. Pushes back the dark.' },
  boots: { name: 'Cave Boots', desc: 'Move speed +10%.' },
  might: { name: 'Ember Heart', desc: 'All damage +12%.' },
  haste: { name: 'Quick Oil', desc: 'Weapon cooldowns -7%.' },
  magnet: { name: 'Lodestone', desc: 'Shard pickup range +35%.' },
  heart: { name: 'Vital Glow', desc: 'Max HP +20, heal 20, regen 0.25 HP/s.' },
  armor: { name: 'Stone Skin', desc: 'Take 8% less damage.' },
  crit: { name: 'Keen Edge', desc: 'Crit chance +8%. Crits deal double damage.' },
  luck: { name: 'Lucky Moss', desc: 'More hearts drop and shards sometimes double.' },
  multi: { name: 'Echo Lens', desc: '+1 spark, wisp, boomerang, crystal, star, lance and seed, and +1 lightning jump.' },
  xp: { name: 'Glimmer Lens', desc: 'Shards give 12% more XP.' }
};
var ICON_FOR = { pulse: 'pulse', spark: 'spark', wisps: 'wisps', trail: 'trail', lantern: 'lantern', boots: 'boots', might: 'might', haste: 'haste', magnet: 'magnet', heart: 'heart' };
Object.keys(WDEF).concat(Object.keys(PDEF)).forEach(function (k) { ICON_FOR[k] = k; });
var MAXLV = 5, MAXW = 5, MAXP = 5;
var PMAX = { lantern: 5, boots: 5, might: 5, haste: 5, magnet: 5, heart: 5, armor: 5, crit: 5, luck: 5, multi: 3, xp: 5 };

var ET = {
  bat: { hp: 6, spd: 40, dmg: 4, r: 5, xp: 1, eye: '#ff3050', burst: ['#7448a8', '#4a2a6a', '#ff3050'] },
  slime: { hp: 15, spd: 23, dmg: 6, r: 5, xp: 2, eye: '#b0ffb0', burst: ['#7ae080', '#3aa050', '#d8ffd8'] },
  spider: { hp: 11, spd: 64, dmg: 6, r: 5, xp: 2, eye: '#ffcc30', burst: ['#8e3c2a', '#ffcc30', '#5a2418'] },
  golem: { hp: 75, spd: 19, dmg: 14, r: 7, xp: 6, eye: '#ff8a20', burst: ['#84849a', '#5c5c6a', '#ff8a20'] },
  imp: { hp: 9, spd: 34, dmg: 7, r: 5, xp: 3, eye: '#ffe060', burst: ['#e04a30', '#ffe060', '#8a1c18'] },
  spitter: { hp: 17, spd: 30, dmg: 5, r: 5, xp: 4, eye: '#d8ff50', burst: ['#3aa6a0', '#d8ff50', '#1f6a68'] },
  boar: { hp: 55, spd: 24, dmg: 14, r: 7, xp: 8, eye: '#ff4030', burst: ['#9a6238', '#f4ecd0', '#ff4030'] },
  mage: { hp: 28, spd: 32, dmg: 5, r: 5, xp: 9, eye: '#70ffff', burst: ['#c04aa8', '#70ffff', '#7a2468'] },
  prismbat: { hp: 8, spd: 46, dmg: 5, r: 5, xp: 2, eye: '#40e0ff', burst: ['#7ad8f0', '#3a90d0', '#ffffff'] },
  firebat: { hp: 10, spd: 50, dmg: 6, r: 5, xp: 2, eye: '#ffe040', burst: ['#ff7a20', '#ffc040', '#c03010'] },
  moth: { hp: 12, spd: 58, dmg: 6, r: 5, xp: 3, eye: '#ffff80', burst: ['#e0e060', '#a0a030', '#ffffff'] },
  sporeling: { hp: 7, spd: 52, dmg: 4, r: 4, xp: 1, sc: 0.85, eye: '#ffff80', burst: ['#c0e050', '#80a030', '#ffffff'] },
  beetle: { hp: 34, spd: 20, dmg: 9, r: 6, xp: 5, sc: 1.2, eye: '#40e0ff', burst: ['#4090e0', '#80d0ff', '#ffffff'] },
  jelly: { hp: 20, spd: 18, dmg: 6, r: 5, xp: 5, sc: 1.1, eye: '#ff80ff', burst: ['#d060ff', '#ff90ff', '#ffffff'] },
  lavaslug: { hp: 30, spd: 16, dmg: 8, r: 6, xp: 5, sc: 1.15, eye: '#ffe040', burst: ['#ff6020', '#ffa030', '#702010'] },
  eel: { hp: 14, spd: 36, dmg: 8, r: 5, xp: 4, sc: 1.1, eye: '#ffff60', burst: ['#30c0c0', '#a0f0f0', '#106070'] },
  cinder: { hp: 14, spd: 40, dmg: 9, r: 5, xp: 4, eye: '#ffffff', burst: ['#ffa030', '#ff6020', '#fff0a0'] },
  crab: { hp: 50, spd: 22, dmg: 12, r: 7, xp: 7, eye: '#ffe040', burst: ['#e04030', '#ffb090', '#802018'] },
  sentinel: { hp: 22, spd: 22, dmg: 5, r: 5, xp: 6, eye: '#40ffff', burst: ['#40c0e0', '#c0f8ff', '#106080'] },
  pyre: { hp: 24, spd: 28, dmg: 5, r: 5, xp: 7, eye: '#ffe040', burst: ['#ff7020', '#ffd060', '#901808'] },
  toadstool: { hp: 24, spd: 20, dmg: 5, r: 5, xp: 6, eye: '#ffa0ff', burst: ['#e060b0', '#ffc0e0', '#802060'] },
  goblin: { hp: 40, spd: 50, dmg: 0, r: 5, xp: 0, sc: 1.1, eye: '#ffffff', burst: ['#ffd040', '#fff0a0', '#a08010'] },
  prism: { hp: 2000, spd: 20, dmg: 14, r: 12, xp: 0, eye: '#ff40ff', burst: ['#7ad8ff', '#c0f4ff', '#ff40ff'] },
  leviathan: { hp: 2800, spd: 30, dmg: 18, r: 12, xp: 0, eye: '#ffe060', burst: ['#30c0c0', '#a0f0f0', '#ffe060'] },
  spore: { hp: 3600, spd: 14, dmg: 16, r: 13, xp: 0, eye: '#ff80ff', burst: ['#e060a8', '#ffd8ec', '#80ff80'] },
  cinderdrake: { hp: 4800, spd: 26, dmg: 22, r: 12, xp: 0, eye: '#ffe040', burst: ['#ff6a20', '#ffd060', '#a02a18'] },
  boss: { hp: 6500, spd: 24, dmg: 24, r: 13, xp: 0, eye: '#ff40ff', burst: ['#ff40ff', '#8a4ab8', '#ffffff'] }
};


// ---------------------------------------------------------------- world data
var ZS = 1700, ZO = 8250, CWH = 150, GD = 840, GSPAN = 560, LBND = 5310;
var ZKEYS = ['hollow', 'crystal', 'grotto', 'mush', 'lava'];
var ZONES = {
  hollow: { name: 'Glow Hollow', cx: 0, cy: 0, tier: 0, dark: [3, 2, 9], tint: 'warm', map: '#4a3a5a', bpm: 92, tr: 0, arp: 'square', lead: 'square' },
  crystal: { name: 'Crystal Caverns', cx: 0, cy: -ZO, tier: 1, dark: [2, 5, 20], tint: 'cyan', map: '#2a5a90', bpm: 100, tr: 5, arp: 'sine', lead: 'triangle' },
  grotto: { name: 'Flooded Grotto', cx: ZO, cy: 0, tier: 2, dark: [1, 9, 13], tint: 'teal', map: '#1f6a6a', bpm: 80, tr: -2, arp: 'triangle', lead: 'sine' },
  mush: { name: 'Mushroom Hollows', cx: -ZO, cy: 0, tier: 3, dark: [6, 9, 4], tint: 'mag', map: '#7a3a70', bpm: 96, tr: 3, arp: 'square', lead: 'sawtooth' },
  lava: { name: 'Lava Depths', cx: 0, cy: ZO, tier: 4, dark: [18, 3, 2], tint: 'red', map: '#8a3018', bpm: 108, tr: -4, arp: 'square', lead: 'square' }
};
ZONES.cave = { name: 'Hidden Cave', cx: 99999, cy: 99999, tier: 2, dark: [8, 2, 18], tint: 'mag', map: '#6a3aa0', bpm: 78, tr: 3, arp: 'triangle', lead: 'sine' };
var CAVES = { hollow: { guard: 'golem' }, crystal: { guard: 'sentinel' }, grotto: { guard: 'crab' }, mush: { guard: 'toadstool' }, lava: { guard: 'golem' } };
var CKEYS = Object.keys(CAVES), cOpen = {}, cState = {}, nCaveOpen = 0;
function inRect(r, x, y) { return x > r[0] && x < r[2] && y > r[1] && y < r[3]; }
var GATES = [
  { zone: 'crystal', x: 0, y: -GD, w: GSPAN, h: 18, key: null },
  { zone: 'grotto', x: GD, y: 0, w: 18, h: GSPAN, key: 'k_tide' },
  { zone: 'mush', x: -GD, y: 0, w: 18, h: GSPAN, key: 'k_moss' },
  { zone: 'lava', x: 0, y: GD, w: GSPAN, h: 18, key: 'k_magma' }
];
var ITEMS = {
  r_prism: { name: 'Prism Core', col: '#7ad8ff' }, r_tide: { name: 'Tide Pearl', col: '#60f0e0' }, r_spore: { name: 'Spore Heart', col: '#ff80d0' }, r_ember: { name: 'Ember Sigil', col: '#ff8a30' },
  k_tide: { name: 'Tide Key', col: '#40d0ff' }, k_moss: { name: 'Moss Key', col: '#80e060' }, k_magma: { name: 'Magma Key', col: '#ff8030' }, k_sigil: { name: 'Maw Sigil', col: '#b070f0' }
};
var ZBOSS = {
  crystal: { type: 'prism', relic: 'r_prism', drop: 'k_tide' },
  grotto: { type: 'leviathan', relic: 'r_tide', drop: 'k_moss' },
  mush: { type: 'spore', relic: 'r_spore', drop: 'k_magma' },
  lava: { type: 'cinderdrake', relic: 'r_ember', drop: 'k_sigil' }
};
var BOSSDEF = {
  boss: { name: 'SHADOW MAW', bar: '#d040e0', col: '#ff9aff' },
  prism: { name: 'PRISM WARDEN', bar: '#40b8f0', col: '#a8ecff' },
  leviathan: { name: 'TIDE LEVIATHAN', bar: '#20b0b0', col: '#90f0e0' },
  spore: { name: 'SPORE MOTHER', bar: '#d04a98', col: '#ffa0d8' },
  cinderdrake: { name: 'CINDER DRAKE', bar: '#e05018', col: '#ffb060' }
};
var GUARDS = {
  crystal: ['beetle', 'beetle', 'sentinel', 'beetle', 'sentinel', 'prismbat'],
  grotto: ['crab', 'jelly', 'eel', 'crab', 'jelly', 'eel'],
  mush: ['toadstool', 'sporeling', 'toadstool', 'moth', 'sporeling', 'toadstool'],
  lava: ['pyre', 'cinder', 'lavaslug', 'pyre', 'cinder', 'lavaslug']
};
ICONS.rchest = recolor([ICONS.chest], 190, 1.3, 1.1)[0];
ET.crack = { hp: 60, spd: 0, dmg: 0, r: 10, xp: 0, sc: 1, eye: '#d0a0ff', burst: ['#8a7a9a', '#d0a0ff', '#4a4258'] };
var WAVEZ = {
  crystal: ['prismbat', 'beetle', 'sentinel', 'prismbat', 'mage', 'beetle', 'sentinel', 'golem', 'mage'],
  grotto: ['bat', 'eel', 'jelly', 'crab', 'eel', 'spitter', 'jelly', 'boar', 'crab'],
  mush: ['sporeling', 'moth', 'toadstool', 'sporeling', 'slime', 'toadstool', 'moth', 'mage', 'spider'],
  lava: ['firebat', 'cinder', 'lavaslug', 'pyre', 'firebat', 'golem', 'cinder', 'boar', 'pyre']
};
var CHARS = [
  { id: 'wick', name: 'Wick', role: 'Lantern-Bearer', weapon: 'pulse', trait: 'Bright Soul: light radius +12%.', tr: { light: 0.12 }, hint: '' },
  { id: 'sparrow', name: 'Sparrow', role: 'Cave Ranger', weapon: 'spark', trait: 'Fleet Foot: speed +12%, crit +6%.', tr: { spd: 0.12, crit: 0.06 }, hint: 'Survive 4:00 in a full run.' },
  { id: 'ember', name: 'Ember', role: 'Pyromancer', weapon: 'trail', trait: 'Hot Blood: damage +20%.', tr: { dmg: 0.2 }, hint: 'Find any relic.' },
  { id: 'marrow', name: 'Marrow', role: 'Stone Warden', weapon: 'shield', trait: 'Stoneskin: 12% less damage, +25 HP.', tr: { armor: 0.12, hp: 25 }, hint: 'Defeat a zone boss.' },
  { id: 'voltra', name: 'Voltra', role: 'Storm Caller', weapon: 'chain', trait: 'Quick Mind: cooldowns -10%, XP +15%.', tr: { cd: 0.1, xp: 0.15 }, hint: 'Defeat the Shadow Maw.' },
  { id: 'tarn', name: 'Tarn', role: 'Disc Thrower', weapon: 'boomer', trait: 'Magnetic: pickup range +50%, XP +6%.', tr: { mag: 0.5, xp: 0.06 }, hint: 'Break into a hidden cave.' },
  { id: 'rime', name: 'Rime', role: 'Frost Witch', weapon: 'frost', trait: 'Cold Blood: regen 1.2 HP/s, light +10%.', tr: { regen: 1.2, light: 0.1 }, hint: 'Reach level 15 in one run.' },
  { id: 'quartz', name: 'Quartz', role: 'Gem Cutter', weapon: 'crystal', trait: 'Keen Eye: crit +12%, damage +5%.', tr: { crit: 0.12, dmg: 0.05 }, hint: 'Place a relic on its altar.' },
  { id: 'mira', name: 'Mira', role: 'Wisp Caller', weapon: 'wisps', trait: 'Lucky Wisps: luck +2, speed +5%, light +8%.', tr: { luck: 2, spd: 0.05, light: 0.08 }, hint: 'Survive 8:00 in a full run.' },
  { id: 'nova', name: 'Nova', role: 'Star Caller', weapon: 'meteor', trait: 'Glass Cannon: cooldowns -12%, damage +10%, -20 HP.', tr: { cd: 0.12, dmg: 0.1, hp: -20 }, hint: 'Defeat all four zone bosses.' }
];
function charDef(id) { for (var i = 0; i < CHARS.length; i++) if (CHARS[i].id === id) return CHARS[i]; return CHARS[0]; }
var ACHV = [
  { id: 'relic', name: 'Relic Hunter', desc: 'Find a relic.' },
  { id: 'gate', name: 'Open Sesame', desc: 'Unlock a gate.' },
  { id: 'chest', name: 'Treasure Seeker', desc: 'Open 5 chests in one run.' },
  { id: 'goblin', name: 'Gotcha!', desc: 'Catch a loot goblin.' },
  { id: 'boss1', name: 'Warden Down', desc: 'Defeat a zone boss.' },
  { id: 'bossall', name: 'Zone Conqueror', desc: 'Defeat all four zone bosses.' },
  { id: 'explorer', name: 'Cartographer', desc: 'Visit all five zones in one run.' },
  { id: 'evolve', name: 'Evolved', desc: 'Evolve a weapon.' },
  { id: 'lv10', name: 'Glow Up', desc: 'Reach level 10.' },
  { id: 'kills500', name: 'Exterminator', desc: 'Get 500 kills in one run.' },
  { id: 'night', name: 'Night Owl', desc: 'Survive 5:00.' },
  { id: 'win', name: 'The Cave Is Lit', desc: 'Defeat the Shadow Maw and starve the hunger — for a while.' },
  { id: 'secret', name: 'Secret Keeper', desc: 'Break into a hidden cave.' },
  { id: 'warden', name: 'Warden Slayer', desc: 'Defeat a cave warden.' },
  { id: 'curseend', name: 'Curse Breaker', desc: 'Place a relic on its altar.' },
  { id: 'evo3', name: 'Triple Threat', desc: 'Have 3 evolved weapons.' }
];
var unlocks = load('unlocks', { wick: true }), ach = load('ach', {}), meta = load('meta', { runs: 0, wins: 0 });
if (!unlocks || typeof unlocks !== 'object' || Array.isArray(unlocks)) unlocks = { wick: true };
if (!ach || typeof ach !== 'object' || Array.isArray(ach)) ach = {};
if (!meta || typeof meta !== 'object' || Array.isArray(meta)) meta = { runs: 0, wins: 0 };
unlocks.wick = true;
// Demo mode: every character is selectable and every zone gate starts open. On by default for demos; ?demo=0 turns it off, and the title button toggles it.
var demo = load('demo', true);
if (params.get('demo') === '0') demo = false; else if (params.get('demo') === '1') demo = true;
function isUnlocked(id) { return (demo && id !== 'shadow') || !!unlocks[id]; } // v20: the Shadow must be earned, even in demo mode
function setDemo(v) { demo = v; store('demo', demo); if (!isUnlocked(selChar)) selChar = 'wick'; }

// ---------------------------------------------------------------- state
var state = 'title', stateT = 0, mode = 'full', GOAL = 600, TSC = 1, XPM = 1, SIM = 1, BOSSHP = 1;
// goal = seconds of real play to the boss. TSC = 600 / goal squeezes the 10-minute schedule into it. sim = how fast the world runs (move, foes, shots, cooldowns, magnet, timers) per real second.
var MODES = { full: { goal: 600, xp: 1, sim: 1, boss: 1 }, quick: { goal: 180, xp: 2.8, sim: 1.3, boss: 0.7 } };
var elapsed = 0, T = 0, realT = 0;
var eprojs = [], booms = [], bolts = [], ricos = [], metas = [], forceCrit = false, curseT = 0, curSet = {}, bq = [], bShow = null, player, enemies, projs, shards, patches, parts, texts, rings, kills, level, xp, xpNext, pending, choices, choiceReady, choiceSel;
var weapons, passives, stats, boss, bossSpawned, nextWave, spawnAcc, shake, hurtFlash, banner, deathT, wonT, pulseFlash, cam;
var god = false, best = load('best', null);
var curChar = 'wick', selChar = 'wick', pendMode = 'full', trait = {}, curZone = 'hollow', gOpen = {}, inv = {}, wz = {}, items = [], toasts = [], rs = {}, mawCall = 0, goblinT = 30, hint = null, bossDead = 0, dkc = [3, 2, 9], glowDecos = [];
var keys = {}, joy = null, buttons = [], hover = null, titleEyes = [];
var ptr = { x: 0, y: 0, mouse: false }, pauseSlots = [], pauseHover = null;

function need(l) { return Math.floor(2 + l * 2 + Math.pow(l, 1.45)); }
function lk() { return passives.luck + (trait.luck || 0); }
function mightM() { return (1 + 0.12 * passives.might) * (1 + (trait.dmg || 0)) * (inv.r_ember ? 1.15 : 1); }
function hasteM() { return (1 - 0.07 * passives.haste) * (1 - (trait.cd || 0)); }
function speedP() { return 54 * (1 + 0.1 * passives.boots) * (1 + (trait.spd || 0)) * (inv.r_tide ? 1.12 : 1); }
function pickR() { return 30 * (1 + 0.35 * passives.magnet + (trait.mag || 0)); }
function lightR() {
  var base = 72 * (1 + 0.12 * passives.lantern) * (1 + (trait.light || 0)) * (inv.r_prism ? 0.82 : 1);
  var dim = 1 - 0.38 * clamp(T / 600, 0, 1);
  return Math.max(32, base * dim) * (1 + pulseFlash * 0.12) * (MAPN ? envLight : 1);
}

function resetGame(m, cid) {
  mode = m || 'full';
  var MD = MODES[mode] || MODES.full; GOAL = MD.goal; TSC = 600 / GOAL; XPM = MD.xp; SIM = MD.sim; BOSSHP = MD.boss;
  elapsed = 0; T = 0;
  player = { x: 0, y: 0, hp: 120, maxHp: 120, inv: 0, facing: 1, moving: false, anim: 0, trailD: 0, trailT: 0, regenAcc: 0, stamina: 100, stamMax: 100, dashT: 0, dashCd: 0, dashVx: 0, dashVy: 0, spaceWas: false };
  enemies = []; projs = []; shards = []; patches = []; parts = []; texts = []; rings = []; eprojs = []; booms = []; bolts = []; ricos = []; metas = []; bq = []; bShow = null;
  kills = 0; level = 1; xp = 0; xpNext = need(1); pending = 0; choices = []; choiceSel = 0;
  weapons = { pulse: { lvl: 1, t: 0.6 }, spark: { lvl: 0, t: 0 }, wisps: { lvl: 0, ang: 0 }, trail: { lvl: 0, t: 0 }, boomer: { lvl: 0, t: 0 }, chain: { lvl: 0, t: 0 }, frost: { lvl: 0, t: 0 }, shield: { lvl: 0, ang: 0 }, meteor: { lvl: 0, t: 0 }, crystal: { lvl: 0, t: 0 }, icicle: { lvl: 0, t: 0 }, tide: { lvl: 0, t: 0 }, seed: { lvl: 0, t: 0 }, hammer: { lvl: 0, t: 0 }, beam: { lvl: 0, ang: 0 } };
  lances = []; hams = [];
  passives = { lantern: 0, boots: 0, might: 0, haste: 0, magnet: 0, heart: 0, armor: 0, crit: 0, luck: 0, multi: 0, xp: 0, chill: 0, coral: 0, bloom: 0, bellows: 0, starseed: 0 };
  stats = { dmg: {}, taken: 0, blocked: 0 };
  boss = null; bossSpawned = false; nextWave = 60; spawnAcc = 0; shake = 0; hurtFlash = 0; banner = null;
  deathT = 0; wonT = 0; pulseFlash = 0;
  cam = { x: -BW / 2, y: -BH / 2 };
  curChar = cid || curChar; if (!isUnlocked(curChar)) curChar = 'wick';
  var CD = charDef(curChar); trait = CD.tr;
  if (CD.weapon !== 'pulse') { weapons.pulse.lvl = 0; weapons[CD.weapon].lvl = 2; weapons[CD.weapon].t = 0.5; }
  player.maxHp = 120 + (trait.hp || 0); player.hp = player.maxHp;
  initWorld();
  titleEyes = [];
  for (var i = 0; i < 9; i++) titleEyes.push({ a: rand(0, Math.PI * 2), d: rand(95, 200), c: ['#ff3050', '#ffcc30', '#b0ffb0', '#ff8a20'][i % 4], ph: rand(0, 10) });
}

var transAt = -9;
function setState(s) { var was = state; state = s; stateT = 0; joy = null; hover = null; choiceSel = 0; focusId = null; if (!OPT.motion && s !== was && s !== 'play' && s !== 'loading') transAt = realT; }
function startGame(m, cid) {
  resetGame(m, cid); setState('play');
  musicResetPhrase();
  var tip = MAPN ? ('Keep the wick warm. Survive ' + fmtTime(GOAL) + '.') : ((mode === 'quick' ? '3 MIN RUN: Survive ' : 'Survive ') + fmtTime(GOAL) + '. Keep your light alive.');
  banner = { text: tip, life: 3.2 };
  if (MAPN && !load('tip1', false)) { store('tip1', true); addToast('Zone beacons start quests. Clear four to starve the Maw here.', MAPS[MAPN].col, 7); }
  else if (!MAPN && !load('tip0', false)) { store('tip0', true); addToast('Find relics, open gates, wake the four wardens. Glow Hollow is the apprenticeship.', '#f2c76e', 7); }
  if (!load('tipDash', false)) { store('tipDash', true); addToast('SPACE: short dash (uses stamina). Dark foes take less damage — keep them in the lantern.', '#9ae8ff', 7); }
  refreshQuestTrack();
}

// ---------------------------------------------------------------- spatial grid
var GRID = 24, grid = new Map();
function gkey(cx, cy) { return (cx + 32768) * 65536 + (cy + 32768); }
function gridBuild() {
  grid.clear();
  for (var i = 0; i < enemies.length; i++) {
    var e = enemies[i]; if (e.dead) continue;
    var k = gkey(Math.floor(e.x / GRID), Math.floor(e.y / GRID));
    var cell = grid.get(k); if (!cell) { cell = []; grid.set(k, cell); } cell.push(e);
  }
}
function query(x, y, r, cb) {
  var x0 = Math.floor((x - r - 16) / GRID), x1 = Math.floor((x + r + 16) / GRID);
  var y0 = Math.floor((y - r - 16) / GRID), y1 = Math.floor((y + r + 16) / GRID);
  for (var cx = x0; cx <= x1; cx++) for (var cy = y0; cy <= y1; cy++) {
    var cell = grid.get(gkey(cx, cy)); if (!cell) continue;
    for (var i = 0; i < cell.length; i++) {
      var e = cell[i]; if (e.dead) continue;
      var dx = e.x - x, dy = e.y - y, rr = r + e.r;
      if (dx * dx + dy * dy <= rr * rr) cb(e, dx, dy);
    }
  }
}

// ---------------------------------------------------------------- spawning
function spawnPos(margin) {
  for (var tries = 0; tries < 8; tries++) {
    var a = Math.random() * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
    var hw = BW / 2 + (margin || 14), hh = BH / 2 + (margin || 14);
    var t = Math.min(hw / Math.max(Math.abs(c), 1e-4), hh / Math.max(Math.abs(sn), 1e-4));
    var px = player.x + c * t, py = player.y + sn * t;
    if (walkable(px, py)) return { x: px, y: py };
  }
  return null;
}
function spawnEnemy(type, x, y, force) {
  var d = ET[type], isB = !!BOSSDEF[type];
  if (!force && !walkable(x, y)) return null;
  var tier = (ZONES[layoutZone(x, y) || HUBK] || ZONES[HUBK]).tier;
  var dr = Math.min(1, T / 120);
  var hpS = isB ? BOSSHP : (1 + T / 210) * (1 + 0.16 * tier) * (1 + 0.12 * dr);
  var e = {
    type: type, x: x, y: y, hp: d.hp * hpS, maxHp: d.hp * hpS, spd: d.spd * (isB ? 1 : rand(0.9, 1.12) * (1 + 0.06 * dr)),
    dmg: d.dmg * (isB ? 1 : (1 + T / 900) * (1 + 0.06 * tier) * (1 + 0.1 * dr)), r: d.r, sc: d.sc || 1, xp: d.xp, flash: 0, kx: 0, ky: 0, anim: rand(0, 1), lastWisp: -9, lb: -9, ls: -9, slow: 0, slowF: 1, dead: false,
    blink: rand(0, 6), isBoss: isB
  };
  if (type === 'boss') { e.summonT = 3; e.chargeT = 5; e.charge = 0; e.tele = 0; e.cdx = 0; e.cdy = 0; e.ringT = 6; }
  if (type === 'prism') { e.a = 3; e.b = 6; e.c = 2.5; e.sp = 0; e.sf = 0; e.spin = 0; }
  if (type === 'leviathan') { e.ph = 'swim'; e.pt = 3; e.dl = 0; e.sm = 8; e.ddx = 0; e.ddy = 0; }
  if (type === 'spore') { e.a = 2.5; e.b = 5; e.c = 3; }
  if (type === 'cinderdrake') { e.ph = 'walk'; e.pt = 6; e.a = 2.5; e.pf = 0; e.ddx = 0; e.ddy = 0; }
  if (DASH[type]) { e.ph = 'walk'; e.pt = rand(0.8, 2); e.ddx = 0; e.ddy = 0; }
  if (SHOOT[type]) { e.ft = rand(1.2, 2.8); e.sd = Math.random() < 0.5 ? -1 : 1; }
  enemies.push(e);
  return e;
}
var DASH = {
  imp: { tele: 0.55, dash: 0.38, mult: 5.2, rest: 0.55, range: 135, cd: [1.4, 2.6] },
  boar: { tele: 0.9, dash: 0.55, mult: 7.5, rest: 0.9, range: 190, cd: [2.2, 3.6] }
};
var SHOOT = {
  spitter: { dist: 100, cd: [2.4, 3.4], spd: 78, n: 1, spread: 0, dm: 1.5, col: '#d8ff50' },
  mage: { dist: 115, cd: [3.2, 4.2], spd: 88, n: 3, spread: 0.3, dm: 1.3, col: '#ff60ff' }
};
function pickType(z) {
  if (MAPN) return pickTypeNew(ZONES[z] || ZONES[HUBK]);
  var w;
  if (z === 'crystal') w = { prismbat: 3, beetle: 2.2, sentinel: 1.3, imp: 0.6, mage: T > 150 ? 0.9 : 0, golem: T > 250 ? 0.6 : 0 };
  else if (z === 'grotto') w = { bat: 1.5, eel: 2.4, jelly: 2.2, crab: 1.6, spitter: 1, boar: T > 200 ? 0.6 : 0 };
  else if (z === 'mush') w = { sporeling: 3.2, moth: 2.2, toadstool: 1.6, slime: 1.5, spider: 1, mage: T > 200 ? 0.8 : 0 };
  else if (z === 'lava') w = { firebat: 3, lavaslug: 2, cinder: 2, pyre: 1.2, golem: 1.2, boar: T > 150 ? 1 : 0 };
  else w = { bat: 3, slime: T > 25 ? 2.4 : 0, spider: T > 100 ? 1.4 + T / 300 : 0, imp: T > 70 ? 0.9 + T / 500 : 0, spitter: T > 140 ? 0.8 + T / 700 : 0,
    golem: T > 220 ? 0.4 + T / 380 : 0, boar: T > 300 ? 0.35 + T / 1200 : 0, mage: T > 400 ? 0.5 + T / 900 : 0 };
  var tot = 0, k; for (k in w) tot += w[k];
  var r = Math.random() * tot;
  for (k in w) { r -= w[k]; if (r <= 0) return k; }
  return 'bat';
}
function shooterCount() { var n = 0; for (var i = 0; i < enemies.length; i++) if (SHOOT[enemies[i].type] && !enemies[i].dead) n++; return n; }
function fireEnemyShot(e, ang, spd, dmg, col, life) {
  if (e) e.atkT = realT;
  if (eprojs.length > 220) return;
  eprojs.push({ x: e.x, y: e.y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, life: life || 4.5, dmg: dmg, r: 3, col: col });
}
function aiDasher(e, dt, dx, dy, d, sf) {
  var D = DASH[e.type], s = e.spd * sf;
  e.pt -= dt;
  if (e.ph === 'walk') {
    e.x += dx / d * s * dt; e.y += dy / d * s * dt;
    if (e.pt <= 0) {
      if (d < D.range) { e.ph = 'tele'; e.pt = D.tele; e.ddx = dx / d; e.ddy = dy / d; sfx('warn'); }
      else e.pt = 0.3;
    }
  } else if (e.ph === 'tele') {
    if (e.pt > D.tele * 0.45) { e.ddx = dx / d; e.ddy = dy / d; }
    if (e.pt <= 0) { e.ph = 'dash'; e.pt = D.dash; sfx('dash'); }
  } else if (e.ph === 'dash') {
    e.x += e.ddx * s * D.mult * dt; e.y += e.ddy * s * D.mult * dt;
    if (Math.random() < 0.8) parts.push({ x: e.x, y: e.y, vx: rand(-6, 6), vy: rand(-6, 6), life: 0.25, max: 0.25, c: ET[e.type].burst[0], glow: true });
    if (e.pt <= 0) { e.ph = 'rest'; e.pt = D.rest; }
  } else {
    e.x += dx / d * s * 0.3 * dt; e.y += dy / d * s * 0.3 * dt;
    if (e.pt <= 0) { e.ph = 'walk'; e.pt = rand(D.cd[0], D.cd[1]); }
  }
}
function aiShooter(e, dt, dx, dy, d, sf) {
  var C = SHOOT[e.type], s = e.spd * sf, mx = dx / d, my = dy / d;
  if (d > C.dist + 18) { e.x += mx * s * dt; e.y += my * s * dt; }
  else if (d < C.dist - 18) { e.x -= mx * s * 0.9 * dt; e.y -= my * s * 0.9 * dt; }
  else { e.x += -my * s * 0.5 * e.sd * dt; e.y += mx * s * 0.5 * e.sd * dt; }
  var onscreen = Math.abs(dx) < BW / 2 + 6 && Math.abs(dy) < BH / 2 + 6;
  if (!onscreen) { e.ft = Math.max(e.ft, 0.7); return; }
  e.ft -= dt;
  if (e.ft <= 0) {
    e.ft = rand(C.cd[0], C.cd[1]);
    var a = Math.atan2(dy, dx), k;
    for (k = 0; k < C.n; k++) fireEnemyShot(e, a + (k - (C.n - 1) / 2) * C.spread, C.spd, e.dmg * C.dm, C.col, 4.5);
    sfx('shoot');
  }
}
function updateSpawns(dt) {
  if (state !== 'play') return;
  if ((T >= 600 || (mawCall > 0 && T >= mawCall)) && !bossSpawned) {
    bossSpawned = true;
    var p = spawnPos(30) || { x: player.x + 50, y: player.y };
    boss = spawnEnemy('boss', p.x, p.y, true);
    banner = { text: 'THE SHADOW MAW AWAKENS', life: 3.5, big: true, boss: 'boss' };
    sfx('boss'); shake = Math.max(shake, 6);
  }
  goblinT -= dt * TSC / SIM;
  if (goblinT <= 0 && T > 20 && !bossSpawned) {
    goblinT = rand(55, 85);
    var gp = spawnPos();
    if (gp) { var gb = spawnEnemy('goblin', gp.x, gp.y); if (gb) { gb.life = 24; addToast('A loot goblin! Catch it!', '#ffd060', 3); sfx('warn'); } }
  }
  var rate = 0.8 * (1 + 0.12 * Math.min(1, T / 120)) * curseSpawnMul() * (1.0 + T / 55 + (T > 240 ? (T - 240) / 70 : 0));
  if (bossSpawned) rate *= 0.3; else if (hudBoss()) rate *= 0.55;
  if (curZone === 'cave') rate *= 0.25;
  var cap = isTouch ? 260 : 340;
  spawnAcc += rate * dt;
  while (spawnAcc >= 1) {
    spawnAcc -= 1;
    if (enemies.length >= cap) continue;
    var pos = spawnPos();
    if (!pos) continue;
    var ty = pickType(layoutZone(pos.x, pos.y) || HUBK);
    if (SHOOT[ty] && shooterCount() >= 4 + Math.floor(T / 75)) ty = 'bat';
    spawnEnemy(ty, pos.x, pos.y);
  }
  if (T >= nextWave && !bossSpawned) {
    var wave = Math.round(nextWave / 60);
    nextWave += 60;
    var WT = WAVEZ[layoutZone(player.x, player.y)] || ['bat', 'bat', 'spider', 'imp', 'golem', 'spitter', 'boar', 'imp', 'mage'];
    var type = WT[(wave - 1) % WT.length];
    var n = (type === 'golem' || type === 'boar' || type === 'crab' || type === 'beetle') ? 4 + wave : SHOOT[type] ? 4 + Math.floor(wave / 2) : DASH[type] ? 8 + wave * 2 : 10 + wave * 3;
    var rad = Math.max(BW, BH) * 0.62;
    for (var i = 0; i < n; i++) {
      var a = (i / n) * Math.PI * 2;
      spawnEnemy(type, player.x + Math.cos(a) * rad, player.y + Math.sin(a) * rad);
    }
    banner = { text: { golem: 'The stones are moving...', spider: 'Skittering in the dark!', imp: 'Imps! Watch for the lunge!', boar: 'Charging boars!', spitter: 'Spitters! Dodge the shots!', mage: 'Cave mages gather...', bat: 'A swarm descends!' }[type] || 'A horde emerges!', life: 2.4 };
    sfx('wave');
  }
}

// ---------------------------------------------------------------- effects
function burst(x, y, cols, n, spd, glow) {
  for (var i = 0; i < n; i++) {
    if (parts.length > 700) parts.shift();
    var a = Math.random() * Math.PI * 2, v = rand(0.3, 1) * spd;
    parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.25, 0.6), max: 0.6, c: cols[i % cols.length], glow: !!glow });
  }
}
function addText(x, y, t, col, crit) {
  if (texts.length > 45) texts.shift();
  texts.push({ x: x + rand(-3, 3), y: y, t: t, life: 0.6, max: 0.6, c: col || '#ffffff', crit: !!crit, e: crit !== undefined });
}
function dropShard(x, y, v) {
  if (shards.length > 360) {
    var s = shards[Math.floor(Math.random() * shards.length)];
    if (!s.heart) { s.v += v; return; }
  }
  shards.push({ x: x + rand(-2, 2), y: y + rand(-2, 2), v: v, att: false, spd: 0, ph: rand(0, 6) });
}
function shardColor(v) { return v >= 10 ? '#ff50e0' : v >= 3 ? '#40e0ff' : '#ffc040'; }

function inLanternLight(x, y) {
  var R = lightR();
  return Math.hypot(x - player.x, y - player.y) <= R;
}
function darkDmgMul(e) {
  // Monsters beyond the lantern take half damage — light is the bargain
  if (inLanternLight(e.x, e.y)) return 1;
  return 0.5;
}
function hurt(e, dmg, src, kx, ky) {
  if (e.dead) return;
  if (e.decoy) { e.flash = 0.06; if (Math.random() < 0.25) addText(e.x, e.y - 6, 'MIRAGE', '#d0c8ff'); return; }
  var crit = forceCrit || Math.random() < passives.crit * 0.08 + (trait.crit || 0) + (inv.r_prism ? 0.1 : 0);
  dmg = Math.max(1, Math.round(dmg * rand(0.9, 1.1) * (crit ? 2 + 0.25 * (passives.starseed || 0) : 1) * darkDmgMul(e)));
  e.hp -= dmg; e.flash = 0.1;
  if (artOn() && ART.applied.fx) ofxAdd(fxa(crit ? 'hit_crit' : 'hit_spark'), e.x, e.y - 2, { cap: 'hit', max: 8 });
  if (e.qboss && e.q && e.q.type === 'mirror') e.q.hits = (e.q.hits || 0) + 1;
  chillOnHit(e);
  stats.dmg[src] = (stats.dmg[src] || 0) + dmg;
  if (kx && !e.isBoss && !ET[e.type].still) { e.kx += kx; e.ky += ky; }
  var dx = e.x - player.x, dy = e.y - player.y;
  var lit = inLanternLight(e.x, e.y); addText(e.x, e.y - 6, dmg, !lit ? '#8a8098' : (crit ? '#ffa040' : e.type === 'boss' ? '#ff9aff' : dmg >= 30 ? '#ffd060' : '#ffffff'), crit && lit);
  if (e.hp <= 0) killEnemy(e); else sfx('hit');
}
function killEnemy(e) {
  e.dead = true; kills++;
  var d = ET[e.type];
  if (e.type === 'crack') { kills--; burst(e.x, e.y, d.burst, 24, 70, true); shake = Math.max(shake, 4); if (e.wing !== undefined) openWing(e.wing); else openCave(e.cave); return; }
  if (d.still) { kills--; burst(e.x, e.y, d.burst, 14, 60, true); if (e === rootGrip) rootGrip = null; if (e.onDie) e.onDie(e); return; }
  if (e.onDie) e.onDie(e);
  if (e.mini) wardenDown(e);
  burst(e.x, e.y, d.burst, e.isBoss ? 80 : (e.type === 'golem' || e.elite) ? 18 : 9, e.isBoss ? 120 : 55, true);
  artKill(e);
  if (e.type === 'boss') {
    shake = 12; wonT = 0; state = 'won'; stateT = 0; joy = null; eprojs = [];
    sfx('victory');
    for (var i = 0; i < enemies.length; i++) {
      var o = enemies[i]; if (!o.dead) { o.dead = true; burst(o.x, o.y, ET[o.type].burst, 5, 40, true); }
    }
    banner = { text: 'THE CAVE IS LIT!', life: 3, big: true };
    award('win'); unlockChar('voltra');
    return;
  }
  if (e.qboss) { qBossDead(e); return; }
  if (e.isBoss) { zoneBossDead(e); return; }
  sfx('kill'); bloomOnKill();
  dropShard(e.x, e.y, e.xp * (Math.random() < 0.08 * lk() ? 2 : 1) * (e.elite ? 3 : 1));
  var hc = e.type === 'golem' ? 0.05 : 0.009;
  if (Math.random() < hc * (1 + 0.3 * lk())) shards.push({ x: e.x, y: e.y, v: 0, heart: true, att: false, spd: 0, ph: 0 });
  var PK = ['magnet', 'bomb', 'freeze'];
  if (e.elite) { dropItem(PK[Math.floor(Math.random() * 3)], e.x, e.y); dropShard(e.x + 4, e.y, e.xp * 2); }
  else if (Math.random() < 0.006 * (1 + 0.3 * lk())) dropItem(PK[Math.floor(Math.random() * 3)], e.x, e.y);
  if (e.type === 'jelly') { var off = Math.random() * 6; for (var k = 0; k < 6; k++) fireEnemyShot(e, off + k / 6 * 6.283, 46, e.dmg * 0.8, '#ff90ff', 4); }
  if (e.type === 'goblin') {
    items.push({ kind: 'chest', x: e.x, y: e.y, ph: 0 });
    for (var g = 0; g < 6; g++) dropShard(e.x + rand(-8, 8), e.y + rand(-8, 8), 3);
    award('goblin'); addToast('The goblin dropped a chest!', '#ffd060', 3);
  }
  if (e.type === 'golem') shake = Math.max(shake, 2);
}
function damagePlayer(amount) {
  if (god || player.inv > 0 || state !== 'play') return;
  amount = Math.max(1, Math.round(amount * (inv.r_prism ? 1.2 : 1) * Math.max(0.2, 1 - 0.08 * passives.armor - (trait.armor || 0))));
  player.hp -= amount; stats.taken += amount; if (V20.log) V20.log.push([amount, qActive && qActive.sm && !qActive.sm.dead ? (qActive.sm.sk || 'walk') + ':' + qActive.sm.ph : '-', +T.toFixed(1), (function () { var nb = null, bd = 1e9; enemies.forEach(function (o) { if (o.dead) return; var dd = Math.hypot(o.x - player.x, o.y - player.y); if (dd < bd) { bd = dd; nb = o.type + '@' + Math.round(dd); } }); return nb; })()]);
  if (player.hp > 0 && player.hp < player.maxHp * 0.3) dropRelic();
  player.inv = 0.7 + (trait.ivn || 0); player.hurtT = realT; hurtFlash = 0.35; shake = Math.max(shake, 3.5);
  addText(player.x, player.y - 10, amount, '#ff5060');
  sfx('hurt');
  if (player.hp <= 0) {
    player.hp = 0; state = 'dying'; stateT = 0; deathT = 0; joy = null;
    burst(player.x, player.y, ['#ffb040', '#fff6c8', '#9a6ad0'], 40, 80, true);
    sfx('death');
  }
}

// ---------------------------------------------------------------- level up
function pickVictim(req) {
  var best = null, bl = 99, k, need = {};
  for (k in EVO) if (weapons[k].lvl > 0) need[EVO[k].req] = true;
  for (k in passives) { if (k === req || passives[k] <= 0 || need[k]) continue; if (passives[k] < bl) { bl = passives[k]; best = k; } }
  if (!best) for (k in passives) { if (k === req || passives[k] <= 0) continue; if (passives[k] < bl) { bl = passives[k]; best = k; } }
  return best;
}
function rollChoices() {
  var pool = [], k, ow = 0, op = 0, out = [], i, want = {};
  for (k in weapons) if (weapons[k].lvl > 0) ow++;
  for (k in passives) if (passives[k] > 0) op++;
  var evos = [];
  for (k in EVO) {
    if (weapons[k].lvl !== MAXLV) continue;
    if (passives[EVO[k].req] > 0) evos.push({ kind: 'evo', key: k, lvl: 6 }); else want[EVO[k].req] = true;
  }
  for (k in weapons) {
    var l = weapons[k].lvl;
    if (l >= MAXLV || (l === 0 && ow >= MAXW) || (l === 0 && !itemOpen(k))) continue;
    pool.push({ kind: 'w', key: k, lvl: l + 1, w: l === 0 ? 1.4 : 1.1 });
  }
  for (k in passives) {
    var pl = passives[k];
    if (pl >= PMAX[k] || (pl === 0 && !itemOpen(k))) continue;
    if (pl === 0 && op >= MAXP) { if (want[k]) { var vic = pickVictim(k); if (vic) pool.push({ kind: 'p', key: k, lvl: 1, w: 3.5, swap: vic }); } continue; }
    pool.push({ kind: 'p', key: k, lvl: pl + 1, w: want[k] ? 3.2 : (k === 'lantern' && T > 200 ? 1.2 : 0.8) });
  }
  if (evos.length) out.push(evos[Math.floor(Math.random() * evos.length)]);
  while (out.length < 3 && pool.length) {
    var tot = 0; for (i = 0; i < pool.length; i++) tot += pool[i].w;
    var r = Math.random() * tot;
    for (i = 0; i < pool.length; i++) { r -= pool[i].w; if (r <= 0) break; }
    i = Math.min(i, pool.length - 1);
    out.push(pool[i]); pool.splice(i, 1);
  }
  if (level === 2 && ow === 1 && !out.some(function (c) { return c.kind === 'w' && c.lvl === 1; })) {
    var fresh = Object.keys(weapons).filter(function (q) { return weapons[q].lvl === 0 && itemOpen(q); });
    out[0] = { kind: 'w', key: fresh[Math.floor(Math.random() * fresh.length)], lvl: 1 };
  }
  if (!out.length) out.push({ kind: 'heal' });
  return out;
}
function pairText(c) {
  if (c.kind === 'w') return EVO[c.key] ? 'Evolves with ' + PDEF[EVO[c.key].req].name : '';
  if (c.kind === 'p') { var ws = [], k; for (k in EVO) if (EVO[k].req === c.key) ws.push(WDEF[k].name); return ws.length ? 'Evolves ' + ws.join(', ') : ''; }
  return '';
}
function choiceInfo(c) {
  if (c.kind === 'heal') return { name: 'Warm Ember', icon: ICONS.heal, tag: 'HEAL', desc: 'Restore 40 HP.' };
  if (c.kind === 'evo') return { name: EVO[c.key].name, icon: evoIcon(c.key), tag: 'EVOLUTION', desc: EVO[c.key].desc, sub: 'Max ' + WDEF[c.key].name + ' + ' + PDEF[EVO[c.key].req].name, isNew: true, isEvo: true };
  if (c.kind === 'w') return { name: WDEF[c.key].name, icon: ICONS[ICON_FOR[c.key]], tag: c.lvl === 1 ? 'NEW WEAPON' : 'LV ' + c.lvl, desc: WDEF[c.key].desc[c.lvl - 1], sub: pairText(c), isNew: c.lvl === 1 };
  if (c.swap) return { name: PDEF[c.key].name, icon: ICONS[ICON_FOR[c.key]], tag: 'SWAP', desc: 'Replaces ' + PDEF[c.swap].name + ' to unlock an evolution.', sub: pairText(c), isNew: true };
  return { name: PDEF[c.key].name, icon: ICONS[ICON_FOR[c.key]], tag: passives[c.key] === 0 ? 'NEW' : 'LV ' + c.lvl, desc: PDEF[c.key].desc, sub: pairText(c), isNew: passives[c.key] === 0 };
}
function openLevelUp() {
  choices = rollChoices(); choiceReady = 0.4; setState('levelup'); sfx('level');
}
function applyChoice(i) {
  var c = choices[i]; if (!c) return;
  sfx('select');
  if (c.kind === 'heal') { player.hp = Math.min(player.maxHp, player.hp + 40); sfx('heal'); }
  else if (c.kind === 'w' || c.kind === 'evo') {
    weapons[c.key].lvl = c.lvl; if (c.lvl === 1) weapons[c.key].t = 0.25;
    if (c.kind === 'evo') { banner = { text: EVO[c.key].name.toUpperCase() + '!', life: 2.4, big: true }; shake = Math.max(shake, 5); sfx('level'); }
  }
  else {
    if (c.swap) { var vl = passives[c.swap]; passives[c.swap] = 0; if (c.swap === 'heart') { player.maxHp = Math.max(60, player.maxHp - 20 * vl); player.hp = Math.min(player.hp, player.maxHp); } addToast('Swapped ' + PDEF[c.swap].name + ' for ' + PDEF[c.key].name, '#ff90ff', 3.5); }
    passives[c.key] = c.lvl;
    if (c.key === 'heart') { player.maxHp += 20; player.hp = Math.min(player.maxHp, player.hp + 20); }
  }
  pending--;
  burst(player.x, player.y, ['#ffd060', '#fff6c8'], 16, 50, true);
  artChoiceFx(c);
  if (pending > 0) { choices = rollChoices(); choiceReady = 0.25; choiceSel = 0; }
  else setState('play');
}
function gainXP(v) {
  xp += v * XPM * (1 + 0.12 * passives.xp + (trait.xp || 0)) * (inv.r_spore ? 1.25 : 1);
  while (xp >= xpNext) { xp -= xpNext; level++; pending++; xpNext = need(level); }
}


// ---------------------------------------------------------------- world logic
var BATLIKE = { bat: 1, prismbat: 1, firebat: 1, moth: 1, sporeling: 1 };
var SLIMELIKE = { slime: 1, beetle: 1, jelly: 1, lavaslug: 1 };
DASH.eel = { tele: 0.5, dash: 0.5, mult: 6.5, rest: 0.5, range: 150, cd: [1.2, 2.2] };
DASH.crab = { tele: 0.7, dash: 0.35, mult: 5, rest: 0.8, range: 120, cd: [2, 3] };
DASH.cinder = { tele: 0.4, dash: 0.35, mult: 7, rest: 0.4, range: 170, cd: [1, 1.8] };
SHOOT.sentinel = { dist: 120, cd: [3, 4], spd: 70, n: 4, spread: 1.5708, dm: 1.2, col: '#80f0ff' };
SHOOT.toadstool = { dist: 105, cd: [2.8, 3.8], spd: 52, n: 2, spread: 0.5, dm: 1.6, col: '#ff80d0' };
SHOOT.pyre = { dist: 110, cd: [2.4, 3.2], spd: 90, n: 1, spread: 0, dm: 1.7, col: '#ff9030' };


// ---------------------------------------------------------------- cave map (deterministic, organic)
var CELL = 8, GN = 2484, HALF = GN * CELL / 2;
var NX = 0, NY = 0; // noise origin: zones are generated with the same noise they had when they sat 5,200 units out, so their shapes are unchanged
var GZ = new Uint8Array(GN * GN), MASK = new Uint8Array(GN * GN), EDT = null, MAPINFO = { side: {}, tunnels: {}, lane: {}, genMs: 0 };
var LANES = {
  // feats: ['fork', start u, length, bias, half-separation] = lane splits in two wide branches around a rock island and rejoins; ['pocket', u, side] = wide dead-end side branch ending in a chamber
  crystal: { a1: 110, l1: 2500, a2: 55, l2: 1500, feats: [['fork', 1950, 1800, 0, 470], ['pocket', 4150, 1], ['fork', 4900, 1700, -0.25, 470]] },
  grotto: { a1: 105, l1: 2700, a2: 60, l2: 1400, feats: [['pocket', 2200, -1], ['fork', 2900, 1800, 0.25, 470], ['fork', 4900, 1700, 0, 470]] },
  mush: { a1: 115, l1: 2400, a2: 50, l2: 1600, feats: [['fork', 1950, 1700, -0.2, 470], ['fork', 3900, 1800, 0.3, 470], ['pocket', 5900, 1]] },
  lava: { a1: 100, l1: 2600, a2: 58, l2: 1450, feats: [['fork', 2100, 1700, 0.2, 470], ['pocket', 4100, -1], ['fork', 4850, 1750, -0.3, 470]] }
};
var ZSPEC = {
  hollow: { R: 560, seed: 3, amp: [0.08, 0.06, 0.04], lobes: [[0.6, 700, 250], [2.5, 640, 215], [3.75, 720, 260], [5.3, 670, 205]], pillars: 3 },
  crystal: { R: 700, seed: 7, amp: [0.12, 0.07, 0.05], lobes: [[0.5, 780, 320], [-1.3, 760, 300], [1.9, 700, 260]], pillars: 4, side: 1.2, cave: -1.2 },
  grotto: { R: 720, seed: 13, amp: [0.13, 0.06, 0.04], lobes: [[-0.6, 800, 330], [1.3, 740, 290], [-1.95, 680, 250]], pillars: 4, side: 0.6, cave: -1.25 },
  mush: { R: 690, seed: 19, amp: [0.1, 0.09, 0.05], lobes: [[0.85, 760, 340], [-0.4, 820, 280], [-1.8, 700, 260]], pillars: 5, side: 1.9, cave: -1.15 },
  lava: { R: 730, seed: 29, amp: [0.14, 0.06, 0.04], lobes: [[-1.05, 780, 330], [0.35, 840, 280], [1.75, 700, 260]], pillars: 4, side: 1.15, cave: -1.3 }
};
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function vnoise(x, y, s) {
  var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  var a = hash(ix + s * 1013, iy - s * 7919), b2 = hash(ix + 1 + s * 1013, iy - s * 7919), c = hash(ix + s * 1013, iy + 1 - s * 7919), d = hash(ix + 1 + s * 1013, iy + 1 - s * 7919);
  return (a + (b2 - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}
function cellX(gx) { return (gx + 0.5) * CELL - HALF; }
function cellOf(x, y) { var gx = Math.floor((x + HALF) / CELL), gy = Math.floor((y + HALF) / CELL); if (gx < 0 || gy < 0 || gx >= GN || gy >= GN) return -1; return gy * GN + gx; }
function zfield(S, x, y, withP) {
  var dx = x - S.cx, dy = y - S.cy, d = Math.sqrt(dx * dx + dy * dy), th = Math.atan2(dy, dx), i;
  var f = S.R * (1 + S.amp[0] * Math.sin(2 * th + S.ph[0]) + S.amp[1] * Math.sin(3 * th + S.ph[1]) + S.amp[2] * Math.sin(5 * th + S.ph[2])) - d;
  for (i = 0; i < S.L.length; i++) {
    var L = S.L[i], lx = x - L.x, ly = y - L.y, dl = Math.sqrt(lx * lx + ly * ly);
    var fl = L.r * (1 + 0.1 * Math.sin(3 * Math.atan2(ly, lx) + L.p)) - dl; if (fl > f) f = fl;
  }
  f += (vnoise((x - NX) / 90, (y - NY) / 90, S.seed) - 0.5) * 60 + (vnoise((x - NX) / 30, (y - NY) / 30, S.seed + 5) - 0.5) * 16;
  if (withP) for (i = 0; i < S.P.length; i++) {
    var P = S.P[i], px = x - P.x, py = y - P.y, dp = Math.sqrt(px * px + py * py);
    if (dp > P.r * 1.5 + 20) continue;
    var fp = dp - P.r * (1 + 0.22 * Math.sin(3 * Math.atan2(py, px) + P.p)) + (vnoise((x - NX) / 18, (y - NY) / 18, S.seed + 9) - 0.5) * 10;
    if (fp < f) f = fp;
  }
  return f;
}
function stamp(x, y, hw, noise, code) {
  var r = hw + 10, gx0 = Math.max(0, Math.floor((x - r + HALF) / CELL)), gx1 = Math.min(GN - 1, Math.floor((x + r + HALF) / CELL));
  var gy0 = Math.max(0, Math.floor((y - r + HALF) / CELL)), gy1 = Math.min(GN - 1, Math.floor((y + r + HALF) / CELL));
  for (var gy = gy0; gy <= gy1; gy++) for (var gx = gx0; gx <= gx1; gx++) {
    var i = gy * GN + gx; if (GZ[i] !== 0) continue;
    var wx = cellX(gx), wy = cellX(gy), dx = wx - x, dy = wy - y;
    var lim = hw + (noise ? (vnoise((wx - NX) / 40, (wy - NY) / 40, 21) - 0.5) * 16 : 0);
    if (dx * dx + dy * dy < lim * lim) GZ[i] = code;
  }
}
function blob(x, y, R, seed, code, onlyRock) {
  var r = R * 1.25 + 30, gx0 = Math.max(0, Math.floor((x - r + HALF) / CELL)), gx1 = Math.min(GN - 1, Math.floor((x + r + HALF) / CELL));
  var gy0 = Math.max(0, Math.floor((y - r + HALF) / CELL)), gy1 = Math.min(GN - 1, Math.floor((y + r + HALF) / CELL));
  var p1 = hash(seed, 1) * 6.28, p2 = hash(seed, 2) * 6.28;
  for (var gy = gy0; gy <= gy1; gy++) for (var gx = gx0; gx <= gx1; gx++) {
    var i = gy * GN + gx; if (onlyRock && GZ[i] !== 0) continue;
    var wx = cellX(gx), wy = cellX(gy), dx = wx - x, dy = wy - y, th = Math.atan2(dy, dx);
    var f = R * (1 + 0.1 * Math.sin(3 * th + p1) + 0.05 * Math.sin(5 * th + p2)) - Math.sqrt(dx * dx + dy * dy) + (vnoise((wx - NX) / 50, (wy - NY) / 50, seed) - 0.5) * 30;
    if (f > 0) GZ[i] = code;
  }
}
function pathCarve(pts) { for (var i = 0; i < pts.length; i++) stamp(pts[i][0], pts[i][1], pts[i][2], pts[i][3], 1); }
function genMap() {
  var t0 = performance.now(), k, i, gx, gy;
  GZ.fill(0);
  ZKEYS.forEach(function (k) {
    var S = ZSPEC[k], Z = ZONES[k], rng = mulberry(S.seed * 9973);
    S.cx = Z.cx; S.cy = Z.cy; S.ao = k === 'hollow' ? 0 : Math.atan2(Z.cy, Z.cx);
    S.nx = S.cx * (1 - 5200 / ZO); S.ny = S.cy * (1 - 5200 / ZO); NX = S.nx; NY = S.ny;
    S.ph = [rng() * 6.28, rng() * 6.28, rng() * 6.28];
    S.C = S.lobes.map(function (l) { var a = S.ao + l[0]; return { x: S.cx + Math.cos(a) * l[1], y: S.cy + Math.sin(a) * l[1], r: l[2], p: rng() * 6.28, a: a }; });
    S.L = [];
    S.P = [];
    var avoid = (k === 'hollow' ? [0, Math.PI / 2, Math.PI, -Math.PI / 2] : [S.ao + Math.PI, S.ao + S.side]).concat(S.C.map(function (c) { return c.a; }));
    for (var t = 0; t < 80 && S.P.length < S.pillars; t++) {
      var a = rng() * 6.283, d = 300 + rng() * (S.R * 0.9 - 300), pr = 34 + rng() * 36, px = S.cx + Math.cos(a) * d, py = S.cy + Math.sin(a) * d;
      if (d < 240 + pr) continue;
      if (zfield(S, px, py, false) < pr + 270) continue;
      var bad = false;
      S.P.forEach(function (q) { if (Math.hypot(q.x - px, q.y - py) < pr + q.r + 300) bad = true; });
      avoid.forEach(function (aa) { var al = Math.cos(aa) * (px - S.cx) + Math.sin(aa) * (py - S.cy), pe = Math.abs(-Math.sin(aa) * (px - S.cx) + Math.cos(aa) * (py - S.cy)); if (al > 0 && pe < pr + 200) bad = true; });
      if (!bad) S.P.push({ x: px, y: py, r: pr, p: rng() * 6.28 });
    }
    var rr = S.R * 1.32 + 60;
    var gx0 = Math.max(0, Math.floor((S.cx - rr + HALF) / CELL)), gx1 = Math.min(GN - 1, Math.floor((S.cx + rr + HALF) / CELL));
    var gy0 = Math.max(0, Math.floor((S.cy - rr + HALF) / CELL)), gy1 = Math.min(GN - 1, Math.floor((S.cy + rr + HALF) / CELL));
    for (gy = gy0; gy <= gy1; gy++) for (gx = gx0; gx <= gx1; gx++) if (zfield(S, cellX(gx), cellX(gy), true) > 0) GZ[gy * GN + gx] = 1;
    S.C.forEach(function (c, ci) {
      blob(c.x, c.y, c.r, S.seed * 10 + ci, 1, false);
      var ux = Math.cos(c.a), uy = Math.sin(c.a), L = Math.hypot(c.x - S.cx, c.y - S.cy), pts = [], f = rng() * 6.28, f2 = rng() * 6.28;
      for (var q = 200; q <= L; q += 6) {
        var t = (q - 200) / (L - 200), lat = Math.sin(Math.PI * t) * 90 * Math.sin(6.283 * t * 0.9 + f);
        pts.push([S.cx + ux * q - uy * lat, S.cy + uy * q + ux * lat, 160 + 16 * Math.sin(6.283 * q / 300 + f2), true]);
      }
      pathCarve(pts);
    });
  });
  // long straight cave lanes hub -> zone: gentle bends only, two forks around rock islands and one side pocket per lane (no folding back)
  ZKEYS.forEach(function (k) {
    if (k === 'hollow') return;
    var S = ZSPEC[k], LN = LANES[k], ux = Math.cos(S.ao), uy = Math.sin(S.ao), vx = -uy, vy = ux, rng = mulberry(S.seed * 31 + 5); NX = S.nx; NY = S.ny;
    var f1 = rng() * 6.28, f2 = rng() * 6.28, f3 = rng() * 6.28, f4 = rng() * 6.28, UE = ZO - 540, pts = [], alt = [], pockets = [], fmid = [], ent = null, mids = null, forks = [];
    function sst(a) { a = clamp(a, 0, 1); return a * a * (3 - 2 * a); }
    function bend(u) { return sst((u - (GD + 350)) / 800) * (1 - sst((u - (UE - 1500)) / 700)) * (LN.a1 * Math.sin(6.283 * u / LN.l1 + f1) + LN.a2 * Math.sin(6.283 * u / LN.l2 + f2)); }
    function hwAt(u) { var g = Math.abs(u - GD), hwN = 300 + 22 * Math.sin(6.283 * u / 430 + f3) + 9 * Math.sin(6.283 * u / 170 + f1); return 270 + (hwN - 270) * clamp((g - 70) / 260, 0, 1); }
    function put(arr, u, v, hw) { var x = ux * u + vx * v, y = uy * u + vy * v; arr.push([x, y, hw, Math.abs(u - GD) > 110]); return [x, y]; }
    LN.feats.forEach(function (F) { if (F[0] === 'fork') forks.push(F); });
    for (var u = 420; u <= UE; u += 6) {
      var fk = null, env = 0;
      forks.forEach(function (F) { if (u > F[1] && u < F[1] + F[2]) { fk = F; env = Math.pow(Math.sin(Math.PI * (u - F[1]) / F[2]), 0.9); } });
      var bv = bend(u), hw = hwAt(u), p;
      if (fk) {
        var hb = hw - 16 * env, sA = -fk[4] * (1 + fk[3]), sB = fk[4] * (1 - fk[3]);
        p = put(pts, u, bv + sA * env, hb); var pb = put(alt, u, bv + sB * env, hb);
        if (Math.abs(u - fk[1] - fk[2] / 2) < 3) fmid.push({ a: [Math.round(p[0]), Math.round(p[1])], b: [Math.round(pb[0]), Math.round(pb[1])] });
      } else p = put(pts, u, bv, hw);
      if (!mids && u >= GD + 470) mids = { x: p[0], y: p[1] };
      if (!ent && u > 600 && zfield(S, p[0], p[1], false) > 0) ent = { x: p[0], y: p[1], s: u };
    }
    LN.feats.forEach(function (F, fi) {
      if (F[0] !== 'pocket') return;
      var up = F[1], sg = F[2], th = sg * 1.05, cx0 = Math.cos(th), cy0 = Math.sin(th), v0 = bend(up), out = [], wob = rng() * 6.28, len = 720, px, py;
      for (var q = 0; q <= len; q += 6) {
        var uu = up + cx0 * q + 60 * Math.sin(q / len * 3.2 + wob) * (q / len), vv = v0 + sg * Math.abs(cy0) * q;
        px = ux * uu + vx * vv; py = uy * uu + vy * vv;
        out.push([px, py, 262 + 14 * Math.sin(q / 90 + wob) + 6 * Math.sin(q / 37), true]);
      }
      pathCarve(out); blob(px, py, 300, S.seed + 60 + fi, 1, false); pockets.push({ x: Math.round(px), y: Math.round(py) });
    });
    pathCarve(pts); pathCarve(alt);
    MAPINFO.tunnels[k] = mids || { x: ux * (GD + 470), y: uy * (GD + 470) };
    function thin(a) { return a.filter(function (q, qi) { return qi % 16 === 0; }).map(function (q) { return [Math.round(q[0]), Math.round(q[1]), Math.round(q[2])]; }); }
    MAPINFO.lane[k] = { len: Math.round(UE - 420 + 420), ent: ent, pts: thin(pts), alt: thin(alt), pockets: pockets, forkMid: fmid, forks: forks.map(function (F) { return [F[1], F[1] + F[2]]; }) };
    // side chamber reached by a winding tunnel
    var as = S.ao + S.side, dxs = Math.cos(as), dys = Math.sin(as), C = { x: S.cx + dxs * 1180, y: S.cy + dys * 1180 };
    blob(C.x, C.y, 260, S.seed + 40, 1, false); MAPINFO.side[k] = C;
    var p0 = { x: S.cx + dxs * 380, y: S.cy + dys * 380 }, L = Math.hypot(C.x - p0.x, C.y - p0.y), pts2 = [];
    for (var q = 0; q <= L; q += 6) {
      var t = q / L, lat2 = Math.sin(Math.PI * t) * 120 * Math.sin(6.283 * t * 1.2 + f2);
      pts2.push([p0.x + dxs * q - dys * lat2, p0.y + dys * q + dxs * lat2, 160 + 18 * Math.sin(6.283 * q / 330 + f1), true]);
    }
    pathCarve(pts2);
  });
  finishMap(t0);
}
function finishMap(t0) {
  var i, gx, gy;
  // remove tiny rock crumbs that would snag movement
  var N = GN * GN, mark = new Uint8Array(N), Q = new Int32Array(N), qh = 0, qt = 0;
  for (i = 0; i < GN; i++) { [i, (GN - 1) * GN + i, i * GN, i * GN + GN - 1].forEach(function (j) { if (GZ[j] === 0 && !mark[j]) { mark[j] = 1; Q[qt++] = j; } }); }
  function nb(j, cb) { var x = j % GN, y = (j / GN) | 0; if (x > 0) cb(j - 1); if (x < GN - 1) cb(j + 1); if (y > 0) cb(j - GN); if (y < GN - 1) cb(j + GN); }
  while (qh < qt) { var j0 = Q[qh++]; nb(j0, function (j) { if (!mark[j] && GZ[j] === 0) { mark[j] = 1; Q[qt++] = j; } }); }
  for (i = 0; i < N; i++) if (GZ[i] === 0 && !mark[i]) {
    qh = 0; qt = 0; Q[qt++] = i; mark[i] = 2;
    while (qh < qt) { var j1 = Q[qh++]; nb(j1, function (j) { if (!mark[j] && GZ[j] === 0) { mark[j] = 2; Q[qt++] = j; } }); }
    if (qt < 40) for (var w = 0; w < qt; w++) GZ[Q[w]] = 1;
  }
  // hidden caves: march to the outer wall, then carve a room behind it
  CKEYS.forEach(function (k, ci) {
    var S = ZSPEC[k], base = k === 'hollow' ? -2.356 : S.ao + S.cave, done = false; NX = S.nx; NY = S.ny;
    for (var tr = 0; tr < 16 && !done; tr++) {
      var a = base + (tr % 2 ? 1 : -1) * Math.ceil(tr / 2) * 0.1, dx = Math.cos(a), dy = Math.sin(a), rl = -1;
      for (var r = 150; r < 1800; r += 6) { var c = cellOf(S.cx + dx * r, S.cy + dy * r); if (c >= 0 && GZ[c] === 1) rl = r; }
      if (rl < 0) continue;
      var W = { x: S.cx + dx * rl, y: S.cy + dy * rl }, Rc = { x: W.x + dx * 320, y: W.y + dy * 320 }, ok = true;
      for (var oy = -290; oy <= 290 && ok; oy += 16) for (var ox = -290; ox <= 290 && ok; ox += 16) {
        if (ox * ox + oy * oy > 280 * 280) continue;
        var cc = cellOf(Rc.x + ox, Rc.y + oy); if (cc < 0 || GZ[cc] !== 0) ok = false;
      }
      for (var pq = 40; pq < 120 && ok; pq += 8) for (var pl = -150; pl <= 150 && ok; pl += 16) { var c2 = cellOf(W.x + dx * pq - dy * pl, W.y + dy * pq + dx * pl); if (c2 < 0 || GZ[c2] !== 0) ok = false; }
      if (!ok) continue;
      blob(Rc.x, Rc.y, 230, 300 + ci, 6 + ci, true);
      for (var s2 = -30; s2 <= 320; s2 += 6) stamp(W.x + dx * s2, W.y + dy * s2, 140, false, s2 <= 60 ? 11 + ci : 6 + ci);
      var cw = { x: W.x - dx * 10, y: W.y - dy * 10 };
      CAVES[k].wx = cw.x; CAVES[k].wy = cw.y; CAVES[k].cx = Rc.x; CAVES[k].cy = Rc.y; CAVES[k].dir = a;
      CAVES[k].room = [Rc.x - 110, Rc.y - 80, Rc.x + 110, Rc.y + 80];
      done = true;
    }
    if (!done) { CAVES[k].wx = S.cx; CAVES[k].wy = S.cy + 200; CAVES[k].cx = S.cx; CAVES[k].cy = S.cy; CAVES[k].room = [S.cx - 1, S.cy - 1, S.cx + 1, S.cy + 1]; CAVES[k].broken = true; }
  });
  NX = 0; NY = 0;
  // assign zones (nearest centre), keep only what is connected to the hub
  for (gy = 0; gy < GN; gy++) for (gx = 0; gx < GN; gx++) {
    i = gy * GN + gx; if (GZ[i] !== 1) continue;
    GZ[i] = 1 + ZKEYS.indexOf(voronoiZone(cellX(gx), cellX(gy)));
  }
  mark.fill(0); qh = 0; qt = 0; var c0 = cellOf(0, 0); mark[c0] = 1; Q[qt++] = c0;
  while (qh < qt) { var j2 = Q[qh++]; nb(j2, function (j) { if (!mark[j] && GZ[j] >= 1 && GZ[j] <= 5) { mark[j] = 1; Q[qt++] = j; } }); }
  for (i = 0; i < N; i++) { if (GZ[i] >= 1 && GZ[i] <= 5 && !mark[i]) GZ[i] = 0; MASK[i] = GZ[i] >= 1 && GZ[i] <= 5 ? 1 : 0; }
  EDT = edtOf(MASK);
  MAPINFO.genMs = Math.round(performance.now() - t0);
}
function edtOf(M) {
  var N = GN * GN, D = new Uint16Array(N), x, y, i, v;
  for (i = 0; i < N; i++) D[i] = M[i] ? 65000 : 0;
  for (y = 1; y < GN - 1; y++) for (x = 1; x < GN - 1; x++) { i = y * GN + x; if (!D[i]) continue; v = D[i]; v = Math.min(v, D[i - 1] + 3, D[i - GN] + 3, D[i - GN - 1] + 4, D[i - GN + 1] + 4); D[i] = v; }
  for (y = GN - 2; y > 0; y--) for (x = GN - 2; x > 0; x--) { i = y * GN + x; if (!D[i]) continue; v = D[i]; v = Math.min(v, D[i + 1] + 3, D[i + GN] + 3, D[i + GN + 1] + 4, D[i + GN - 1] + 4); D[i] = v; }
  return D;
}
function clearAt(x, y) { var c = cellOf(x, y); return c < 0 ? 0 : EDT[c] * CELL / 3; }
function caveMask(k, on, noEdt) {
  var ci = CKEYS.indexOf(k), c = CAVES[k]; if (c.broken) return;
  var r = 600, gx0 = Math.max(0, Math.floor((c.cx - r + HALF) / CELL)), gx1 = Math.min(GN - 1, Math.floor((c.cx + r + HALF) / CELL));
  var gy0 = Math.max(0, Math.floor((c.cy - r + HALF) / CELL)), gy1 = Math.min(GN - 1, Math.floor((c.cy + r + HALF) / CELL));
  for (var gy = gy0; gy <= gy1; gy++) for (var gx = gx0; gx <= gx1; gx++) { var i = gy * GN + gx; if (GZ[i] === 6 + ci || GZ[i] === 11 + ci) MASK[i] = on ? 1 : 0; }
  if (!noEdt) EDT = edtOf(MASK);
  if (typeof chunkCache !== 'undefined') chunkCache.clear(); mmSig = '';
}
function bil(x, y) {
  var fx = (x + HALF) / CELL - 0.5, fy = (y + HALF) / CELL - 0.5, ix = Math.floor(fx), iy = Math.floor(fy);
  if (ix < 0 || iy < 0 || ix >= GN - 1 || iy >= GN - 1) return 0;
  var tx = fx - ix, ty = fy - iy, i = iy * GN + ix;
  return (MASK[i] * (1 - tx) + MASK[i + 1] * tx) * (1 - ty) + (MASK[i + GN] * (1 - tx) + MASK[i + GN + 1] * tx) * ty;
}
function zidKey(z) { return z >= 1 && z <= 5 ? ZKEYS[z - 1] : z >= 16 ? (WINGS[z - 16] ? WINGS[z - 16].k : null) : z >= 6 ? 'cave' : null; }
function layoutZone(x, y) {
  if (bil(x, y) <= 0.5) return null;
  var c = cellOf(x, y); if (c < 0) return null;
  if (MASK[c]) return zidKey(GZ[c]);
  var cand = [c - 1, c + 1, c - GN, c + GN, c - GN - 1, c - GN + 1, c + GN - 1, c + GN + 1];
  for (var q = 0; q < 8; q++) if (MASK[cand[q]]) return zidKey(GZ[cand[q]]);
  return null;
}
function voronoiZone(x, y) {
  var px = x + (vnoise(x / 210, y / 210, 41) - 0.5) * 150, py = y + (vnoise(x / 210, y / 210, 43) - 0.5) * 150;
  var best = HUBK, bd = 1e18;
  for (var i = 1; i < 5; i++) { var Z = ZONES[ZKEYS[i]], d = (px - Z.cx) * (px - Z.cx) + (py - Z.cy) * (py - Z.cy); if (d < bd) { bd = d; best = ZKEYS[i]; } }
  var B = ZONES[best]; if ((px * B.cx + py * B.cy) / ZO < LBND) return HUBK;
  return best;
}
function zoneNear(x, y) {
  var c = cellOf(x, y); if (c >= 0 && GZ[c] >= 16) return WINGS[GZ[c] - 16] ? WINGS[GZ[c] - 16].k : voronoiZone(x, y);
  if (c >= 0 && GZ[c] >= 6) return 'cave';
  if (c >= 0 && GZ[c] >= 1) return ZKEYS[GZ[c] - 1];
  return voronoiZone(x, y);
}
function clampWalk(e, ox, oy) {
  if (walkable(e.x, e.y)) return;
  if (walkable(e.x, oy)) e.y = oy; else if (walkable(ox, e.y)) e.x = ox; else if (walkable(ox, oy)) { e.x = ox; e.y = oy; }
  else unstickE(e);
}
function unstickE(e) {
  for (var r = 6; r <= 96; r += 6) for (var k = 0; k < 12; k++) {
    var a = k * 0.5236, x = e.x + Math.cos(a) * r, y = e.y + Math.sin(a) * r;
    if (walkable(x, y)) { e.x = x; e.y = y; return; }
  }
}
function pWalk(x, y) { return walkable(x, y) && walkable(x + 4, y) && walkable(x - 4, y) && walkable(x, y + 3) && walkable(x, y - 4); }
function randFloor(k, rmin, rmax, clr) {
  var Z = ZONES[k];
  for (var t = 0; t < 80; t++) {
    var a = Math.random() * 6.283, r = rand(rmin, rmax), x = Z.cx + Math.cos(a) * r, y = Z.cy + Math.sin(a) * r;
    if (layoutZone(x, y) === k && clearAt(x, y) >= clr && !nearGate(x, y, 60)) return { x: x, y: y };
  }
  return null;
}
function mapCheck() {
  var M2 = new Uint8Array(MASK.length), i;
  for (i = 0; i < MASK.length; i++) M2[i] = GZ[i] >= 1 && (GZ[i] <= 5 || !CAVES[CKEYS[(GZ[i] - 6) % 5]].broken) ? 1 : 0;
  var D = edtOf(M2), targets = [];
  ZKEYS.forEach(function (k) { targets.push([k, ZONES[k].cx, ZONES[k].cy]); if (MAPINFO.side[k]) targets.push([k + '-side', MAPINFO.side[k].x, MAPINFO.side[k].y]); if (MAPINFO.tunnels[k]) targets.push([k + '-tunnel', MAPINFO.tunnels[k].x, MAPINFO.tunnels[k].y]); });
  CKEYS.forEach(function (k) { targets.push(['cave-' + k, CAVES[k].cx, CAVES[k].cy]); });
  function reach(rc) {
    var N = GN * GN, mk = new Uint8Array(N), Q = new Int32Array(N), qh = 0, qt = 0, c0 = cellOf(0, 0);
    if (D[c0] < rc) return [];
    mk[c0] = 1; Q[qt++] = c0;
    while (qh < qt) { var j = Q[qh++], x = j % GN; [x > 0 ? j - 1 : -1, x < GN - 1 ? j + 1 : -1, j - GN, j + GN].forEach(function (n) { if (n >= 0 && n < N && !mk[n] && D[n] >= rc) { mk[n] = 1; Q[qt++] = n; } }); }
    return targets.filter(function (t) { var c = cellOf(t[1], t[2]); return c < 0 || !mk[c]; }).map(function (t) { return t[0]; });
  }
  var lo = 0, hi = 200;
  while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (reach(mid * 3 / CELL).length === 0) lo = mid; else hi = mid; }
  var floorN = 0; for (i = 0; i < MASK.length; i++) if (M2[i]) floorN++;
  var area = {}; ZKEYS.forEach(function (k, zi) { var n = 0; for (var j = 0; j < GZ.length; j++) if (GZ[j] === zi + 1) n++; area[k] = Math.round(n * CELL * CELL / 1000) / 1000; });
  return { bottleneckWidth: lo * 2, unreachableAt240: reach(120 * 3 / CELL), unreachableAt0: reach(1), areaMillionUnits: area, totalArea: Math.round(floorN * 64 / 1e4) / 100, genMs: MAPINFO.genMs, broken: CKEYS.filter(function (k) { return CAVES[k].broken; }) };
}

// ---------------------------------------------------------------- cave rock rendering (cached chunks)
var CHK = 128, chunkCache = new Map(), mmSig = '', mmCanvas = null, chunkBuilds = 0;
function hexU32(h) { var r = parseInt(h.substr(1, 2), 16), g = parseInt(h.substr(3, 2), 16), b3 = parseInt(h.substr(5, 2), 16); return (255 << 24 | b3 << 16 | g << 8 | r) >>> 0; }
var ROCKPAL = {};
(function () {
  var P = {
    hollow: { base: '#120c16', sp: '#1c1422', e2: '#1e1624', edge: '#3a2c40', rim: '#7a6278', face: ['#43323f', '#3a2b38', '#302330', '#271c28'], acc: '#5a4060' },
    crystal: { base: '#080e1c', sp: '#0e1a2e', e2: '#101c30', edge: '#24446a', rim: '#6aaee0', face: ['#24405e', '#1e3652', '#182c44', '#122236'], acc: '#4a9aff' },
    grotto: { base: '#06121a', sp: '#0b1c22', e2: '#0c1e24', edge: '#1c4648', rim: '#58b4ac', face: ['#1a4244', '#16383a', '#122e30', '#0e2426'], acc: '#40d0c0' },
    mush: { base: '#120a14', sp: '#1c1020', e2: '#1e1222', edge: '#4a2648', rim: '#b070b0', face: ['#432444', '#3a1f3c', '#311a33', '#28142a'], acc: '#e070e0' },
    lava: { base: '#140604', sp: '#200a06', e2: '#220c08', edge: '#5a1c10', rim: '#e0703a', face: ['#4a1a12', '#40160f', '#36120c', '#2c0e0a'], acc: '#ff6a20' },
    cave: { base: '#100818', sp: '#1a1028', e2: '#1c122a', edge: '#3c2860', rim: '#a880e0', face: ['#36244e', '#2e1f44', '#271a3a', '#201530'], acc: '#c090ff' },
    crack: { base: '#1c1028', sp: '#2a1838', e2: '#2a1838', edge: '#4c3270', rim: '#b890e8', face: ['#3e2a58', '#36244e', '#2e1f44', '#271a3a'], acc: '#9a68d0' }
  };
  for (var k in P) { var o = {}; for (var f in P[k]) o[f] = Array.isArray(P[k][f]) ? P[k][f].map(hexU32) : hexU32(P[k][f]); ROCKPAL[k] = o; }
})();
var SHADOW1 = (110 << 24) >>> 0, SHADOW2 = (60 << 24) >>> 0;
function buildChunk(ci, cj) {
  var x0 = ci * CHK, y0 = cj * CHK, M = 6, W = CHK + 2 * M, F = new Uint8Array(W * W), x, y;
  for (y = 0; y < W; y++) for (x = 0; x < W; x++) F[y * W + x] = bil(x0 - M + x + 0.5, y0 - M + y + 0.5) > 0.5 ? 1 : 0;
  var cv = document.createElement('canvas'); cv.width = CHK; cv.height = CHK;
  var g = cv.getContext('2d'), id = g.createImageData(CHK, CHK), u = new Uint32Array(id.data.buffer), any = false;
  var palCache = null, palX = -1e9, palY = -1e9, wt = null;
  for (y = 0; y < CHK; y++) for (x = 0; x < CHK; x++) {
    var fi = (y + M) * W + x + M, o = y * CHK + x;
    if (F[fi]) { if (!F[fi - W]) u[o] = SHADOW1; else if (!F[fi - 2 * W]) u[o] = SHADOW2; continue; }
    any = true;
    var wx = x0 + x, wy = y0 + y;
    if (Math.abs(wx - palX) > 8 || Math.abs(wy - palY) > 8) {
      var c = cellOf(wx, wy), z = c >= 0 ? GZ[c] : 0;
      var open6 = z >= 6 && MASK[c];
      palCache = open6 ? ROCKPAL.cave : ROCKPAL[z >= 6 ? voronoiZone(wx, wy) : zoneNear(wx, wy)]; var crackPx = z >= 11 && !MASK[c];
      palX = wx; palY = wy; wt = ARTWALL && artOn() && ART.applied.environment ? ARTWALL.get(palCache) || null : null;
    }
    var P = palCache, k = 0;
    for (var q = 1; q <= 4; q++) if (F[fi + q * W]) { k = q; break; }
    var h = hash(wx * 3 + 7, wy * 5 - 3);
    if (k) { var col = P.face[k - 1]; if (hash(wx, (wy / 3) | 0) < 0.18) col = P.face[Math.min(3, k)]; u[o] = wt ? wt.face[(5 - k) * 32 + (wx & 31)] : col; }
    else if (F[fi + 5 * W] || F[fi + 6 * W] && h < 0.3) u[o] = wt ? wt.face[wx & 31] : P.rim;
    else if (F[fi - 1] || F[fi + 1] || F[fi - W]) u[o] = P.edge;
    else if (F[fi - 2] || F[fi + 2] || F[fi - 2 * W] || F[fi - 3] || F[fi + 3]) u[o] = P.e2;
    else u[o] = wt ? wt.top[((wy & 31) << 5) + (wx & 31)] : h < 0.07 ? P.sp : h < 0.078 ? P.acc : P.base;
    if (crackPx && !k) { var fz = Math.abs(Math.sin(wx * 0.09 + wy * 0.05 + vnoise(wx / 22, wy / 22, 3) * 7)); if (fz < 0.03) u[o] = ROCKPAL.crack.acc; }
  }
  if (any) g.putImageData(id, 0, 0); else if (!any) g.putImageData(id, 0, 0);
  chunkBuilds++;
  return cv;
}
function getChunk(ci, cj) {
  var key = ci + ',' + cj, c = chunkCache.get(key);
  if (c) { chunkCache.delete(key); chunkCache.set(key, c); return c; }
  c = buildChunk(ci, cj); chunkCache.set(key, c);
  if (chunkCache.size > 110) chunkCache.delete(chunkCache.keys().next().value);
  return c;
}
function drawRock(cx, cy, alpha) {
  var i0 = Math.floor(cx / CHK), j0 = Math.floor(cy / CHK), i1 = Math.floor((cx + BW) / CHK), j1 = Math.floor((cy + BH) / CHK);
  if (alpha !== undefined) b.globalAlpha = alpha;
  for (var j = j0; j <= j1; j++) for (var i = i0; i <= i1; i++) b.drawImage(getChunk(i, j), i * CHK - cx, j * CHK - cy);
  b.globalAlpha = 1;
}
function buildMinimap() {
  var n = GN / 4, cv = document.createElement('canvas'); cv.width = n; cv.height = n;
  var g = cv.getContext('2d'), id = g.createImageData(n, n), u = new Uint32Array(id.data.buffer);
  var cols = ZKEYS.map(function (k) { return hexU32(wz[k] && wz[k].visited ? ZONES[k].map : '#2c2438'); }), cav = hexU32('#9a60e0');
  for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
    var best = 0, m = 0;
    for (var q = 0; q < 16; q++) { var c = (y * 4 + (q >> 2)) * GN + x * 4 + (q & 3); if (MASK[c]) { m++; best = GZ[c]; } }
    if (m >= 5) u[y * n + x] = best >= 6 ? cav : cols[best - 1];
  }
  g.putImageData(id, 0, 0); return cv;
}
// ---------------------------------------------------------------- enemy flow field (path around rock)
var FW = 80, FS = 16, flowT = 0, flowOX = 0, flowOY = 0, flowD = new Int16Array(FW * FW), flowVX = new Float32Array(FW * FW), flowVY = new Float32Array(FW * FW), flowQ = new Int32Array(FW * FW), flowP = new Uint8Array(FW * FW);
function updateFlow(dt) {
  flowT -= dt; if (flowT > 0) return; flowT = 0.25;
  flowOX = Math.floor(player.x / FS) - FW / 2; flowOY = Math.floor(player.y / FS) - FW / 2;
  var i, x, y;
  for (y = 0; y < FW; y++) for (x = 0; x < FW; x++) { i = y * FW + x; flowP[i] = walkable((flowOX + x + 0.5) * FS, (flowOY + y + 0.5) * FS) ? 1 : 0; flowD[i] = -1; }
  var s = (FW / 2) * FW + FW / 2, qh = 0, qt = 0; flowD[s] = 0; flowQ[qt++] = s; flowP[s] = 1;
  while (qh < qt) {
    var j = flowQ[qh++], jx = j % FW, jy = (j / FW) | 0;
    for (var d = 0; d < 4; d++) {
      var nx = jx + (d === 0 ? 1 : d === 1 ? -1 : 0), ny = jy + (d === 2 ? 1 : d === 3 ? -1 : 0);
      if (nx < 0 || ny < 0 || nx >= FW || ny >= FW) continue;
      var n = ny * FW + nx; if (flowD[n] >= 0 || !flowP[n]) continue;
      flowD[n] = flowD[j] + 1; flowQ[qt++] = n;
    }
  }
  for (y = 0; y < FW; y++) for (x = 0; x < FW; x++) {
    i = y * FW + x; flowVX[i] = 0; flowVY[i] = 0; if (flowD[i] <= 0) continue;
    var bd = flowD[i], bx = 0, by = 0;
    for (var oy = -1; oy <= 1; oy++) for (var ox = -1; ox <= 1; ox++) {
      if (!ox && !oy) continue; var xx = x + ox, yy = y + oy; if (xx < 0 || yy < 0 || xx >= FW || yy >= FW) continue;
      var m = yy * FW + xx; if (flowD[m] < 0) continue;
      if (ox && oy && (!flowP[y * FW + xx] || !flowP[yy * FW + x])) continue;
      var dv = flowD[m] + (ox && oy ? 0.41 : 0); if (dv < bd) { bd = dv; bx = ox; by = oy; }
    }
    var l = Math.hypot(bx, by) || 1; flowVX[i] = bx / l; flowVY[i] = by / l;
  }
}
function losClear(x0, y0, x1, y1) {
  var d = Math.hypot(x1 - x0, y1 - y0), n = Math.min(14, Math.ceil(d / 22));
  for (var i = 1; i < n; i++) { var t = i / n; if (bil(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t) <= 0.5) return false; }
  return true;
}
function flowDir(e) {
  var x = Math.floor(e.x / FS) - flowOX, y = Math.floor(e.y / FS) - flowOY;
  if (x < 0 || y < 0 || x >= FW || y >= FW) return null;
  var i = y * FW + x;
  if (flowD[i] <= 0) return null;
  return [flowVX[i], flowVY[i]];
}

function addToast(t, col, life) {
  var last = toasts[toasts.length - 1];
  if (last && last.t === t) { last.life = life || 3.2; return; }
  toasts.push({ t: t, col: col || '#ffd070', life: life || 3.2 }); if (toasts.length > 5) toasts.shift();
}
var CURSES = {
  r_prism: { name: 'Blinding Glare', col: '#a8ecff', desc: 'Light -18%, foes hit 20% harder. Crit +10%.' },
  r_tide: { name: 'Undertow', col: '#60e0e0', desc: 'Foes are drawn to you and more spawn. Speed +12%.' },
  r_spore: { name: 'Spore Fever', col: '#ff80d0', desc: 'Swarms grow 45%. XP +25%.' },
  r_ember: { name: 'Burning Dread', col: '#ff9040', desc: 'Fire rains around you. Damage +15%.' }
};
function curseSpawnMul() { return (inv.r_tide ? 1.25 : 1) * (inv.r_spore ? 1.45 : 1); }
function updateCurses(dt) {
  var k;
  for (k in CURSES) {
    var on = !!inv[k], was = !!curSet[k];
    if (on && !was) { addToast('CURSED: ' + CURSES[k].name + ' - ' + CURSES[k].desc, CURSES[k].col, 5.5); sfx('warn'); shake = Math.max(shake, 3); }
    else if (!on && was) { addToast('Curse lifted: ' + CURSES[k].name, '#a0ffb0', 3.5); sfx('heal'); }
    curSet[k] = on;
  }
  if (inv.r_ember) {
    curseT -= dt;
    if (curseT <= 0) { curseT = 2.4; for (var q = 0; q < 2; q++) poolAt(player.x + rand(-70, 70), player.y + rand(-55, 55), 13, 8 + T / 50, 3.6, '#ff6020', 1.0); }
  }
}
function dropRelic() {
  for (var k in inv) if (k.indexOf('r_') === 0) {
    items.push({ kind: 'relic', id: k, x: player.x, y: player.y, ph: 0, delay: 3 });
    delete inv[k]; addToast('The ' + ITEMS[k].name + ' slips from your grasp!', '#ff8080', 4); return;
  }
}
function hexA(h, a) { return 'rgba(' + parseInt(h.substr(1, 2), 16) + ',' + parseInt(h.substr(3, 2), 16) + ',' + parseInt(h.substr(5, 2), 16) + ',' + a + ')'; }
function award(id) {
  if (!ach || typeof ach !== 'object' || Array.isArray(ach)) ach = {};
  if (ach[id]) return;
  ach[id] = true; store('ach', ach);
  var a = ACHV.filter(function (q) { return q.id === id; })[0];
  addToast('Achievement: ' + (a ? a.name : id), '#80ffb0', 4); sfx('level');
}
function unlockChar(id) {
  if (unlocks[id]) return;
  unlocks[id] = true; store('unlocks', unlocks);
  addToast('Character unlocked: ' + charDef(id).name + '!', '#ff80ff', 5); sfx('level');
}
function poolAt(x, y, r, dmg, life, col, arm) { if (eprojs.length > 220) return; eprojs.push({ x: x, y: y, vx: 0, vy: 0, life: life, dmg: dmg, r: r, col: col, pool: true, arm: arm || 0, arm0: arm || 0 }); }
function dropItem(kind, x, y) { items.push({ kind: kind, x: x, y: y, ph: rand(0, 6), life: 28 }); }
function scatterChests(k, n) {
  for (var c = 0; c < n; c++) { var p = randFloor(k, 150, 1000, 30); if (p) items.push({ kind: 'chest', x: p.x, y: p.y, ph: rand(0, 6), world: true }); }
}
function initWorld() {
  gOpen = demo ? { crystal: true, grotto: true, mush: true, lava: true } : { crystal: true, grotto: false, mush: false, lava: false };
  inv = {}; wz = {}; items = []; chestOpen = []; ofx = []; paura = null; toasts = []; hint = null; mawCall = 0; goblinT = 30; bossDead = 0; curZone = HUBK;
  rs = { chests: 0, relics: 0, zones: 1 };
  ZKEYS.forEach(function (k) { wz[k] = { visited: k === HUBK, boss: 'none', ritual: 0, shrine: null }; });
  cOpen = {}; cState = {}; nCaveOpen = 0; curSet = {}; curseT = 0; wz.cave = { visited: true, boss: 'none', ritual: 0, shrine: null };
  CKEYS.forEach(function (k) { caveMask(k, 0, true); }); EDT = edtOf(MASK);
  CKEYS.forEach(function (k) { var c = CAVES[k]; if (c.broken) { cState[k] = {}; return; } var e = spawnEnemy('crack', c.wx, c.wy, true); if (e) { e.hp = e.maxHp = 60; e.cave = k; } cState[k] = { crack: e }; });
  scatterChests(HUBK, 5);
  initWorldN();
}
function openCave(k) {
  var c = CAVES[k]; if (cOpen[k]) return;
  cOpen[k] = true; nCaveOpen++; caveMask(k, 1);
  var R = c.room, cx = (R[0] + R[2]) / 2, cy = (R[1] + R[3]) / 2;
  award('secret'); unlockChar('tarn');
  banner = { text: 'A HIDDEN CAVE!', life: 3, big: true }; addToast('The wall yields — a pocket of light the Maw never finished.', '#d8b0ff', 4.5); sfx('level');
  items.push({ kind: 'chest', rare: true, x: R[0] + 40, y: cy - 14, ph: 0 });
  items.push({ kind: 'chest', rare: true, x: R[2] - 40, y: cy + 14, ph: 1 });
  items.push({ kind: 'magnet', x: R[0] + 40, y: R[1] + 24, ph: 2 });
  items.push({ kind: 'freeze', x: R[2] - 40, y: R[1] + 24, ph: 3 });
  shards.push({ x: cx - 14, y: R[3] - 12, v: 0, heart: true, att: false, spd: 0, ph: 0 });
  shards.push({ x: cx + 14, y: R[3] - 12, v: 0, heart: true, att: false, spd: 0, ph: 0 });
  var wd = spawnEnemy(c.guard, cx, cy, true);
  if (wd) { wd.mini = true; wd.elite = true; wd.hp *= 7; wd.maxHp = wd.hp; wd.dmg *= 1.3; wd.sc *= 1.7; wd.r *= 1.5; wd.guard = { x: cx, y: cy }; }
}
function wardenDown(e) {
  award('warden'); addToast('Warden falls. Its hoard — and a scrap of the old bargain — is yours.', '#ffd060', 4.5);
  items.push({ kind: 'chest', rare: true, x: e.x, y: e.y, ph: 0 });
  for (var g = 0; g < 10; g++) dropShard(e.x + rand(-12, 12), e.y + rand(-12, 12), 6);
}
function discoverZone(k) {
  var Z = ZONES[k], B = ZBOSS[k], sp = randFloor(k, 380, 900, 90) || randFloor(k, 250, 700, 50) || { x: Z.cx + 260, y: Z.cy };
  var sx = sp.x, sy = sp.y;
  wz[k].shrine = { x: sx, y: sy };
  items.push({ kind: 'relic', id: B.relic, x: sx, y: sy, ph: rand(0, 6) });
  GUARDS[k].forEach(function (t, i) {
    var ga = i / 6 * 6.283, e = spawnEnemy(t, sx + Math.cos(ga) * 38, sy + Math.sin(ga) * 38, true);
    if (!e) return;
    e.elite = true; e.hp *= 2.3; e.maxHp = e.hp; e.dmg *= 1.15; e.sc *= 1.3; e.r *= 1.2; e.guard = { x: sx, y: sy };
  });
  scatterChests(k, 4);
}
function awakenBoss(k) {
  var B = ZBOSS[k], Z = ZONES[k];
  var e = spawnEnemy(B.type, Z.cx, Z.cy, true);
  e.zone = k; wz[k].boss = 'alive'; boss = e;
  banner = { text: BOSSDEF[B.type].name + ' AWAKENS', life: 3.5, big: true, boss: B.type };
  sfx('boss'); shake = Math.max(shake, 7); burst(Z.cx, Z.cy, ET[B.type].burst, 40, 90, true);
}
function zoneBossDead(e) {
  var k = e.zone, B = ZBOSS[k]; if (wz[k]) wz[k].boss = 'dead'; markGlow(k);
  items.push({ kind: 'key', id: B.drop, x: e.x, y: e.y, ph: 0 });
  items.push({ kind: 'chest', x: e.x + 16, y: e.y + 8, ph: 0 }); items.push({ kind: 'chest', x: e.x - 16, y: e.y + 8, ph: 0 });
  pending += 2; player.hp = Math.min(player.maxHp, player.hp + player.maxHp * 0.3);
  bossDead++; award('boss1'); unlockChar('marrow'); if (bossDead >= 4) { award('bossall'); unlockChar('nova'); }
  eprojs = []; banner = { text: BOSSDEF[e.type].name + ' DEFEATED!', life: 3.4, big: true };
  sfx('victory'); shake = 10;
}
function nuke() {
  rings.push({ x: player.x, y: player.y, r: 4, max: Math.max(BW, BH) * 0.55, life: 0.5, c: '#ffb040' });
  var R2 = Math.max(BW, BH) * 0.55;
  enemies.forEach(function (e) { if (!e.dead && Math.hypot(e.x - player.x, e.y - player.y) < R2) hurt(e, e.isBoss ? 140 : 90, 'bomb', 0, 0); });
  shake = Math.max(shake, 8); sfx('boss');
}
function openChest(it) {
  var r = Math.random();
  if (it.rare) {
    burst(it.x, it.y, ['#c080ff', '#ffffff', '#ffd060'], 30, 80, true); sfx('level'); rs.chests++; if (rs.chests >= 5) award('chest');
    pending++; player.hp = Math.min(player.maxHp, player.hp + 60);
    for (var rq = 0; rq < 8; rq++) dropShard(it.x + rand(-10, 10), it.y + rand(-10, 10), 5);
    addToast('Rare chest: free level-up, +60 HP and a shower of shards!', '#d8b0ff', 4); return;
  }
  burst(it.x, it.y, ['#ffd060', '#fff0a0', '#b07a3a'], 24, 70, true); sfx('heal');
  rs.chests++; if (rs.chests >= 5) award('chest');
  if (r < 0.34) { gainXP(Math.max(4, Math.round(xpNext * 0.6)) / XPM); addToast('Chest: bonus XP!', '#7ad8ff'); }
  else if (r < 0.62) { pending++; addToast('Chest: a free level-up!', '#ffd060'); }
  else if (r < 0.82) { player.hp = Math.min(player.maxHp, player.hp + 50); addToast('Chest: healed 50!', '#60ff90'); }
  else { addToast('Chest: boom!', '#ff9030'); nuke(); }
}
function pickItem(it) {
  var K = it.kind;
  sfx('select');
  if (K === 'relic') {
    inv[it.id] = true; rs.relics++; award('relic'); unlockChar('ember');
    banner = { text: 'RELIC FOUND: ' + ITEMS[it.id].name.toUpperCase(), life: 3.2, big: true }; addToast('Found the ' + ITEMS[it.id].name + '! Take it to the altar.', ITEMS[it.id].col, 4.5); sfx('level');
  } else if (K === 'key') {
    if (it.id === 'k_sigil') { mawCall = T + 5; banner = { text: 'THE SIGIL BURNS... THE MAW STIRS', life: 3.5, big: true }; addToast('Maw Sigil claimed!', ITEMS.k_sigil.col, 4); sfx('boss'); }
    else { inv[it.id] = true; addToast('Got the ' + ITEMS[it.id].name + '! Find its gate.', ITEMS[it.id].col, 4.5); sfx('level'); }
  } else if (K === 'magnet') { shards.forEach(function (q) { q.att = true; }); addToast('Magnet! All shards fly to you.', '#ff6070'); }
  else if (K === 'bomb') { addToast('Bomb!', '#ff9030'); nuke(); }
  else if (K === 'freeze') {
    addToast('Chill orb! Foes frozen.', '#9ae8ff');
    rings.push({ x: player.x, y: player.y, r: 4, max: Math.max(BW, BH) * 0.55, life: 0.5, c: '#9ae8ff' });
    enemies.forEach(function (e) { if (!e.dead && !e.isBoss) { e.slow = 4; e.slowF = 0.05; } });
  }
  burst(it.x, it.y, ['#ffffff', ITEMS[it.id] ? ITEMS[it.id].col : '#ffd060'], 14, 60, true);
}
function updateWorld(dt) {
  updateCurses(dt);
  var z = layoutZone(player.x, player.y), i;
  if (z && z !== curZone) {
    curZone = z;
    banner = { text: ZONES[z].name, life: 2.6, big: true };
    if (!wz[z].visited) { wz[z].visited = true; if (MAPN) discoverZoneN(z); else discoverZone(z); rs.zones++; if (rs.zones >= 5) award('explorer'); }
  }
  hint = null;
  GATES.forEach(function (g) {
    if (gOpen[g.zone]) return;
    var d = gateDist(g, player.x, player.y);
    if (d < 46) {
      if (!g.key) hint = { x: g.x, y: g.y - 16, t: gateHintN(g), c: '#d8d0e8' };
      else if (inv[g.key]) {
        gOpen[g.zone] = true; delete inv[g.key]; award('gate');
        banner = { text: ZONES[g.zone].name.toUpperCase() + ' UNLOCKED', life: 3, big: true }; sfx('level'); shake = Math.max(shake, 3);
        burst(g.x, g.y, ['#ffd060', ITEMS[g.key].col, '#ffffff'], 30, 70, true);
      } else hint = { x: g.x, y: g.y - 16, t: 'Locked: needs the ' + ITEMS[g.key].name, c: ITEMS[g.key].col };
    }
  });
  CKEYS.forEach(function (k) {
    var cs = cState[k]; if (!cs || cOpen[k] || !cs.crack || cs.crack.dead) return;
    var c = CAVES[k];
    if (!hint && Math.hypot(player.x - c.wx, player.y - c.wy) < 170) hint = { x: c.wx, y: c.wy - 18, t: 'A crack in the wall... something is behind it', c: '#d8b0ff' };
  });
  ZKEYS.forEach(function (k) {
    if (k === 'hollow' || MAPN) return;
    var Z = ZONES[k], B = ZBOSS[k], S = wz[k], d = Math.hypot(player.x - Z.cx, player.y - Z.cy);
    if (S.ritual > 0) {
      S.ritual -= dt;
      if (Math.random() < 0.6) { var a = Math.random() * 6.283; parts.push({ x: Z.cx + Math.cos(a) * 24, y: Z.cy + Math.sin(a) * 24, vx: -Math.cos(a) * 20, vy: -Math.sin(a) * 20, life: 0.6, max: 0.6, c: ITEMS[B.relic].col, glow: true }); }
      if (S.ritual <= 0) awakenBoss(k);
      return;
    }
    if (S.boss === 'none' && d < 100) {
      if (inv[B.relic]) {
        if (d < 30) { delete inv[B.relic]; unlockChar('quartz'); award('curseend'); S.ritual = 2.2; banner = { text: 'THE ALTAR ACCEPTS THE ' + ITEMS[B.relic].name.toUpperCase(), life: 2.4 }; sfx('charge'); shake = Math.max(shake, 3); }
        else hint = { x: Z.cx, y: Z.cy - 26, t: 'Step onto the altar', c: ITEMS[B.relic].col };
      } else hint = { x: Z.cx, y: Z.cy - 26, t: 'Altar needs the ' + ITEMS[B.relic].name, c: ITEMS[B.relic].col };
    }
  });
  for (i = items.length - 1; i >= 0; i--) {
    var it = items[i]; it.ph += dt;
    if (it.delay > 0) { it.delay -= dt; continue; }
    if (it.life !== undefined) { it.life -= dt; if (it.life <= 0) { items.splice(i, 1); continue; } }
    var dd = Math.hypot(player.x - it.x, player.y - it.y);
    if (dd < 12) { items.splice(i, 1); if (!OPT.motion) rings.push({ x: it.x, y: it.y, r: 3, max: it.kind === 'chest' ? 38 : 24, life: 0.32, c: it.kind === 'chest' ? '#ffd060' : '#fff0c0' }); if (it.kind === 'chest') { if (artOn() && ART.applied.fx) chestOpen.push({ it: it, t: 0 }); else openChest(it); } else { pickItem(it); if (artOn()) ofxAdd(fxa('pickup_pop'), it.x, it.y); } }
  }
  for (var co = chestOpen.length - 1; co >= 0; co--) { chestOpen[co].t += dt; if (chestOpen[co].t >= 0.5) { var CO = chestOpen.splice(co, 1)[0]; openChest(CO.it); ofxAdd(fxa('pickup_pop'), CO.it.x, CO.it.y, { s: 1.6 }); } }
  if (level >= 10) award('lv10');
  if (level >= 15) unlockChar('rime');
  if (mode === 'full' && elapsed >= 480) unlockChar('mira');
  if (kills >= 500) award('kills500');
  if (elapsed >= 300) award('night');
  if (mode === 'full' && elapsed >= 240) unlockChar('sparrow');
  var nEvo = 0; for (var ek in EVO) if (weapons[ek].lvl > MAXLV) nEvo++;
  if (nEvo >= 1) award('evolve'); if (nEvo >= 3) award('evo3');
}
function hudBoss() {
  var best2 = null, bd = 1e9;
  for (var i = 0; i < enemies.length; i++) {
    var e = enemies[i]; if (!e.isBoss || e.dead) continue;
    var d = Math.hypot(e.x - player.x, e.y - player.y); if (d < bd) { bd = d; best2 = e; }
  }
  return best2;
}
// ---- zone boss AI
function summon(e, type, n, rad) {
  for (var i = 0; i < n; i++) { var a = i / n * 6.283; spawnEnemy(type, e.x + Math.cos(a) * rad, e.y + Math.sin(a) * rad); }
  burst(e.x, e.y, ET[e.type].burst, 14, 60, true);
}
function bossApproach(e, dt, dx, dy, d, keep) {
  if (d > keep) { e.x += dx / d * e.spd * dt; e.y += dy / d * e.spd * dt; }
  else if (d < keep * 0.6) { e.x -= dx / d * e.spd * 0.6 * dt; e.y -= dy / d * e.spd * 0.6 * dt; }
  else { e.x += -dy / d * e.spd * 0.5 * dt; e.y += dx / d * e.spd * 0.5 * dt; }
}
function aiPrism(e, dt, dx, dy, d) {
  var low = e.hp < e.maxHp * 0.5, k;
  bossApproach(e, dt, dx, dy, d, 75);
  e.a -= dt; e.b -= dt; e.c -= dt;
  if (e.sp > 0) {
    e.sp -= dt; e.sf -= dt;
    if (e.sf <= 0) { e.sf = low ? 0.11 : 0.16; e.spin += 0.5; fireEnemyShot(e, e.spin, 72, e.dmg * 0.35, '#7ad8ff', 5); if (low) fireEnemyShot(e, e.spin + 3.1416, 72, e.dmg * 0.35, '#7ad8ff', 5); }
  } else if (e.a <= 0) { e.sp = 3; e.a = low ? 6 : 8; sfx('charge'); }
  if (e.c <= 0 && e.sp <= 0) { e.c = 4.2; var a0 = Math.atan2(dy, dx); for (k = -2; k <= 2; k++) fireEnemyShot(e, a0 + k * 0.22, 95, e.dmg * 0.5, '#c8f4ff', 4); sfx('shoot'); }
  if (e.b <= 0) { e.b = 10; summon(e, 'prismbat', 4, 22); }
}
function aiLeviathan(e, dt, dx, dy, d) {
  var low = e.hp < e.maxHp * 0.5, k;
  e.pt -= dt; e.sm -= dt;
  if (e.ph === 'swim') {
    bossApproach(e, dt, dx, dy, d, 60);
    if (e.sm <= 0) { e.sm = 11; summon(e, 'eel', 3, 24); }
    if (e.pt <= 0) { e.ph = 'tele'; e.pt = 0.8; e.dl = low ? 3 : 2; e.ddx = dx / d; e.ddy = dy / d; e.tl = 138; sfx('warn'); }
  } else if (e.ph === 'tele') {
    if (e.pt > 0.3) { e.ddx = dx / d; e.ddy = dy / d; }
    if (e.pt <= 0) { e.ph = 'dash'; e.pt = 0.6; sfx('dash'); }
  } else {
    e.x += e.ddx * 230 * dt; e.y += e.ddy * 230 * dt;
    if (Math.random() < 0.9) parts.push({ x: e.x + rand(-8, 8), y: e.y + rand(-6, 6), vx: 0, vy: 0, life: 0.35, max: 0.35, c: '#60e0e0', glow: true });
    if (e.pt <= 0) {
      for (k = 0; k < 8; k++) fireEnemyShot(e, k / 8 * 6.283 + 0.2, 70, e.dmg * 0.4, '#80f0f0', 4);
      sfx('shoot');
      if (e.dl > 0) { e.dl--; e.ph = 'tele'; e.pt = 0.55; e.ddx = dx / d; e.ddy = dy / d; sfx('warn'); }
      else { e.ph = 'swim'; e.pt = low ? 2.5 : 4; e.tl = 0; }
    }
  }
}
function aiSpore(e, dt, dx, dy, d) {
  var low = e.hp < e.maxHp * 0.5, k;
  bossApproach(e, dt, dx, dy, d, 90);
  e.a -= dt; e.b -= dt; e.c -= dt;
  if (e.a <= 0) { e.a = low ? 3 : 4.2; var n = low ? 18 : 14, off = Math.random() * 6.283; for (k = 0; k < n; k++) fireEnemyShot(e, off + k / n * 6.283, 42, e.dmg * 0.4, '#ff80d0', 8); sfx('shoot'); }
  if (e.b <= 0) { e.b = 7; summon(e, 'sporeling', 5, 24); }
  if (e.c <= 0) { e.c = low ? 2.4 : 3.6; for (k = 0; k < (low ? 3 : 2); k++) poolAt(player.x + rand(-50, 50), player.y + rand(-50, 50), 11, e.dmg * 0.5, 5, '#b060ff', 0.9); sfx('warn'); }
}
function aiDrake(e, dt, dx, dy, d) {
  var low = e.hp < e.maxHp * 0.5, k;
  e.a -= dt; e.pt -= dt;
  if (e.ph === 'walk') {
    bossApproach(e, dt, dx, dy, d, 80);
    if (e.a <= 0) { e.a = low ? 2.2 : 3; var a0 = Math.atan2(dy, dx), n = low ? 5 : 3; for (k = 0; k < n; k++) fireEnemyShot(e, a0 + (k - (n - 1) / 2) * 0.25, 100, e.dmg * 0.5, '#ff9030', 4); sfx('shoot'); }
    if (e.pt <= 0) { e.ph = 'tele'; e.pt = 0.9; e.ddx = dx / d; e.ddy = dy / d; e.tl = 138; sfx('warn'); }
  } else if (e.ph === 'tele') {
    if (e.pt > 0.3) { e.ddx = dx / d; e.ddy = dy / d; }
    if (e.pt <= 0) { e.ph = 'dash'; e.pt = 0.55; sfx('dash'); }
  } else {
    e.x += e.ddx * 250 * dt; e.y += e.ddy * 250 * dt; e.pf -= dt;
    if (e.pf <= 0) { e.pf = 0.12; poolAt(e.x, e.y, 8, e.dmg * 0.5, 4, '#ff6020', 0); }
    if (e.pt <= 0) { for (k = 0; k < 14; k++) fireEnemyShot(e, k / 14 * 6.283, 75, e.dmg * 0.4, '#ff9030', 4); sfx('shoot'); shake = Math.max(shake, 3); e.ph = 'walk'; e.pt = low ? 5 : 7; e.tl = 0; }
  }
}
var BOSSAI = { boss: updateBoss, prism: aiPrism, leviathan: aiLeviathan, spore: aiSpore, cinderdrake: aiDrake };

// ---------------------------------------------------------------- update
function inputVector() {
  var x = 0, y = 0;
  if (keys.ArrowLeft || keys.KeyA) x -= 1;
  if (keys.ArrowRight || keys.KeyD) x += 1;
  if (keys.ArrowUp || keys.KeyW) y -= 1;
  if (keys.ArrowDown || keys.KeyS) y += 1;
  var l = Math.hypot(x, y);
  if (l > 0) return { x: x / l, y: y / l };
  if (joy) {
    var jr = 46 * DPR;
    var dx = joy.x - joy.ox, dy = joy.y - joy.oy, d = Math.hypot(dx, dy);
    if (d > 6 * DPR) { var m = Math.min(1, d / jr); return { x: dx / d * m, y: dy / d * m }; }
  }
  return { x: 0, y: 0 };
}

function tryPlayerDash() {
  if (state !== 'play' || !player || player.dashT > 0 || player.dashCd > 0) return false;
  if ((player.stamina || 0) < 34) return false;
  if (rootGrip) return false;
  var v = inputVector(), dx = v.x, dy = v.y;
  if (Math.abs(dx) + Math.abs(dy) < 0.05) { dx = player.facing || 1; dy = 0; }
  var L = Math.hypot(dx, dy) || 1;
  player.stamina = Math.max(0, player.stamina - 34);
  player.dashT = 0.11; player.dashCd = 0.32;
  player.dashVx = dx / L; player.dashVy = dy / L;
  player.inv = Math.max(player.inv, 0.08);
  sfx('dash');
  burst(player.x, player.y, ['#c8f4ff', '#fff6c8', '#80d0e8'], 8, 36, true);
  return true;
}
function updatePlayer(dt) {
  if (!player.stamMax) { player.stamMax = 100; if (player.stamina == null) player.stamina = 100; }
  player.dashCd = Math.max(0, (player.dashCd || 0) - dt);
  var wantDash = !!(keys.Space || keys.ShiftLeft || keys.ShiftRight);
  try {
    var gps = navigator.getGamepads && navigator.getGamepads(), gp = null, gi;
    if (gps) for (gi = 0; gi < gps.length; gi++) if (gps[gi] && gps[gi].connected) { gp = gps[gi]; break; }
    if (gp && gp.buttons[2] && gp.buttons[2].pressed) wantDash = true;
  } catch (e) {}
  if (wantDash && !player.spaceWas) tryPlayerDash();
  player.spaceWas = wantDash;

  if (player.dashT > 0) {
    player.dashT = Math.max(0, player.dashT - dt);
    var dsp = 360, ddx = player.dashVx * dsp * dt, ddy = player.dashVy * dsp * dt;
    var PW = pWalk(player.x, player.y) ? pWalk : walkable;
    var nxD = player.x + ddx, nyD = player.y + ddy;
    if (PW(nxD, nyD)) { player.x = nxD; player.y = nyD; }
    else if (PW(nxD, player.y)) player.x = nxD;
    else if (PW(player.x, nyD)) player.y = nyD;
    player.moving = true;
    if (Math.random() < 0.55) parts.push({ x: player.x + rand(-3, 3), y: player.y + rand(-2, 2), vx: -player.dashVx * 18, vy: -player.dashVy * 18, life: 0.22, max: 0.22, c: '#c8f4ff', glow: true });
  } else {
    player.stamina = Math.min(player.stamMax, (player.stamina || 0) + 28 * dt);
    var v = state === 'play' ? inputVector() : { x: 0, y: 0 };
    var sp = speedP();
    var mv = envMove(v, sp, dt), nx2 = player.x + mv.x * dt, ny2 = player.y + mv.y * dt;
    var PW = pWalk(player.x, player.y) ? pWalk : walkable;
    if (PW(nx2, ny2)) { player.x = nx2; player.y = ny2; }
    else if (PW(nx2, player.y)) player.x = nx2;
    else if (PW(player.x, ny2)) player.y = ny2;
    else if (Math.abs(v.x) + Math.abs(v.y) > 0.05) {
      var ang = Math.atan2(v.y, v.x), stp = Math.hypot(v.x, v.y) * sp * dt * 0.8, sg;
      for (sg = -1; sg <= 1; sg += 2) {
        var a2 = ang + sg * 0.75, tx2 = player.x + Math.cos(a2) * stp, ty2 = player.y + Math.sin(a2) * stp;
        if (PW(tx2, ty2)) { player.x = tx2; player.y = ty2; break; }
      }
    }
    player.moving = Math.abs(v.x) + Math.abs(v.y) > 0.05;
    if (v.x < -0.05) player.facing = -1; else if (v.x > 0.05) player.facing = 1;
    player.trailD += Math.hypot(v.x, v.y) * sp * dt;
  }
  player.anim += dt * (player.moving ? 1 : 0);
  player.inv = Math.max(0, player.inv - dt / SIM);
  if ((passives.heart > 0 || trait.regen) && player.hp < player.maxHp) {
    player.hp = Math.min(player.maxHp, player.hp + (0.25 * passives.heart + (trait.regen || 0)) * dt);
  }
}
function updateWeapons(dt) {
  var R = lightR(), m = mightM(), h = hasteM(), w, l;
  fxAUpdate(dt);
  // Lantern Pulse
  w = weapons.pulse; l = w.lvl;
  if (l > 0) {
    w.t -= dt;
    if (w.t <= 0) {
      w.t = WSTAT.pulse.cd[l] * h;
      var dmg = WSTAT.pulse.dmg[l] * m, kb = WSTAT.pulse.kb[l];
      var PR = R * WSTAT.pulse.area[l] * aM();
      fxAPulse(PR, l);
      pulseFlash = 1;
      var hits = 0;
      query(player.x, player.y, PR, function (e, dx, dy) {
        var d = Math.hypot(dx, dy) || 1;
        if (d - e.r > PR) return;
        hits++;
        fxAHitAt('hp', e, d - e.r, PR, l > MAXLV, 0.16);
        hurt(e, dmg, 'pulse', dx / d * kb, dy / d * kb);
      });
      sfx('pulse');
    }
  }
  // Spark Shots
  w = weapons.spark; l = w.lvl;
  if (l > 0) {
    w.t -= dt;
    if (w.t <= 0) {
      var cands = [];
      query(player.x, player.y, 210, function (e, dx, dy) { cands.push({ e: e, d: dx * dx + dy * dy }); });
      if (cands.length) {
        w.t = WSTAT.spark.cd[l] * h;
        cands.sort(function (a, c) { return a.d - c.d; });
        var n = WSTAT.spark.count[l] + passives.multi;
        for (var i = 0; i < n; i++) {
          var tg = cands[i % cands.length].e;
          var a = Math.atan2(tg.y - player.y, tg.x - player.x) + (i >= cands.length ? rand(-0.3, 0.3) : 0);
          projs.push({ x: player.x, y: player.y - 3, vx: Math.cos(a) * 230, vy: Math.sin(a) * 230, life: 1.1, dmg: WSTAT.spark.dmg[l] * m, pierce: WSTAT.spark.pierce[l], hit: [], sd: Math.floor(fxAR() * 9999), ev: l > MAXLV });
        }
        fxASparkFire(cands[0].e, l > MAXLV);
        sfx('spark');
      } else w.t = 0.15;
    }
  }
  // Orbiting Wisps
  w = weapons.wisps; l = w.lvl;
  if (l > 0) {
    w.ang += WSTAT.wisps.spd[l] * dt;
    var cnt = WSTAT.wisps.count[l] + passives.multi, rad = WSTAT.wisps.rad[l], wd = WSTAT.wisps.dmg[l] * m;
    w.pos = [];
    for (var k = 0; k < cnt; k++) {
      var aa = w.ang + k * Math.PI * 2 / cnt;
      var wx = player.x + Math.cos(aa) * rad, wy = player.y + Math.sin(aa) * rad * 0.85;
      w.pos.push({ x: wx, y: wy });
      if (Math.random() < 0.5) parts.push({ x: wx, y: wy, vx: rand(-8, 8), vy: rand(-8, 8), life: 0.3, max: 0.3, c: Math.random() < 0.5 ? (l > MAXLV ? '#a070e0' : '#40d8ff') : (l > MAXLV ? '#e0c8ff' : '#c0f4ff'), glow: true });
      query(wx, wy, 5, function (e, dx, dy) {
        if (elapsed - e.lastWisp < 0.45) return;
        e.lastWisp = elapsed;
        var d = Math.hypot(dx, dy) || 1;
        fxAWispHit(wx, wy, e, l > MAXLV);
        hurt(e, wd, 'wisps', dx / d * 30, dy / d * 30);
      });
    }
  }
  // Glow Trail
  w = weapons.trail; l = w.lvl;
  if (l > 0) {
    w.t -= dt;
    if (player.trailD > 9 || w.t <= 0) {
      player.trailD = 0; w.t = 0.6;
      patches.push({ x: player.x + rand(-1, 1), y: player.y + 5, r: WSTAT.trail.r[l], life: WSTAT.trail.life[l], max: WSTAT.trail.life[l], tick: 0, dps: WSTAT.trail.dps[l] * m, seed: Math.floor(rand(0, 9999)), evo: l > MAXLV });
      if (patches.length > 60) patches.shift();
    }
  }
  updateNewWeapons(dt, R, m, h);
  updateMapWeapons(dt, R, m, h);
}

function updateBoss(e, dt, dx, dy, d) {
  e.summonT -= dt; e.chargeT -= dt;
  if (e.summonT <= 0) {
    e.summonT = 4.5;
    for (var i = 0; i < 6; i++) { var a = i / 6 * Math.PI * 2; spawnEnemy(Math.random() < 0.5 ? 'bat' : 'spider', e.x + Math.cos(a) * 22, e.y + Math.sin(a) * 22); }
    burst(e.x, e.y, ['#ff40ff', '#8a4ab8'], 14, 60, true);
  }
  e.ringT -= dt;
  if (e.ringT <= 0 && e.charge <= 0 && e.tele <= 0) {
    var low = e.hp < e.maxHp * 0.5, nr = low ? 18 : 12, off = Math.random() * 6.283, j;
    e.ringT = low ? 5 : 7;
    for (j = 0; j < nr; j++) fireEnemyShot(e, off + j / nr * 6.283, 66, e.dmg * 0.45, '#ff60ff', 5);
    burst(e.x, e.y, ['#ff40ff', '#ffffff'], 12, 50, true); sfx('shoot'); shake = Math.max(shake, 2);
  }
  if (e.charge > 0) {
    e.charge -= dt;
    e.x += e.cdx * 150 * dt; e.y += e.cdy * 150 * dt;
    if (Math.random() < 0.8) parts.push({ x: e.x + rand(-10, 10), y: e.y + rand(-8, 8), vx: 0, vy: 0, life: 0.4, max: 0.4, c: '#8a4ab8', glow: true });
    return;
  }
  if (e.tele > 0) {
    e.tele -= dt;
    if (e.tele <= 0) { e.charge = 0.75; e.cdx = dx / d; e.cdy = dy / d; }
    return;
  }
  if (e.chargeT <= 0 && d < 220) { e.chargeT = 6; e.tele = 0.8; sfx('charge'); }
  e.x += dx / d * e.spd * dt; e.y += dy / d * e.spd * dt;
}

function updateEnemies(dt) {
  updateFlow(dt);
  var frozen = state === 'dying';
  var far = Math.max(BW, BH) * 1.25;
  for (var i = 0; i < enemies.length; i++) {
    var e = enemies[i]; if (e.dead) continue;
    e.flash -= dt; e.anim += dt; e.blink -= dt; if (e.blink < -0.15) e.blink = rand(2, 7);
    if (frozen) continue;
    if (e.type === 'crack' || ET[e.type].still) continue;
    var dx = player.x - e.x, dy = player.y - e.y, d = Math.hypot(dx, dy) || 1;
    if (e.guard) { if (d < 140 || e.hp < e.maxHp) e.guard = null; else continue; }
    if (e.life !== undefined) { e.life -= dt; if (e.life <= 0) { e.dead = true; continue; } }
    if (!e.isBoss && d > 26) {
      e.losT = (e.losT || 0) - dt;
      if (e.losT <= 0) { e.losT = 0.2 + Math.random() * 0.1; e.los = losClear(e.x, e.y, player.x, player.y); }
      if (!e.los) { var fdv = flowDir(e); if (fdv && (fdv[0] || fdv[1])) { dx = fdv[0] * d; dy = fdv[1] * d; } }
    }
    if (e.tgt) { if (e.tgt.out || !qActive) e.tgt = null; else { dx = e.tgt.x - e.x; dy = e.tgt.y - e.y; d = Math.hypot(dx, dy) || 1; } }
    var px0 = e.x, py0 = e.y;
    if (e.isBoss) { BOSSAI[e.type](e, dt, dx, dy, d); clampWalk(e, px0, py0); continue; }
    if (d > far && !e.elite && !e.noFar) { var p = spawnPos(); if (p) { e.x = p.x; e.y = p.y; } continue; }
    var sf = e.slow > 0 ? e.slowF : 1; e.slow -= dt; var s = e.spd * sf;
    if (DASH[e.type]) aiDasher(e, dt, dx, dy, d, sf);
    else if (SHOOT[e.type]) aiShooter(e, dt, dx, dy, d, sf);
    else if (e.type === 'goblin') { var gw = Math.sin(e.anim * 3) * 0.5; e.x -= (dx / d + dy / d * gw) * s * dt; e.y -= (dy / d - dx / d * gw) * s * dt; }
    else if (BATLIKE[e.type]) { var wob = Math.sin(e.anim * 5 + e.blink) * (e.type === 'moth' ? 1.4 : 0.6); e.x += (dx / d - dy / d * wob) * s * dt; e.y += (dy / d + dx / d * wob) * s * dt; }
    else if (SLIMELIKE[e.type]) { var hop = 0.45 + 0.55 * Math.max(0, Math.sin(e.anim * 6)); e.x += dx / d * s * hop * dt * 1.4; e.y += dy / d * s * hop * dt * 1.4; }
    else { e.x += dx / d * s * dt; e.y += dy / d * s * dt; }
    e.x += e.kx * dt; e.y += e.ky * dt;
    var dec = Math.exp(-9 * dt); e.kx *= dec; e.ky *= dec;
    if (inv.r_tide && d < 190 && e.ph !== 'dash') { e.x += dx / d * 22 * dt; e.y += dy / d * 22 * dt; }
    clampWalk(e, px0, py0);
    if (e.type === 'lavaslug') { e.pf = (e.pf || 1) - dt; if (e.pf <= 0) { e.pf = 1.3; poolAt(e.x, e.y, 7, e.dmg * 0.6, 4, '#ff6020', 0); } }
  }
  gridBuild();
  // separation
  for (i = 0; i < enemies.length; i++) {
    var a = enemies[i]; if (a.dead || a.isBoss || ET[a.type].still) continue;
    var checks = 0, sx0 = a.x, sy0 = a.y;
    query(a.x, a.y, a.r, function (o, ox, oy) {
      if (o === a || checks > 5) return;
      checks++;
      var dd = Math.hypot(ox, oy) || 0.01, min = (a.r + o.r) * 0.85;
      if (dd < min) {
        var push = (min - dd) * 0.5;
        if (o.isBoss) push *= 2;
        a.x -= ox / dd * push; a.y -= oy / dd * push;
      }
    });
    if (a.x !== sx0 || a.y !== sy0) clampWalk(a, sx0, sy0);
  }
  // contact damage
  if (state === 'play') {
    var worst = 0;
    query(player.x, player.y, 4, function (e) { worst = Math.max(worst, e.dmg); });
    if (worst > 0) damagePlayer(worst);
  }
}


// ---------------------------------------------------------------- new weapons
function nearest(x, y, r, skip) {
  var best = null, bd = 1e18;
  query(x, y, r, function (e, dx, dy) {
    if (skip && skip.indexOf(e) >= 0) return;
    var d2 = dx * dx + dy * dy; if (d2 < bd) { bd = d2; best = e; }
  });
  return best;
}
function castChain(first, jumps, dmg) {
  var pts = [{ x: player.x, y: player.y - 3 }], cur = first, hit = [first], i;
  for (i = 0; i <= jumps && cur; i++) {
    pts.push({ x: cur.x, y: cur.y });
    var nx = cur.x, ny = cur.y;
    hurt(cur, dmg, 'chain');
    var nxt = nearest(nx, ny, 62, hit);
    if (nxt) hit.push(nxt);
    cur = nxt;
  }
  bolts.push({ pts: pts, life: 0.22, evo: weapons.chain.lvl > MAXLV, sd: (fxbR() * 9999) | 0 }); fxbChain(pts, weapons.chain.lvl > MAXLV);
  sfx('zap');
}
/* v19 fx B */
/* Presentation-only juice for Lantern Boomerang / Lodestar Chakram, Chain Lightning / Thunderstorm, Spirit Shield / Mirror Aegis,
   Icicle Lance / Glacier Spear and Ricochet Crystal / Razor Prism. Rules: never calls Math.random (own LCG, so seeded runs and
   crit/damage rolls are untouched), never pushes into parts[]/rings[]/ofx (own capped list), never writes gameplay state.
   Radii that show a hitbox use the exact gameplay number (Glacier shatter 22*aM(), Razor Prism blast 32, shield block 8 / 11). */
var FXB = { l: [], s: 40503, e: 0, n: {} };
var FXB_PAL = {
  boom: ['#5a2410', '#a04818', '#ffb040', '#fff0b0'], chak: ['#3a1868', '#7a48c8', '#daa23c', '#fff0c8'],
  rico: ['#401048', '#802090', '#c040e0', '#f6c0ff'], ricoE: ['#0c2c48', '#1870b0', '#20b8ff', '#c8f8ff'],
  ice: ['#245c90', '#3a90d0', '#9ae8ff', '#ffffff'], shd: ['#3a4468', '#5a6890', '#9cc8e0', '#e8f4ff'], shdE: ['#40206a', '#7040b0', '#b080e0', '#f4e0ff']
};
function fxbR() { FXB.s = (FXB.s * 1664525 + 1013904223) >>> 0; return FXB.s / 4294967296; }
function fxbAdd(o, g, cap) {
  var n = FXB.n[g] || 0; if (n >= cap) return null;
  if (FXB.l.length >= 48) { var od = FXB.l.shift(); FXB.n[od.g]--; }
  o.g = g; FXB.n[g] = n + 1; FXB.l.push(o); return o;
}
// k: s = 4-point flash star, r = ring that snaps out to an exact radius, p = shard streak, l = fading line, f = frost flake
function fxbStar(x, y, r, c1, c2, life, g, cap, dl) { return fxbAdd({ k: 's', x: x, y: y, r: r, c1: c1, c2: c2, life: life, t: -(dl || 0) }, g, cap); }
function fxbRing(x, y, r, c1, c2, life, g, cap, dl) { return fxbAdd({ k: 'r', x: x, y: y, r: r, c1: c1, c2: c2, life: life, t: -(dl || 0) }, g, cap); }
function fxbLine(x, y, x2, y2, c1, life, g, cap) { return fxbAdd({ k: 'l', x: x, y: y, x2: x2, y2: y2, c1: c1, life: life, t: 0 }, g, cap); }
function fxbShards(x, y, n, ang, spread, spd, c1, c2, life, g, cap, dl, flake) {
  if (OPT.motion) n = Math.ceil(n / 2);
  for (var i = 0; i < n; i++) {
    var a = ang + (n > 1 ? (i / (n - 1) - 0.5) * spread : 0) + (fxbR() - 0.5) * spread * 0.35, v = spd * (0.6 + 0.4 * fxbR());
    if (!fxbAdd({ k: flake ? 'f' : 'p', x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c1: c1, c2: c2, life: life * (0.75 + 0.25 * fxbR()), t: -(dl || 0) }, g, cap)) return;
  }
}
function fxbBudget(kind, max) { var c = FXB.bc || (FXB.bc = {}); return (c[kind] = (c[kind] || 0) + 1) <= max; } // per-frame trail budget, reset by fxbDraw (called once per world render, after every trail)
function fxbUpdate(dt) {
  if (elapsed < FXB.e) { FXB.l.length = 0; FXB.n = {}; }
  FXB.e = elapsed;
  var L = FXB.l, j = 0, dr = Math.max(0, 1 - 5 * dt);
  for (var i = 0; i < L.length; i++) {
    var o = L[i]; o.t += dt;
    if (o.t >= o.life) { FXB.n[o.g]--; continue; }
    if (o.vx !== undefined && o.t > 0) { o.x += o.vx * dt; o.y += o.vy * dt; o.vx *= dr; o.vy *= dr; }
    L[j++] = o;
  }
  L.length = j;
}
function fxbPx(x0, y0, x1, y1, col, w, gap) { // pixel line (w px thick, optional dash gap); runs on one row/column merge into one fillRect
  var n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) | 0, h = w > 1 ? 1 : 0, hz = Math.abs(x1 - x0) >= Math.abs(y1 - y0), rx = 0, ry = 0, rl = 0;
  b.fillStyle = col;
  for (var s = 0; s <= n; s++) {
    var f = n ? s / n : 0, px = Math.round(x0 + (x1 - x0) * f) - h, py = Math.round(y0 + (y1 - y0) * f) - h;
    if (gap) { if (!(s % 2)) b.fillRect(px, py, w, w); continue; }
    if (rl && (hz ? py === ry && px === rx + rl : px === rx && py === ry + rl)) { rl++; continue; }
    if (rl) { if (hz) b.fillRect(rx, ry, rl + w - 1, w); else b.fillRect(rx, ry, w, rl + w - 1); }
    rx = px; ry = py; rl = 1;
  }
  if (rl) { if (hz) b.fillRect(rx, ry, rl + w - 1, w); else b.fillRect(rx, ry, w, rl + w - 1); }
}
var FXB_C = {};
function fxbRingImg(r, c1, c2) { // cached crisp ring: c1 outline at r, dotted c2 ring at r-2
  var key = r + c1 + c2, c = FXB_C[key]; if (c) return c;
  var sz = Math.ceil(r * 2) + 3; c = mk(sz, sz); var g = c.getContext('2d'), o = Math.ceil(r) + 1, n = Math.max(16, Math.round(r * 5.2)), i, a;
  g.fillStyle = c1; for (i = 0; i < n; i++) { a = i / n * 6.2832; g.fillRect(Math.round(o + Math.cos(a) * r), Math.round(o + Math.sin(a) * r), 1, 1); }
  if (r > 4) { g.fillStyle = c2; n = Math.max(16, Math.round((r - 2) * 5.2)); for (i = 0; i < n; i += 2) { a = i / n * 6.2832; g.fillRect(Math.round(o + Math.cos(a) * (r - 2)), Math.round(o + Math.sin(a) * (r - 2)), 1, 1); } }
  c.ax = o; c.ay = o; FXB_C[key] = c; return c;
}
function fxbStarImg(a, c1, c2, hot) { // cached 4-point flash: arms of length a in c2, white inner cross + core while hot
  var key = 's' + a + c1 + c2 + (hot ? 1 : 0), c = FXB_C[key]; if (c) return c;
  var sz = a * 2 + 1; c = mk(sz, sz); var g = c.getContext('2d'), d = Math.round(a * 0.45);
  g.fillStyle = c2; g.fillRect(0, a, sz, 1); g.fillRect(a, 0, 1, sz);
  if (hot && d > 0) { g.fillRect(a - d, a - d, 1, 1); g.fillRect(a + d, a - d, 1, 1); g.fillRect(a - d, a + d, 1, 1); g.fillRect(a + d, a + d, 1, 1); }
  if (hot) { var a2 = Math.max(1, a >> 1); g.fillStyle = '#ffffff'; g.fillRect(a - a2, a, a2 * 2 + 1, 1); g.fillRect(a, a - a2, 1, a2 * 2 + 1); g.fillRect(Math.max(0, a - 1), Math.max(0, a - 1), Math.min(3, sz), Math.min(3, sz)); }
  else { g.fillStyle = c1; g.fillRect(a, a, 1, 1); }
  c.ax = a; c.ay = a; FXB_C[key] = c; return c;
}
function fxbDraw(cx, cy) {
  FXB.bc = {};
  var L = FXB.l; if (!L.length || isMenu()) return;
  var FL = artOn() && ART.applied.fx ? fxa('frost_flake') : null, ga = 1, lo = fxLo();
  for (var i = 0; i < L.length; i++) {
    var o = L[i]; if (o.t < 0) continue;
    var u = o.t / o.life, x = Math.round(o.x - cx), y = Math.round(o.y - cy);
    if (x < -48 || y < -48 || x > BW + 48 || y > BH + 48) continue;
    var na = u > 0.6 ? (u > 0.85 ? 0.35 : 0.7) : 1; if (na !== ga) { b.globalAlpha = ga = na; }
    if (o.k === 's') adraw(fxbStarImg(Math.max(1, Math.round(o.r * (1 - u * u))), o.c1, o.c2, u < 0.3), x, y);
    else if (o.k === 'r') {
      var q = Math.min(1, u / 0.3), rr = q >= 1 ? o.r : Math.round(o.r * (0.35 + 0.65 * (1 - (1 - q) * (1 - q))));
      if (rr === o.r) adraw(fxbRingImg(o.r, u < 0.35 ? '#ffffff' : o.c1, o.c2), o.x - cx, o.y - cy); // exact (possibly fractional) gameplay radius once it lands
      else adraw(fxbRingImg(rr, '#ffffff', o.c2), x, y);
    } else if (o.k === 'p') {
      if (lo) continue;
      if (u < 0.3) { b.fillStyle = o.c2; b.fillRect(Math.round(o.x - o.vx * 0.03 - cx), Math.round(o.y - o.vy * 0.03 - cy), 1, 1); }
      b.fillStyle = u < 0.45 ? o.c1 : o.c2; b.fillRect(x, y, 1, 1);
    } else if (o.k === 'l') {
      fxbPx(o.x - cx, o.y - cy, o.x2 - cx, o.y2 - cy, u < 0.3 ? '#ffffff' : o.c1, 1, u > 0.5);
    } else if (o.k === 'f') {
      if (lo) continue;
      if (FL) adraw(FL[Math.floor(o.t * 12) % FL.length], x, y);
      else { b.fillStyle = u < 0.5 ? o.c1 : o.c2; b.fillRect(x - 1, y, 3, 1); b.fillRect(x, y - 1, 1, 3); }
    }
  }
  if (ga !== 1) b.globalAlpha = 1;
}
// ---- Lantern Boomerang / Lodestar Chakram
function fxbBoomThrow(base, n, evo) {
  var P = evo ? FXB_PAL.chak : FXB_PAL.boom, hx = player.x + Math.cos(base) * 6, hy = player.y - 3 + Math.sin(base) * 6;
  fxbStar(hx, hy, evo ? 6 : 4, P[3], P[2], 0.14, 'bms', 10);
  for (var i = 0; i < n; i++) fxbShards(hx, hy, 2, base + (i - (n - 1) / 2) * 0.45, 0.5, evo ? 90 : 70, P[3], P[2], 0.22, 'bmp', 8);
}
function fxbBoomTurn(b2) { var P = b2.pull ? FXB_PAL.chak : FXB_PAL.boom; fxbStar(b2.x, b2.y, b2.pull ? 5 : 3, '#ffffff', P[3], 0.12, 'bmt', 6); }
function fxbBoomCatch(b2) { var P = b2.pull ? FXB_PAL.chak : FXB_PAL.boom; fxbStar(player.x, player.y - 3, b2.pull ? 5 : 3, P[3], P[2], 0.12, 'bmc', 3); }
function fxbBoomHit(b2, e) {
  var P = b2.pull ? FXB_PAL.chak : FXB_PAL.boom, mx = (b2.x + e.x) / 2, my = (b2.y + e.y) / 2 - 2;
  var ang = b2.back ? Math.atan2(player.y - b2.y, player.x - b2.x) : b2.a;
  if (fxbStar(mx, my, b2.pull ? 7 : 5, P[3], P[2], 0.14, 'bmh', 6)) fxbShards(mx, my, 2, ang, 1.1, 60, P[3], P[1], 0.2, 'bmp', 8);
}
function fxbBoomTrail(b2) { var T = b2.tr || (b2.tr = []); T.push(b2.x, b2.y); if (T.length > (b2.pull ? 14 : 12)) T.splice(0, 2); }
function fxbBoomDraw(bm, cx, cy) {
  var T = bm.tr, P = bm.pull ? FXB_PAL.chak : FXB_PAL.boom;
  if (T && T.length >= 4 && !fxLo() && fxbBudget('bt', 6)) {
    var np = T.length / 2, k, f;
    for (k = 1; k < np; k++) {
      f = k / np;
      fxbPx(T[k * 2 - 2] - cx, T[k * 2 - 1] - cy, T[k * 2] - cx, T[k * 2 + 1] - cy, f < 0.3 ? P[0] : f < 0.6 ? P[1] : f < 0.85 ? P[2] : P[3], f > 0.5 ? (bm.pull ? 3 : 2) : 1, false);
    }
  }
  if (bm.pull && !fxLo()) { // lodestar vortex: motes spiral into the disc (36 px pull radius)
    for (var j = 0; j < 4; j++) {
      var ph = ((OPT.motion ? 0.5 : realT * 1.5) + j / 4) % 1, rd = 34 * (1 - ph), an = j * 1.5708 - (OPT.motion ? 0 : realT * 4) + ph * 2.4;
      b.fillStyle = ph < 0.5 ? '#7a48c8' : ph < 0.85 ? '#c8a0ff' : '#fff0c8';
      b.fillRect(Math.round(bm.x - cx + Math.cos(an) * rd), Math.round(bm.y - cy + Math.sin(an) * rd), ph > 0.7 ? 2 : 1, ph > 0.7 ? 2 : 1);
    }
  }
}
// ---- Chain Lightning / Thunderstorm
function fxbChain(pts, evo) {
  var c1 = evo ? '#ffffff' : '#eafcff', c2 = evo ? '#bc89fc' : '#58d8ff', c3 = evo ? '#e0c0ff' : '#9feaff';
  fxbStar(pts[0].x, pts[0].y, evo ? 5 : 4, c1, c2, 0.12, 'chs', 16);
  for (var i = 1; i < pts.length; i++) {
    var dl = (i - 1) * 0.012;
    fxbStar(pts[i].x, pts[i].y - 2, evo ? 7 : 5, c1, c2, 0.18, 'chs', 16, dl);
    fxbRing(pts[i].x, pts[i].y, evo ? 9 : 6, c3, c2, 0.2, 'chr', 12, dl);
    fxbShards(pts[i].x, pts[i].y - 2, 3, (i * 2.1) % 6.283, 4.19, 55, c1, c2, 0.24, 'chp', 10, dl);
  }
}
function fxbJag(x0, y0, x1, y1, sd, outer, core, w) {
  var ln = Math.hypot(x1 - x0, y1 - y0) || 1, segs = Math.max(2, Math.ceil(ln / 7)), nx = -(y1 - y0) / ln, ny = (x1 - x0) / ln, px = x0, py = y0;
  for (var s = 1; s <= segs; s++) {
    var f = s / segs, j = s === segs ? 0 : (hash(sd, s) - 0.5) * 6, tx = x0 + (x1 - x0) * f + nx * j, ty = y0 + (y1 - y0) * f + ny * j;
    if (outer) fxbPx(px, py, tx, ty, outer, w + 1, false);
    fxbPx(px, py, tx, ty, core, w, false);
    px = tx; py = ty;
  }
}
function fxbBoltDraw(B, cx, cy) {
  var pts = B.pts, age = 0.22 - B.life, evo = B.evo !== undefined ? B.evo : weapons.chain.lvl > MAXLV, sd = B.sd || 7;
  var SG = artOn() && ART.applied.fx ? fxa(evo ? 'bolt_seg_evo' : 'bolt_seg') : null, HT = SG ? fxa(evo ? 'bolt_hit_evo' : 'bolt_hit') : null;
  var tick = OPT.motion ? 0 : Math.floor(realT * 30), show = B.life > 0.07 || OPT.motion || tick % 2 === 0, oc = evo ? '#bc89fc' : '#58d8ff', fc = evo ? '#e0c0ff' : '#9feaff';
  for (var bi = 1; bi < pts.length; bi++) {
    var a0 = age - (bi - 1) * 0.012; if (a0 < 0) break;
    var x0 = pts[bi - 1].x - cx, y0 = pts[bi - 1].y - cy, x1 = pts[bi].x - cx, y1 = pts[bi].y - cy, js = sd + bi * 31 + (tick >> 1) * 7;
    if (show) {
      if (SG) artStrip(SG[(Math.floor(realT * 15) + bi) % SG.length], x0, y0, x1, y1, true);
      if (a0 < (fxLo() ? 0.025 : 0.035)) fxbJag(x0, y0, x1, y1, js, oc, '#ffffff', evo ? 2 : 1); // strike frame: bright jagged core
      else if (!SG) fxbJag(x0, y0, x1, y1, js, oc, '#ffffff', 1);
      if (a0 < 0.09 && !fxLo()) { // one fork per hop
        var fq = 0.3 + 0.4 * hash(sd, bi), fa = Math.atan2(y1 - y0, x1 - x0) + (hash(bi, sd) > 0.5 ? 1 : -1) * (0.6 + 0.5 * hash(sd + bi, 3)), fl = 6 + 7 * hash(sd, bi + 9);
        var fx0 = x0 + (x1 - x0) * fq, fy0 = y0 + (y1 - y0) * fq;
        fxbJag(fx0, fy0, fx0 + Math.cos(fa) * fl, fy0 + Math.sin(fa) * fl, js + 5, null, fc, 1);
      }
      if (evo && a0 < 0.1 && !fxLo()) fxbJag(x1 + 6, y1 - 48, x1, y1, js + 11, null, '#e0c0ff', 1); // Thunderstorm: each target is also struck from above
    }
    if (HT) adraw(HT[clamp(Math.floor(a0 * HT.fps), 0, HT.length - 1)], x1, y1);
  }
}
// ---- Spirit Shield / Mirror Aegis
function fxbShieldTick(w, dt) { if (w.fl) for (var i = 0; i < w.fl.length; i++) if (w.fl[i] > 0) w.fl[i] -= dt; }
function fxbShieldHit(w, i, sx, sy, e) {
  var evo = w.lvl > MAXLV, P = evo ? FXB_PAL.shdE : FXB_PAL.shd; (w.fl || (w.fl = []))[i] = 0.12;
  var mx = (sx + e.x) / 2, my = (sy + e.y) / 2;
  if (fxbStar(mx, my, evo ? 5 : 4, P[3], P[2], 0.12, 'shs', 6)) fxbShards(mx, my, 2, Math.atan2(e.y - sy, e.x - sx), 0.9, 55, P[3], P[1], 0.2, 'shp', 6);
}
function fxbShieldBlock(p, k, sp) {
  var w = weapons.shield, evo = w.lvl > MAXLV, P = evo ? FXB_PAL.shdE : FXB_PAL.shd; (w.fl || (w.fl = []))[k] = 0.16;
  fxbRing(sp.x, sp.y, evo ? 11 : 8, P[3], P[2], 0.2, 'shr', 8); // exact block radius
  fxbStar(p.x, p.y, evo ? 7 : 5, '#ffffff', P[2], 0.15, 'shs', 6);
  if (evo) fxbShards(p.x, p.y, 4, Math.atan2(-p.vy, -p.vx), 0.7, 110, '#ffffff', P[2], 0.25, 'shp', 6);
}
function fxbShieldSmear(sp, cx, cy) {
  var w = weapons.shield, l = w.lvl, S = WSTAT.shield, sr = S.rad[l], dlt = S.spd[l] * 0.035, P = l > MAXLV ? FXB_PAL.shdE : FXB_PAL.shd, wd = l > MAXLV ? 2 : 1;
  if (OPT.motion || fxLo()) return;
  for (var k = 7; k >= 2; k--) {
    var a = sp.a + dlt * k; b.fillStyle = P[k > 5 ? 0 : k > 3 ? 1 : 2];
    b.fillRect(Math.round(player.x + Math.cos(a) * sr - cx) - (wd >> 1), Math.round(player.y + Math.sin(a) * sr * 0.9 - cy) - (wd >> 1), wd, wd);
  }
}
function fxbShieldPlate(SA, sp, i, x3, y3) {
  var fl = weapons.shield.fl ? weapons.shield.fl[i] || 0 : 0, c = adir(SA, sp.a), bx = fl > 0 ? Math.round(Math.cos(sp.a)) : 0, by = fl > 0 ? Math.round(Math.sin(sp.a)) : 0;
  adraw(c, x3 + bx, y3 + by);
  if (fl > 0) { b.globalCompositeOperation = 'lighter'; adraw(c, x3 + bx, y3 + by); b.globalCompositeOperation = 'source-over'; }
}
function fxbAegisHalo(cx, cy) {
  if (fxLo()) return;
  var w = weapons.shield, l = w.lvl, sr = WSTAT.shield.rad[l], x = player.x - cx, y = player.y - cy, n = Math.round(sr * 2.4), g = OPT.motion ? 0 : -realT * 2.6;
  b.globalAlpha = 0.3; b.fillStyle = '#7a50b8';
  for (var i = 0; i < n; i++) { if (i % 3) continue; var a = i / n * 6.2832; b.fillRect(Math.round(x + Math.cos(a) * sr), Math.round(y + Math.sin(a) * sr * 0.9), 1, 1); }
  b.globalAlpha = 1;
  for (var k = 0; k < 2; k++) for (var j = 0; j < 3; j++) { var a2 = g + k * 3.1416 - j * 0.09; b.fillStyle = j ? '#b080e0' : '#f4e0ff'; b.fillRect(Math.round(x + Math.cos(a2) * sr), Math.round(y + Math.sin(a2) * sr * 0.9), 1, 1); }
}
// ---- Icicle Lance / Glacier Spear
function fxbIceLaunch(base, n, evo) {
  for (var j = 0; j < n && j < lances.length; j++) lances[lances.length - 1 - j].sd = (fxbR() * 9999) | 0;
  var hx = player.x + Math.cos(base) * 6, hy = player.y - 3 + Math.sin(base) * 6;
  fxbStar(hx, hy, evo ? 6 : 4, '#ffffff', '#9ae8ff', 0.13, 'ics', 8);
  fxbShards(hx, hy, evo ? 5 : 4, base, 0.9, 75, '#ffffff', '#7ec8f0', 0.22, 'icp', 10);
}
function fxbIceHit(L, e) {
  var a = Math.atan2(L.vy, L.vx);
  if (fxbStar(e.x, e.y - 2, L.evo ? 5 : 3, '#ffffff', '#9ae8ff', 0.12, 'ics', 8)) fxbShards(e.x, e.y - 2, 3, a, 0.9, 80, '#ffffff', '#5ab0e0', 0.22, 'icp', 10);
}
function fxbIceBreak(L) { fxbShards(L.x, L.y, 4, Math.atan2(L.vy, L.vx) + 3.1416, 4.5, 45, '#e8fbff', '#5ab0e0', 0.25, 'icp', 10); }
function fxbIceShatter(x, y, r) {
  fxbRing(x, y, r, '#c0f8ff', '#5ab0e0', 0.3, 'icr', 8); // exact 22*aM() frost radius
  fxbStar(x, y - 2, 6, '#ffffff', '#c0f8ff', 0.16, 'ics', 8);
  fxbShards(x, y, 6, 0, 6.283 * (5 / 6), r * 4.6, '#ffffff', '#9ae8ff', 0.34, 'icf', 8, 0, true);
}
function fxbIceTrail(L, cx, cy) {
  if (fxLo() || !fxbBudget('it', 8)) return;
  var sp = Math.hypot(L.vx, L.vy) || 1, ux = L.vx / sp, uy = L.vy / sp, len = Math.min((L.age || 0) * sp, L.evo ? 28 : 18), sd = L.sd || 3, tk = OPT.motion ? 0 : Math.floor(realT * 20);
  for (var d = 6, k = 0; d < len; d += 3, k++) {
    var f = d / (L.evo ? 28 : 18); if (f > 0.55 && (k + tk) % 2) continue;
    var jt = (hash(sd + k, tk) - 0.5) * d * 0.16, x = L.x - ux * d - uy * jt - cx, y = L.y - uy * d + ux * jt - cy;
    b.fillStyle = f < 0.3 ? '#ffffff' : f < 0.55 ? '#c0f0ff' : f < 0.8 ? '#7ec8f0' : '#3a90d0';
    b.fillRect(Math.round(x), Math.round(y), L.evo && f < 0.55 ? 2 : 1, L.evo && f < 0.55 ? 2 : 1);
  }
  if (L.evo && !OPT.motion && hash(sd, tk) > 0.6) { b.fillStyle = '#ffffff'; b.fillRect(Math.round(L.x - ux * 10 - cx + (hash(tk, sd) - 0.5) * 6), Math.round(L.y - uy * 10 - cy + (hash(sd, tk + 1) - 0.5) * 6), 1, 1); }
}
// ---- Ricochet Crystal / Razor Prism
function fxbRicoLaunch(cn, evo) {
  var P = evo ? FXB_PAL.ricoE : FXB_PAL.rico; fxbStar(player.x, player.y - 3, evo ? 5 : 4, P[3], P[2], 0.12, 'crs', 8);
}
function fxbRicoTrail(r) { var T = r.tr || (r.tr = []); T.push(r.x, r.y); if (T.length > (r.evo ? 14 : 10)) T.splice(0, 2); }
function fxbRicoHit(r, tgt) {
  var P = r.evo ? FXB_PAL.ricoE : FXB_PAL.rico;
  fxbStar(r.x, r.y, r.evo ? 6 : 4, P[3], P[2], 0.13, 'crs', 8);
  if (r.lx !== undefined) fxbLine(r.lx, r.ly, r.x, r.y, P[2], 0.16, 'crl', 10); // shows the ricochet path
  r.lx = r.x; r.ly = r.y;
  if (r.left < 0 && !r.evo) fxbShards(r.x, r.y, 5, 0, 5.2, 60, P[3], P[2], 0.25, 'crp', 10);
}
function fxbRicoBlast(x, y, R) {
  var P = FXB_PAL.ricoE;
  fxbRing(x, y, R, P[3], P[2], 0.32, 'crr', 6); // exact Razor Prism blast radius
  fxbRing(x, y, R * 0.55, '#ffffff', P[1], 0.22, 'crr', 6, 0.04);
  fxbStar(x, y, 8, '#ffffff', P[3], 0.18, 'crs', 8);
  fxbShards(x, y, 10, 0, 6.283 * 0.9, 110, '#ffffff', P[2], 0.3, 'crp', 10);
}
function fxbRicoDraw(rc, cx, cy) {
  var T = rc.tr; if (!T || T.length < 4 || fxLo() || !fxbBudget('rt', 6)) return;
  var P = rc.evo ? FXB_PAL.ricoE : FXB_PAL.rico, np = T.length / 2;
  for (var k = 1; k < np; k++) { var f = k / np; fxbPx(T[k * 2 - 2] - cx, T[k * 2 - 1] - cy, T[k * 2] - cx, T[k * 2 + 1] - cy, f < 0.35 ? P[0] : f < 0.7 ? P[1] : P[2], f > 0.7 && rc.evo ? 2 : 1, false); }
}
/* end v19 fx B */
function updateNewWeapons(dt, R, m, h) {
  var w, l, S, i;
  // Lantern Boomerang
  w = weapons.boomer; l = w.lvl;
  if (l > 0) {
    w.t -= dt;
    if (w.t <= 0) {
      S = WSTAT.boomer;
      var tg = nearest(player.x, player.y, 220);
      if (!tg) w.t = 0.2;
      else {
        w.t = S.cd[l] * h;
        var n = S.count[l] + passives.multi, base = Math.atan2(tg.y - player.y, tg.x - player.x);
        for (i = 0; i < n; i++) booms.push({ x: player.x, y: player.y, a: base + (i - (n - 1) / 2) * 0.45, dist: 0, max: S.range[l], back: false, dmg: S.dmg[l] * m, rot: 0, pull: l > MAXLV });
        fxbBoomThrow(base, n, l > MAXLV); sfx('boom');
      }
    }
  }
  // Chain Lightning
  w = weapons.chain; l = w.lvl;
  if (l > 0) {
    w.t -= dt;
    if (w.t <= 0) {
      S = WSTAT.chain;
      var first = nearest(player.x, player.y, 150);
      if (!first) w.t = 0.2;
      else { w.t = S.cd[l] * h; castChain(first, S.jumps[l] + passives.multi, S.dmg[l] * m); }
    }
  }
  // Frost Nova
  w = weapons.frost; l = w.lvl;
  if (l > 0) {
    w.t -= dt;
    if (w.t <= 0) {
      S = WSTAT.frost;
      var rad = S.rad[l] * aM();
      if (!nearest(player.x, player.y, rad)) w.t = 0.25;
      else {
        w.t = S.cd[l] * h;
        fxAFrost(rad, l);
        query(player.x, player.y, rad, function (e) { e.slow = S.dur[l]; e.slowF = S.f[l]; fxAChill(e, S.dur[l], rad, l > MAXLV); hurt(e, S.dmg[l] * m, 'frost'); });
        for (i = 0; i < 24; i++) { var a = Math.random() * 6.283, v = rand(20, rad * 1.6); parts.push({ x: player.x, y: player.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5, max: 0.5, c: i % 2 ? '#eafcff' : '#7fdcf8', glow: true }); }
        sfx('frost');
      }
    }
  }
  // Spirit Shield
  w = weapons.shield; l = w.lvl;
  if (l > 0) {
    S = WSTAT.shield;
    w.ang -= S.spd[l] * dt;
    var cnt = S.count[l], sr = S.rad[l], sd = S.dmg[l] * m, kb = S.kb[l];
    w.pos = []; fxbShieldTick(w, dt);
    for (i = 0; i < cnt; i++) {
      var aa = w.ang + i * Math.PI * 2 / cnt, sx = player.x + Math.cos(aa) * sr, sy = player.y + Math.sin(aa) * sr * 0.9;
      w.pos.push({ x: sx, y: sy, a: aa });
      query(sx, sy, 6, function (e, dx, dy) {
        if (elapsed - e.ls < 0.5) return;
        e.ls = elapsed;
        var d = Math.hypot(dx, dy) || 1;
        hurt(e, sd, 'shield', dx / d * kb, dy / d * kb); fxbShieldHit(w, i, sx, sy, e);
      });
    }
  }
  // Ricochet Crystal
  w = weapons.crystal; l = w.lvl;
  if (l > 0) {
    w.t -= dt;
    if (w.t <= 0) {
      S = WSTAT.crystal;
      var t0 = nearest(player.x, player.y, 190);
      if (!t0) w.t = 0.2;
      else {
        w.t = S.cd[l] * h;
        var cn = S.count[l] + passives.multi, used = [];
        for (i = 0; i < cn; i++) {
          var tt = nearest(player.x, player.y, 190, used) || t0; used.push(tt);
          ricos.push({ x: player.x, y: player.y - 3, t: tt, left: S.bounce[l], dmg: S.dmg[l] * m, hit: [], life: l > MAXLV ? 4 : 3, vx: 0, vy: 0, evo: l > MAXLV });
        }
        fxbRicoLaunch(cn, l > MAXLV); sfx('spark');
      }
    }
  }
  // Falling Stars
  w = weapons.meteor; l = w.lvl;
  if (l > 0) {
    w.t -= dt;
    if (w.t <= 0) {
      S = WSTAT.meteor;
      var mt = nearest(player.x, player.y, 200);
      if (!mt) w.t = 0.3;
      else {
        w.t = S.cd[l] * h;
        var mc = S.count[l] + passives.multi, usedM = [];
        for (i = 0; i < mc; i++) {
          var tm = nearest(player.x, player.y, 200, usedM) || mt; usedM.push(tm);
          var mtt = 0.75 + i * 0.1;
          metas.push({ x: tm.x + rand(-10, 10), y: tm.y + rand(-10, 10), t: mtt, tt: mtt, dmg: S.dmg[l] * m, r: S.r[l] * aM(), evo: l > MAXLV });
        }
        sfx('charge');
      }
    }
  }
}
function updateExtras(dt) {
  var i, k;
  c19update(dt);
  for (i = metas.length - 1; i >= 0; i--) {
    var mm = metas[i]; mm.t -= dt;
    if (mm.t <= 0) {
      query(mm.x, mm.y, mm.r, function (e, dx, dy) { var dd = Math.hypot(dx, dy) || 1; hurt(e, mm.dmg, 'meteor', dx / dd * 60, dy / dd * 60); });
      rings.push({ x: mm.x, y: mm.y, r: 3, max: mm.r * 1.3, life: 0.35, c: mm.evo ? '#ff90ff' : '#ffb040' });
      burst(mm.x, mm.y, mm.evo ? ['#ff80ff', '#ffd0ff', '#ffffff'] : ['#ffb040', '#ff6020', '#fff0a0'], 16, 70, true);
      shake = Math.max(shake, 2.2); sfx('boom'); c19starHit(mm);
      if (mm.evo) patches.push({ x: mm.x, y: mm.y, r: mm.r * 0.7, life: 3, max: 3, tick: 0, dps: 30 * mightM(), seed: Math.floor(rand(0, 9999)) });
      metas.splice(i, 1);
    }
  }
  // boomerangs
  for (i = booms.length - 1; i >= 0; i--) {
    var b2 = booms[i];
    b2.rot += dt * 18;
    if (!b2.back) {
      b2.x += Math.cos(b2.a) * 150 * dt; b2.y += Math.sin(b2.a) * 150 * dt; b2.dist += 150 * dt;
      if (b2.dist >= b2.max) { b2.back = true; fxbBoomTurn(b2); }
    } else {
      var dx = player.x - b2.x, dy = player.y - b2.y, d = Math.hypot(dx, dy) || 1;
      b2.x += dx / d * 190 * dt; b2.y += dy / d * 190 * dt;
      if (d < 8) { fxbBoomCatch(b2); booms.splice(i, 1); continue; }
    }
    fxbBoomTrail(b2);
    if (Math.random() < 0.6) parts.push({ x: b2.x, y: b2.y, vx: rand(-6, 6), vy: rand(-6, 6), life: 0.25, max: 0.25, c: Math.random() < 0.5 ? '#ffb040' : '#fff6c8', glow: true });
    if (b2.pull) {
      query(b2.x, b2.y, 36, function (e, dx3, dy3) {
        if (e.isBoss || e.type === 'crack') return;
        var dd3 = Math.hypot(dx3, dy3) || 1, ox3 = e.x, oy3 = e.y;
        e.x -= dx3 / dd3 * 80 * dt; e.y -= dy3 / dd3 * 80 * dt; clampWalk(e, ox3, oy3);
      });
      for (var si = 0; si < shards.length; si++) { var sh2 = shards[si]; if (Math.hypot(sh2.x - b2.x, sh2.y - b2.y) < 52) sh2.att = true; }
    }
    query(b2.x, b2.y, b2.pull ? 11 : 7, function (e, dx2, dy2) {
      if (elapsed - e.lb < 0.35) return;
      e.lb = elapsed;
      var dd = Math.hypot(dx2, dy2) || 1;
      hurt(e, b2.dmg, 'boomer', dx2 / dd * 25, dy2 / dd * 25); fxbBoomHit(b2, e);
    });
  }
  // ricochet crystals
  for (i = ricos.length - 1; i >= 0; i--) {
    var r = ricos[i];
    r.life -= dt;
    if (!r.t || r.t.dead) r.t = nearest(r.x, r.y, 120, r.hit);
    if (r.t) {
      var ddx = r.t.x - r.x, ddy = r.t.y - r.y, dd2 = Math.hypot(ddx, ddy) || 1;
      r.vx = ddx / dd2 * 210; r.vy = ddy / dd2 * 210;
      r.x += r.vx * dt; r.y += r.vy * dt;
      if (dd2 < r.t.r + 3) {
        var tgt = r.t; r.hit.push(tgt); r.left--; r.t = null;
        if (r.evo) forceCrit = true;
        hurt(tgt, r.dmg, 'crystal', r.vx * 0.05, r.vy * 0.05);
        forceCrit = false; fxbRicoHit(r, tgt);
        burst(r.x, r.y, r.evo ? ['#80e8ff', '#20b8ff', '#ffffff'] : ['#f0a0ff', '#c040e0', '#ffffff'], 6, 45, true);
        if (r.left < 0) {
          if (r.evo) {
            var rdm = r.dmg * 0.9, rx0 = r.x, ry0 = r.y;
            query(rx0, ry0, 32, function (e2, ddx2, ddy2) { hurt(e2, rdm, 'crystal', ddx2 * 1.2, ddy2 * 1.2); });
            fxbRicoBlast(rx0, ry0, 32); burst(rx0, ry0, ['#80e8ff', '#ffffff', '#20b8ff'], 18, 80, true); sfx('boom');
          }
          ricos.splice(i, 1); continue;
        }
      }
    } else { r.x += r.vx * dt; r.y += r.vy * dt; r.life -= dt * 2; }
    fxbRicoTrail(r);
    if (Math.random() < 0.7) parts.push({ x: r.x, y: r.y, vx: rand(-4, 4), vy: rand(-4, 4), life: 0.2, max: 0.25, c: '#f0a0ff', glow: true });
    if (r.life <= 0) ricos.splice(i, 1);
  }
  for (i = bolts.length - 1; i >= 0; i--) { bolts[i].life -= dt; if (bolts[i].life <= 0) bolts.splice(i, 1); }
  fxbUpdate(dt);
  // enemy projectiles
  var sh = weapons.shield.lvl > 0 && weapons.shield.pos ? weapons.shield.pos : null;
  for (i = eprojs.length - 1; i >= 0; i--) {
    var p = eprojs[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
    if (p.pool) {
      if (p.arm > 0) { p.arm -= dt; if (p.arm <= 0 && p.fx) poolFx(p); }
      else if (state === 'play' && p.dmg > 0 && Math.hypot(player.x - p.x, player.y - p.y) < p.r + 3) damagePlayer(p.dmg);
      if (p.life <= 0) eprojs.splice(i, 1);
      continue;
    }
    if (Math.random() < 0.4) parts.push({ x: p.x, y: p.y, vx: rand(-4, 4), vy: rand(-4, 4), life: 0.18, max: 0.2, c: p.col, glow: true });
    var gone = p.life <= 0 || bil(p.x, p.y) <= 0.4;
    if (!gone && sh) for (k = 0; k < sh.length; k++) {
      if (Math.hypot(sh[k].x - p.x, sh[k].y - p.y) < (weapons.shield.lvl > MAXLV ? 11 : 8)) { gone = true; stats.blocked++; if (weapons.shield.lvl > MAXLV) projs.push({ x: p.x, y: p.y, vx: -p.vx * 1.3, vy: -p.vy * 1.3, life: 1.4, dmg: 24 * mightM(), pierce: 1, hit: [] }); burst(p.x, p.y, ['#d0d8f0', p.col], 6, 40, true); fxbShieldBlock(p, k, sh[k]); sfx('block'); break; }
    }
    if (!gone && state === 'play' && Math.hypot(player.x - p.x, player.y - p.y) < p.r + 3.5) {
      if (player.inv <= 0) { damagePlayer(p.dmg); burst(p.x, p.y, [p.col, '#ffffff'], 8, 50, true); gone = true; }
    }
    if (gone) eprojs.splice(i, 1);
  }
}

function updateMisc(dt) {
  var i, R = lightR(), pr = pickR();
  updateExtras(dt);
  // projectiles
  for (i = projs.length - 1; i >= 0; i--) {
    var p = projs[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
    if (bil(p.x, p.y) <= 0.4) p.life = 0;
    if (Math.random() < 0.7) parts.push({ x: p.x, y: p.y, vx: rand(-5, 5), vy: rand(-5, 5), life: 0.2, max: 0.25, c: p.ev ? '#a8f0ff' : '#ffe080', glow: true });
    query(p.x, p.y, 3, function (e) {
      if (p.pierce <= 0 || p.hit.indexOf(e) >= 0) return;
      p.hit.push(e); p.pierce--;
      fxASparkHit(p, e);
      hurt(e, p.dmg, 'spark', p.vx * 0.12, p.vy * 0.12);
    });
    if (p.life <= 0 || p.pierce <= 0) { if (p.pierce > 0) fxASparkEnd(p); projs.splice(i, 1); }
  }
  // ember patches
  var healedP = false;
  for (i = patches.length - 1; i >= 0; i--) {
    var pa = patches[i];
    pa.life -= dt; pa.tick -= dt;
    if (pa.evo && !healedP && state === 'play' && Math.hypot(player.x - pa.x, player.y + 5 - pa.y) < pa.r + 3) { healedP = true; player.hp = Math.min(player.maxHp, player.hp + 7 * dt); if (Math.random() < 0.12) parts.push({ x: player.x + rand(-4, 4), y: player.y - 4, vx: 0, vy: -18, life: 0.5, max: 0.5, c: '#80ff90', glow: true }); }
    if (pa.tick <= 0) {
      pa.tick = 0.25;
      query(pa.x, pa.y, pa.r, function (e) { if (pa.evo !== undefined) fxABurn(e, pa.evo); hurt(e, pa.dps * 0.25, 'trail'); });
    }
    if (pa.life <= 0) patches.splice(i, 1);
  }
  // shards
  if (state === 'play' || state === 'won') {
    for (i = shards.length - 1; i >= 0; i--) {
      var s = shards[i];
      var dx = player.x - s.x, dy = player.y - s.y, d = Math.hypot(dx, dy) || 1;
      if (state === 'won') s.att = true;
      if (d < pr) s.att = true;
      if (s.att) {
        s.spd = Math.min(320, s.spd + 500 * dt);
        s.x += dx / d * s.spd * dt; s.y += dy / d * s.spd * dt;
        if (d < 6) {
          shards.splice(i, 1);
          if (s.heart) { player.hp = Math.min(player.maxHp, player.hp + 30); addText(player.x, player.y - 12, '+30', '#60ff90'); sfx('heal'); if (artOn()) ofxAdd(fxa('heal_plus'), player.x, player.y - 8, { rise: 10 }); }
          else { gainXP(s.v); sfx('pickup'); }
        }
      }
    }
  }
  // particles / texts / rings
  for (i = parts.length - 1; i >= 0; i--) {
    var q = parts[i]; q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.92; q.vy *= 0.92;
    if (q.life <= 0) parts.splice(i, 1);
  }
  for (i = texts.length - 1; i >= 0; i--) { texts[i].life -= dt; texts[i].y -= 22 * dt; if (texts[i].life <= 0) texts.splice(i, 1); }
  for (i = rings.length - 1; i >= 0; i--) {
    var rg = rings[i]; rg.life -= dt; rg.r += (rg.max - rg.r) * Math.min(1, dt * 14);
    if (rg.life <= 0) rings.splice(i, 1);
  }
  if (enemies.some(function (e) { return e.dead; })) enemies = enemies.filter(function (e) { return !e.dead; });
}

function update(dt) {
  realT += dt; stateT += dt;
  shake = Math.max(0, shake - dt * 18);
  hurtFlash = Math.max(0, hurtFlash - dt);
  pulseFlash = Math.max(0, pulseFlash - dt * 6);
  if (banner && banner !== bShow) {
    if (bShow && bShow.life > 0.6) { bq.push(banner); if (bq.length > 3) bq.shift(); banner = bShow; } else bShow = banner;
  }
  if (banner) { banner.life -= dt * (bq.length ? 1.8 : 1); if (banner.life <= 0) { banner = null; bShow = null; } }
  if (!banner && bq.length) { banner = bq.shift(); bShow = banner; }
  for (var ti2 = toasts.length - 1; ti2 >= 0; ti2--) { toasts[ti2].life -= dt; if (toasts[ti2].life <= 0) toasts.splice(ti2, 1); }
  if (state === 'levelup') { choiceReady -= dt; return; }
  if (state === 'settings') { if (setFrom === 'title') updateMisc(dt); return; }
  if (state === 'paused' || state === 'guide' || state === 'over' || state === 'victory') return;
  if (state === 'loading') { updateLoading(); return; }
  if (state === 'title' || state === 'charselect' || state === 'achv' || state === 'mapselect') { updateMisc(dt); return; }
  var wdt = (state === 'dying' ? dt * 0.3 : dt) * SIM;
  if (state === 'play') { elapsed += dt; T = Math.min(elapsed * TSC, 9999); }
  updatePlayer(wdt);
  if (state === 'play') { updateWeapons(wdt); updateWorld(wdt); updateWorldN(wdt); }
  updateSpawns(wdt);
  updateEnemies(wdt);
  updateMisc(wdt);
  cam.x = player.x - BW / 2; cam.y = player.y - BH / 2;
  if (state === 'dying' && stateT > 1.8) finishRun(false);
  if (state === 'won' && stateT > 2.6) finishRun(true);
  if (state === 'play' && pending > 0) openLevelUp();
}
function finishRun(won) {
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) meta = { runs: 0, wins: 0 };
  meta.runs++; if (won) meta.wins++; store('meta', meta);
  var rec = { time: elapsed, kills: kills, level: level, won: won, mode: mode };
  if (!best || (won && !best.won) || (won === best.won && elapsed > best.time && !won) || (won && best.won && kills > best.kills)) { best = rec; store('best', best); }
  setState(won ? 'victory' : 'over');
}

function isMenu() { return state === 'title' || state === 'charselect' || state === 'achv' || state === 'mapselect' || state === 'loading' || (state === 'settings' && setFrom === 'title'); }
// ---------------------------------------------------------------- world rendering
function pcircle(x, y, r, col) {
  b.fillStyle = col;
  var n = Math.max(12, Math.floor(r * 6.3));
  for (var i = 0; i < n; i++) {
    var a = i / n * 6.2832;
    b.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), 1, 1);
  }
}
var DECO_CELL = 40;
function decoAt(gx, gy) {
  var h = hash(gx * 7 + 3, gy * 13 + 1);
  if (h > 0.22) return null;
  var t = hash(gx + 101, gy - 77), x = gx * DECO_CELL + hash(gx, gy + 999) * 28, y = gy * DECO_CELL + hash(gx - 555, gy) * 28;
  var z = layoutZone(x, y); if (!z || z === 'cave' || clearAt(x, y) < 16 || nearGate(x, y, 90)) return null;
  var Z = ZONES[z];
  var bc = MAPN ? 64 : 38; if (Math.abs(x - Z.cx) < bc && Math.abs(y - Z.cy) < bc) return null;
  if (Z.deco) return decoNew(Z, t, Math.floor(hash(gx, gy * 3) * 4), x, y);
  var n = Math.floor(hash(gx, gy * 3) * 4), n3 = n % 3;
  var bones = { img: DECO.bones, x: x, y: y };
  if (z === 'hollow') {
    if (t < 0.55) return { img: DECO.rocks[n], x: x, y: y };
    if (t < 0.64) { var m = hash(gy, gx) < 0.7 ? 0 : 1; return { img: DECO.crystal[m], x: x, y: y, light: m ? 'mag' : 'cyan', lr: m ? 14 : 17 }; }
    if (t < 0.85) return { img: DECO.mush, x: x, y: y, light: 'teal', lr: 12 };
    return bones;
  }
  if (z === 'crystal') {
    if (t < 0.3) return { img: DECO.rocksZ.crystal[n], x: x, y: y };
    if (t < 0.88) return { img: DECO.tall[n3], x: x, y: y, light: ['cyan', 'mag', 'teal'][n3], lr: 20 };
    return bones;
  }
  if (z === 'grotto') {
    if (t < 0.3) return { img: DECO.puddle, x: x, y: y, flat: true };
    if (t < 0.55) return { img: DECO.rocksZ.grotto[n], x: x, y: y };
    if (t < 0.85) return { img: DECO.algae, x: x, y: y, light: 'teal', lr: 13 };
    return bones;
  }
  if (z === 'mush') {
    if (t < 0.22) return { img: DECO.rocksZ.mush[n], x: x, y: y };
    if (t < 0.58) return { img: DECO.bigmush[n3], x: x, y: y, light: n3 === 1 ? 'cyan' : 'mag', lr: 22 };
    if (t < 0.88) return { img: DECO.mush, x: x, y: y, light: 'teal', lr: 13 };
    return bones;
  }
  if (t < 0.38) return { img: DECO.rocksZ.lava[n], x: x, y: y };
  if (t < 0.72) return { img: DECO.vent, x: x, y: y, flat: true, emis: true, light: 'red', lr: 20 };
  if (t < 0.9) return { img: DECO.ember, x: x, y: y, flat: true, emis: true, light: 'red', lr: 10 };
  return bones;
}
function drawGround0(cx, cy) {
  var tx0 = Math.floor(cx / 16), ty0 = Math.floor(cy / 16), tx1 = Math.floor((cx + BW) / 16), ty1 = Math.floor((cy + BH) / 16);
  var alt = (Math.floor(realT * 2) & 1) === 1;
  for (var ty = ty0; ty <= ty1; ty++) for (var tx = tx0; tx <= tx1; tx++) {
    var h = hash(tx, ty), c0 = cellOf(tx * 16 + 8, ty * 16 + 8), z = c0 >= 0 && GZ[c0] >= 6 ? 'cave' : voronoiZone(tx * 16 + 8, ty * 16 + 8);
    var set = artOn() ? artTiles(z) : TILESZ[z], t = set[Math.floor(h * set.length)];
    if (t.wat) t = artWater() || TILESZ.grotto[3];
    b.drawImage(t.alt && alt ? t.alt : t, tx * 16 - cx, ty * 16 - cy);
  }
  drawMapTiles(cx, cy);
  drawRock(cx, cy);
}
function drawDeco(cx, cy, lights) {
  var gx0 = Math.floor(cx / DECO_CELL) - 1, gy0 = Math.floor(cy / DECO_CELL) - 1;
  var gx1 = Math.floor((cx + BW) / DECO_CELL) + 1, gy1 = Math.floor((cy + BH) / DECO_CELL) + 1;
  glowDecos = [];
  for (var gy = gy0; gy <= gy1; gy++) for (var gx = gx0; gx <= gx1; gx++) {
    var d = decoAt(gx, gy); if (!d) continue;
    var dim = artMap(d.img), dgl = artOn() ? ARTGLOW.get(dim) : null;
    var ix = Math.round(d.x - dim.width / 2 - cx), iy = Math.round((d.flat ? d.y - dim.height / 2 : d.y - dim.height) - cy);
    b.drawImage(dim, ix, iy);
    if (d.emis || dgl) glowDecos.push({ img: dgl || dim, x: ix, y: iy });
    if (d.light) lights.push({ x: d.x, y: d.flat ? d.y : d.y - dim.height / 2, r: d.lr * (1 + 0.08 * Math.sin(realT * 2 + gx)), tint: d.light, small: true });
  }
}
function drawPool(p, cx, cy) {
  var x = p.x - cx, y = p.y - cy;
  if (p.ice && g19Hail(p, x, y)) return;
  if (p.arm > 0) { if (artOn() && artRingT(x, y, p.r, p.col, Math.floor(realT * 10) % 2)) return; if (Math.floor(realT * 10) % 2) pcircle(x, y, p.r, p.col); return; }
  var tick = Math.floor(realT * 10), n = Math.floor(p.r * p.r * 0.55), k;
  b.globalAlpha = Math.min(1, p.life * 2);
  for (k = 0; k < n; k++) {
    var a = hash(k, p.x | 0) * 6.283, rr = Math.sqrt(hash(tick, k + (p.y | 0))) * p.r;
    b.fillStyle = k % 3 ? p.col : '#ffe080';
    b.fillRect(Math.round(x + Math.cos(a) * rr), Math.round(y + Math.sin(a) * rr * 0.8), 1, 1);
  }
  pcircle(x, y, p.r * 0.9, p.col);
  b.globalAlpha = 1;
}
function drawFeatures(cx, cy, lights) {
  function vis(x, y, m) { return x - cx > -m && x - cx < BW + m && y - cy > -m && y - cy < BH + m; }
  CKEYS.forEach(function (k) {
    if (!cOpen[k]) return;
    var R = CAVES[k].room, cx2 = (R[0] + R[2]) / 2, cy2 = (R[1] + R[3]) / 2;
    if (!vis(cx2, cy2, 170)) return;
    [[R[0] + 16, R[1] + 16], [R[2] - 16, R[1] + 16], [R[0] + 16, R[3] - 4], [R[2] - 16, R[3] - 4]].forEach(function (pt, i) {
      var im = artMap(DECO.tall[i % 3]), imx = Math.round(pt[0] - im.width / 2 - cx), imy = Math.round(pt[1] - im.height - cy);
      b.drawImage(im, imx, imy); artGlowPush(im, imx, imy);
      lights.push({ x: pt[0], y: pt[1] - im.height / 2, r: 24, tint: ['mag', 'cyan', 'mag', 'teal'][i], small: true });
    });
    lights.push({ x: cx2, y: cy2, r: 46, tint: 'mag', small: true });
  });
  GATES.forEach(function (g) {
    if (!vis(g.x, g.y, g.a ? 340 : 80)) return;
    var rot = !!g.a; if (rot) { b.save(); b.translate(Math.round(g.x - cx), Math.round(g.y - cy)); b.rotate(g.a); }
    var x0 = rot ? Math.round(-g.w / 2) : Math.round(g.x - g.w / 2 - cx), y0 = rot ? Math.round(-g.h / 2) : Math.round(g.y - g.h / 2 - cy), horiz = g.w > g.h, k;
    var open = gOpen[g.zone], kc = g.key ? ITEMS[g.key].col : '#c8c8c8';
    if (artOn() && artGatePosts(x0, y0, g, horiz)) {} else {
    b.fillStyle = '#4a4258';
    if (horiz) { b.fillRect(x0 - 6, y0 - 4, 8, g.h + 8); b.fillRect(x0 + g.w - 2, y0 - 4, 8, g.h + 8); }
    else { b.fillRect(x0 - 4, y0 - 6, g.w + 8, 8); b.fillRect(x0 - 4, y0 + g.h - 2, g.w + 8, 8); }
    b.fillStyle = '#7a708a';
    if (horiz) { b.fillRect(x0 - 6, y0 - 4, 2, g.h + 8); b.fillRect(x0 + g.w - 2, y0 - 4, 2, g.h + 8); } else { b.fillRect(x0 - 4, y0 - 6, g.w + 8, 2); b.fillRect(x0 - 4, y0 + g.h - 2, g.w + 8, 2); } }
    if (!open) {
      if (!(artOn() && artGateBars(x0, y0, g, horiz))) {
      b.fillStyle = '#26202e'; b.fillRect(x0, y0, g.w, g.h);
      b.fillStyle = '#5a5068';
      if (horiz) for (k = 2; k < g.w; k += 7) b.fillRect(x0 + k, y0, 3, g.h); else for (k = 2; k < g.h; k += 7) b.fillRect(x0, y0 + k, g.w, 3); }
      if (rot) { b.restore(); rot = false; }
      b.drawImage(ICONS.lock, Math.round(g.x - cx) - 4, Math.round(g.y - cy) - 4);
      b.fillStyle = kc; b.fillRect(Math.round(g.x - cx) - 1, Math.round(g.y - cy), 2, 2);
      lights.push({ x: g.x, y: g.y, r: 26, tint: g.key ? 'mag' : 'warm', small: true });
    } else {
      b.fillStyle = 'rgba(255,255,255,0.05)'; b.fillRect(x0, y0, g.w, g.h);
    }
    if (rot) b.restore();
  });
  ZKEYS.forEach(function (k) {
    if (k === HUBK || MAPN) return;
    var Z = ZONES[k], S = wz[k]; if (!S || !vis(Z.cx, Z.cy, 70)) return;
    var ax = Z.cx - cx, ay = Z.cy - cy, dy, rr = 24;
    var AD = artOn() && ART.applied.environment ? efr('altar_disc') : null, AP = AD && efr('altar_ped');
    if (AD && AP) { adraw(AD, ax, ay); adraw(AP, ax, ay); } else {
    for (dy = -rr; dy <= rr; dy++) {
      var hw = Math.floor(Math.sqrt(rr * rr - dy * dy));
      b.fillStyle = Math.abs(dy) > rr - 3 ? '#6a607a' : '#3a3346'; b.fillRect(Math.round(ax - hw), Math.round(ay + dy * 0.7), hw * 2, 1);
    }
    b.fillStyle = '#7a708a'; b.fillRect(Math.round(ax) - 5, Math.round(ay) - 8, 10, 9); b.fillStyle = '#4a4258'; b.fillRect(Math.round(ax) - 5, Math.round(ay) - 1, 10, 2); }
    var oc = S.boss === 'dead' ? '#4a4a55' : S.boss === 'alive' ? '#e02030' : (S.ritual > 0 ? '#ffffff' : ITEMS[ZBOSS[k].relic].col);
    b.fillStyle = oc; b.fillRect(Math.round(ax) - 2, Math.round(ay) - 6, 4, 4);
    lights.push({ x: Z.cx, y: Z.cy - 4, r: S.boss === 'dead' ? 18 : 34, tint: Z.tint, small: true });
    if (S.boss === 'none' && Math.hypot(player.x - Z.cx, player.y - Z.cy) < 280) {
      for (var q = 0; q < 90; q += 2) { var aa = q / 90 * 6.283; b.fillStyle = Z.map; b.fillRect(Math.round(ax + Math.cos(aa) * 150), Math.round(ay + Math.sin(aa) * 150 * 0.8), 1, 1); }
    }
  });
}
function drawItemsGlow(cx, cy) {
  items.forEach(function (it) {
    var x = Math.round(it.x - cx), y = Math.round(it.y - cy);
    if (x < -20 || y < -40 || x > BW + 20 || y > BH + 20) return;
    if (it.life !== undefined && it.life < 5 && Math.floor(realT * 8) % 2) return;
    if (artOn() && ART.applied.fx) {
      var IA = it.kind === 'chest' ? fxa(it.rare ? 'rchest' : 'chest') : fxa(ITEMFX[it.kind] || ITEMFX[it.id] || '');
      if (IA) {
        var bob2 = Math.round(Math.sin(it.ph * 3) * (it.kind === 'chest' ? 0 : 1.5));
        if (it.kind === 'relic' || it.kind === 'key') { var RB = fxa('relic_beam_' + BEAMFX[it.id]); if (RB) adraw(aframe(RB, realT), x, y - 6); }
        adraw(it.kind === 'chest' ? IA[0] : aframe(IA, realT + it.ph), x, y + bob2);
        if (Math.sin(realT * 5 + it.ph) > 0.7) { var GL2 = fxa('pickup_glint'); if (GL2) adraw(aframe(GL2, realT), x + 4, y - 5 + bob2); }
        return;
      }
    }
    var img = it.kind === 'chest' ? (it.rare ? ICONS.rchest : ICONS.chest) : it.kind === 'magnet' ? ICONS.magnet : it.kind === 'freeze' ? ICONS.frost : it.kind === 'bomb' ? ICONS.bomb : ICONS[it.id];
    var bob = Math.round(Math.sin(it.ph * 3) * (it.kind === 'chest' ? 0 : 1.5));
    if (it.kind === 'relic' || it.kind === 'key') {
      var col = ITEMS[it.id].col;
      for (var q = 1; q < 28; q += 2) { b.globalAlpha = 0.5 * (1 - q / 28) * (0.6 + 0.4 * Math.sin(realT * 6 + q)); b.fillStyle = col; b.fillRect(x - 0, y - 6 - q, 1, 1); }
      b.globalAlpha = 1;
    }
    b.drawImage(img, x - Math.floor(img.width / 2), y - Math.floor(img.height / 2) + bob);
    if (Math.sin(realT * 5 + it.ph) > 0.7) { b.fillStyle = '#ffffff'; b.fillRect(x + 4, y - 5 + bob, 1, 1); }
  });
  glowDecos.forEach(function (g) { b.drawImage(g.img, g.x, g.y); });
  artGlow.forEach(function (g) { b.drawImage(g.img, g.x, g.y); });
  if (artOn() && ART.applied.fx) chestOpen.forEach(function (co) { if (co.g19b === G19.fid) return; var CA = fxa(co.it.rare ? 'rchest' : 'chest'); if (CA) adraw(CA[Math.min(CA.length - 1, Math.floor(co.t / 0.5 * CA.length))], co.it.x - cx, co.it.y - cy); });
  enemies.forEach(function (e) {
    if (e.type !== 'crack' || e.dead) return;
    var x = Math.round(e.x - cx), y = Math.round(e.y - cy);
    if (x < -20 || x > BW + 20 || y < -20 || y > BH + 20) return;
    b.globalAlpha = 0.5 + 0.5 * Math.sin(realT * 4); b.fillStyle = '#e8c8ff'; b.fillRect(x - 1, y - 8, 1, 4); b.fillRect(x, y - 2, 1, 5); b.globalAlpha = 1;
  });
  metas.forEach(function (m) {
    var x = Math.round(m.x - cx), y = Math.round(m.y - cy), f = clamp(m.t / m.tt, 0, 1), col = m.evo ? '#ff90ff' : '#ffb040', q;
    if (artOn() && ART.applied.fx) { var MK = m.evo ? fxa('star_mark_evo_r30') : artNear('star_mark_r', m.r * (f > 0.7 ? 0.8 : 1), [18, 22, 25]), SF = fxa(m.evo ? 'star_fall_evo' : 'star_fall'); if (MK && SF) { c19starMark(m, x, y, f); adraw(aframe(MK, realT), x, y); c19starFall(m, SF, x, y, f); return; } }
    if (Math.floor(realT * 14) % 2) pcircle(x, y, m.r * (1 - f * 0.25), col);
    var fy = y - c19fallH(m);
    b.fillStyle = col; for (q = 0; q < 6; q++) { b.globalAlpha = 0.6 - q * 0.09; b.fillRect(x - 1 + Math.round(q * 0.5), fy - q * 3, 2, 3); }
    b.globalAlpha = 1; b.fillStyle = '#ffffff'; b.fillRect(x - 1, fy - 1, 3, 3); b.fillStyle = col; b.fillRect(x - 2, fy, 5, 1); b.fillRect(x, fy - 2, 1, 5);
  });
}
function drawSpriteSet(set, frame, x, y, faceLeft, white, frozen, sc, ol) {
  if (set.bake) sc = sc ? sc / set.bake : 1;
  if (sc >= 1.5 && set.hiSrc && artOn()) { if (!set.hi) set.hi = withVariants(set.hiSrc); set = set.hi; sc = sc / 2; }
  var arr = white ? (faceLeft ? set.wl : set.wr) : (faceLeft ? set.l : set.r);
  var img = arr[frame % arr.length];
  sc = sc || 1;
  var w2 = Math.round(img.width * sc), h2 = Math.round(img.height * sc);
  var ix = Math.round(x - w2 / 2), iy = Math.round(y - h2 / 2);
  if (ol && !white && set.or) { var oa = faceLeft ? set.ol : set.or, s1 = Math.max(1, Math.round(sc)); b.drawImage(oa[frame % oa.length], ix - s1, iy - s1, w2 + 2 * s1, h2 + 2 * s1); }
  else b.drawImage(img, ix, iy, w2, h2);
  if (frozen && !white) { b.globalAlpha = 0.5; b.drawImage((faceLeft ? set.cl : set.cr)[frame % arr.length], ix, iy, w2, h2); b.globalAlpha = 1; }
  return img;
}

function renderWorld() {
  b.imageSmoothingEnabled = false; dk.imageSmoothingEnabled = false;
  var shk = OPT.motion ? 0 : shake * OPT.shake, g19sh = g19Shake(shk), sx = g19sh.x, sy = g19sh.y;
  if (isMenu()) { cam.x = player.x - BW / 2; cam.y = player.y - BH / 2; }
  // Snap the camera so the followed point (player) lands on a whole buffer pixel: with an odd BW/BH,
  // Math.round(cam) alone put the player on a half pixel and it flipped +/-1 px as it moved.
  var cx = Math.round(cam.x + BW / 2) - Math.floor(BW / 2) + sx, cy = Math.round(cam.y + BH / 2) - Math.floor(BH / 2) + sy;
  var i, e, R = lightR();
  artGlow = [];
  drawGround(cx, cy);
  var lights = [];
  var flick = 1 + Math.sin(realT * 13) * 0.012 + Math.sin(realT * 7.3) * 0.016;
  var playerAlive = state !== 'dying' && state !== 'over';
  var pr = playerAlive ? R * 1.32 * flick : R * 1.32 * Math.max(0.05, 1 - stateT * 0.8);
  if (state === 'over') pr = 0;
  if (pr > 2) lights.push({ x: player.x, y: player.y - 2, r: pr, tint: ZONES[curZone].tint });
  drawMapGround(cx, cy, lights);
  drawDeco(cx, cy, lights);
  drawFeatures(cx, cy, lights);

  // enemies (y-sorted) and player
  var list = [];
  for (i = 0; i < enemies.length; i++) if (!enemies[i].dead) list.push(enemies[i]);
  list.sort(function (a, c) { return a.y - c.y; });
  b.fillStyle = 'rgba(0,0,0,0.35)';
  for (i = 0; i < list.length; i++) { e = list[i]; b.fillRect(Math.round(e.x - e.r - cx), Math.round(e.y + e.r - 1 - cy), e.r * 2, 2); }
  for (i = 0; i < list.length; i++) {
    e = list[i];
    var fr = Math.floor(e.anim * (BATLIKE[e.type] ? 9 : e.type === 'spider' || e.type === 'imp' || e.type === 'eel' || e.type === 'cinder' ? 10 : 4));
    var white = e.flash > 0 || (e.ph === 'tele' && Math.floor(realT * 14) % 2 === 0) || (e.ft !== undefined && e.ft < 0.45 && e.ft > 0 && Math.floor(realT * 14) % 2 === 0);
    if (e.type === 'boss' && e.tele > 0) white = Math.floor(realT * 16) % 2 === 0;
    var ER = e.elite && artOn() && ART.applied.enemies ? ena('elite_ring') : null;
    if (ER) { var erc = ER[Math.floor(realT * 4) % ER.length]; adrawS(erc, e.x - cx, e.y + e.r * 0.6 - cy, (2 * e.r * 0.9) / erc.width); }
    else if (e.elite) pcircle(e.x - cx, e.y + e.r * 0.6 - cy, e.r * 0.9, '#ffd060');
    var ES = ENEMY_SPR[e.type];
    if (ES.tele && (e.ph === 'tele' || (e.type === 'boss' && e.tele > 0) || (e.type === 'starvedmaw' && e.ph === 'pull'))) ES = ES.tele;
    else if (ES.atk && e.atkT !== undefined && realT - e.atkT < 0.25) ES = ES.atk; else if (ES.atk && g19Atk(e)) ES = ES.atk;
    var g19q = g19SqB(e, cx, cy); drawSpriteSet(ES, fr, e.x - cx, e.y - cy, player.x < e.x, white, e.slow > 0, e.sc, true); if (g19q) b.restore();
    if (e.type === 'starvedmaw' && e.ph === 'pull' && artOn() && ART.applied.enemies) { var MPL = ena('fx_mawpull'); if (MPL) adrawS(aframe(MPL, realT), e.x - cx, e.y - cy, 2); }
    if ((e.type === 'golem' || e.elite || ET[e.type].still) && e.hp < e.maxHp) {
      b.fillStyle = '#200'; b.fillRect(Math.round(e.x - 6 - cx), Math.round(e.y - 10 - cy), 12, 1);
      b.fillStyle = '#e83040'; b.fillRect(Math.round(e.x - 6 - cx), Math.round(e.y - 10 - cy), Math.ceil(12 * e.hp / e.maxHp), 1);
    }
  }
  var PAc = artOn() && ART.applied.characters ? PA[curChar] : null;
  if (PAc && state === 'dying') artPlayer(PAc, cx, cy);
  else if (state !== 'over' && !(state === 'dying' && stateT > 0.2)) {
    if (PAc) artPlayer(PAc, cx, cy); else {
    b.fillStyle = 'rgba(0,0,0,0.4)'; b.fillRect(Math.round(player.x - 4 - cx), Math.round(player.y + 6 - cy), 8, 2);
    var pf = player.moving ? (Math.floor(player.anim * 8) % 2) : 2;
    var blink = player.inv > 0 && Math.floor(realT * 20) % 2 === 0;
    drawSpriteSet(PLAYERS[curChar] || PLAYER, pf, player.x - cx, player.y - cy, player.facing < 0, blink); }
    if (player.hp < player.maxHp && state === 'play') {
      b.fillStyle = '#300'; b.fillRect(Math.round(player.x - 6 - cx), Math.round(player.y + 9 - cy), 12, 1);
      b.fillStyle = '#ff4060'; b.fillRect(Math.round(player.x - 6 - cx), Math.round(player.y + 9 - cy), Math.ceil(12 * player.hp / player.maxHp), 1);
    }
  }

  // light sources from effects
  for (i = 0; i < projs.length && i < 30; i++) lights.push({ x: projs[i].x, y: projs[i].y, r: 10, small: true });
  items.forEach(function (it) { var tc = it.kind === 'relic' || it.kind === 'key' || it.rare ? 'mag' : 'warm'; lights.push({ x: it.x, y: it.y, r: it.kind === 'relic' ? 34 : it.rare ? 24 : 16, tint: tc, small: true }); });
  enemies.forEach(function (e) { if (e.type === 'crack' && !e.dead) lights.push({ x: e.x, y: e.y, r: 12 + 2 * Math.sin(realT * 3), tint: 'mag', small: true }); });
  metas.forEach(function (m) { lights.push({ x: m.x, y: m.y - c19fallH(m), r: 22, tint: 'warm', small: true }); }); c19lights(lights);
  for (i = 0; i < eprojs.length && i < 60; i++) lights.push({ x: eprojs[i].x, y: eprojs[i].y, r: 11, tint: 'red', small: true });
  for (i = 0; i < booms.length && i < 8; i++) lights.push({ x: booms[i].x, y: booms[i].y, r: 16, tint: 'warm', small: true });
  for (i = 0; i < ricos.length && i < 8; i++) lights.push({ x: ricos[i].x, y: ricos[i].y, r: 14, tint: 'mag', small: true });
  for (i = 0; i < bolts.length; i++) for (var bp = 1; bp < bolts[i].pts.length && bp < 11; bp++) lights.push({ x: bolts[i].pts[bp].x, y: bolts[i].pts[bp].y, r: 18, tint: 'cyan', small: true });
  if (weapons.shield.lvl > 0 && weapons.shield.pos) weapons.shield.pos.forEach(function (sp) { lights.push({ x: sp.x, y: sp.y, r: 12, small: true }); });
  if (weapons.wisps.pos && weapons.wisps.lvl > 0) weapons.wisps.pos.forEach(function (p) { lights.push({ x: p.x, y: p.y, r: 16, tint: 'cyan', small: true }); });
  fxALights(lights);
  for (i = 0; i < patches.length; i++) lights.push({ x: patches[i].x, y: patches[i].y, r: patches[i].r * 2.2 * Math.min(1, patches[i].life * 2), tint: 'warm', small: true });

  // darkness
  var alpha = 0.93 + 0.05 * clamp(T / 600, 0, 1);
  if (state === 'won' || state === 'victory') alpha = Math.max(0.15, alpha - stateT * 0.4 - (state === 'victory' ? 1 : 0));
  dk.globalCompositeOperation = 'source-over';
  dk.clearRect(0, 0, BW, BH);
  var tz = ZONES[curZone].dark; for (i = 0; i < 3; i++) dkc[i] += (tz[i] - dkc[i]) * 0.04;
  dk.fillStyle = 'rgba(' + Math.round(dkc[0]) + ',' + Math.round(dkc[1]) + ',' + Math.round(dkc[2]) + ',' + alpha + ')';
  dk.fillRect(0, 0, BW, BH);
  dk.globalCompositeOperation = 'destination-out';
  for (i = 0; i < lights.length; i++) {
    var L = lights[i], img = L.small ? LIGHT_SMALL : LIGHT;
    dk.drawImage(img, Math.round(L.x - L.r - cx), Math.round(L.y - L.r - cy), Math.round(L.r * 2), Math.round(L.r * 2));
  }
  b.drawImage(dark, 0, 0);
  drawRock(cx, cy, 0.2);
  b.globalCompositeOperation = 'lighter';
  for (i = 0; i < lights.length; i++) {
    var L2 = lights[i]; if (!L2.tint || !TINT[L2.tint]) continue;
    var tr = L2.r * (L2.small ? 1.2 : 0.95);
    b.drawImage(TINT[L2.tint], Math.round(L2.x - tr - cx), Math.round(L2.y - tr - cy), Math.round(tr * 2), Math.round(tr * 2));
  }
  b.globalCompositeOperation = 'source-over';

  // ---- glowing things drawn over darkness
  // ember patches
  var cols = ['#ff7a20', '#ffc040', '#e83040', '#fff0a0'], colsE = ['#ffe060', '#fff6c8', '#ffb030', '#a0ff90'];
  for (i = 0; i < patches.length; i++) {
    if (patches[i].evo !== undefined) continue;
    var pa = patches[i], n = Math.floor(pa.r * pa.r / 5), tick = Math.floor(realT * 12);
    var fade = Math.min(1, pa.life / 0.6);
    if (artOn() && ART.applied.fx) { var PAN = pa.evo === undefined ? fxa('crater_r21') : pa.evo ? fxa('phoenix_r17') : artNear('ember_r', pa.r, [8, 11, 13]); if (PAN) { b.globalAlpha = fade; adraw(aframe(PAN, realT + (pa.seed % 7) * 0.13), pa.x - cx, pa.y - cy); b.globalAlpha = 1; continue; } }
    for (var k = 0; k < n; k++) {
      if (hash(pa.seed + k, tick) > fade) continue;
      var a = hash(pa.seed, k) * 6.283, rr = Math.sqrt(hash(k, pa.seed + tick)) * pa.r;
      b.fillStyle = (pa.evo ? colsE : cols)[Math.floor(hash(k + tick, pa.seed) * 4)];
      b.fillRect(Math.round(pa.x + Math.cos(a) * rr - cx), Math.round(pa.y + Math.sin(a) * rr * 0.7 - cy), 1, 1);
    }
  }
  fxADraw(cx, cy, 0);
  // shards
  g19Gems(cx, cy);
  for (i = 0; i < shards.length; i++) {
    var s = shards[i], x = Math.round(s.x - cx), y = Math.round(s.y - cy);
    if (x < -8 || y < -8 || x > BW + 8 || y > BH + 8) continue;
    if (artOn() && ART.applied.fx) { var GA = s.heart ? fxa('heart_pk') : fxa(s.v >= 10 ? 'gem_l' : s.v >= 3 ? 'gem_m' : 'gem_s'); if (GA) { adraw(aframe(GA, realT + s.ph), x, y + (s.heart ? Math.round(Math.sin(realT * 4)) : 0)); if (g19Glint(s)) { var GL = fxa('pickup_glint'); if (GL) adraw(aframe(GL, realT * 2 + s.ph), x + 2, y - 3); } continue; } }
    if (s.heart) { b.drawImage(HEART_PICKUP, x - 3, y - 3 + Math.round(Math.sin(realT * 4) )); continue; }
    var c = shardColor(s.v);
    b.fillStyle = c;
    if (s.v >= 10) { b.fillRect(x - 1, y, 3, 1); b.fillRect(x, y - 1, 1, 3); }
    else { b.fillRect(x, y - 1, 1, 2); b.fillRect(x - 1, y, 1, 1); b.fillRect(x + 1, y, 1, 1); }
    if (Math.sin(realT * 6 + s.ph) > 0.6) { b.fillStyle = '#ffffff'; b.fillRect(x, y, 1, 1); }
  }
  // lurking eyes (enemies outside light)
  var g19ec = null;
  for (i = 0; i < list.length; i++) {
    e = list[i]; if (e.blink < 0 || ET[e.type].still) continue;
    var dx = e.x - player.x, dy = e.y - player.y;
    if (dx * dx + dy * dy < R * R * 0.9 && !e.isBoss) continue;
    var ex = Math.round(e.x - cx), ey = Math.round(e.y - cy);
    if (g19ec !== ET[e.type].eye) b.fillStyle = g19ec = ET[e.type].eye;
    if (e.isBoss) {
      b.globalAlpha = 0.35; drawSpriteSet(ENEMY_SPR[e.type], Math.floor(e.anim * 4), e.x - cx, e.y - cy, player.x < e.x, false); b.globalAlpha = 1;
      b.fillStyle = ET[e.type].eye; [[-6, -6], [6, -6], [0, -10], [-10, -1], [11, -1]].forEach(function (o) { b.fillRect(ex + o[0], ey + o[1], 2, 2); });
    } else if (e.type === 'golem') { b.fillRect(ex - 3, ey - 4, 2, 1); b.fillRect(ex + 1, ey - 4, 2, 1); }
    else { b.fillRect(ex - 2, ey - 1, 1, 1); b.fillRect(ex + 1, ey - 1, 1, 1); }
  }
  if (boss && !boss.dead && boss.tele > 0 && !(artOn() && artRingT(boss.x - cx, boss.y - cy, 18 + (0.8 - boss.tele) * 10, '#ff3050', Math.floor(realT * 8) % 2))) pcircle(boss.x - cx, boss.y - cy, 18 + (0.8 - boss.tele) * 10, '#ff3050');
  // title-screen eyes
  if (state === 'title') {
    titleEyes.forEach(function (te) {
      var on = Math.sin(realT * 0.9 + te.ph) > -0.4;
      if (!on) return;
      var ax = player.x + Math.cos(te.a + realT * 0.05) * te.d, ay = player.y + Math.sin(te.a + realT * 0.05) * te.d * 0.7;
      b.fillStyle = te.c; b.fillRect(Math.round(ax - 2 - cx), Math.round(ay - cy), 1, 1); b.fillRect(Math.round(ax + 1 - cx), Math.round(ay - cy), 1, 1);
    });
  }
  // dash telegraphs
  for (i = 0; i < list.length; i++) {
    e = list[i];
    if (e.ph === 'tele' && (DASH[e.type] || e.tl)) {
      var D = DASH[e.type], len = D ? e.spd * D.mult * D.dash : e.tl, steps = Math.floor(len / 3);
      if (Math.floor(realT * 12) % 3 !== 0) for (var q2 = 1; q2 <= steps; q2++) {
        var DD = artOn() && ART.applied.enemies ? ena('tele_dashdot') : null;
        if (DD) b.drawImage(DD[q2 % 2 ? 0 : 1], Math.round(e.x + e.ddx * q2 * 3 - cx) - 1, Math.round(e.y + e.ddy * q2 * 3 - cy) - 1);
        else { b.fillStyle = q2 % 2 ? '#ff3050' : '#ffb0b8';
        b.fillRect(Math.round(e.x + e.ddx * q2 * 3 - cx), Math.round(e.y + e.ddy * q2 * 3 - cy), 2, 2); }
      }
    }
  }
  g19DashHeads(list, cx, cy);
  // enemy projectiles
  for (i = 0; i < eprojs.length; i++) {
    var ep = eprojs[i], ex2 = Math.round(ep.x - cx), ey2 = Math.round(ep.y - cy);
    if (ep.pool) { drawPool(ep, cx, cy); continue; }
    if (artOn() && ART.applied.enemies && artShot(ep, ex2, ey2)) continue;
    b.fillStyle = ep.col; b.fillRect(ex2 - 2, ey2 - 1, 5, 3); b.fillRect(ex2 - 1, ey2 - 2, 3, 5);
    b.fillStyle = '#ffffff'; b.fillRect(ex2 - 1, ey2 - 1, 2, 2);
    b.fillStyle = '#e02040'; b.fillRect(ex2 - 3, ey2, 1, 1); b.fillRect(ex2 + 3, ey2, 1, 1); b.fillRect(ex2, ey2 - 3, 1, 1); b.fillRect(ex2, ey2 + 3, 1, 1);
  }
  // lightning
  for (i = 0; i < bolts.length; i++) {
    var pts = bolts[i].pts, bi, st;
    fxbBoltDraw(bolts[i], cx, cy); continue;
    for (bi = 1; bi < pts.length; bi++) {
      var ax = pts[bi - 1].x - cx, ay = pts[bi - 1].y - cy, bx2 = pts[bi].x - cx, by2 = pts[bi].y - cy;
      var ln = Math.hypot(bx2 - ax, by2 - ay), segs = Math.max(2, Math.ceil(ln / 7)), px2 = ax, py2 = ay, nxv = -(by2 - ay) / (ln || 1), nyv = (bx2 - ax) / (ln || 1);
      for (st = 1; st <= segs; st++) {
        var f = st / segs, jx = st === segs ? 0 : rand(-3, 3);
        var tx2 = ax + (bx2 - ax) * f + nxv * jx, ty2 = ay + (by2 - ay) * f + nyv * jx;
        var steps2 = Math.max(1, Math.ceil(Math.hypot(tx2 - px2, ty2 - py2)));
        for (var u = 0; u <= steps2; u++) {
          var qx = Math.round(px2 + (tx2 - px2) * u / steps2), qy = Math.round(py2 + (ty2 - py2) * u / steps2);
          b.fillStyle = '#58d8ff'; b.fillRect(qx - 1, qy, 3, 1); b.fillRect(qx, qy - 1, 1, 3);
          b.fillStyle = '#ffffff'; b.fillRect(qx, qy, 1, 1);
        }
        px2 = tx2; py2 = ty2;
      }
    }
  }
  drawItemsGlow(cx, cy);
  drawMapOver(cx, cy);
  // boomerangs
  for (i = 0; i < booms.length; i++) {
    var bm = booms[i];
    fxbBoomDraw(bm, cx, cy);
    if (artOn() && ART.applied.fx && fxa('boomer') && fxa('chakram')) { if (bm.pull) { adraw(aframe(fxa('chakram'), realT), bm.x - cx, bm.y - cy); var CAU = fxa('chakram_aura'); if (CAU) adraw(aframe(CAU, realT), bm.x - cx, bm.y - cy); } else adraw(adir(fxa('boomer'), bm.rot), bm.x - cx, bm.y - cy); continue; }
    b.save(); b.translate(Math.round(bm.x - cx), Math.round(bm.y - cy)); b.rotate(bm.rot);
    if (bm.pull) b.drawImage(LANTERN, -6, -8, 12, 16); else b.drawImage(LANTERN, -3, -4, 6, 8);
    b.restore();
    if (bm.pull) pcircle(bm.x - cx, bm.y - cy, 30 + Math.sin(realT * 12) * 2, '#a070ff');
  }
  // ricochet crystals
  for (i = 0; i < ricos.length; i++) {
    var rc = ricos[i], rx = Math.round(rc.x - cx), ry = Math.round(rc.y - cy);
    fxbRicoDraw(rc, cx, cy);
    if (artOn() && ART.applied.fx) { var RA = fxa(rc.evo ? 'rico_evo' : 'rico'); if (RA) { adraw(aframe(RA, realT + i * 0.1), rx, ry); continue; } }
    b.fillStyle = rc.evo ? '#20b8ff' : '#c040e0'; b.fillRect(rx - 1, ry - 3, 3, 7); b.fillRect(rx - 3, ry - 1, 7, 3); if (rc.evo) { b.fillRect(rx - 5, ry, 11, 1); b.fillRect(rx, ry - 5, 1, 11); }
    b.fillStyle = rc.evo ? '#b8f4ff' : '#f0a0ff'; b.fillRect(rx - 1, ry - 2, 3, 5); b.fillRect(rx - 2, ry - 1, 5, 3);
    b.fillStyle = '#ffffff'; b.fillRect(rx, ry - 1, 1, 2);
  }
  // shields
  if (weapons.shield.lvl > 0 && weapons.shield.pos && (state === 'play' || state === 'levelup' || state === 'paused')) {
    if (weapons.shield.lvl > MAXLV) fxbAegisHalo(cx, cy);
    weapons.shield.pos.forEach(function (sp, spi) {
      fxbShieldSmear(sp, cx, cy);
      var x3 = Math.round(sp.x - cx), y3 = Math.round(sp.y - cy), tall = Math.abs(Math.cos(sp.a)) > Math.abs(Math.sin(sp.a));
      if (artOn() && ART.applied.fx) { var SA = fxa(weapons.shield.lvl > MAXLV ? 'shield_evo' : 'shield'); if (SA) { fxbShieldPlate(SA, sp, spi, x3, y3); return; } }
      var w3 = tall ? 4 : 7, h3 = tall ? 7 : 4, evoS = weapons.shield.lvl > MAXLV;
      if (evoS) { w3 += tall ? 2 : 5; h3 += tall ? 5 : 2; }
      b.fillStyle = evoS ? '#a050e0' : '#6a78a8'; b.fillRect(x3 - Math.floor(w3 / 2) - 1, y3 - Math.floor(h3 / 2) - 1, w3 + 2, h3 + 2);
      b.fillStyle = evoS ? '#f0d0ff' : '#d0d8f0'; b.fillRect(x3 - Math.floor(w3 / 2), y3 - Math.floor(h3 / 2), w3, h3);
      b.fillStyle = '#ffffff'; b.fillRect(x3 - Math.floor(w3 / 2), y3 - Math.floor(h3 / 2), 1, h3);
    });
  }
  fxbDraw(cx, cy);
  // rings
  for (i = 0; i < rings.length; i++) {
    var rg = rings[i];
    if (artOn() && ART.applied.fx && RSET[rg.c]) { if (rg.life > 0.12 || Math.floor(realT * 30) % 2) artRing(rg, cx, cy); continue; }
    if (rg.life > 0.12 || Math.floor(realT * 30) % 2) pcircle(rg.x - cx, rg.y - cy, rg.r, rg.c);
    if (rg.r > 6) pcircle(rg.x - cx, rg.y - cy, rg.r - 3, 'rgba(255,200,100,0.35)');
  }
  // wisps
  if (weapons.wisps.lvl > 0 && weapons.wisps.pos && (state === 'play' || state === 'levelup' || state === 'paused')) fxAWisps(cx, cy);
  // projectiles
  fxASparks(cx, cy);
  fxADraw(cx, cy, 1);
  // particles
  var g19fc = null, PG3 = artOn() && ART.applied.fx && fxa('pt_glow3') ? fxa('pt_glow3')[0] : null, pgn = 0, PVW = b.canvas.width + 2, PVH = b.canvas.height + 2;
  for (i = 0; i < parts.length; i++) {
    var q = parts[i], qx = Math.round(q.x - cx), qy = Math.round(q.y - cy);
    if (qx < -2 || qy < -2 || qx > PVW || qy > PVH) continue;
    b.globalAlpha = clamp(q.life / q.max * 1.5, 0, 1);
    // soft glow sprite for the first 60 glowing particles on screen, plain pixels after that (keeps busy late runs cheap)
    if (q.glow && pgn < 60 && g19Flake(q, qx, qy)) pgn++;
    else if (PG3 && q.glow && ++pgn <= 60) adraw(atint(PG3, q.c), qx, qy);
    else { if (q.c !== g19fc) b.fillStyle = g19fc = q.c; b.fillRect(qx, qy, 1, 1); }
  }
  b.globalAlpha = 1;
  ofxDraw(cx, cy);
  g19Draw(cx, cy);
  // lantern (always bright)
  if (state !== 'over' && !(state === 'dying' && stateT > 0.2)) {
    var sw = Math.round(Math.sin(realT * (player.moving ? 10 : 3)) * (player.moving ? 1 : 0.4));
    if (!(artOn() && PA[curChar] && ART.applied.characters && artLantern(cx, cy, sw))) {
    var lx = Math.round(player.x - cx + (player.facing > 0 ? 5 : -7)), ly = Math.round(player.y - cy + 1 + sw * 0.5);
    b.drawImage(LANTERN, lx, ly); }
  }
  if ((state === 'play' || state === 'levelup') && MAPN) drawQArrows(cx, cy);
  if (state === 'play' || state === 'levelup') drawChestArrows(cx, cy);
  return { cx: cx, cy: cy };
}

// ---------------------------------------------------------------- UI helpers
var UI = {
  ink: '#f6eedc', dim: '#cdc2e0', mute: '#a89cc4', gold: '#f2c76e', goldHi: '#ffe6a8', green: '#8ae6b0', pink: '#eeaaf4', coral: '#f4a98a',
  panel: 'rgba(26,18,40,0.95)', panelSel: '#382a54', panelEvo: '#321c44', panelNew: '#1c2c30',
  line: '#5f5080', lineHi: '#ecb85a', lineNew: '#5aab84', lineEvo: '#b874c8', back: 'rgba(14,9,24,0.78)', inkDark: '#2e1606'
};
var HUDM = { mmL: 0, mmB: 0, qB: 0, banB: 0, qTop: 0 };
// boss intro: a band that sweeps across with the boss name in its colours
function drawBossIntro(bn, a, cy) {
  var age = bn.max - bn.life;
  var BD = BOSSDEF[bn.boss], nm = BD.name, slide = OPT.motion ? 1 : 1 - Math.pow(1 - clamp(age / 0.35, 0, 1), 3);
  var nsz = fitSize(nm, cvs.width * 0.8, 34 * U), lsz = 12 * U, bandH = Math.round(nsz + lsz + 30 * U), top = Math.round(cy - bandH / 2);
  var bw = Math.round(cvs.width * slide), bx = Math.round((cvs.width - bw) / 2), e2 = Math.max(2, Math.round(2 * U));
  ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(8,4,14,0.86)'; ctx.fillRect(bx, top, bw, bandH);
  ctx.fillStyle = BD.bar; ctx.fillRect(bx, top, bw, e2); ctx.fillRect(bx, top + bandH - e2, bw, e2);
  ctx.fillStyle = hexA(BD.bar, 0.35); ctx.fillRect(bx, top + e2 * 2, bw, Math.max(1, Math.round(U))); ctx.fillRect(bx, top + bandH - e2 * 2 - Math.max(1, Math.round(U)), bw, Math.max(1, Math.round(U)));
  var ly = top + 10 * U + lsz / 2, lw = textW('BOSS', lsz), is = Math.round(lsz);
  text('BOSS', cvs.width / 2, ly, lsz, UI.coral);
  icon(ICONS.skull, cvs.width / 2 - lw / 2 - is - 8 * U, ly - is / 2, is); icon(ICONS.skull, cvs.width / 2 + lw / 2 + 8 * U, ly - is / 2, is);
  ctx.save(); ctx.shadowColor = BD.bar; ctx.shadowBlur = 16 * U;
  text(nm, cvs.width / 2, top + bandH - 12 * U - nsz / 2, nsz, BD.col); ctx.restore();
  ctx.globalAlpha = 1;
  return top + bandH;
}
function setFont(sz) { ctx.font = 'bold ' + Math.max(9, Math.round(sz)) + 'px ' + FONT; }
// mode: undefined = dark outline, 'shadow' = cheap drop shadow (damage numbers), 'plain' = flat with a light emboss (dark text on light fills)
function text(t, x, y, sz, col, align, base, mode) {
  setFont(sz);
  ctx.textAlign = align || 'center'; ctx.textBaseline = base || 'middle';
  var o = Math.max(1, Math.round(sz / 14));
  if (mode === 'shadow') {
    ctx.fillStyle = 'rgba(0,0,0,0.85)'; ctx.fillText(t, x + o, y + o);
  } else if (mode === 'plain') {
    ctx.fillStyle = 'rgba(255,236,170,0.4)'; ctx.fillText(t, x, y + o);
  } else {
    ctx.lineJoin = 'round'; ctx.miterLimit = 2; ctx.lineWidth = o * 2 + 1;
    ctx.strokeStyle = 'rgba(10,5,20,0.9)'; ctx.strokeText(t, x, y + o * 0.6);
  }
  ctx.fillStyle = col || UI.ink; ctx.fillText(t, x, y);
}
function textW(t, sz) { setFont(sz); return ctx.measureText(t).width; }
function fitSize(t, maxW, sz) { setFont(sz); var w = ctx.measureText(t).width; return w > maxW ? sz * maxW / w : sz; }
function wrap(t, maxW, sz) {
  setFont(sz);
  var words = String(t).split(' '), lines = [], cur = '';
  for (var i = 0; i < words.length; i++) {
    var test = cur ? cur + ' ' + words[i] : words[i];
    if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = words[i]; } else cur = test;
  }
  if (cur) lines.push(cur);
  return lines;
}
var wrapCache = {}, wrapCacheN = 0;
// wrap, then narrow the measure so the lines come out an even length (no one-word last line)
function wrapBal(t, maxW, sz) {
  var key = t + '|' + Math.round(maxW) + '|' + Math.round(sz);
  if (wrapCache[key]) return wrapCache[key];
  var base = wrap(t, maxW, sz), n = base.length, res = base;
  if (n > 1) {
    var lo = 0, hi = maxW;
    for (var it = 0; it < 12; it++) { var mid = (lo + hi) / 2; if (wrap(t, mid, sz).length <= n) hi = mid; else lo = mid; }
    res = wrap(t, hi + 1, sz);
  }
  if (wrapCacheN++ > 300) { wrapCache = {}; wrapCacheN = 0; }
  wrapCache[key] = res; return res;
}
// ---------------------------------------------------------------- v16 UI art (Blender-made atlas from glow-cave-ui). Procedural drawing below stays as the fallback.
var UIA = { ok: false, on: true, img: null, F: null, err: null, n: 0 }, UTINT = {}, UTINTN = 0, AICON = typeof Map === 'function' ? new Map() : null, EVOI = {};
function uiLoad() {
  try {
    var A = window.GC_UI_ATLAS;
    if (!A || !A.png || !A.frames) { UIA.err = 'atlas script missing'; return; }
    if (!AICON) { UIA.err = 'Map unsupported'; return; }
    var im = new Image();
    im.onload = function () {
      try {
        if (!im.naturalWidth) { UIA.err = 'atlas image empty'; return; }
        // keep the decoded pixels in a canvas: drawing from an <img> can re-decode the PNG on some browsers
        var cv = mk(im.naturalWidth, im.naturalHeight); cv.getContext('2d').drawImage(im, 0, 0);
        UIA.img = cv; UIA.F = A.frames; UIA.n = Object.keys(A.frames).length;
        var k; for (k in ICONS) if (A.frames['icon_' + k]) AICON.set(ICONS[k], 'icon_' + k);
        [[ICON_MUTE, 'mute'], [ICON_SOUND, 'sound'], [ICON_PAUSE, 'pause'], [ICON_CHECK, 'check'], [ICON_FULL, 'full'], [ICON_SHRINK, 'shrink']].forEach(function (p) { if (p[0] && A.frames['glyph_' + p[1]]) AICON.set(p[0], 'glyph_' + p[1]); });
        for (k in EVOI) if (A.frames['icon_evo_' + k]) AICON.set(EVOI[k], 'icon_evo_' + k);
        UIA.ok = true;
      } catch (e) { UIA.ok = false; UIA.err = String(e && e.message || e); }
    };
    im.onerror = function () { UIA.err = 'atlas image failed to decode'; };
    im.src = A.png;
  } catch (e) { UIA.err = String(e && e.message || e); }
}
function uiOn() { return UIA.ok && UIA.on; }
function uiK(f) { return Math.max(1, Math.round(U * f)); }
function evoIcon(k) {
  var c = EVOI[k];
  if (!c) { var s0 = ICONS[k]; c = mk(s0.width, s0.height); c.getContext('2d').drawImage(s0, 0, 0); EVOI[k] = c; if (UIA.ok && UIA.F['icon_evo_' + k]) AICON.set(c, 'icon_evo_' + k); }
  return c;
}
function solidCol(c) { c = String(c); var m = /rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/.exec(c); return m ? 'rgb(' + m[1] + ',' + m[2] + ',' + m[3] + ')' : c; }
// a frame's pixels, optionally tinted (multiply keeps shading; fill recolours the whole sprite)
function uiSrc(name, tint, mode) {
  var f = UIA.F[name]; if (!f) return null;
  if (!tint) return { img: UIA.img, x: f.x, y: f.y, f: f };
  var key = name + '|' + tint + '|' + (mode || 'm'), c = UTINT[key];
  if (!c) {
    if (UTINTN > 400) { UTINT = {}; UTINTN = 0; }
    c = mk(f.w, f.h); var g = c.getContext('2d');
    g.drawImage(UIA.img, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h);
    g.globalCompositeOperation = mode === 'fill' ? 'source-in' : 'multiply'; g.fillStyle = solidCol(tint); g.fillRect(0, 0, f.w, f.h);
    if (mode !== 'fill') { g.globalCompositeOperation = 'destination-in'; g.drawImage(UIA.img, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h); }
    UTINT[key] = c; UTINTN++;
  }
  return { img: c, x: 0, y: 0, f: f };
}
// 9-slice: corners at whole-pixel scale k, edges and centre stretched
var N9 = {}, N9N = 0;
// finished 9-slice boxes are cached by size, so a panel costs one drawImage per frame
function nineK(name, x, y, w, h, k, tint, mode, live) {
  var S0 = uiSrc(name, tint, mode); if (!S0) return false;
  var f = S0.f, p = (f.pad || 0) * k;
  x = Math.round(x - p); y = Math.round(y - p); w = Math.round(w + 2 * p); h = Math.round(h + 2 * p);
  if (w <= 0 || h <= 0) return true;
  if (live || w * h > 1200000) { nineDraw(ctx, S0, 0, x, y, w, h, k); return true; }
  var key = name + '|' + (tint || '') + '|' + (mode || '') + '|' + w + 'x' + h + '|' + k, c = N9[key];
  if (!c) { if (N9N > 240) { N9 = {}; N9N = 0; } c = mk(w, h); nineDraw(c.getContext('2d'), S0, 0, 0, 0, w, h, k); N9[key] = c; N9N++; }
  ctx.drawImage(c, x, y);
  return true;
}
function nineDraw(g, S0, _, x, y, w, h, k) {
  var f = S0.f, s = f.s || [0, 0, 0, 0];
  var l = s[0], t = s[1], r = s[2], bb = s[3], L = l * k, T = t * k, Rr = r * k, B = bb * k;
  if (L + Rr > w) { var q = w / (L + Rr); L = Math.floor(L * q); Rr = Math.floor(Rr * q); }
  if (T + B > h) { var q2 = h / (T + B); T = Math.floor(T * q2); B = Math.floor(B * q2); }
  var sx = [S0.x, S0.x + l, S0.x + f.w - r], sw = [l, f.w - l - r, r], dx = [x, x + L, x + w - Rr], dw = [L, w - L - Rr, Rr];
  var sy = [S0.y, S0.y + t, S0.y + f.h - bb], sh = [t, f.h - t - bb, bb], dy = [y, y + T, y + h - B], dh = [T, h - T - B, B];
  g.imageSmoothingEnabled = false;
  for (var i = 0; i < 3; i++) for (var j = 0; j < 3; j++) if (sw[i] > 0 && sh[j] > 0 && dw[i] > 0 && dh[j] > 0) g.drawImage(S0.img, sx[i], sy[j], sw[i], sh[j], dx[i], dy[j], dw[i], dh[j]);
}
var SKFAM = { '#5f5080': 'stone', '#705f98': 'stone', '#4a3e66': 'stone', '#54457a': 'stone', '#43557f': 'stone', '#3f3458': 'stone', '#6a5a94': 'stone', '#463b60': 'stone', '#b98c42': 'gold', '#8a6a34': 'gold', '#ffe4a0': 'gold', '#ecb85a': 'hi', '#5aab84': 'teal', '#58a678': 'green', '#8be0ac': 'green', '#b874c8': 'pink', '#d27ad8': 'pink', '#80384a': 'red' };
var SKTHICK = { stone: 'pnl_stone', gold: 'pnl_gold', hi: 'pnl_hi', teal: 'pnl_teal', green: 'pnl_green', pink: 'pnl_pink', red: 'pnl_red' };
var SKTHIN = { stone: 'thn_hud', gold: 'thn_wslot', hi: 'thn_hi', teal: 'thn_ok', green: 'thn_ok', pink: 'thn_max' };
function skinPanel(x, y, w, h, fill, border, o) {
  var thick = Math.min(w, h) >= 40 * U, fam = SKFAM[String(border).toLowerCase()], name = o.skin, tint = null;
  if (!name) { name = (thick ? SKTHICK : SKTHIN)[fam]; if (!name) { name = thick ? 'pnl_tint' : 'thn_tint'; tint = border; } }
  if (!UIA.F[name]) return false;
  var k = thick ? uiK(0.9) : uiK(0.6), ins = Math.min(Math.floor(Math.min(w, h) / 2), (thick ? 3 : 1) * k);
  if (fill) nrect(x + ins, y + ins, w - ins * 2, h - ins * 2, Math.max(1, ins), fill);
  return nineK(name, x, y, w, h, k, tint);
}
function skinMeter(x, y, w, h, f, c1, c2, back, bord) {
  var fam = SKFAM[String(bord).toLowerCase()], k = uiK(0.6), ins = 2 * k;
  if (back) nrect(x + k, y + k, w - 2 * k, h - 2 * k, k, back);
  var iw = Math.round((w - ins * 2) * clamp(f, 0, 1)), ih = h - ins * 2;
  var fn = c1 === '#3b96cc' ? 'fill_xp' : c1 === '#d9475c' ? 'fill_hp' : c1 === '#f0707e' ? 'fill_hpf' : 'fill_tint';
  if (iw > 0 && ih > 0) nineK(fn, x + ins, y + ins, iw, ih, k, fn === 'fill_tint' ? c1 : null, null, true);
  return nineK(fam ? 'thn_bar' : 'thn_tint', x, y, w, h, k, fam ? null : bord);
}
function skinChip(x, y, w, h, col) {
  var n = col === UI.gold ? 'tag_gold' : col === UI.green ? 'tag_green' : col === UI.pink ? 'tag_pink' : null;
  return n ? nineK(n, x, y, w, h, uiK(0.5)) : false;
}
function skinIcon(img, x, y, size) {
  var n = AICON.get(img); if (!n) return false;
  var f = UIA.F[n]; if (!f) return false;
  var base = f.w, k = size / base; k = k >= 0.75 ? Math.max(1, Math.floor(k + 0.25)) : k;
  var d = Math.round(base * k);
  ctx.imageSmoothingEnabled = k < 1;
  ctx.drawImage(UIA.img, f.x, f.y, f.w, f.h, Math.round(x + (size - d) / 2), Math.round(y + (size - d) / 2), d, d);
  ctx.imageSmoothingEnabled = false;
  return true;
}
var GLYPH_ID = { play: 'play', quick: 'quick', ach: 'trophy', settings: 'gear', resume: 'play', guide: 'book', restart: 'restart', quit: 'quit', again: 'restart', title: 'back', back: 'back', set_shake: 'shake', set_motion: 'motion', set_nums: 'nums', set_full: 'full', set_back: 'back', demo: 'demo' };
var GLYPH_LABEL = { 'BACK': 'back', 'NEXT': 'next', '<': 'prev', '>': 'next', 'PLAY AGAIN': 'restart', 'TITLE': 'back', 'START': 'play', 'RESUME': 'play' };
function glyphFor(id, label) { if (id === 'psnd' || id === 'set_snd') return muted ? 'mute' : 'sound'; return GLYPH_ID[id] || GLYPH_LABEL[label] || null; }
function drawGlyph(g, x, cy, size, dark, left) {
  var S0 = uiSrc('glyph_' + g, dark ? '#2e1606' : null, 'fill'); if (!S0) return 0;
  var f = S0.f, k = Math.max(1, Math.min(Math.round(size / f.w), uiK(1))), d = f.w * k, dx = left ? x : x - d / 2;
  ctx.imageSmoothingEnabled = false; ctx.drawImage(S0.img, S0.x, S0.y, f.w, f.h, Math.round(dx), Math.round(cy - d / 2), d, d);
  return d + 6 * U;
}
function skinButton(id, x, y, w, h, dis, pr, hov, prs) {
  var n = dis ? 'btn_d' : (pr ? 'btnp_' : 'btn_') + (prs ? 'p' : hov ? 'h' : 'n');
  if (!UIA.F[n]) return false;
  var k = uiK(0.8);
  if (!prs) nrect(x, y + Math.max(2, Math.round(2 * U)), w, h, 3 * k, 'rgba(0,0,0,0.36)');
  if (hov && !prs && !dis) nineK('glow_tint', x - k, y - k, w + 2 * k, h + 2 * k, k, UI.lineHi);
  return nineK(n, x, y, w, h, k);
}
function skinCard(x, y, w, h, info, sel) {
  var n = sel ? 'card_sel' : info.isEvo ? 'card_evo' : info.isNew ? 'card_new' : 'card', k = uiK(0.75);
  if (!UIA.F[n]) return false;
  nrect(x, y + 2 * k, w, h, 4 * k, 'rgba(0,0,0,0.36)');
  nineK(n, x, y, w, h, k);
  if (sel) { var a0 = ctx.globalAlpha; ctx.globalAlpha = a0 * (OPT.motion ? 1 : 0.7 + 0.3 * Math.sin(realT * 5)); nineK('sel_glow', x - k, y - k, w + 2 * k, h + 2 * k, k); ctx.globalAlpha = a0; }
  return true;
}
var TBG = { c: null, f: null };
// the backdrop is copied once into its own small canvas, then scaled up each frame (like the world buffer)
function skinTitleBg() {
  var f = (cvs.height > cvs.width * 1.1 && UIA.F.title_bg_tall) || UIA.F.title_bg; if (!f) return;
  if (TBG.f !== f) { var c = mk(f.w, f.h); c.getContext('2d').drawImage(UIA.img, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h); TBG = { c: c, f: f }; }
  var sc = Math.ceil(Math.max(cvs.width / f.w, cvs.height / f.h) - 0.01), w = f.w * sc, h = f.h * sc;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(TBG.c, Math.round((cvs.width - w) / 2), Math.round((cvs.height - h) / 2), w, h);
}
function skinLogo(cx, cy, sz) {
  var f = UIA.F.logo; if (!f) return false;
  var k = Math.max(1, Math.round(sz * 1.3 / f.h)); while (k > 1 && f.w * k > cvs.width * 0.96) k--;
  var w = f.w * k, h = f.h * k, x = Math.round(cx - w / 2), y = Math.round(cy - h / 2);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(UIA.img, f.x, f.y, f.w, f.h, x, y, w, h);
  if (!OPT.motion) { ctx.save(); ctx.globalAlpha = 0.12 + 0.1 * Math.sin(realT * 2.2); ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(UIA.img, f.x, f.y, f.w, f.h, x, y, w, h); ctx.restore(); }
  return true;
}
function skinDivider(cx, cy, w) {
  var f = UIA.F.divider; if (!f) return false;
  var k = Math.max(1, Math.min(Math.round(w / f.w), uiK(1))), dw = f.w * k, dh = f.h * k;
  ctx.imageSmoothingEnabled = false; ctx.drawImage(UIA.img, f.x, f.y, f.w, f.h, Math.round(cx - dw / 2), Math.round(cy - dh / 2), dw, dh);
  return true;
}
function skinChestArrow(A, x, y) {
  var fb = UIA.F[A.rare ? 'cbadge_pink' : 'cbadge_gold'], fa = UIA.F[A.rare ? 'arrow_pink' : 'arrow_gold']; if (!fb || !fa) return false;
  b.drawImage(UIA.img, fb.x, fb.y, fb.w, fb.h, x - (fb.w >> 1), y - (fb.h >> 1), fb.w, fb.h);
  var img = A.rare ? ICONS.rchest : ICONS.chest; b.drawImage(img, x - Math.floor(img.width / 2), y - Math.floor(img.height / 2));
  b.save(); b.translate(Math.round(x + A.ux * 12), Math.round(y + A.uy * 12)); b.rotate(Math.atan2(A.uy, A.ux));
  var CAR = artOn() && ART.applied.fx ? fxa(A.rare ? 'chest_arrow_pink' : 'chest_arrow_gold') : null; if (CAR) adraw(aframe(CAR, realT), 0, 0); else b.drawImage(UIA.img, fa.x, fa.y, fa.w, fa.h, -(fa.w >> 1), -(fa.h >> 1), fa.w, fa.h); b.restore();
  return true;
}
function nrect(x, y, w, h, n, col) { ctx.fillStyle = col; ctx.fillRect(x + n, y, w - 2 * n, h); ctx.fillRect(x, y + n, w, h - 2 * n); }
// pixel panel: stepped corners, soft drop shadow, border, faint top light. o.glow adds a soft halo, o.noShadow drops the shadow.
function panel(x, y, w, h, fill, border, o) {
  o = o || {};
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  var bw = Math.max(2, Math.round(2 * U)), sh = o.noShadow ? 0 : Math.max(2, Math.round(2 * U));
  if (sh) nrect(x, y + sh, w, h, bw, 'rgba(0,0,0,0.36)');
  if (o.glow) { var g = Math.round(3 * U); nrect(x - g, y - g, w + 2 * g, h + 2 * g, bw + g, hexA(o.glow, 0.2)); }
  if (uiOn() && !o.noSkin && skinPanel(x, y, w, h, fill, border, o)) return;
  nrect(x, y, w, h, bw, border);
  nrect(x + bw, y + bw, w - bw * 2, h - bw * 2, bw, fill);
  var l1 = Math.max(1, Math.round(U));
  ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fillRect(x + bw * 2, y + bw, w - bw * 4, l1);
  ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(x + bw * 2, y + h - bw - l1, w - bw * 4, l1);
}
// sleek single-stroke chrome (quest / minimap / timer / ability cells)
function thinFrame(x, y, w, h, fill, edge, accent) {
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  var st = Math.max(1, Math.round(U)), hair = Math.max(1, Math.round(0.75 * U));
  ctx.fillStyle = fill; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = edge; ctx.lineWidth = st;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  if (accent) {
    ctx.fillStyle = accent;
    ctx.fillRect(Math.round(x + 2 * U), y + st, Math.round(w - 4 * U), hair);
  }
}
function meter(x, y, w, h, f, c1, c2, back, bord) {
  if (uiOn() && skinMeter(x, y, w, h, f, c1, c2, back, bord)) return;
  panel(x, y, w, h, back, bord, { noShadow: true });
  var bw = Math.max(2, Math.round(2 * U)), u1 = Math.max(1, Math.round(U)), pad = bw + u1, iw = Math.round((w - pad * 2) * clamp(f, 0, 1)), ih = h - pad * 2;
  if (iw > 0 && ih > 0) {
    ctx.fillStyle = c1; ctx.fillRect(x + pad, y + pad, iw, ih);
    ctx.fillStyle = c2 || 'rgba(255,255,255,0.22)'; ctx.fillRect(x + pad, y + pad, iw, Math.max(1, Math.round(ih * 0.38)));
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(x + pad, y + pad + ih - u1, iw, u1);
  }
}
function chip(label, cx, cy, sz, col, align) {
  var tw = textW(label, sz), pw = tw + sz * 1.3, ph = sz * 1.6, x = align === 'right' ? cx - pw : align === 'left' ? cx : cx - pw / 2;
  if (!(uiOn() && skinChip(x, cy - ph / 2, pw, ph, col))) panel(x, cy - ph / 2, pw, ph, hexA(col, 0.14), hexA(col, 0.65), { noShadow: true });
  text(label, x + pw / 2, cy + 0.5, sz, col);
  return pw;
}
function icon(img, x, y, size) { if (uiOn() && skinIcon(img, x, y, size)) return; ctx.imageSmoothingEnabled = false; ctx.drawImage(img, Math.round(x), Math.round(y), Math.round(size), Math.round(size)); }
var focusId = null, pressId = null, pressT = -9;
// one button style for every screen. States: hover (mouse), focus (keyboard or pad: gold ring), press (sinks for a moment), disabled (flat and dim).
function addButton(id, label, x, y, w, h, cb, opt) {
  opt = opt || {};
  var bt = { id: id, x: x, y: y, w: w, h: h, cb: function () { sfx('select'); cb(); }, disabled: !!opt.disabled, primary: !!opt.primary };
  buttons.push(bt);
  var foc = focusId === id, dis = bt.disabled, hov = ((hover && hover.id === id) || foc) && !dis, pr = !!opt.primary, prs = !dis && pressId === id && realT - pressT < 0.16;
  var fill = dis ? '#1f1830' : pr ? (prs ? '#c98a2c' : hov ? '#f6c25c' : '#e3a63e') : (prs ? '#21173a' : hov ? '#3c2d5a' : '#2b2040');
  var bord = dis ? '#3f3458' : pr ? '#ffe4a0' : (hov ? UI.lineHi : '#705f98');
  if (prs) y += Math.max(1, Math.round(1.5 * U));
  if (foc && !dis) { var fo = Math.round(4 * U), fw = Math.max(2, Math.round(2 * U)); nrect(x - fo, y - fo, w + fo * 2, h + fo * 2, fw + fo, UI.goldHi); nrect(x - fo + fw, y - fo + fw, w + fo * 2 - fw * 2, h + fo * 2 - fw * 2, fo, 'rgba(8,4,16,0.92)'); }
  var skinB = uiOn() && skinButton(id, x, y, w, h, dis, pr, hov, prs), gly = skinB ? glyphFor(id, label) : null, glyW = 0;
  if (!skinB) panel(x, y, w, h, fill, bord, { glow: hov && !prs ? UI.lineHi : null, noShadow: prs });
  if (gly && (label === '<' || label === '>') && !opt.icon) { drawGlyph(gly, x + w / 2, y + h / 2, Math.min(w, h) * 0.5, pr && !dis); label = ''; }
  else if (gly && !opt.icon && w > h * 2.2) glyW = drawGlyph(gly, x + w * 0.06 + 2 * U, y + h / 2, Math.min(h * 0.55, 30 * U), pr && !dis, true);
  if (opt.icon) {
    var is = Math.min(w, h) * 0.55;
    icon(opt.icon, x + (w - is) / 2, y + (h - is) / 2, is);
  } else {
    var sz = fitSize(label, w * 0.86 - glyW * 2, opt.size || 18 * U), subSz = Math.max(11 * U, sz * 0.6);
    var ly = y + h / 2 + (opt.sub ? -sz * 0.3 : 0);
    text(label, x + w / 2, ly, sz, dis ? '#7d7094' : (pr ? UI.inkDark : UI.ink), 'center', 'middle', pr ? 'plain' : undefined);
    if (opt.sub) text(opt.sub, x + w / 2, y + h / 2 + sz * 0.62, fitSize(opt.sub, w * 0.86 - glyW * 2, subSz), pr ? '#5e3512' : UI.mute, 'center', 'middle', pr ? 'plain' : undefined);
  }
  return bt;
}
var ICON_MUTE = sprite(['...w....', '..ww....', 'www.w.w.', 'www..w..', 'www.w.w.', '..ww....', '...w....', '........'], { w: '#f4ecd8' });
var ICON_SOUND = sprite(['...w....', '..ww..w.', 'www..w.w', 'www..w.w', 'www..w.w', '..ww..w.', '...w....', '........'], { w: '#f4ecd8' });
var ICON_PAUSE = sprite(['........', '.ww..ww.', '.ww..ww.', '.ww..ww.', '.ww..ww.', '.ww..ww.', '.ww..ww.', '........'], { w: '#f4ecd8' });
var ICON_CHECK = sprite(['........', '......g.', '.....gg.', 'g...gg..', 'gg.gg...', '.ggg....', '..g.....', '........'], { g: '#c4f6d6' });

// ---------------------------------------------------------------- HUD & screens
function bounds() {
  var pad = 8 * U;
  return { L: SAFE.l + pad, R: cvs.width - SAFE.r - pad, T: SAFE.t + pad, B: cvs.height - SAFE.b - pad };
}
function drawHUD() {
  var bd = bounds(), L = bd.L, Rr = bd.R, Tp = bd.T, inPlay = state === 'play' || state === 'dying' || state === 'won';
  HUDM.qB = 0; HUDM.banB = 0;
  var xh = Math.round(16 * U), u1 = Math.max(1, Math.round(U));
  meter(L, Tp, Rr - L, xh, xp / xpNext, '#3b96cc', '#86d4f2', 'rgba(12,8,24,0.88)', '#43557f');
  if (uiOn()) { var lvw = textW('LV ' + level, 11 * U) + 30 * U; nineK('lv_badge', (L + Rr) / 2 - lvw / 2, Tp - 3 * U, lvw, xh + 6 * U, uiK(0.6)); }
  text('LV ' + level, (L + Rr) / 2, Tp + xh / 2 + 1, 11 * U, UI.ink);
  var y2 = Tp + xh + 9 * U;
  var bs = Math.round(Math.max(44 * DPR, 36 * U)), gap = Math.round(8 * U);
  addButton('pause', '', Rr - bs, y2, bs, bs, pauseGame, { icon: ICON_PAUSE });
  addButton('mute', '', Rr - bs * 2 - gap, y2, bs, bs, function () { setMuted(!muted); }, { icon: muted ? ICON_MUTE : ICON_SOUND });
  // health
  var hw = Math.min(176 * U, cvs.width * 0.36), hh = Math.round(21 * U), hf = clamp(player.hp / player.maxHp, 0, 1), flash = hf < 0.3 && Math.floor(realT * 4) % 2;
  if (hf < 0.3 && inPlay && !OPT.motion) {
    var ha = (0.08 + 0.06 * Math.sin(realT * 5)) * (1 - hf / 0.3);
    var hg = ctx.createRadialGradient(cvs.width / 2, cvs.height / 2, Math.min(cvs.width, cvs.height) * 0.35, cvs.width / 2, cvs.height / 2, Math.max(cvs.width, cvs.height) * 0.78);
    hg.addColorStop(0, 'rgba(0,0,0,0)'); hg.addColorStop(1, 'rgba(180,20,40,' + ha.toFixed(3) + ')');
    ctx.fillStyle = hg; ctx.fillRect(0, 0, cvs.width, cvs.height);
  }
  meter(L, y2, hw, hh, hf, flash ? '#f0707e' : '#d9475c', flash ? '#ffb0b8' : '#f58a98', 'rgba(28,8,18,0.9)', '#80384a');
  text(Math.ceil(player.hp) + ' / ' + player.maxHp, L + hw / 2, y2 + hh / 2 + 1, 11 * U, UI.ink);
  // stamina (dash only) — readable teal strip under HP
  var sh = Math.round(10 * U), sf = clamp((player.stamina || 0) / (player.stamMax || 100), 0, 1);
  meter(L, y2 + hh + 3 * U, hw, sh, sf, sf < 0.36 ? '#5a8878' : '#2fd4c0', '#b8fff4', 'rgba(8,16,18,0.9)', '#1e4a46');
  text('DASH', L + 5 * U, y2 + hh + 3 * U + sh / 2 + 0.5, Math.min(8 * U, sh * 0.85), sf < 0.36 ? '#c8e8e0' : '#06201c', 'left', 'middle', 'plain');
  // timer (only while playing: the menus show their own summary) — LV-badge scale
  var tx = cvs.width / 2;
  if (inPlay) {
    var gt = bossSpawned ? 'BOSS FIGHT' : 'GOAL ' + fmtTime(GOAL), zn = ZONES[curZone].name;
    var lvw = textW('LV ' + level, 11 * U) + 30 * U;
    var tsz = fitSize('00:00', lvw * 0.92, 16 * U), gsz = fitSize(gt, lvw * 0.92, 8 * U), zsz = fitSize(zn, lvw * 1.05, 7.5 * U);
    var pw = Math.max(lvw, textW(gt, gsz) + 10 * U, textW(zn, zsz) + 10 * U);
    var ph = 5 * U + tsz + 2 * U + gsz + 2 * U + zsz + 4 * U;
    var mapCol = MAPN ? MAPS[MAPN].col : null;
    var tEdge = bossSpawned ? '#b050c0' : hexA(mapCol || '#6a6248', 0.8);
    thinFrame(tx - pw / 2, y2, pw, ph, 'rgba(10,8,14,0.88)', tEdge, hexA(UI.gold, 0.55));
    text(fmtTime(elapsed), tx, y2 + 5 * U + tsz * 0.5, tsz, bossSpawned ? '#f2b0f8' : UI.goldHi);
    text(gt, tx, y2 + 5 * U + tsz + 2 * U + gsz * 0.5, gsz, '#b8c0b4');
    text(zn, tx, y2 + 5 * U + tsz + 2 * U + gsz + 2 * U + zsz * 0.5, zsz, mapCol ? hexA(mapCol, 0.9) : '#9aa8a4');
    HUDM.qTop = y2 + ph + 6 * U;
  }
  // kills
  var ky = y2 + hh + 3 * U + Math.round(10 * U) + 6 * U, is = Math.round(13 * U), kt = String(kills), kw = is + textW(kt, 12 * U) + 18 * U;
  panel(L, ky, kw, is + 8 * U, 'rgba(16,10,28,0.78)', '#54457a', { noShadow: true });
  icon(ICONS.skull, L + 6 * U, ky + 4 * U, is);
  text(kt, L + 6 * U + is + 5 * U, ky + 4 * U + is / 2 + 1, 12 * U, UI.ink, 'left');
  // slots — skills stay a vertical stack; supports sit in a second vertical column beside them
  var sy = ky + is + 8 * U + 6 * U, ss = Math.round(18 * U), sx = L + 3 * U, k;
  var pitchY = ss + 14 * U, pitchX = ss + 10 * U;
  var wSlots = [], pSlots = [];
  for (k in weapons) if (weapons[k].lvl > 0) wSlots.push({ key: k, lvl: weapons[k].lvl, w: true });
  for (k in passives) if (passives[k] > 0) pSlots.push({ key: k, lvl: passives[k], w: false });
  function drawAbilityCell(s, x, y) {
    var edge = s.lvl > MAXLV ? '#d27ad8' : s.w ? '#8a6a34' : '#3a5a58';
    var st = Math.max(1, Math.round(U));
    ctx.fillStyle = 'rgba(10,8,14,0.88)'; ctx.fillRect(Math.round(x - 2 * U), Math.round(y - 2 * U), Math.round(ss + 4 * U), Math.round(ss + 10 * U));
    ctx.strokeStyle = edge; ctx.lineWidth = st;
    ctx.strokeRect(Math.round(x - 2 * U) + 0.5, Math.round(y - 2 * U) + 0.5, Math.round(ss + 4 * U) - 1, Math.round(ss + 10 * U) - 1);
    icon(g19Icon(s.key, s.lvl), x, y, ss);
    var cap = s.w ? MAXLV : PMAX[s.key], pw2 = Math.max(2, Math.floor((ss - 2) / cap) - 1);
    for (var p = 0; p < cap; p++) {
      ctx.fillStyle = p < s.lvl ? (s.lvl >= cap ? '#f0a0f6' : '#f5cc68') : 'rgba(255,255,255,0.18)';
      ctx.fillRect(Math.round(x + p * (pw2 + 1) + 1), Math.round(y + ss + 3 * U), pw2, Math.max(2, Math.round(2 * U)));
    }
  }
  wSlots.forEach(function (s, i) { drawAbilityCell(s, sx, sy + i * pitchY); });
  pSlots.forEach(function (s, j) { drawAbilityCell(s, sx + pitchX, sy + j * pitchY); });
  // inventory (relics and keys) — under the taller of the two columns
  var iy2 = sy + Math.max(wSlots.length, pSlots.length) * pitchY + 2 * U, ix2 = sx, kk;
  for (kk in inv) {
    if (!ITEMS[kk] || !ICONS[kk]) continue;
    panel(ix2 - 3 * U, iy2 - 3 * U, ss + 6 * U, ss + 6 * U, 'rgba(16,10,28,0.82)', ITEMS[kk].col, { noShadow: true });
    icon(ICONS[kk], ix2, iy2, ss); ix2 += ss + 10 * U;
  }
  var ccy = iy2 + (Object.keys(inv).length ? ss + 10 * U : 0), cc2 = null, cn;
  for (cn in CURSES) if (inv[cn]) {
    cc2 = CURSES[cn]; ctx.globalAlpha = 0.7 + 0.3 * Math.sin(realT * 5);
    text('CURSE: ' + cc2.name, L, ccy + 5 * U, fitSize('CURSE: ' + cc2.name, cvs.width * 0.44, 11 * U), cc2.col, 'left'); ctx.globalAlpha = 1; ccy += 15 * U;
  }
  if (cc2) {
    var gR = ctx.createRadialGradient(cvs.width / 2, cvs.height / 2, Math.min(cvs.width, cvs.height) * 0.35, cvs.width / 2, cvs.height / 2, Math.max(cvs.width, cvs.height) * 0.75);
    gR.addColorStop(0, 'rgba(0,0,0,0)'); gR.addColorStop(1, hexA(cc2.col, 0.26 + 0.1 * Math.sin(realT * 3)));
    ctx.fillStyle = gR; ctx.fillRect(0, 0, cvs.width, cvs.height);
  }
  // Quest tracker: tiny right-edge plaque under mute/pause, above minimap
  var mmTop = y2 + bs + 8 * U;
  if (inPlay) {
    drawQuestTracker(bd, y2 + bs + 5 * U);
    if (HUDM.qB) mmTop = Math.max(mmTop, HUDM.qB + 4 * U);
  }
  drawMinimap(bd, mmTop);
  var mmS = Math.round(Math.min(84 * U, cvs.width * 0.26));
  HUDM.mmL = bd.R - mmS; HUDM.mmB = mmTop + mmS;
  // boss bar
  var hb = hudBoss();
  if (hb && inPlay) {
    var bdef = BOSSDEF[hb.type];
    if (bdef) {
      var bwid = Math.min(cvs.width * 0.8, 420 * U), bx = (cvs.width - bwid) / 2, by = bd.B - 22 * U;
      text(bdef.name, cvs.width / 2, by - 11 * U, fitSize(bdef.name, cvs.width * 0.8, 13 * U), bdef.col);
      meter(bx, by, bwid, 16 * U, hb.hp / hb.maxHp, bdef.bar, null, 'rgba(22,6,28,0.92)', hexA(bdef.bar, 0.7));
    }
  }
  // banner (play only; fades in and out, hidden behind any menu)
  if (banner && inPlay) {
    if (!banner.max) banner.max = banner.life;
    var age2 = banner.max - banner.life, a = Math.min(clamp(banner.life * 1.25, 0, 1), clamp(age2 * 5, 0, 1));
    var bsz = fitSize(banner.text, cvs.width * 0.88, (banner.big ? 28 : 16) * U), by2 = Math.max(cvs.height * 0.3, HUDM.qB ? HUDM.qB + bsz * 1.9 : 0);
    if (banner.boss && BOSSDEF[banner.boss]) { HUDM.banB = drawBossIntro(banner, a, Math.max(by2, HUDM.qB ? HUDM.qB + 60 * U : 0)); }
    else {
    var gb = ctx.createLinearGradient(0, by2 - bsz * 1.6, 0, by2 + bsz * 1.6);
    gb.addColorStop(0, 'rgba(10,5,20,0)'); gb.addColorStop(0.3, 'rgba(10,5,20,0.55)'); gb.addColorStop(0.7, 'rgba(10,5,20,0.55)'); gb.addColorStop(1, 'rgba(10,5,20,0)');
    ctx.globalAlpha = a; ctx.fillStyle = gb; ctx.fillRect(0, by2 - bsz * 1.6, cvs.width, bsz * 3.2);
    text(banner.text, cvs.width / 2, by2, bsz, banner.big ? UI.gold : UI.ink);
    ctx.globalAlpha = 1;
    HUDM.banB = by2 + bsz * 1.6;
    }
  }
  // touch hint
  if (isTouch && state === 'play' && elapsed < 6 && !joy) {
    ctx.globalAlpha = 0.7 + 0.3 * Math.sin(realT * 4);
    text('Touch and drag anywhere to move', cvs.width / 2, cvs.height * 0.78, fitSize('Touch and drag anywhere to move', cvs.width * 0.9, 15 * U), UI.ink);
    ctx.globalAlpha = 1;
  }
  // joystick
  if (joy && state === 'play') {
    var jr = 46 * DPR, dx = joy.x - joy.ox, dy = joy.y - joy.oy, d = Math.hypot(dx, dy);
    var kx = joy.ox + (d > jr ? dx / d * jr : dx), ky2 = joy.oy + (d > jr ? dy / d * jr : dy);
    ctx.globalAlpha = 0.32; ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.arc(joy.ox, joy.oy, jr, 0, 6.283); ctx.fill();
    ctx.globalAlpha = 0.55; ctx.strokeStyle = '#f2c76e'; ctx.lineWidth = 2 * DPR;
    ctx.beginPath(); ctx.arc(joy.ox, joy.oy, jr, 0, 6.283); ctx.stroke();
    ctx.globalAlpha = 0.8; ctx.fillStyle = '#f2c76e';
    ctx.beginPath(); ctx.arc(kx, ky2, 20 * DPR, 0, 6.283); ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function overlay(a) { ctx.fillStyle = 'rgba(8,4,16,' + a + ')'; ctx.fillRect(0, 0, cvs.width, cvs.height); }
function stackButtons(defs, cy, w, h, gap) {
  var total = defs.length * h + (defs.length - 1) * gap, y = cy - total / 2;
  defs.forEach(function (d) { addButton(d.id, d.label, (cvs.width - w) / 2, y, w, h, d.cb, d.opt); y += h + gap; });
}

function drawMinimap(bd, top) {
  var M = Math.round(Math.min(84 * U, cvs.width * 0.26)), x0 = bd.R - M, y0 = top;
  var inset = Math.max(1, Math.round(U)) + 1, sc = (M - 2 * inset) / (GN * CELL), cx0 = x0 + M / 2, cy0 = y0 + M / 2;
  var mapCol = MAPN ? MAPS[MAPN].col : null;
  var mmEdge = hexA(mapCol || '#5a6a62', 0.75), mmAccent = hexA(mapCol || '#3ecfbe', 0.55);
  thinFrame(x0, y0, M, M, 'rgba(8,7,12,0.9)', mmEdge, mmAccent);
  var sig = ZKEYS.map(function (k) { return wz[k] && wz[k].visited ? 1 : 0; }).join('') + CKEYS.map(function (k) { return cOpen[k] ? 1 : 0; }).join('');
  if (sig !== mmSig || !mmCanvas) { mmSig = sig; mmCanvas = buildMinimap(); }
  ctx.save(); ctx.beginPath(); ctx.rect(x0 + inset, y0 + inset, M - 2 * inset, M - 2 * inset); ctx.clip();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(mmCanvas, cx0 - HALF * sc, cy0 - HALF * sc, GN * CELL * sc, GN * CELL * sc);
  ZKEYS.forEach(function (k) {
    if (k === HUBK) return;
    var Z = ZONES[k], S = wz[k], mx = cx0 + Z.cx * sc, my = cy0 + Z.cy * sc, r = Math.max(2, 3 * U);
    if (S.boss === 'alive') { ctx.fillStyle = Math.floor(realT * 3) % 2 ? '#ff3040' : '#ff9090'; ctx.fillRect(mx - r, my - r, r * 2, r * 2); }
    else if (S.boss === 'dead') { ctx.fillStyle = '#60ff90'; ctx.fillRect(mx - r / 2, my - r / 2, r, r); }
    else { ctx.strokeStyle = '#d8d0e8'; ctx.lineWidth = Math.max(1, DPR); ctx.strokeRect(mx - r, my - r, r * 2, r * 2); }
  });
  GATES.forEach(function (g) {
    var gx = cx0 + g.x * sc, gy = cy0 + g.y * sc, r = Math.max(2, 2.5 * U);
    ctx.fillStyle = gOpen[g.zone] ? '#60ff90' : '#ff4050'; ctx.fillRect(gx - r, gy - r, r * 2, r * 2);
  });
  CKEYS.forEach(function (k) {
    var c = CAVES[k];
    if (!cOpen[k] && cState[k] && cState[k].crack && !cState[k].crack.dead && Math.hypot(player.x - c.wx, player.y - c.wy) < 520) text('?', cx0 + c.wx * sc, cy0 + c.wy * sc, 10 * U, Math.floor(realT * 3) % 2 ? '#d8b0ff' : '#ffffff');
  });
  ZKEYS.forEach(function (k) {
    var S = wz[k]; if (!S.shrine || S.relicDone) return;
    var rel = null; items.forEach(function (it) { if (it.kind === 'relic' && it.id === ZBOSS[k].relic) rel = it; });
    if (rel && Math.hypot(player.x - rel.x, player.y - rel.y) < 420) text('?', cx0 + rel.x * sc, cy0 + rel.y * sc, 10 * U, Math.floor(realT * 4) % 2 ? '#ffd060' : '#ffffff');
  });
  if (Math.floor(realT * 4) % 4 !== 0) { ctx.fillStyle = '#ffffff'; var pr = Math.max(2, 2.2 * U); ctx.fillRect(cx0 + player.x * sc - pr, cy0 + player.y * sc - pr, pr * 2, pr * 2); }
  ctx.restore();
}

function drawToasts() {
  var maxN = cvs.height < cvs.width * 0.6 ? 3 : 4, list = toasts.slice(-maxN), y = Math.max(cvs.height * 0.37, HUDM.banB ? HUDM.banB + 16 * U : 0), maxW = cvs.width * 0.86, sz = 12 * U, lh = 14 * U;
  list.forEach(function (t) {
    var lines = wrapBal(t.t, maxW, sz).slice(0, 3), a = clamp(t.life * 2, 0, 1), tw = 0, i;
    for (i = 0; i < lines.length; i++) tw = Math.max(tw, textW(lines[i], sz));
    var blockH = Math.max(20 * U, lines.length * lh + 8 * U), bc = /^#[0-9a-f]{6}$/i.test(t.col) ? hexA(t.col, 0.55) : '#6a5a8a';
    ctx.globalAlpha = a;
    panel(cvs.width / 2 - tw / 2 - 10 * U, y - 10 * U, tw + 20 * U, blockH, 'rgba(16,10,28,0.88)', bc, { noShadow: true });
    for (i = 0; i < lines.length; i++) text(lines[i], cvs.width / 2, y + 1 + i * lh, sz, t.col);
    y += blockH + 6 * U;
  });
  ctx.globalAlpha = 1;
}
// rows of two; a def with span takes a whole row, a lone leftover is centred. pre(box) runs before the buttons so a backing panel can go behind.
function gridButtons(defs, cy, w, h, gap, pre) {
  var rows = [], cur = [];
  defs.forEach(function (d) { if (d.span) { if (cur.length) { rows.push(cur); cur = []; } rows.push([d]); } else { cur.push(d); if (cur.length === 2) { rows.push(cur); cur = []; } } });
  if (cur.length) rows.push(cur);
  var total = rows.length * h + (rows.length - 1) * gap, top = cy - total / 2, fullW = w * 2 + gap, x0 = (cvs.width - fullW) / 2;
  if (pre) pre({ x: x0, y: top, w: fullW, h: total });
  rows.forEach(function (r, ri) {
    var y = top + ri * (h + gap);
    if (r.length === 2) { addButton(r[0].id, r[0].label, x0, y, w, h, r[0].cb, r[0].opt); addButton(r[1].id, r[1].label, x0 + w + gap, y, w, h, r[1].cb, r[1].opt); }
    else if (r[0].span) addButton(r[0].id, r[0].label, x0, y, fullW, h, r[0].cb, r[0].opt);
    else addButton(r[0].id, r[0].label, (cvs.width - w) / 2, y, w, h, r[0].cb, r[0].opt);
  });
}
function heading(t, cx, cy, sz, col, glow) {
  ctx.save(); ctx.shadowColor = glow || '#e89a30'; ctx.shadowBlur = 14 * U * (0.85 + 0.15 * Math.sin(realT * 3));
  text(t, cx, cy, sz, col || UI.gold); ctx.restore();
}
var csPage = 0, csPer = 5, silCache = {};
function silOf(id, spr) { var sk = id + '|' + spr.width; return silCache[sk] || (silCache[sk] = silhouette(spr, '#3d3258')); }
function drawCharSelect() {
  overlay(0.84);
  var bd = bounds(), wide = cvs.width > cvs.height * 1.15, n = CHARS.length;
  var ts = fitSize('CHOOSE YOUR BEARER', cvs.width * 0.9, 26 * U);
  heading('CHOOSE YOUR BEARER', cvs.width / 2, bd.T + 15 * U, ts, UI.gold);
  var top = bd.T + 38 * U, bh = Math.round(Math.max(48 * DPR, 44 * U)), gap = 10 * U;
  var availH = bd.B - top - bh - 12 * U, availW = bd.R - bd.L, cw, ch, cols, rows;
  if (wide) {
    cols = 5; rows = availH >= 2 * 164 * U + gap ? 2 : 1;
    cw = Math.min(196 * U, (availW - gap * (cols - 1)) / cols);
    ch = Math.min(rows === 2 ? (availH - gap) / 2 : availH, rows === 2 ? 250 * U : 196 * U);
  } else { cols = 1; rows = 5; cw = Math.min(availW, 440 * U); ch = Math.min(100 * U, (availH - gap * (rows - 1)) / rows); }
  csPer = cols * rows;
  var pages = Math.ceil(n / csPer), ids = CHARS.map(function (q) { return q.id; });
  if (stateT < 0.05) csPage = Math.floor(Math.max(0, ids.indexOf(selChar)) / csPer);
  csPage = clamp(csPage, 0, pages - 1);
  var list = CHARS.slice(csPage * csPer, (csPage + 1) * csPer), nr = Math.ceil(list.length / cols);
  var totalW = cols * cw + gap * (cols - 1), totalH = nr * ch + gap * (nr - 1);
  var x0 = (cvs.width - totalW) / 2, y0 = top + Math.max(0, (availH - totalH) / 2);
  ctx.imageSmoothingEnabled = false;
  list.forEach(function (c, idx) {
    var col = idx % cols, row = Math.floor(idx / cols), x = x0 + col * (cw + gap), y = y0 + row * (ch + gap);
    var locked = !isUnlocked(c.id), sel = selChar === c.id, pad = 10 * U;
    buttons.push({ id: 'char_' + c.id, x: x, y: y, w: cw, h: ch, cb: function () { if (!locked) { selChar = c.id; sfx('select'); } }, disabled: false });
    panel(x, y, cw, ch, sel ? UI.panelSel : locked ? 'rgba(22,15,34,0.95)' : UI.panel, sel ? UI.lineHi : locked ? '#463b60' : UI.line, { glow: sel ? UI.lineHi : null });
    var spr = artPortrait(c.id) || (PLAYERS[c.id] || PLAYER).r[2], tr0 = c.tr || {}, hpV = 120 + (tr0.hp || 0), spV = Math.round(100 * (1 + (tr0.spd || 0)));
    var wi = ICONS[c.weapon], wn = WDEF[c.weapon].name, nameCol = locked ? UI.dim : UI.ink, wcol = locked ? UI.mute : UI.gold;
    var ti = c.trait.indexOf(':'), tName = ti > 0 ? c.trait.slice(0, ti) : '', tEff = ti > 0 ? c.trait.slice(ti + 1).trim() : c.trait;
    var stg = function (sx, sy, sw2, sh2) { ctx.fillStyle = locked ? 'rgba(10,6,18,0.7)' : 'rgba(10,6,18,0.55)'; ctx.fillRect(Math.round(sx), Math.round(sy), Math.round(sw2), Math.round(sh2)); if (!locked) { var rg = ctx.createRadialGradient(sx + sw2 / 2, sy + sh2 * 0.6, 1, sx + sw2 / 2, sy + sh2 * 0.6, sw2 * 0.6); rg.addColorStop(0, sel ? 'rgba(255,200,110,0.34)' : 'rgba(255,200,110,0.16)'); rg.addColorStop(1, 'rgba(255,200,110,0)'); ctx.fillStyle = rg; ctx.fillRect(Math.round(sx), Math.round(sy), Math.round(sw2), Math.round(sh2)); } };
    if (wide) {
      var ss2 = rows === 2 ? Math.min(cw * 0.26, 34 * U) : Math.min(cw * 0.3, 46 * U), stH = ss2 * spr.height / spr.width + 10 * U;
      stg(x + pad, y + pad, cw - pad * 2, stH);
      var sx2 = x + (cw - ss2) / 2, sy2 = y + pad + 5 * U;
      ctx.drawImage(locked ? silOf(c.id, spr) : spr, Math.round(sx2), Math.round(sy2), Math.round(ss2), Math.round(ss2 * spr.height / spr.width));
      var yy = y + pad + stH + 12 * U, bot = y + ch - pad, ls = 12.5 * U, iw2 = cw - pad * 2;
      text(c.name, x + cw / 2, yy, fitSize(c.name, iw2, 16 * U), nameCol); yy += 14 * U;
      text(c.role, x + cw / 2, yy, fitSize(c.role, iw2, 11 * U), UI.mute); yy += 9 * U;
      ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(Math.round(x + pad * 1.5), Math.round(yy), Math.round(cw - pad * 3), Math.max(1, Math.round(U))); yy += 10 * U;
      if (locked) {
        chip('LOCKED', x + cw / 2, yy + 4 * U, 10.5 * U, UI.coral); yy += 18 * U;
        wrapBal(c.hint, iw2, 11 * U).slice(0, 3).forEach(function (l) { if (yy + 6 * U <= bot) text(l, x + cw / 2, yy, 11 * U, '#f0c8b8'); yy += ls; });
      } else {
        var chipY = bot - 8 * U, lim = chipY - 12 * U;
        var wnS = fitSize(wn, iw2 - 18 * U, 11.5 * U), wwid = 16 * U + textW(wn, wnS), wx = x + (cw - wwid) / 2;
        icon(wi, wx, yy - 7 * U, 13 * U); text(wn, wx + 17 * U, yy, wnS, wcol, 'left'); yy += 13 * U;
        var dl = wrapBal(WDEF[c.weapon].desc[0], iw2, 10.5 * U).slice(0, 2), tl = wrapBal(tEff, iw2, 10.5 * U).slice(0, 2);
        var need = (tName ? 13 * U : 0) + tl.length * ls;
        if (yy + dl.length * ls + 4 * U + need <= lim) { dl.forEach(function (l) { text(l, x + cw / 2, yy, 10.5 * U, '#cfc4e4'); yy += ls; }); yy += 4 * U; }
        if (tName && yy + need <= lim + 2 * U) { text(tName, x + cw / 2, yy, fitSize(tName, iw2, 11 * U), UI.green); yy += 13 * U; }
        tl.forEach(function (l) { if (yy <= lim + 2 * U) text(l, x + cw / 2, yy, 10.5 * U, '#ded4f0'); yy += ls; });
        var c1 = 'HP ' + hpV, c2 = 'SPD ' + spV + '%', cg = 6 * U, w1 = textW(c1, 10 * U) + 13 * U, w2 = textW(c2, 10 * U) + 13 * U, cx0 = x + (cw - w1 - w2 - cg) / 2;
        chip(c1, cx0, chipY, 10 * U, hpV > 120 ? UI.green : hpV < 120 ? UI.coral : UI.dim, 'left'); chip(c2, cx0 + w1 + cg, chipY, 10 * U, spV > 100 ? UI.green : spV < 100 ? UI.coral : UI.dim, 'left');
      }
    } else {
      var ss3 = Math.min(ch - pad * 2, 52 * U), stW = ss3 + 8 * U;
      stg(x + pad, y + pad, stW, ch - pad * 2);
      ctx.drawImage(locked ? silOf(c.id, spr) : spr, Math.round(x + pad + 4 * U), Math.round(y + (ch - ss3 * spr.height / spr.width) / 2), Math.round(ss3), Math.round(ss3 * spr.height / spr.width));
      var tx = x + pad * 2 + stW, tw = cw - (tx - x) - pad, ty3 = y + pad + 8 * U, hd = c.name + '  -  ' + c.role;
      text(hd, tx, ty3, fitSize(hd, tw - (locked ? 22 * U : 0), 15 * U), nameCol, 'left');
      if (locked) {
        chip('LOCKED', tx, ty3 + 18 * U, 10 * U, UI.coral, 'left');
        wrapBal(c.hint, tw, 11 * U).slice(0, 2).forEach(function (l, j) { text(l, tx, ty3 + 36 * U + j * 13 * U, 11 * U, '#f0c8b8', 'left'); });
      } else {
        var cW = 0, c2b = 'SPD ' + spV + '%', c1b = 'HP ' + hpV;
        if (tw > 250 * U) { cW = chip(c2b, x + cw - pad, ty3 + 18 * U, 9.5 * U, spV > 100 ? UI.green : spV < 100 ? UI.coral : UI.dim, 'right'); cW += 5 * U; cW += chip(c1b, x + cw - pad - cW, ty3 + 18 * U, 9.5 * U, hpV > 120 ? UI.green : hpV < 120 ? UI.coral : UI.dim, 'right') + 6 * U; }
        icon(wi, tx, ty3 + 11 * U, 13 * U);
        text(wn, tx + 18 * U, ty3 + 18 * U, fitSize(wn, tw - 18 * U - cW, 11 * U), wcol, 'left');
        var tl2 = wrapBal(c.trait, tw, 11 * U).slice(0, 2);
        tl2.forEach(function (l, j) { text(l, tx, ty3 + 36 * U + j * 14 * U, 11 * U, j === 0 && tName ? '#d8f0e0' : '#ded4f0', 'left'); });
      }
    }
    if (locked) icon(ICONS.lock, x + cw - 24 * U, y + 8 * U, 16 * U);
  });
  var by = bd.B - bh, tw2 = Math.min(cvs.width * 0.94, 600 * U), bx0 = (cvs.width - tw2) / 2, g2 = 8 * U;
  var goStart = function () { loadFrames = 0; setState('loading'); };
  if (pages > 1) {
    var wBack = tw2 * 0.22, wStart = tw2 * 0.3, wArr = Math.max(tw2 * 0.12, 44 * DPR), xx = bx0;
    addButton('back', 'BACK', xx, by, wBack, bh, function () { setState('mapselect'); }, {}); xx += wBack + g2;
    addButton('pgprev', '<', xx, by, wArr, bh, function () { csPage = (csPage + pages - 1) % pages; sfx('select'); }, {}); xx += wArr + g2;
    var wLab = tw2 - wBack - wStart - 2 * wArr - 4 * g2;
    text((csPage + 1) + ' / ' + pages, xx + wLab / 2, by + bh / 2, fitSize('0 / 0', wLab, 15 * U), UI.dim); xx += wLab + g2;
    addButton('pgnext', '>', xx, by, wArr, bh, function () { csPage = (csPage + 1) % pages; sfx('select'); }, {}); xx += wArr + g2;
    addButton('start', 'START', xx, by, wStart, bh, goStart, { primary: true });
  } else {
    var bw = Math.min(cvs.width * 0.42, 230 * U);
    addButton('back', 'BACK', cvs.width / 2 - bw - 6 * U, by, bw, bh, function () { setState('mapselect'); }, {});
    addButton('start', 'START', cvs.width / 2 + 6 * U, by, bw, bh, goStart, { primary: true });
  }
}
function drawGuide() {
  overlay(0.9);
  var bd = bounds(), wide = cvs.width > cvs.height * 1.15, ks = Object.keys(EVO), n = ks.length;
  heading('EVOLUTIONS', cvs.width / 2, bd.T + 17 * U, fitSize('EVOLUTIONS', cvs.width * 0.8, 26 * U), UI.pink, '#b050c0');
  var sub = 'Max a weapon (Lv5) while you hold its partner support.';
  text(sub, cvs.width / 2, bd.T + 38 * U, fitSize(sub, cvs.width * 0.94, 11 * U), UI.dim);
  var top = bd.T + 52 * U, bh = Math.round(Math.max(48 * DPR, 44 * U)), availH = bd.B - top - bh - 12 * U, cols = wide ? 2 : 1, rows = Math.ceil(n / cols);
  var gx = 12 * U, cw = Math.min((bd.R - bd.L - gx * (cols - 1)) / cols, 480 * U), rh = Math.min(48 * U, availH / rows - 6 * U), x0 = (cvs.width - (cw * cols + gx * (cols - 1))) / 2;
  ctx.imageSmoothingEnabled = false;
  ks.forEach(function (k, i) {
    var col = i % cols, row = Math.floor(i / cols), x = x0 + col * (cw + gx), y = top + row * (rh + 6 * U), req = EVO[k].req;
    var wl = weapons[k].lvl, pl = passives[req], done = wl > MAXLV, ready = wl === MAXLV && pl > 0;
    panel(x, y, cw, rh, done ? UI.panelEvo : UI.panel, done ? UI.lineEvo : ready ? UI.lineHi : '#4a3e66', { noShadow: true });
    var is = Math.min(rh - 10 * U, 26 * U), ix = x + 8 * U;
    ctx.globalAlpha = wl > 0 ? 1 : 0.55; icon(ICONS[ICON_FOR[k]], ix, y + (rh - is) / 2, is);
    ctx.globalAlpha = 1; text('+', ix + is + 7 * U, y + rh / 2, 13 * U, UI.mute);
    ctx.globalAlpha = pl > 0 ? 1 : 0.55; icon(ICONS[ICON_FOR[req]], ix + is + 14 * U, y + (rh - is) / 2, is); ctx.globalAlpha = 1;
    var tx = ix + is * 2 + 26 * U, tw = cw - (tx - x) - 8 * U, fs = Math.min(13 * U, rh * 0.3);
    var h1 = EVO[k].name + (done ? '  (EVOLVED)' : ready ? '  (READY!)' : '');
    text(h1, tx, y + rh * 0.3, fitSize(h1, tw, fs * 1.1), done ? UI.pink : ready ? UI.gold : '#ece2fa', 'left');
    var h2 = WDEF[k].name + (wl > MAXLV ? ' MAX+' : wl > 0 ? ' Lv' + wl : '') + ' + ' + PDEF[req].name + (pl > 0 ? ' Lv' + pl : '');
    text(h2, tx, y + rh * 0.7, fitSize(h2, tw, fs * 0.9), UI.dim, 'left');
  });
  var bw = Math.min(cvs.width * 0.6, 260 * U);
  addButton('back', 'BACK', (cvs.width - bw) / 2, bd.B - bh, bw, bh, function () { setState('paused'); }, {});
}
function drawAchv() {
  overlay(0.86);
  var bd = bounds(), wide = cvs.width > cvs.height * 1.15, n = ACHV.length, done = ACHV.filter(function (a) { return ach[a.id]; }).length;
  var bh = Math.round(Math.max(48 * DPR, 44 * U)), bw = Math.min(cvs.width * 0.6, 260 * U), top, hy;
  var ttl = 'ACHIEVEMENTS  ' + done + '/' + n;
  if (wide) { // landscape: Back sits in the header row so the list gets the height
    var bw2 = Math.min(cvs.width * 0.2, 180 * U);
    addButton('back', 'BACK', bd.L, bd.T, bw2, bh, function () { setState('title'); }, {});
    hy = bd.T + bh / 2; top = bd.T + bh + 10 * U;
    heading(ttl, cvs.width / 2, hy, fitSize('ACHIEVEMENTS  00/00', cvs.width - 2 * (bw2 + 20 * U) - 2 * bd.L, 26 * U), UI.gold);
  } else { hy = bd.T + 17 * U; top = bd.T + 42 * U; heading(ttl, cvs.width / 2, hy, fitSize('ACHIEVEMENTS  00/00', cvs.width * 0.9, 26 * U), UI.gold); }
  var availH = bd.B - top - (wide ? 0 : bh + 12 * U), cols = wide ? 2 : 1, rows = Math.ceil(n / cols), gx = 12 * U;
  var cw = Math.min((bd.R - bd.L - gx * (cols - 1)) / cols, 470 * U), rh = Math.min(46 * U, availH / rows - 5 * U), x0 = (cvs.width - (cw * cols + gx * (cols - 1))) / 2;
  ACHV.forEach(function (a, i) {
    var col = i % cols, row = Math.floor(i / cols), x = x0 + col * (cw + gx), y = top + row * (rh + 5 * U), ok = !!ach[a.id];
    panel(x, y, cw, rh, ok ? 'rgba(26,44,34,0.96)' : UI.panel, ok ? '#58a678' : '#4a3e66', { noShadow: true });
    var fs = Math.min(14 * U, rh * 0.34), cb = Math.min(rh * 0.5, 17 * U), tx = x + 10 * U + cb + 9 * U, tw = cw - (tx - x) - 8 * U;
    panel(x + 10 * U, y + (rh - cb) / 2, cb, cb, ok ? '#2f6044' : '#150e22', ok ? '#8be0ac' : '#5f5080', { noShadow: true });
    if (ok) icon(ICON_CHECK, x + 10 * U + cb * 0.1, y + (rh - cb) / 2 + cb * 0.1, cb * 0.8);
    text(a.name, tx, y + rh * 0.32, fitSize(a.name, tw, fs), ok ? '#b8f4cc' : '#e2d8f2', 'left');
    text(a.desc, tx, y + rh * 0.71, fitSize(a.desc, tw, fs * 0.84), ok ? '#d2eedb' : '#b4a8cf', 'left');
  });
  if (!wide) addButton('back', 'BACK', (cvs.width - bw) / 2, bd.B - bh, bw, bh, function () { setState('title'); }, {});
}
function drawTitle() {
  if (uiOn()) skinTitleBg();
  var g = ctx.createLinearGradient(0, 0, 0, cvs.height);
  g.addColorStop(0, 'rgba(6,3,12,0.78)'); g.addColorStop(0.45, 'rgba(6,3,12,0.12)'); g.addColorStop(1, 'rgba(6,3,12,0.82)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, cvs.width, cvs.height);
  var bd = bounds();
  var portrait = cvs.height > cvs.width;
  drawMotes();
  var tsz = fitSize('GLOW CAVE', cvs.width * 0.84, 70 * U);
  var ty = bd.T + (portrait ? cvs.height * 0.13 : cvs.height * 0.12) + tsz * 0.4;
  // lantern bloom behind the logo — warm cave mouth, not cool UI chrome
  var bloom = OPT.motion ? 0.55 : (0.42 + 0.18 * Math.sin(realT * 1.6));
  var lg = ctx.createRadialGradient(cvs.width / 2, ty, tsz * 0.08, cvs.width / 2, ty, tsz * 1.55);
  lg.addColorStop(0, 'rgba(255,190,90,' + (0.22 * bloom).toFixed(3) + ')');
  lg.addColorStop(0.45, 'rgba(255,140,40,' + (0.1 * bloom).toFixed(3) + ')');
  lg.addColorStop(1, 'rgba(40,12,4,0)');
  ctx.fillStyle = lg; ctx.fillRect(0, Math.max(0, ty - tsz * 1.8), cvs.width, tsz * 3.6);
  drawLogo(cvs.width / 2, ty, tsz);
  var oy = ty + tsz * 0.66, ow = Math.min(textW('GLOW CAVE', tsz) * 0.42, cvs.width * 0.34), u2 = Math.max(1, Math.round(U)), dm = Math.round(3 * U);
  var divA = OPT.motion ? 0.55 : (0.42 + 0.2 * Math.sin(realT * 2.4));
  if (!(uiOn() && skinDivider(cvs.width / 2, oy, ow * 2))) {
    ctx.globalAlpha = divA;
    ctx.fillStyle = 'rgba(242,199,110,0.7)'; ctx.fillRect(Math.round(cvs.width / 2 - ow), Math.round(oy), Math.round(ow - 9 * U), u2); ctx.fillRect(Math.round(cvs.width / 2 + 9 * U), Math.round(oy), Math.round(ow - 9 * U), u2);
    ctx.fillStyle = UI.gold; ctx.fillRect(Math.round(cvs.width / 2 - dm), Math.round(oy - dm + u2 / 2), dm * 2, dm * 2);
    ctx.globalAlpha = 1;
  }
  var tag = 'Carry the last warm light into the hunger.', tagSz = 15 * U, tagMax = cvs.width * 0.88;
  var tagLines = wrapBal(tag, tagMax, tagSz); if (tagLines.length > 2) { tagSz = fitSize(tag, tagMax, 13 * U); tagLines = wrapBal(tag, tagMax, tagSz).slice(0, 2); }
  tagLines.forEach(function (l, i) { text(l, cvs.width / 2, oy + 16 * U + i * (tagSz + 3 * U), tagSz, '#e8dcc8'); });
  var hooks = replayHookLines(), hookY = oy + 16 * U + tagLines.length * (tagSz + 3 * U) + 10 * U;
  hooks.forEach(function (h, i) { text(h, cvs.width / 2, hookY + i * 13 * U, fitSize(h, cvs.width * 0.9, 11 * U), UI.gold); });
  // soft cave-edge vignette so buttons sit in the dark
  var vg = ctx.createRadialGradient(cvs.width / 2, cvs.height * 0.55, Math.min(cvs.width, cvs.height) * 0.28, cvs.width / 2, cvs.height * 0.55, Math.max(cvs.width, cvs.height) * 0.72);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(4,2,10,0.38)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, cvs.width, cvs.height);
  var bw = Math.min(cvs.width * 0.8, 300 * U), bh = Math.round(Math.max(52 * DPR, 48 * U)), gap = 12 * U;
  var cy = cvs.height * 0.66;
  var tdefs = [
    { id: 'play', label: 'PLAY', cb: function () { pendMode = 'full'; setState('mapselect'); }, opt: { primary: true, sub: '10 minutes + boss' } },
    { id: 'quick', label: 'QUICK RUN', cb: function () { pendMode = 'quick'; setState('mapselect'); }, opt: { sub: '3 MIN: a 10-minute run, sped up' } },
    { id: 'ach', label: 'ACHIEVEMENTS', cb: function () { setState('achv'); }, opt: { size: 15 * U, sub: ACHV.filter(function (a) { return ach[a.id]; }).length + ' / ' + ACHV.length } },
    { id: 'settings', label: 'SETTINGS', cb: openSettings, opt: { size: 15 * U, sub: 'sound, shake, full screen' } }
  ];
  if (cvs.width > cvs.height * 1.15) gridButtons(tdefs, cy, Math.min(cvs.width * 0.36, 280 * U), bh, gap); else stackButtons(tdefs, cy, bw, bh, gap);
  var hint = isTouch ? 'Drag anywhere to move. Weapons fire on their own.' : 'WASD / Arrows move  -  weapons fire on their own  -  P pause  -  M mute  -  F full screen';
  var lines = wrap(hint, cvs.width * 0.9, 12 * U), lh = 15 * U;
  var hy = bd.B - (lines.length + (best ? 1.7 : 0)) * lh;
  lines.forEach(function (l, i) { text(l, cvs.width / 2, hy + i * lh, 12 * U, '#c4b8dc'); });
  if (best) text('Best: ' + (best.won ? 'Victory' : 'survived ' + fmtTime(best.time)) + ', ' + best.kills + ' kills', cvs.width / 2, hy + (lines.length + 0.7) * lh, 12 * U, UI.gold);
  var dw = Math.min(cvs.width * 0.42, 190 * U), dh = Math.round(Math.max(44 * DPR, 40 * U));
  addButton('demo', demo ? 'DEMO: ALL UNLOCKED' : 'DEMO: OFF', bd.R - dw, bd.T, dw, dh, function () { setDemo(!demo); }, { size: 12 * U, sub: demo ? 'all characters and zones open' : 'normal unlocks' });
  addButton('snd', '', bd.L, bd.T, dh, dh, function () { setMuted(!muted); }, { icon: muted ? ICON_MUTE : ICON_SOUND });
  if (canFull) addButton('full', '', bd.L + dh + 8 * U, bd.T, dh, dh, function () { fullReq = true; }, { icon: isFull() ? ICON_SHRINK : ICON_FULL });
}
var ICON_FULL = sprite(['ww....ww', 'w......w', '........', '........', '........', '........', 'w......w', 'ww....ww'], { w: '#f4ecd8' });
var ICON_SHRINK = sprite(['..w..w..', '.ww..ww.', '........', '........', '........', '........', '.ww..ww.', '..w..w..'], { w: '#f4ecd8' });
var motes = null;
// title background: slow embers drifting up through the cave (still when reduce motion is on)
function drawMotes() {
  var i, m, tm = OPT.motion ? 0 : realT;
  // warm lantern embers (amber / soft gold / faint ember) — hunger/light, not cool purple
  if (!motes) { motes = []; for (i = 0; i < 56; i++) motes.push({ x: Math.random(), y: Math.random(), s: 0.45 + Math.random() * 1.15, p: Math.random() * 6.283, c: Math.random() < 0.58 ? '#ffc868' : Math.random() < 0.55 ? '#ff9a48' : '#ffe8b0' }); }
  for (i = 0; i < motes.length; i++) {
    m = motes[i];
    var yy = ((m.y - tm * 0.018 * m.s) % 1 + 1) % 1, xx = m.x + Math.sin(tm * 0.55 * m.s + m.p) * 0.014;
    var a = (0.36 + 0.56 * (0.5 + 0.5 * Math.sin(tm * 1.9 * m.s + m.p))) * Math.min(1, yy * 5, (1 - yy) * 5), sz = Math.max(1, Math.round(m.s * 2.1 * U));
    var px = Math.round(xx * cvs.width), py = Math.round(yy * cvs.height);
    ctx.fillStyle = m.c; ctx.globalAlpha = a * 0.38; ctx.fillRect(px - sz, py - sz, sz * 3, sz * 3);
    ctx.globalAlpha = a; ctx.fillRect(px, py, sz, sz);
  }
  ctx.globalAlpha = 1;
}
// logo: warm halo, stepped extrusion, dark rim, gold gradient face and a slow shine
function drawLogo(cx, cy, sz) {
  if (uiOn() && skinLogo(cx, cy, sz)) return;
  var t = 'GLOW CAVE', d = Math.max(1, Math.round(sz / 20)), k;
  setFont(sz); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  var tw = ctx.measureText(t).width;
  ctx.save(); ctx.shadowColor = '#e8902a'; ctx.shadowBlur = sz * 0.45 * (OPT.motion ? 0.9 : 0.8 + 0.2 * Math.sin(realT * 2.2)); ctx.fillStyle = 'rgba(240,150,50,0.45)'; ctx.fillText(t, cx, cy); ctx.restore();
  for (k = 4; k >= 1; k--) { ctx.fillStyle = k > 2 ? '#241004' : '#6e3812'; ctx.fillText(t, cx, cy + d * k); }
  ctx.lineJoin = 'round'; ctx.lineWidth = d * 2.4; ctx.strokeStyle = '#1a0a04'; ctx.strokeText(t, cx, cy);
  var gr = ctx.createLinearGradient(0, cy - sz * 0.42, 0, cy + sz * 0.42);
  gr.addColorStop(0, '#fff7cc'); gr.addColorStop(0.5, '#ffcf6a'); gr.addColorStop(1, '#e2862a');
  ctx.fillStyle = gr; ctx.fillText(t, cx, cy);
  if (!OPT.motion) {
    var sw = (realT * 0.32) % 2.2 - 0.3;
    if (sw > -0.1 && sw < 1.1) { ctx.save(); ctx.beginPath(); var bx = cx - tw / 2 + sw * tw; ctx.moveTo(bx, cy - sz); ctx.lineTo(bx + sz * 0.3, cy - sz); ctx.lineTo(bx, cy + sz); ctx.lineTo(bx - sz * 0.3, cy + sz); ctx.closePath(); ctx.clip(); ctx.fillStyle = 'rgba(255,255,240,0.5)'; ctx.fillText(t, cx, cy); ctx.restore(); }
  }
}

function drawLevelUp() {
  overlay(0.8);
  var bd = bounds();
  var portrait = cvs.height > cvs.width * 0.9;
  var hsz = fitSize('LEVEL UP!', cvs.width * 0.8, 32 * U);
  var top = bd.T + 20 * U + (portrait ? cvs.height * 0.05 : 0);
  heading('LEVEL UP!', cvs.width / 2, top + hsz / 2, hsz, UI.gold);
  text('Level ' + level + ' - choose one', cvs.width / 2, top + hsz + 10 * U, 13 * U, UI.dim);
  var areaTop = top + hsz + 26 * U, areaBot = bd.B - 10 * U, availW = bd.R - bd.L, availH = areaBot - areaTop;
  var n = choices.length, gap = 12 * U, horizontal = !portrait && availW > 560 * U * 0.9;
  var NS = 16 * U, DS = 12 * U, DL = 15.5 * U, SS = 11 * U, TS = 10.5 * U, pad = 12 * U, fsz = 48 * U + 12 * U;
  if (horizontal && areaTop < HUDM.mmB + gap) availW = Math.min(availW, cvs.width - 2 * (cvs.width - HUDM.mmL) - 2 * gap);
  var cw, ch, i, infos = choices.map(choiceInfo), maxD = 1, anySub = false, rowW;
  if (horizontal) cw = Math.min(236 * U, (availW - gap * (n - 1)) / n); else cw = Math.min(availW, 440 * U);
  var txtW = horizontal ? cw - pad * 2 : cw - pad * 3 - fsz;
  infos.forEach(function (f) { f.lines = wrapBal(f.desc, txtW, DS); maxD = Math.max(maxD, f.lines.length); if (f.sub) anySub = true; });
  if (horizontal) ch = Math.min(availH, pad + fsz + 10 * U + NS + 9 * U + TS * 1.6 + 9 * U + maxD * DL + 6 * U + (anySub ? 24 * U : 0) + pad);
  else ch = Math.min((availH - gap * (n - 1)) / n, pad * 2 + Math.max(fsz, NS * 1.2 + 6 * U + maxD * DL + (anySub ? 6 * U + SS * 1.2 : 0)));
  var ready = choiceReady <= 0;
  for (i = 0; i < n; i++) {
    var x, y, info = infos[i];
    if (horizontal) { x = (cvs.width - (cw * n + gap * (n - 1))) / 2 + i * (cw + gap); y = areaTop + (availH - ch) / 2; }
    else { x = (cvs.width - cw) / 2; y = areaTop + Math.max(0, (availH - (ch * n + gap * (n - 1))) / 2) + i * (ch + gap); }
    (function (idx) {
      buttons.push({ id: 'card' + idx, x: x, y: y, w: cw, h: ch, cb: function () { if (choiceReady <= 0) applyChoice(idx); }, disabled: !ready });
    })(i);
    var sel = (hover && hover.id === 'card' + i) || (!isTouch && choiceSel === i);
    var tcol = info.isEvo ? UI.pink : info.isNew ? UI.green : UI.gold;
    ctx.globalAlpha = ready ? 1 : 0.6;
    if (!(uiOn() && skinCard(x, y, cw, ch, info, sel))) panel(x, y, cw, ch, sel ? UI.panelSel : info.isEvo ? UI.panelEvo : info.isNew ? UI.panelNew : UI.panel, sel ? UI.lineHi : info.isEvo ? UI.lineEvo : info.isNew ? UI.lineNew : UI.line, { glow: sel ? UI.lineHi : null });
    var fb = sel ? hexA(UI.lineHi, 0.7) : hexA(tcol, 0.45);
    if (horizontal) {
      var fx = x + (cw - fsz) / 2, fy = y + pad;
      if (!(uiOn() && nineK('well', fx, fy, fsz, fsz, uiK(0.75)))) panel(fx, fy, fsz, fsz, 'rgba(8,4,16,0.55)', fb, { noShadow: true });
      icon(info.icon, fx + 6 * U, fy + 6 * U, fsz - 12 * U);
      var ty2 = fy + fsz + 10 * U + NS / 2;
      text(info.name, x + cw / 2, ty2, fitSize(info.name, cw - pad * 2, NS), UI.ink);
      var cyc = ty2 + NS / 2 + 9 * U + TS * 0.8;
      chip(info.tag, x + cw / 2, cyc, TS, tcol);
      var dy0 = cyc + TS * 0.8 + 9 * U + DL / 2;
      info.lines.forEach(function (l, j) { text(l, x + cw / 2, dy0 + j * DL, DS, '#e6dcf6'); });
      if (info.sub) {
        ctx.fillStyle = 'rgba(255,255,255,0.09)'; ctx.fillRect(Math.round(x + pad), Math.round(y + ch - pad - 17 * U), Math.round(cw - pad * 2), Math.max(1, Math.round(U)));
        text(info.sub, x + cw / 2, y + ch - pad - 6 * U, fitSize(info.sub, cw - pad * 2, SS), UI.pink);
      }
    } else {
      var fx2 = x + pad, fy2 = y + (ch - fsz) / 2, tx = fx2 + fsz + pad, tw = x + cw - pad - tx;
      if (!(uiOn() && nineK('well', fx2, fy2, fsz, fsz, uiK(0.75)))) panel(fx2, fy2, fsz, fsz, 'rgba(8,4,16,0.55)', fb, { noShadow: true });
      icon(info.icon, fx2 + 6 * U, fy2 + 6 * U, fsz - 12 * U);
      var blockH = NS * 1.2 + 6 * U + info.lines.length * DL + (info.sub ? 6 * U + SS * 1.2 : 0), by0 = y + (ch - blockH) / 2;
      setFont(TS); var chipW = textW(info.tag, TS) + TS * 1.3;
      text(info.name, tx, by0 + NS * 0.6, fitSize(info.name, tw - chipW - 8 * U, NS), UI.ink, 'left');
      chip(info.tag, x + cw - pad, by0 + NS * 0.6, TS, tcol, 'right');
      info.lines.forEach(function (l, j) { text(l, tx, by0 + NS * 1.2 + 6 * U + DL / 2 + j * DL, DS, '#e6dcf6', 'left'); });
      if (info.sub) text(info.sub, tx, by0 + blockH - SS * 0.6, fitSize(info.sub, tw, SS), UI.pink, 'left');
    }
    if (!isTouch) {
      var nb = 17 * U; if (!(uiOn() && nineK('keycap', x + 5 * U, y + 5 * U, nb, nb, uiK(0.6)))) panel(x + 5 * U, y + 5 * U, nb, nb, sel ? '#4a3866' : 'rgba(8,4,16,0.6)', sel ? UI.lineHi : '#54457a', { noShadow: true });
      text(String(i + 1), x + 5 * U + nb / 2, y + 5 * U + nb / 2 + 1, 11 * U, sel ? UI.goldHi : UI.mute);
    }
    ctx.globalAlpha = 1;
  }
}

var setFrom = 'title';
function openSettings() { setFrom = state; setState('settings'); }
function closeSettings() { setState(setFrom === 'paused' ? 'paused' : 'title'); }
function drawSettings() {
  overlay(setFrom === 'title' ? 0.82 : 0.74);
  var bd = bounds(), wide = cvs.width > cvs.height * 1.15, bh = Math.round(Math.max(48 * DPR, 44 * U)), gap = 10 * U, pad = 16 * U, ts = 15 * U;
  var shN = OPT.motion ? 'Off (reduce motion)' : OPT.shake >= 1 ? 'Full' : OPT.shake > 0 ? 'Low' : 'Off';
  var defs = [
    { id: 'set_snd', label: 'SOUND', cb: function () { setMuted(!muted); }, opt: { size: ts, sub: muted ? 'Off  (M key)' : 'On  (M key)' } },
    { id: 'set_shake', label: 'SCREEN SHAKE', cb: function () { OPT.shake = OPT.shake >= 1 ? 0.5 : OPT.shake > 0 ? 0 : 1; saveOpts(); }, opt: { size: ts, sub: shN, disabled: OPT.motion } },
    { id: 'set_motion', label: 'REDUCE MOTION', cb: function () { OPT.motion = !OPT.motion; saveOpts(); }, opt: { size: ts, sub: OPT.motion ? 'On' : 'Off' } },
    { id: 'set_nums', label: 'DAMAGE NUMBERS', cb: function () { OPT.nums = !OPT.nums; saveOpts(); }, opt: { size: ts, sub: OPT.nums ? 'On' : 'Off' } },
    { id: 'set_fx', label: 'EFFECTS', cb: function () { OPT.fx = OPT.fx >= 1 ? 0.5 : 1; saveOpts(); }, opt: { size: ts, sub: OPT.fx >= 1 ? 'Full' : 'Low' } }
  ];
  if (canFull) defs.push({ id: 'set_full', label: 'FULL SCREEN', cb: function () { fullReq = true; }, opt: { size: ts, sub: (isFull() ? 'On' : 'Off') + (isTouch ? '' : '  (F key)') } });
  defs.push({ id: 'set_back', label: 'BACK', cb: closeSettings, opt: { primary: true }, span: true });
  var bw = wide ? Math.min(cvs.width * 0.3, 250 * U) : Math.min(cvs.width * 0.8, 320 * U);
  var nRows = wide ? Math.ceil((defs.length - 1) / 2) + 1 : defs.length, headH = 44 * U;
  var blockH = nRows * bh + (nRows - 1) * gap, panelH = pad * 2 + headH + blockH, panelW = (wide ? bw * 2 + gap : bw) + pad * 2;
  var py = clamp((cvs.height - panelH) / 2, bd.T, Math.max(bd.T, bd.B - panelH));
  panel(cvs.width / 2 - panelW / 2, py, panelW, panelH, 'rgba(22,15,36,0.95)', UI.line);
  heading('SETTINGS', cvs.width / 2, py + pad + 16 * U, fitSize('SETTINGS', panelW - pad * 2, 30 * U), UI.gold);
  var cy = py + pad + headH + blockH / 2;
  if (wide) gridButtons(defs, cy, bw, bh, gap); else stackButtons(defs, cy, bw, bh, gap);
}
function drawPause() {
  overlay(0.74);
  var bd = bounds(), wide = cvs.width > cvs.height * 1.15, bh = Math.round(Math.max(48 * DPR, 44 * U)), gap = 12 * U, pad = 18 * U;
  var pdefs = [
    { id: 'resume', label: 'RESUME', cb: resumeGame, opt: { primary: true }, span: true },
    { id: 'guide', label: 'EVOLUTION GUIDE', cb: function () { setState('guide'); } },
    { id: 'settings', label: 'SETTINGS', cb: openSettings },
    { id: 'psnd', label: muted ? 'SOUND: OFF' : 'SOUND: ON', cb: function () { setMuted(!muted); } },
    { id: 'restart', label: 'RESTART', cb: function () { startGame(mode); } },
    { id: 'quit', label: 'QUIT TO TITLE', cb: toTitle, span: wide }
  ];
  var bw = wide ? Math.min(cvs.width * 0.3, 250 * U) : Math.min(cvs.width * 0.78, 300 * U), rowsN = wide ? 4 : 6, headH = 64 * U;
  var blockH = rowsN * bh + (rowsN - 1) * gap, panelH = pad * 2 + headH + blockH, panelW = (wide ? bw * 2 + gap : bw) + pad * 2;
  var px = cvs.width / 2 - panelW / 2;
  var py = clamp((cvs.height - panelH) / 2, bd.T, Math.max(bd.T, bd.B - panelH));
  if (!wide && py < HUDM.mmB + gap && HUDM.mmB + gap + panelH <= bd.B) py = HUDM.mmB + gap;
  panel(px, py, panelW, panelH, 'rgba(22,15,36,0.95)', UI.line);
  heading('PAUSED', cvs.width / 2, py + pad + 18 * U, fitSize('PAUSED', panelW - pad * 2, 34 * U), UI.gold);
  var st = fmtTime(elapsed) + '  -  Level ' + level + '  -  ' + kills + ' kills';
  text(st, cvs.width / 2, py + pad + 50 * U, fitSize(st, panelW - pad * 2, 13 * U), UI.dim);
  if (ptr.mouse) text('Hover loadout to plan upgrades', cvs.width / 2, py + pad + 62 * U, fitSize('Hover loadout to plan upgrades', panelW - pad * 2, 10 * U), '#9aa8a4');
  var cy = py + pad + headH + blockH / 2;
  if (wide) gridButtons(pdefs, cy, bw, bh, gap); else stackButtons(pdefs, cy, bw, bh, gap);
  // loadout on left (above overlay): weapons over supports — hover tooltips for planning
  pauseSlots = []; pauseHover = null;
  var loadW = [], loadP = [], kk;
  for (kk in weapons) if (weapons[kk].lvl > 0) loadW.push({ key: kk, lvl: weapons[kk].lvl, w: true });
  for (kk in passives) if (passives[kk] > 0) loadP.push({ key: kk, lvl: passives[kk], w: false });
  var iconSz = Math.round(20 * U), pitchY = iconSz + 14 * U, gapSec = 5 * U;
  var sx = bd.L + 3 * U, sy0 = bd.T + 70 * U;
  var maxShow = Math.max(4, Math.floor((bd.B - sy0 - 20 * U) / pitchY) - 1);
  function pauseCell(s, x, y) {
    var edge = s.lvl > MAXLV ? '#d27ad8' : s.w ? '#8a6a34' : '#3a5a58';
    var stw = Math.max(1, Math.round(U));
    ctx.fillStyle = 'rgba(10,8,14,0.94)'; ctx.fillRect(Math.round(x - 2 * U), Math.round(y - 2 * U), Math.round(iconSz + 4 * U), Math.round(iconSz + 10 * U));
    ctx.strokeStyle = edge; ctx.lineWidth = stw;
    ctx.strokeRect(Math.round(x - 2 * U) + 0.5, Math.round(y - 2 * U) + 0.5, Math.round(iconSz + 4 * U) - 1, Math.round(iconSz + 10 * U) - 1);
    icon(g19Icon(s.key, s.lvl), x, y, iconSz);
    var cap = s.w ? MAXLV : PMAX[s.key], pw2 = Math.max(2, Math.floor((iconSz - 2) / cap) - 1), p;
    for (p = 0; p < cap; p++) {
      ctx.fillStyle = p < s.lvl ? (s.lvl >= cap ? '#f0a0f6' : '#f5cc68') : 'rgba(255,255,255,0.18)';
      ctx.fillRect(Math.round(x + p * (pw2 + 1) + 1), Math.round(y + iconSz + 3 * U), pw2, Math.max(2, Math.round(2 * U)));
    }
    var name = s.w ? WDEF[s.key].name : PDEF[s.key].name;
    var tag = s.lvl > MAXLV ? 'EVOLVED' : ('LV ' + s.lvl);
    var tip = '';
    if (s.w && EVO[s.key]) tip = 'Evolves with ' + PDEF[EVO[s.key].req].name;
    else if (!s.w) { var ws = [], ek; for (ek in EVO) if (EVO[ek].req === s.key) ws.push(WDEF[ek].name); if (ws.length) tip = 'Evolves ' + ws.join(', '); }
    if (tip.length > 28) tip = tip.slice(0, 27) + '…';
    pauseSlots.push({ x: x - 2 * U, y: y - 2 * U, w: iconSz + 4 * U, h: iconSz + 10 * U, name: name, tag: tag, tip: tip, evo: s.lvl > MAXLV });
  }
  var shown = 0, yi = sy0;
  text('ABILITIES', sx, yi - 8 * U, 8 * U, '#b8c0b4', 'left');
  for (var wi = 0; wi < loadW.length && shown < maxShow; wi++, shown++) { pauseCell(loadW[wi], sx, yi); yi += pitchY; }
  if (loadW.length && loadP.length && shown < maxShow) {
    ctx.fillStyle = 'rgba(246,238,220,0.14)';
    ctx.fillRect(Math.round(sx), Math.round(yi - 4 * U), Math.round(iconSz + 6 * U), Math.max(1, Math.round(0.75 * U)));
    yi += gapSec;
    text('SUPPORTS', sx, yi - 2 * U, 8 * U, '#9aa8a4', 'left');
    yi += 8 * U;
  }
  for (var pi = 0; pi < loadP.length && shown < maxShow; pi++, shown++) { pauseCell(loadP[pi], sx, yi); yi += pitchY; }
  if (ptr.mouse) {
    for (var hi = 0; hi < pauseSlots.length; hi++) {
      var hs = pauseSlots[hi];
      if (ptr.x >= hs.x && ptr.x <= hs.x + hs.w && ptr.y >= hs.y && ptr.y <= hs.y + hs.h) { pauseHover = hs; break; }
    }
  }
  if (pauseHover) {
    var padT = 6 * U, fsN = 11 * U, fsT = 8 * U;
    var tw = Math.max(textW(pauseHover.name, fsN), textW(pauseHover.tag, fsT), pauseHover.tip ? textW(pauseHover.tip, fsT) : 0) + padT * 2;
    var th = padT * 2 + fsN + 4 * U + fsT + (pauseHover.tip ? fsT + 3 * U : 0);
    var tipX = clamp(pauseHover.x + pauseHover.w + 8 * U, 4 * U, cvs.width - tw - 4 * U);
    var tipY = clamp(pauseHover.y, 4 * U, cvs.height - th - 4 * U);
    var st2 = Math.max(1, Math.round(U));
    ctx.fillStyle = 'rgba(8,6,12,0.94)'; ctx.fillRect(Math.round(tipX), Math.round(tipY), Math.round(tw), Math.round(th));
    ctx.strokeStyle = UI.gold; ctx.lineWidth = st2;
    ctx.strokeRect(Math.round(tipX) + 0.5, Math.round(tipY) + 0.5, Math.round(tw) - 1, Math.round(th) - 1);
    text(pauseHover.name, tipX + padT, tipY + padT + fsN * 0.5, fsN, UI.goldHi, 'left');
    text(pauseHover.tag, tipX + padT, tipY + padT + fsN + 4 * U + fsT * 0.5, fsT, pauseHover.evo ? UI.pink : '#9aa8a4', 'left');
    if (pauseHover.tip) text(pauseHover.tip, tipX + padT, tipY + padT + fsN + 4 * U + fsT + 3 * U + fsT * 0.5, fsT, '#9aa8a4', 'left');
  }
}

function drawEnd(won) {
  overlay(won ? 0.58 : 0.74);
  var bd = bounds(), wide = cvs.width > cvs.height * 1.15;
  var title = won ? 'THE CAVE IS LIT!' : 'THE DARK TAKES YOU';
  var tsz = fitSize(title, cvs.width * 0.88, 34 * U);
  var subEnd = won ? 'The Maw starves. For a while, the cave breathes.' : 'The hunger closes over your wick...';
  var subSz = 14 * U, subLines = wrapBal(subEnd, cvs.width * 0.88, subSz); if (subLines.length > 2) { subSz = 12 * U; subLines = wrapBal(subEnd, cvs.width * 0.88, subSz).slice(0, 2); }
  var subH = subLines.length * (subSz + 3 * U);
  var nl = 4 + (MAPN ? 1 : 0) + Object.keys(weapons).filter(function (k) { return weapons[k].lvl > 0; }).length, estH = tsz * 1.9 + subH + 18 * U + nl * 19 * U + 22 * U;
  var ty = bd.T + (wide ? Math.max(8 * U, (bd.B - bd.T - estH) * 0.42) : cvs.height * 0.07) + tsz / 2;
  if (won) {
    var gp = OPT.motion ? 0.85 : (0.7 + 0.3 * Math.sin(realT * 2.5));
    ctx.globalAlpha = 0.1 + 0.08 * gp;
    var rg = ctx.createRadialGradient(cvs.width / 2, ty, tsz * 0.15, cvs.width / 2, ty, Math.max(cvs.width, cvs.height) * 0.4);
    rg.addColorStop(0, 'rgba(255,200,90,0.7)'); rg.addColorStop(1, 'rgba(255,160,40,0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, cvs.width, cvs.height); ctx.globalAlpha = 1;
  }
  heading(title, cvs.width / 2, ty, tsz, won ? UI.gold : '#ff8e9a', won ? '#f0a838' : '#d02040');
  subLines.forEach(function (l, i) { text(l, cvs.width / 2, ty + tsz * 0.9 + i * (subSz + 3 * U), subSz, UI.dim); });
  var lines = [['Survived', fmtTime(elapsed)], ['Level', String(level)], ['Kills', String(kills)], ['Damage taken', String(Math.round(stats.taken))]], k;
  if (MAPN) lines.splice(3, 0, ['Zone quests won', String(rsQ)]);
  for (k in weapons) if (weapons[k].lvl > 0) lines.push([WDEF[k].name + ' Lv' + (weapons[k].lvl > MAXLV ? 'MAX' : weapons[k].lvl), String(Math.round(stats.dmg[k] || 0)), k]);
  var topY = ty + tsz * 0.9 + subH + 14 * U;
  var bw = Math.min(wide ? cvs.width * 0.3 : cvs.width * 0.8, 280 * U), bh = Math.round(Math.max(48 * DPR, 44 * U));
  var availH = bd.B - topY - (wide ? 0 : bh * 2 + 34 * U);
  var lh = Math.min(19 * U, (availH - 22 * U) / lines.length);
  var pw = Math.min(wide ? cvs.width * 0.5 : cvs.width * 0.88, 380 * U), ph = lines.length * lh + 22 * U, px, bx, by;
  if (wide) { var total = pw + 20 * U + bw; px = (cvs.width - total) / 2; bx = px + pw + 20 * U; by = topY + Math.max(0, (ph - (bh * 2 + 12 * U)) / 2); }
  else { px = (cvs.width - pw) / 2; bx = (cvs.width - bw) / 2; by = Math.min(bd.B - bh * 2 - 12 * U, topY + ph + 18 * U); }
  var py = topY, fz = Math.min(13 * U, lh * 0.74);
  panel(px, py, pw, ph, 'rgba(22,15,36,0.95)', won ? '#b98c42' : UI.line, { skin: won ? 'pnl_gold' : 'pnl_red' });
  lines.forEach(function (l, i) {
    var y = py + 11 * U + i * lh + lh / 2, lx = px + 14 * U;
    if (i > 0) { ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.fillRect(Math.round(px + 12 * U), Math.round(y - lh / 2), Math.round(pw - 24 * U), Math.max(1, Math.round(U))); }
    if (l[2]) { icon(g19Icon(l[2]), lx, y - fz / 2, fz); lx += fz + 6 * U; }
    var fs = fitSize(l[0], pw * 0.6, fz);
    text(l[0], lx, y, fs, '#ddd2ee', 'left');
    text(l[1], px + pw - 14 * U, y, fz, i < 3 ? UI.goldHi : UI.ink, 'right');
  });
  var ready = stateT > 0.8;
  var hooks = replayHookLines(), hookFs = 11 * U;
  hooks.forEach(function (h, i) {
    var hy2 = by - 8 * U - (hooks.length - i) * 13 * U;
    if (hy2 > py + ph + 4 * U) text(h, wide ? bx + bw / 2 : cvs.width / 2, hy2, fitSize(h, wide ? bw : cvs.width * 0.9, hookFs), UI.gold);
  });
  addButton('again', 'PLAY AGAIN', bx, by, bw, bh, function () { startGame(mode); }, { primary: true, disabled: !ready });
  addButton('title', 'TITLE', bx, by + bh + 12 * U, bw, bh, toTitle, { disabled: !ready });
}

function render() {
  buttons = [];
  var tbg = state === 'title' && uiOn() && !!UIA.F.title_bg;
  var off = tbg ? { cx: 0, cy: 0 } : renderWorld();
  ctx.imageSmoothingEnabled = false;
  if (!tbg) ctx.drawImage(buf, 0, 0, BW * S, BH * S);
  // damage numbers (full resolution for readability)
  if (!isMenu()) {
    for (var i = 0; i < texts.length; i++) {
      var t = texts[i];
      if (t.e && !OPT.nums) continue;
      var age = t.max ? t.max - t.life : 1, pop = OPT.motion ? 1 : 1 + 0.5 * clamp(1 - age / 0.12, 0, 1);
      var fz = (t.crit ? 13 : typeof t.t === 'number' && t.t >= 30 ? 11.5 : 10) * U * pop;
      ctx.globalAlpha = clamp(t.life * 3, 0, 1);
      text(String(t.t) + (t.crit ? '!' : ''), (t.x - off.cx) * S, (t.y - off.cy) * S, fz, t.c, 'center', 'middle', t.crit ? undefined : 'shadow');
    }
    ctx.globalAlpha = 1;
  }
  g19Screen(off);
  // soft cave-edge vignette tinted by descent — keeps in-run frames atmospheric without muddying sprites
  if ((state === 'play' || state === 'levelup' || state === 'paused') && MAPN && MAPS[MAPN]) {
    var va = OPT.motion ? 0.16 : 0.2;
    var vg = ctx.createRadialGradient(cvs.width / 2, cvs.height / 2, Math.min(cvs.width, cvs.height) * 0.34, cvs.width / 2, cvs.height / 2, Math.max(cvs.width, cvs.height) * 0.78);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, hexA(MAPS[MAPN].col, va * 0.55));
    ctx.fillStyle = vg; ctx.fillRect(0, 0, cvs.width, cvs.height);
    var vg2 = ctx.createRadialGradient(cvs.width / 2, cvs.height / 2, Math.min(cvs.width, cvs.height) * 0.42, cvs.width / 2, cvs.height / 2, Math.max(cvs.width, cvs.height) * 0.82);
    vg2.addColorStop(0, 'rgba(0,0,0,0)'); vg2.addColorStop(1, 'rgba(4,2,10,' + (va * 0.85).toFixed(3) + ')');
    ctx.fillStyle = vg2; ctx.fillRect(0, 0, cvs.width, cvs.height);
  }
  if (hurtFlash > 0) {
    var g = ctx.createRadialGradient(cvs.width / 2, cvs.height / 2, Math.min(cvs.width, cvs.height) * 0.3, cvs.width / 2, cvs.height / 2, Math.max(cvs.width, cvs.height) * 0.7);
    g.addColorStop(0, 'rgba(255,0,30,0)'); g.addColorStop(1, 'rgba(255,0,30,' + (hurtFlash * 1.2) + ')');
    ctx.fillStyle = g; ctx.fillRect(0, 0, cvs.width, cvs.height);
  }
  if (hint && state === 'play' && !(banner && banner.life > 0)) { var hw2 = Math.min(cvs.width * 0.9, 300 * U); text(hint.t, (hint.x - off.cx) * S, (hint.y - off.cy) * S, fitSize(hint.t, hw2, 11 * U), hint.c); }
  if (state === 'title') drawTitle();
  else if (state === 'charselect') drawCharSelect();
  else if (state === 'achv') drawAchv2();
  else if (state === 'mapselect') drawMapSelect();
  else if (state === 'loading') drawLoading();
  else if (state === 'settings' && setFrom === 'title') drawSettings();
  else {
    if (state !== 'over' && state !== 'victory') drawHUD();
    if (state === 'levelup') drawLevelUp();
    else if (state === 'paused') drawPause();
    else if (state === 'guide') drawGuide2();
    else if (state === 'over') drawEnd(false);
    else if (state === 'victory') drawEnd(true);
    else if (state === 'settings') drawSettings();
  }
  // Always-on tracker above pause/levelup chrome (HUD already draws it in play)
  if ((state === 'paused' || state === 'levelup' || state === 'guide' || (state === 'settings' && setFrom === 'paused')) && qTrack) {
    drawQuestTracker(bounds(), HUDM.qTop || (bounds().T + 70 * U));
  }
  if (state === 'play') drawToasts();
  var ta = realT - transAt;
  if (ta >= 0 && ta < 0.22) { ctx.fillStyle = 'rgba(8,4,16,' + (0.7 * (1 - ta / 0.22)).toFixed(3) + ')'; ctx.fillRect(0, 0, cvs.width, cvs.height); }
}

// ---------------------------------------------------------------- flow
function pauseGame() { if (state === 'play') setState('paused'); }
function resumeGame() { if (state === 'paused') setState('play'); }
function toTitle() { resetGame(mode); setState('title'); }

// ---------------------------------------------------------------- input
function canvasPoint(e) { var r = cvs.getBoundingClientRect(); return { x: (e.clientX - r.left) * DPR, y: (e.clientY - r.top) * DPR }; }
function hitButton(p) {
  for (var i = buttons.length - 1; i >= 0; i--) {
    var bt = buttons[i];
    if (p.x >= bt.x && p.x <= bt.x + bt.w && p.y >= bt.y && p.y <= bt.y + bt.h) return bt;
  }
  return null;
}
cvs.addEventListener('pointerdown', function (e) {
  e.preventDefault(); ensureAudio();
  try { cvs.focus({ preventScroll: true }); } catch (err) {}
  var p = canvasPoint(e), bt = hitButton(p);
  if (bt) { focusId = null; pressId = bt.id; pressT = realT; if (!bt.disabled) bt.cb(); if (fullReq && e.pointerType === 'mouse') { fullReq = false; toggleFull(); } return; }
  if (state === 'play' && !joy) {
    joy = { id: e.pointerId, ox: p.x, oy: p.y, x: p.x, y: p.y };
    try { cvs.setPointerCapture(e.pointerId); } catch (err) {}
  }
}, { passive: false });
cvs.addEventListener('pointermove', function (e) {
  var p = canvasPoint(e);
  if (joy && e.pointerId === joy.id) {
    joy.x = p.x; joy.y = p.y;
    var jr = 46 * DPR * 1.5, dx = joy.x - joy.ox, dy = joy.y - joy.oy, d = Math.hypot(dx, dy);
    if (d > jr) { joy.ox = joy.x - dx / d * jr; joy.oy = joy.y - dy / d * jr; }
  }
  ptr.x = p.x; ptr.y = p.y; ptr.mouse = e.pointerType === 'mouse';
  hover = ptr.mouse ? hitButton(p) : null;
});
function endPointer(e) { if (fullReq && e.type === 'pointerup') { fullReq = false; toggleFull(); } if (joy && e.pointerId === joy.id) joy = null; }
cvs.addEventListener('pointerup', endPointer);
cvs.addEventListener('pointercancel', endPointer);
cvs.addEventListener('lostpointercapture', endPointer);
['touchstart', 'touchmove', 'touchend', 'gesturestart', 'gesturechange', 'dblclick', 'contextmenu'].forEach(function (ev) {
  document.addEventListener(ev, function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
});

window.addEventListener('keydown', function (e) {
  ensureAudio();
  var c = e.code;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].indexOf(c) >= 0) e.preventDefault();
  keys[c] = true;
  if (e.repeat) return;
  handleKey(c);
});
var NAVSTATES = { title: 1, settings: 1, paused: 1, achv: 1, guide: 1, over: 1, victory: 1 };
// arrows / Tab move a focus ring between buttons; Enter or Space (or pad A) presses the focused one
function navKey(c) {
  if (!NAVSTATES[state]) return false;
  var list = buttons.filter(function (q) { return !q.disabled && q.id; }), cur = null, i;
  if (!list.length) return false;
  for (i = 0; i < list.length; i++) if (list[i].id === focusId) cur = list[i];
  var dir = c === 'ArrowUp' || c === 'KeyW' ? [0, -1] : c === 'ArrowDown' || c === 'KeyS' ? [0, 1] : c === 'ArrowLeft' || c === 'KeyA' ? [-1, 0] : c === 'ArrowRight' || c === 'KeyD' ? [1, 0] : null;
  if (c === 'Tab') { focusId = list[((cur ? list.indexOf(cur) : -1) + 1) % list.length].id; return true; }
  if (dir) {
    if (!cur) { focusId = (list.filter(function (q) { return q.primary; })[0] || list[0]).id; return true; }
    var cx = cur.x + cur.w / 2, cy = cur.y + cur.h / 2, best = null, bs = 1e9;
    list.forEach(function (q) { if (q === cur) return; var dx = q.x + q.w / 2 - cx, dy = q.y + q.h / 2 - cy, along = dx * dir[0] + dy * dir[1]; if (along <= 4) return; var sc = along + 2 * (Math.abs(dx * dir[1]) + Math.abs(dy * dir[0])); if (sc < bs) { bs = sc; best = q; } });
    if (best) focusId = best.id;
    return true;
  }
  if ((c === 'Enter' || c === 'Space') && cur) { pressId = cur.id; pressT = realT; cur.cb(); if (fullReq) { fullReq = false; toggleFull(); } return true; }
  return false;
}
// gamepad: d-pad or left stick moves (and moves focus in menus), A = Enter, B = back, Start = pause
var gpPrev = {};
function pollPad() {
  var gps = navigator.getGamepads ? navigator.getGamepads() : null, gp = null, i;
  if (!gps) return;
  for (i = 0; i < gps.length; i++) if (gps[i] && gps[i].connected) { gp = gps[i]; break; }
  if (!gp) { gpPrev = {}; return; }
  var B = function (n) { return !!(gp.buttons[n] && gp.buttons[n].pressed); }, ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
  var st = { u: B(12) || ay < -0.5, d: B(13) || ay > 0.5, l: B(14) || ax < -0.5, r: B(15) || ax > 0.5, a: B(0), b: B(1), s: B(9) };
  var map = { u: 'ArrowUp', d: 'ArrowDown', l: 'ArrowLeft', r: 'ArrowRight', a: 'Enter', b: 'Escape', s: 'Escape' }, k;
  for (k in st) {
    if (st[k] && !gpPrev[k]) { ensureAudio(); handleKey(map[k]); }
    if ('udlr'.indexOf(k) >= 0 && st[k] !== !!gpPrev[k]) keys[map[k]] = st[k];
  }
  gpPrev = st;
}
function handleKey(c) {
  if (c === 'KeyM') { setMuted(!muted); return; }
  if (c === 'KeyF') { toggleFull(); return; }
  if (navKey(c)) return;
  if (state === 'settings') { if (c === 'Escape' || c === 'KeyP') closeSettings(); return; }
  if (state === 'title') { if (c === 'Enter' || c === 'Space') { pendMode = 'full'; setState('mapselect'); } else if (c === 'KeyQ') { pendMode = 'quick'; setState('mapselect'); } }
  else if (state === 'mapselect') {
    var um = MAPS.map(function (M, n) { return n; }).filter(function (n) { return mapUnlocked(n); }), mi2 = Math.max(0, um.indexOf(selMap));
    if (c === 'ArrowRight' || c === 'ArrowDown' || c === 'KeyD' || c === 'KeyS') { selMap = um[(mi2 + 1) % um.length]; store('map', selMap); }
    else if (c === 'ArrowLeft' || c === 'ArrowUp' || c === 'KeyA' || c === 'KeyW') { selMap = um[(mi2 + um.length - 1) % um.length]; store('map', selMap); }
    else if (c === 'Enter' || c === 'Space') { if (!mapUnlocked(selMap)) selMap = 0; setState('charselect'); }
    else if (c === 'Escape') setState('title'); }
  else if (state === 'charselect') {
    var ul = CHARS.filter(function (q) { return isUnlocked(q.id); }).map(function (q) { return q.id; }), ci = ul.indexOf(selChar);
    if (c === 'ArrowRight' || c === 'ArrowDown' || c === 'KeyD' || c === 'KeyS') selChar = ul[(ci + 1) % ul.length];
    else if (c === 'ArrowLeft' || c === 'ArrowUp' || c === 'KeyA' || c === 'KeyW') selChar = ul[(ci + ul.length - 1) % ul.length];
    else if (c === 'Enter' || c === 'Space') { loadFrames = 0; setState('loading'); }
    else if (c === 'Escape') setState('mapselect');
    csPage = Math.floor(Math.max(0, CHARS.map(function (q) { return q.id; }).indexOf(selChar)) / csPer);
  } else if (state === 'achv') { if (c === 'Escape' || c === 'Enter') setState('title'); }
  else if (state === 'play') { if (c === 'Escape' || c === 'KeyP') pauseGame(); }
  else if (state === 'paused') { if (c === 'Escape' || c === 'KeyP' || c === 'Enter') resumeGame(); }
  else if (state === 'guide') { if (c === 'Escape' || c === 'KeyP' || c === 'Enter') setState('paused'); }
  else if (state === 'levelup') {
    if (choiceReady > 0) return;
    var n = choices.length;
    if (c === 'Digit1' || c === 'Numpad1') applyChoice(0);
    else if ((c === 'Digit2' || c === 'Numpad2') && n > 1) applyChoice(1);
    else if ((c === 'Digit3' || c === 'Numpad3') && n > 2) applyChoice(2);
    else if (c === 'ArrowLeft' || c === 'ArrowUp' || c === 'KeyA' || c === 'KeyW') choiceSel = (choiceSel + n - 1) % n;
    else if (c === 'ArrowRight' || c === 'ArrowDown' || c === 'KeyD' || c === 'KeyS') choiceSel = (choiceSel + 1) % n;
    else if (c === 'Enter' || c === 'Space') applyChoice(choiceSel);
  } else if (state === 'over' || state === 'victory') {
    if (stateT < 0.8) return;
    if (c === 'Enter' || c === 'Space') startGame(mode); else if (c === 'Escape') toTitle();
  }
}
window.addEventListener('keyup', function (e) { keys[e.code] = false; });
window.addEventListener('blur', function () { keys = {}; joy = null; });
document.addEventListener('visibilitychange', function () { if (document.hidden) { keys = {}; pauseGame(); } });
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', function () { setTimeout(resize, 150); });

// ================================================================ v12: maps, quests, new items

// ================================================================ v12: five more maps with zone quests, hazards, new weapons, supports and characters
var MAPN = 0, mapGen = -1, HUBK = 'hollow', selMap = load('map', 0), prog = load('prog', {});
var ZKEYS0 = ZKEYS.slice(), GATES0 = GATES, CAVES0 = CAVES, CKEYS0 = CKEYS.slice(), ZO0 = ZO, LBND0 = LBND, GN0 = GN;
var envLight = 1, hazards = [], qActive = null, qTrack = null, qArrows = [], rsQ = 0, rootGrip = null, waves = [], seeds = [], thornP = [], whirls = [], beamSegs = [];
TINT.ice = makeTint('190,235,255', 0.16); TINT.gold = makeTint('255,205,90', 0.18); TINT.green = makeTint('120,255,130', 0.15); TINT.void = makeTint('170,90,255', 0.2); TINT.orange = makeTint('255,120,30', 0.22);
var ZDIR = [[0, 0], [0, -1], [1, 0], [0, 1], [-1, 0]];
var MAPS = [
  { id: 'glow', name: 'Glow Hollow', sub: 'Learn the bargain: relics, keys, four wardens', col: '#f2c76e', zn: ['Crystal Caverns', 'Flooded Grotto', 'Mushroom Hollows', 'Lava Depths'],
    bed: { bpm: 92, tr: 0, arp: 'square', lead: 'square', feel: 'home' } },
  // frost: high crystalline — Em9 / Dmaj7 / Cmaj7 / Bm, sparse ice chimes
  { id: 'frost', name: 'Frostbound Deeps', sub: 'Where warmth was sealed away', col: '#9ad8ff', D: 2900, lb: 1150, GN: 1280, seed: 101,
    bed: { bpm: 88, tr: 4, arp: 'sine', lead: 'triangle', feel: 'ice' },
    prog: [{ r: 52, q: [0, 3, 10] }, { r: 50, q: [0, 4, 11] }, { r: 48, q: [0, 4, 11] }, { r: 47, q: [0, 3, 7] }],
    mel: [[79, 0, 0, 0, 0, 0, 0, 0, 83, 0, 0, 0, 81, 0, 0, 0], [76, 0, 0, 0, 0, 0, 79, 0, 0, 0, 0, 0, 74, 0, 0, 0], [81, 0, 0, 0, 0, 0, 0, 0, 84, 0, 0, 0, 0, 0, 79, 0], [74, 0, 0, 0, 0, 0, 76, 0, 0, 0, 79, 0, 0, 0, 0, 0]] },
  // sunk: low tide drones — sus chords, drooping sparse bells
  { id: 'sunk', name: 'Sunken Sanctum', sub: 'Where prayers drowned with their bells', col: '#5ee0c8', D: 2900, lb: 1150, GN: 1280, seed: 202,
    bed: { bpm: 72, tr: -4, arp: 'triangle', lead: 'sine', feel: 'tide' },
    prog: [{ r: 36, q: [0, 5, 7] }, { r: 33, q: [0, 4, 7] }, { r: 31, q: [0, 3, 7] }, { r: 29, q: [0, 5, 7] }],
    mel: [[60, 0, 0, 0, 0, 0, 0, 0, 0, 0, 64, 0, 0, 0, 0, 0], [57, 0, 0, 0, 0, 0, 0, 0, 0, 0, 60, 0, 0, 0, 57, 0], [55, 0, 0, 0, 0, 0, 0, 0, 0, 0, 59, 0, 0, 0, 0, 0], [53, 0, 0, 0, 0, 0, 55, 0, 0, 0, 0, 0, 57, 0, 0, 0]] },
  // root: rising folk — bright major climb, leafy dense lead
  { id: 'root', name: 'Rootbound Hollow', sub: 'Where growth forgot the sun', col: '#8ee070', D: 2900, lb: 1150, GN: 1280, seed: 303,
    bed: { bpm: 100, tr: 2, arp: 'triangle', lead: 'triangle', feel: 'root' },
    prog: [{ r: 41, q: [0, 4, 7] }, { r: 43, q: [0, 4, 7] }, { r: 45, q: [0, 3, 7] }, { r: 48, q: [0, 4, 7] }],
    mel: [[67, 69, 71, 0, 72, 0, 74, 0, 71, 0, 72, 0, 74, 0, 76, 0], [72, 0, 74, 0, 76, 0, 74, 0, 72, 0, 71, 0, 69, 0, 67, 0], [69, 71, 72, 0, 76, 0, 0, 0, 74, 0, 72, 0, 71, 0, 69, 0], [74, 0, 76, 0, 79, 0, 76, 0, 74, 0, 72, 0, 71, 0, 0, 0]] },
  // forge: hammering minor — dim tension, rhythmic ostinato
  { id: 'forge', name: 'Obsidian Forge', sub: 'Where fire learned to hunger', col: '#ff9a48', D: 2900, lb: 1150, GN: 1280, seed: 404,
    bed: { bpm: 116, tr: -5, arp: 'square', lead: 'triangle', feel: 'forge' },
    prog: [{ r: 36, q: [0, 3, 6] }, { r: 36, q: [0, 3, 7] }, { r: 39, q: [0, 4, 7] }, { r: 34, q: [0, 3, 6] }],
    mel: [[64, 0, 64, 0, 67, 0, 64, 0, 69, 0, 67, 0, 64, 0, 62, 0], [65, 0, 65, 0, 69, 0, 65, 0, 72, 0, 69, 0, 65, 0, 0, 0], [64, 0, 64, 0, 67, 0, 64, 0, 71, 0, 67, 0, 64, 0, 60, 0], [62, 0, 62, 0, 66, 0, 62, 0, 69, 0, 66, 0, 62, 0, 0, 0]] },
  // star: void float — aug / dim color, wide leaps, hush
  { id: 'star', name: 'The Hollow Star', sub: 'Where the dark remembers your name', col: '#c49aff', D: 2900, lb: 1150, GN: 1280, seed: 505,
    bed: { bpm: 78, tr: 1, arp: 'sine', lead: 'sine', feel: 'void' },
    prog: [{ r: 46, q: [0, 4, 8] }, { r: 49, q: [0, 3, 6] }, { r: 44, q: [0, 4, 8] }, { r: 41, q: [0, 3, 7] }],
    mel: [[75, 0, 0, 0, 0, 0, 0, 0, 80, 0, 0, 0, 0, 0, 0, 0], [73, 0, 0, 0, 0, 0, 78, 0, 0, 0, 0, 0, 70, 0, 0, 0], [68, 0, 0, 0, 0, 0, 0, 0, 73, 0, 0, 0, 0, 0, 77, 0], [70, 0, 0, 0, 0, 0, 75, 0, 0, 0, 0, 0, 68, 0, 0, 0]] }
];

// ---- new monsters (recolours of the base sprites with their own stats)
function etFrom(base, o) { var b0 = ET[base], e = {}, k; for (k in b0) e[k] = b0[k]; for (k in o) e[k] = o[k]; return e; }
function newMon(id, base, sprBase, dh, ds, dl, o) { ET[id] = etFrom(base, o || {}); ENEMY_SPR[id] = rcSet(sprBase, dh, ds, dl); }
newMon('icebat', 'bat', 'bat', -75, 0.55, 1.45, { eye: '#e0f8ff', burst: ['#bfe8ff', '#6ab0e0', '#ffffff'] });
newMon('frostslime', 'slime', 'slime', 62, 0.8, 1.25, { hp: 17, eye: '#e0ffff', burst: ['#a0f0ff', '#40b0d0', '#ffffff'] });
newMon('shardspider', 'spider', 'spider', 190, 0.55, 1.6, { hp: 12, spd: 70, eye: '#60e0ff', burst: ['#d0f0ff', '#80c0e0', '#ffffff'] });
newMon('snowboar', 'boar', 'boar', 180, 0.25, 1.7, { hp: 60, eye: '#40c0ff', burst: ['#f0f8ff', '#a0c8e0', '#ffffff'] });
newMon('icemage', 'mage', 'mage', -100, 0.9, 1.15, { eye: '#ffffff', burst: ['#80b0ff', '#e0f0ff', '#4060c0'] });
newMon('murkeel', 'eel', 'eel', -60, 0.9, 0.95, { hp: 16, eye: '#ffe060', burst: ['#60a040', '#c0f080', '#204020'] });
newMon('barnacle', 'crab', 'crab', 75, 0.6, 1.05, { hp: 56, eye: '#ffd040', burst: ['#b0a070', '#f0e0b0', '#605030'] });
newMon('drownling', 'imp', 'imp', 168, 0.55, 1.0, { hp: 11, eye: '#80fff0', burst: ['#3a8a8a', '#a0fff0', '#1a4a4a'] });
newMon('siren', 'mage', 'mage', -150, 1.0, 1.1, { eye: '#ffff80', burst: ['#40c0a0', '#c0fff0', '#106050'] });
newMon('bubjelly', 'jelly', 'jelly', -100, 0.9, 1.2, { eye: '#ffffff', burst: ['#80d0ff', '#e0f8ff', '#3080c0'] });
newMon('thornbug', 'spider', 'spider', 95, 1.1, 1.05, { hp: 13, eye: '#ff6080', burst: ['#4a8a30', '#a0e060', '#203a10'] });
newMon('mossboar', 'boar', 'boar', 70, 0.9, 0.95, { hp: 62, eye: '#ffe040', burst: ['#5a7a30', '#b0d070', '#2a3a10'] });
newMon('sporebat', 'moth', 'moth', -70, 1.0, 1.0, { eye: '#ffa0ff', burst: ['#e080c0', '#ffd0f0', '#803060'] });
newMon('bramble', 'spitter', 'spitter', -60, 1.0, 0.9, { hp: 20, eye: '#ffff60', burst: ['#3a7a30', '#c0f060', '#1a3a10'] });
newMon('snuffer', 'moth', 'moth', 90, 0.4, 0.55, { hp: 14, spd: 48, eye: '#ff4060', burst: ['#3a3048', '#806890', '#ff4060'] });
newMon('magmite', 'slime', 'slime', -112, 1.3, 1.0, { hp: 20, eye: '#fff080', burst: ['#ff7020', '#ffd060', '#702010'] });
newMon('forgeimp', 'imp', 'imp', 15, 1.0, 0.8, { hp: 12, eye: '#ffd040', burst: ['#c04010', '#ffa040', '#401008'] });
newMon('slagboar', 'boar', 'boar', -15, 0.7, 0.7, { hp: 66, eye: '#ff8020', burst: ['#5a3020', '#ff8030', '#201008'] });
newMon('smelter', 'mage', 'mage', 70, 1.1, 1.05, { eye: '#ffe040', burst: ['#ff8030', '#ffe080', '#802010'] });
newMon('emberbat', 'bat', 'bat', 125, 1.3, 1.1, { hp: 10, spd: 52, eye: '#fff080', burst: ['#ff8030', '#ffd060', '#a02010'] });
newMon('voidbat', 'bat', 'bat', -10, 1.1, 0.75, { hp: 10, eye: '#ff60ff', burst: ['#5a2a8a', '#c080ff', '#1a0a30'] });
newMon('nullslime', 'slime', 'slime', 140, 0.7, 0.7, { hp: 22, eye: '#e0a0ff', burst: ['#4a2a7a', '#b080f0', '#1a0a30'] });
newMon('starspider', 'spider', 'spider', 30, 1.2, 1.35, { hp: 14, spd: 70, eye: '#ffffff', burst: ['#ffd060', '#fff0a0', '#806010'] });
newMon('voidmage', 'mage', 'mage', -40, 1.0, 0.9, { eye: '#80ffff', burst: ['#6a3ab0', '#c0a0ff', '#2a1050'] });
newMon('gazer', 'spitter', 'spitter', 110, 1.0, 1.0, { hp: 22, eye: '#ff80ff', burst: ['#8040c0', '#e0a0ff', '#301050'] });
['icebat', 'emberbat', 'voidbat', 'sporebat', 'snuffer'].forEach(function (k) { BATLIKE[k] = 1; });
['frostslime', 'magmite', 'nullslime', 'bubjelly'].forEach(function (k) { SLIMELIKE[k] = 1; });
DASH.snowboar = DASH.boar; DASH.mossboar = DASH.boar; DASH.slagboar = DASH.boar; DASH.drownling = DASH.imp; DASH.forgeimp = DASH.imp;
SHOOT.icemage = { dist: 110, cd: [3, 4], spd: 86, n: 3, spread: 0.28, dm: 1.25, col: '#c0f0ff' };
SHOOT.siren = { dist: 115, cd: [3, 4], spd: 80, n: 2, spread: 0.35, dm: 1.25, col: '#80ffe0' };
SHOOT.bramble = { dist: 100, cd: [2.4, 3.4], spd: 76, n: 1, spread: 0, dm: 1.5, col: '#c0ff60' };
SHOOT.smelter = { dist: 110, cd: [3, 4], spd: 90, n: 3, spread: 0.3, dm: 1.3, col: '#ffa040' };
SHOOT.voidmage = { dist: 118, cd: [3, 4], spd: 84, n: 3, spread: 0.32, dm: 1.3, col: '#d080ff' };
SHOOT.gazer = { dist: 105, cd: [2.4, 3.2], spd: 80, n: 1, spread: 0, dm: 1.5, col: '#ff80ff' };
// quest objects that weapons can hit (they never move)
ET.seal = { hp: 260, spd: 0, dmg: 0, r: 10, xp: 0, sc: 1, still: true, eye: '#c0f0ff', burst: ['#c0f0ff', '#ffffff', '#5aa0d0'] };
ET.pod = { hp: 40, spd: 0, dmg: 0, r: 7, xp: 0, sc: 1, still: true, eye: '#ff80ff', burst: ['#ff80d0', '#ffd0f0', '#80ff80'] };
ET.rootgrip = { hp: 70, spd: 0, dmg: 0, r: 8, xp: 0, sc: 1, still: true, eye: '#80ff60', burst: ['#6a4a20', '#a0e060', '#3a2a10'] };
ET.crack.still = true;
ENEMY_SPR.seal = withVariants(recolor(ENEMY_SPR.crack.frames, -75, 0.9, 1.5));
ENEMY_SPR.pod = (function () {
  function pf(f) { return sprite(['...gg...', '..gPPg..', '.gPpWPg.', 'gPpPPpPg', 'gPPpPPPg', '.gPPpPg.', '..gggg..', '.g.gg.g.'], { g: '#2a6a30', P: f ? '#ff90e0' : '#e060c0', p: f ? '#ffd0f8' : '#ff90e0', W: '#ffffff' }); }
  return withVariants([pf(0), pf(1)]);
})();
ENEMY_SPR.rootgrip = (function () {
  function rf(f) { return sprite(f ? ['b..b..b.', '.bb.bb..', 'bBbbBbb.', '.bBBBb..', 'bbBgBbbb', '.bbbbbb.', 'b.b..b.b', '........'] : ['.b..b..b', '..bb.bb.', '.bbBbbBb', '..bBBBb.', 'bbbBgBbb', '.bbbbbb.', 'b.b..b.b', '........'], { b: '#6a4a24', B: '#9a7038', g: '#80ff60' }); }
  return withVariants([rf(0), rf(1)]);
})();
ET.shade = { hp: 48, spd: 46, dmg: 9, r: 5, xp: 6, eye: '#ff40ff', burst: ['#5a2a8a', '#c080ff', '#ffffff'] };
DASH.shade = { tele: 0.5, dash: 0.32, mult: 5, rest: 0.6, range: 140, cd: [1.6, 2.8] };
ENEMY_SPR.shade = withVariants(recolor(PLAYER.frames, 40, 0.5, 0.4));
// new quest bosses
ENEMY_SPR.mirrorshade = rcSet('prism', 60, 0.35, 1.05);
ENEMY_SPR.frostwyrm = rcSet('cinderdrake', 195, 0.75, 1.25);
ENEMY_SPR.drownedking = rcSet('leviathan', -110, 0.9, 1.0);
ENEMY_SPR.elderroot = rcSet('spore', 140, 0.8, 0.85);
ENEMY_SPR.forgetitan = rcSet('golem', 0, 1.2, 1.0);
ENEMY_SPR.starvedmaw = rcSet('boss', 60, 1.2, 0.85);
ET.mirrorshade = { hp: 2400, spd: 24, dmg: 14, r: 12, xp: 0, eye: '#e0d0ff', burst: ['#d0c8ff', '#ffffff', '#8070c0'] };
ET.frostwyrm = { hp: 4200, spd: 26, dmg: 20, r: 12, xp: 0, eye: '#ffffff', burst: ['#a0e0ff', '#ffffff', '#4080c0'] };
ET.drownedking = { hp: 4400, spd: 28, dmg: 20, r: 12, xp: 0, eye: '#ffe060', burst: ['#60c090', '#ffe080', '#205040'] };
ET.elderroot = { hp: 4600, spd: 11, dmg: 18, r: 13, xp: 0, eye: '#80ff60', burst: ['#6a8a30', '#c0f080', '#3a2a10'] };
ET.forgetitan = { hp: 5200, spd: 16, dmg: 24, r: 14, xp: 0, sc: 2.5, eye: '#ffa020', burst: ['#ff8030', '#ffe080', '#40302a'] };
ET.starvedmaw = { hp: 6800, spd: 22, dmg: 24, r: 13, xp: 0, sc: 1.25, eye: '#ff4040', burst: ['#c02040', '#ff90a0', '#200810'] };
BOSSDEF.mirrorshade = { name: 'MIRROR SHADE', bar: '#a898e8', col: '#e0d8ff' };
BOSSDEF.frostwyrm = { name: 'FROST WYRM', bar: '#60b8f0', col: '#c8f0ff' };
BOSSDEF.drownedking = { name: 'THE DROWNED KING', bar: '#40b080', col: '#c0f0d0' };
BOSSDEF.elderroot = { name: 'ELDER ROOT', bar: '#70b030', col: '#d0f0a0' };
BOSSDEF.forgetitan = { name: 'FORGE TITAN', bar: '#f07020', col: '#ffd0a0' };
BOSSDEF.starvedmaw = { name: 'THE STARVED MAW', bar: '#d02040', col: '#ffa0b0' };

// ---- tiles, rock and decorations per new zone
function tileSetX(P) {
  var a = tileSet(P);
  a.forEach(function (c, q) {
    var x = c.getContext('2d'), k;
    if (P.fx2 === 'ice' && q % 3 === 0) { for (k = 0; k < 7; k++) { x.fillStyle = k % 2 ? '#d8f4ff' : '#9cc8e0'; x.fillRect(Math.floor(hash(q, k + 70) * 14), Math.floor(hash(k + 70, q) * 15), 2, 1); } }
    if (P.fx2 === 'ruin' && q % 2 === 0) { x.fillStyle = P.lo; for (k = 0; k < 16; k += 8) x.fillRect(0, k, 16, 1); x.fillRect(q % 4 === 0 ? 4 : 11, 0, 1, 8); x.fillRect(q % 4 === 0 ? 12 : 3, 8, 1, 8); }
    if (P.fx2 === 'root' && q % 3 === 1) { var rx = 2 + Math.floor(hash(q, 5) * 10), ry = 0; while (ry < 16) { x.fillStyle = '#3a2a16'; x.fillRect(rx, ry, 2, 1); ry++; rx = clamp(rx + Math.floor(hash(q + 3, ry) * 3) - 1, 0, 14); } }
    if (P.fx2 === 'ember' && q % 3 === 2) { var ex = 2 + Math.floor(hash(q, 9) * 11), ey = 0; while (ey < 16) { x.fillStyle = hash(ex, ey + q) < 0.3 ? '#ff8a20' : '#8a2a0c'; x.fillRect(ex, ey, 1, 1); ey++; ex = clamp(ex + Math.floor(hash(q + 9, ey) * 3) - 1, 0, 15); } }
    if (P.fx2 === 'star' && q % 2 === 0) { for (k = 0; k < 3; k++) { x.fillStyle = k ? '#7a60b0' : '#e0d0ff'; x.fillRect(Math.floor(hash(q, k + 40) * 15), Math.floor(hash(k + 40, q) * 15), 1, 1); } }
  });
  return a;
}
function rockPalU(P) { var o = {}; for (var f in P) o[f] = Array.isArray(P[f]) ? P[f].map(hexU32) : hexU32(P[f]); return o; }
var MROCK = {
  frost: { base: '#0a1220', sp: '#122034', e2: '#142438', edge: '#2c5478', rim: '#b8e4ff', face: ['#3a5c7c', '#30506e', '#284460', '#203850'], acc: '#e0f6ff' },
  sunk: { base: '#06141a', sp: '#0c2026', e2: '#0e2228', edge: '#24504c', rim: '#78c8b0', face: ['#2a4c48', '#24423e', '#1e3834', '#182e2a'], acc: '#60f0d0' },
  root: { base: '#0c1208', sp: '#141e0e', e2: '#162210', edge: '#34502a', rim: '#8ab860', face: ['#3a4a28', '#324024', '#2a361e', '#222c18'], acc: '#c0ff70' },
  forge: { base: '#100604', sp: '#1a0a06', e2: '#1c0c08', edge: '#40201a', rim: '#ff8a40', face: ['#3a2420', '#30201c', '#281a16', '#201410'], acc: '#ffb040' },
  star: { base: '#0a0614', sp: '#140c22', e2: '#160e26', edge: '#38285a', rim: '#b090f0', face: ['#30244c', '#2a2042', '#221a38', '#1c162e'], acc: '#ffe090' }
};
var MPAL = {
  frost: { mid: '#4a6a8a', lo: '#14243a', hi: '#a8d0f0', sh: '#2a4460' }, sunk: { mid: '#3a5a50', lo: '#0c1e1a', hi: '#6a9a88', sh: '#22403a' },
  root: { mid: '#4a5a30', lo: '#141a0c', hi: '#7a9a50', sh: '#2a3818' }, forge: { mid: '#3a2a26', lo: '#100806', hi: '#6a4a40', sh: '#22140f' }, star: { mid: '#3a2c5a', lo: '#0e0a1a', hi: '#6a58a0', sh: '#221a3a' }
};
DECO.snow = sprite(['...wwww...', '.wwWWWWww.', 'wWWWWWWWWw', '.wwwwwwww.'], { w: '#a8c8e0', W: '#eaf8ff' });
DECO.coral = [sprite(['c..c..c', 'cc.c.cc', '.ccccc.', '..ccc..', '...c...', '..ccc..'], { c: '#ff7090' }), sprite(['.y...y.', 'yy.y.yy', '.yyyyy.', '..yyy..', '..yyy..'], { y: '#ffc040' })];
DECO.column = sprite(['kkkkkk', 'kSSSsk', '.SSSs.', '.SSSs.', '.SsSs.', '.SSSs.', '.SSsS.', '.SSSs.', 'kSSSsk', 'kkkkkk'], { k: '#2a4a44', S: '#7aa49a', s: '#4a7068' });
DECO.shell = sprite(['.pp.', 'pPPp', 'pPwp', '.pp.'], { p: '#d08aa0', P: '#ffc0d0', w: '#ffffff' });
DECO.fern = sprite(['g...g...g', '.g..g..g.', '..g.g.g..', 'g..ggg..g', '.gg.g.gg.', '...ggg...', '....g....'], { g: '#5aa040' });
DECO.flower = [sprite(['.p.', 'pYp', '.p.', '.g.', 'gg.'], { p: '#ff80c0', Y: '#ffff80', g: '#40a040' }), sprite(['.b.', 'bWb', '.b.', '.g.', '.gg'], { b: '#60c0ff', W: '#ffffff', g: '#40a040' })];
DECO.anvil = sprite(['kkkkkkkkk.', 'kAAAAAAAAk', '.kAAAAAak.', '...kAAk...', '...kAAk...', '..kAAAAk..', '.kkkkkkkk.'], { k: '#1a1414', A: '#5a5a66', a: '#3a3a44' });
DECO.ingot = sprite(['.oooo.', 'oYYYYo', 'oooooo'], { o: '#c06020', Y: '#ffb040' });
DECO.mote = sprite(['.y.', 'yWy', '.y.'], { y: '#c0a0ff', W: '#ffffff' });
DECO.starc = tallCrystal('#8060d0', '#e0d0ff');
DECO.icec = tallCrystal('#70b8e0', '#e8f8ff');
DECO.goldc = tallCrystal('#d0a030', '#fff0a0');


// ---- map definitions: hub + four quest zones per map
ENEMY_SPR.forgetitan = withVariants(ENEMY_SPR.golem.frames.map(function (f) {
  var o = mk(f.width, f.height), x = o.getContext('2d'); x.drawImage(f, 0, 0);
  var im = x.getImageData(0, 0, o.width, o.height), d = im.data;
  for (var i = 0; i < d.length; i += 4) { if (!d[i + 3]) continue; var l = (d[i] + d[i + 1] + d[i + 2]) / 765; if (d[i] > 200 && d[i + 2] < 80) continue; d[i] = Math.round(30 + l * 150); d[i + 1] = Math.round(16 + l * 70); d[i + 2] = Math.round(14 + l * 50); }
  x.putImageData(im, 0, 0);
  x.fillStyle = '#ff7a20'; x.fillRect(4, 9, 6, 1); x.fillRect(6, 6, 1, 5); return o;
}));
var QZONE = {};
function mons(o) { return o; }
var MCFG = {
  frost: { hub: 'Rime Gate', tiles: ['#262a38', '#2a2e3e', '#222634', '#3c4256', '#181b26', 'ice'], light: 'ice', deco: function (P) { return [[0.38, P.rocks], [0.3, DECO.icec, 'ice', 18], [0.2, DECO.snow, null, 0, true], [0.12, DECO.bones]]; },
    haz: [['ice', 7]], mons: { icebat: [3, 0], frostslime: [2.2, 20], shardspider: [1.4, 80], snowboar: [0.6, 160], icemage: [0.8, 140] },
    waves: ['icebat', 'frostslime', 'shardspider', 'icebat', 'snowboar', 'icemage', 'shardspider', 'snowboar', 'icemage'],
    z: [['Frozen Falls', 'seals', [2, 8, 22], '#4a80b0', 96, 2, 'sine', 'triangle', ['#2a3a4e', '#2e4054', '#263446', '#4a6680', '#1a2634']],
      ['Hail Gallery', 'hail', [4, 6, 18], '#6a80a8', 104, -2, 'triangle', 'square', ['#2c3444', '#30384a', '#283040', '#56627a', '#1c2230']],
      ['Mirror Lake', 'mirror', [3, 4, 20], '#5a70c8', 84, 5, 'sine', 'sine', ['#1e2c40', '#22324a', '#1a2838', '#3e5a7a', '#121c2a']],
      ['Glacier Heart', 'wyrm', [1, 10, 24], '#3aa0d8', 110, 7, 'square', 'triangle', ['#243850', '#284058', '#203248', '#4a7090', '#162436']]] },
  sunk: { hub: 'Sanctum Steps', tiles: ['#1c2a2a', '#1f2e2e', '#192626', '#2e4442', '#111c1c', 'ruin'], light: 'teal', deco: function (P) { return [[0.3, P.rocks], [0.22, DECO.column], [0.2, DECO.coral, 'mag', 12], [0.15, DECO.algae, 'teal', 13], [0.13, DECO.shell]]; },
    haz: [['current', 5], ['pool', 3]], mons: { murkeel: [2.6, 0], drownling: [1.6, 30], bubjelly: [1.6, 60], barnacle: [1.1, 120], siren: [0.8, 150] },
    waves: ['murkeel', 'bubjelly', 'drownling', 'barnacle', 'murkeel', 'siren', 'bubjelly', 'barnacle', 'siren'],
    z: [['Tide Locks', 'locks', [1, 10, 14], '#2a8a80', 82, -2, 'triangle', 'sine', ['#1b3036', '#1e343a', '#182a30', '#2c4e56', '#12222a']],
      ['Kelp Maze', 'kelp', [2, 12, 8], '#3a8a50', 90, 0, 'triangle', 'triangle', ['#1c3020', '#203424', '#182a1c', '#2e4e30', '#101e12']],
      ['Bell Chamber', 'bells', [6, 8, 6], '#a08a40', 76, 3, 'square', 'sine', ['#2a2a1e', '#2e2e22', '#26261a', '#46462e', '#181810']],
      ['Drowned King', 'king', [2, 8, 16], '#3a70a0', 100, -4, 'sine', 'sawtooth', ['#1a2a3a', '#1e3040', '#162432', '#2e4a60', '#0e1a24']]] },
  root: { hub: 'Rootgate', tiles: ['#22261a', '#262a1c', '#1e2216', '#3a422a', '#141810', 'root'], light: 'green', deco: function (P) { return [[0.25, P.rocks], [0.25, DECO.fern, 'green', 10], [0.2, DECO.flower, 'gold', 9], [0.18, DECO.bigmush, 'mag', 20], [0.12, DECO.mush, 'teal', 12]]; },
    haz: [['thorn', 6]], mons: { thornbug: [2.4, 0], sporebat: [2.2, 20], sporeling: [1.6, 0], bramble: [1, 90], mossboar: [0.7, 160] },
    waves: ['sporebat', 'thornbug', 'sporeling', 'bramble', 'mossboar', 'sporebat', 'thornbug', 'mossboar', 'bramble'],
    z: [['Spore Nursery', 'pods', [8, 4, 10], '#a050a0', 96, 3, 'square', 'triangle', ['#2a2232', '#2e2436', '#261e2e', '#463a50', '#18121e']],
      ['Vine Bridges', 'bridges', [4, 9, 3], '#5a8a30', 100, 0, 'triangle', 'square', ['#262c1a', '#2a301c', '#222816', '#40482a', '#161a0e']],
      ['Lantern Grove', 'lanterns', [6, 7, 2], '#a09030', 88, 5, 'sine', 'triangle', ['#28281a', '#2c2c1c', '#242416', '#44442a', '#18180e']],
      ['Elder Root', 'elder', [3, 8, 2], '#4a7a20', 106, -3, 'square', 'sawtooth', ['#20261a', '#242a1c', '#1c2216', '#38402a', '#121610']]] },
  forge: { hub: 'Forge Gate', tiles: ['#241818', '#281a1a', '#201414', '#3c2626', '#160c0c', 'ember'], light: 'orange', deco: function (P) { return [[0.3, P.rocks], [0.2, DECO.anvil], [0.2, DECO.vent, 'red', 18, true, true], [0.15, DECO.ingot, 'orange', 10, true, true], [0.15, DECO.ember, 'red', 9, true, true]]; },
    haz: [['vent', 6]], mons: { emberbat: [2.8, 0], magmite: [2, 20], forgeimp: [1.4, 60], smelter: [0.9, 140], slagboar: [0.8, 160] },
    waves: ['emberbat', 'magmite', 'forgeimp', 'slagboar', 'emberbat', 'smelter', 'forgeimp', 'slagboar', 'smelter'],
    z: [['Slag Channels', 'slag', [18, 4, 2], '#b04018', 108, -4, 'square', 'square', ['#2a1612', '#2e1814', '#261210', '#48261e', '#180a08']],
      ['Anvil Hall', 'anvil', [10, 6, 6], '#808090', 116, -2, 'square', 'sawtooth', ['#22222a', '#26262e', '#1e1e26', '#3c3c48', '#141418']],
      ['Ember Vault', 'embers', [16, 6, 2], '#d08020', 100, 0, 'triangle', 'square', ['#2a2014', '#2e2216', '#261c12', '#483620', '#18120a']],
      ['Forge Titan', 'titan', [22, 3, 2], '#e05010', 120, -5, 'sawtooth', 'square', ['#2c1210', '#301412', '#28100e', '#4e221c', '#1a0808']]] },
  star: { hub: 'Starfall Rim', tiles: ['#1c1828', '#201a2c', '#181424', '#342c48', '#100c18', 'star'], light: 'void', deco: function (P) { return [[0.3, P.rocks], [0.25, DECO.starc, 'void', 20], [0.15, DECO.goldc, 'gold', 16], [0.18, DECO.mote, 'void', 10, false, true], [0.12, DECO.bones]]; },
    haz: [['void', 5]], mons: { voidbat: [2.8, 0], nullslime: [2, 20], starspider: [1.5, 60], gazer: [1, 120], voidmage: [0.9, 150] },
    waves: ['voidbat', 'nullslime', 'starspider', 'gazer', 'voidbat', 'voidmage', 'starspider', 'gazer', 'voidmage'],
    z: [['Echo Shafts', 'echo', [3, 2, 12], '#5a50a0', 86, 0, 'sine', 'triangle', ['#1a1828', '#1e1a2c', '#161424', '#2e2a44', '#0e0c18']],
      ['Void Pockets', 'void', [6, 1, 14], '#7040a0', 80, 3, 'triangle', 'sine', ['#201628', '#24182c', '#1c1224', '#3a2a48', '#120a18']],
      ['Mirror Maw', 'shades', [8, 2, 16], '#a050c0', 112, -2, 'square', 'sawtooth', ['#22182a', '#261a2e', '#1e1426', '#3e2c4a', '#140c1a']],
      ['The Starved Maw', 'maw', [14, 2, 8], '#c03050', 124, -5, 'sawtooth', 'square', ['#26141c', '#2a161e', '#221018', '#462432', '#16080e']]] }
};
function decoList(L) { var tot = 0; L.forEach(function (d) { tot += d[0]; }); var acc = 0; return L.map(function (d) { acc += d[0] / tot; return { p: acc, img: d[1], light: d[2], lr: d[3], flat: d[4], emis: d[5] }; }); }
(function () {
  MAPS.forEach(function (M, mi) {
    if (!mi) return;
    var C = MCFG[M.id], P = { rocks: [makeRock(12, 9, 5 + mi, MPAL[M.id]), makeRock(16, 12, 9 + mi, MPAL[M.id]), makeRock(8, 6, 13 + mi, MPAL[M.id]), makeRock(14, 18, 17 + mi, MPAL[M.id])] };
    var dl = decoList(C.deco(P));
    M.keys = [M.id + '_h', M.id + '1', M.id + '2', M.id + '3', M.id + '4'];
    M.zn = C.z.map(function (z) { return z[0]; });
    M.quests = C.z.map(function (z) { return z[1]; });
    M.keys.forEach(function (k, zi) {
      var zc = zi ? C.z[zi - 1] : null, tl = zc ? zc[8] : C.tiles;
      var bed = M.bed || { bpm: 88, tr: 0, arp: 'triangle', lead: 'square' };
      ZONES[k] = zi ? { name: zc[0], cx: ZDIR[zi][0] * M.D, cy: ZDIR[zi][1] * M.D, tier: 0.3 * mi + zi, dark: zc[2], tint: C.light, map: zc[3], bpm: zc[4], tr: zc[5], arp: zc[6], lead: zc[7], quest: zc[1], zi: zi, mi: mi }
        : { name: C.hub, cx: 0, cy: 0, tier: 0.3 * mi, dark: [3, 3, 8], tint: C.light, map: MROCK[M.id].edge, bpm: bed.bpm, tr: bed.tr, arp: bed.arp, lead: bed.lead, zi: 0, mi: mi };
      var Z = ZONES[k]; Z.deco = dl; Z.mons = C.mons; Z.haz = zi ? C.haz : [[C.haz[0][0], 2]];
      if (zi) QZONE[k] = true;
      TILESZ[k] = tileSetX({ seed: 100 + mi * 13 + zi * 5, base: [tl[0], tl[1], tl[2]], hi: tl[3], lo: tl[4], crack: tl[4], peb: [tl[3], tl[4]], fx2: C.tiles[5], fx: M.id === 'sunk' && zi === 1 ? 'water' : null });
      ROCKPAL[k] = rockPalU(MROCK[M.id]);
      WAVEZ[k] = C.waves;
      var sd = M.seed + zi * 7;
      ZSPEC[k] = zi ? { R: [0, 690, 710, 700, 730][zi], seed: sd, amp: [0.12, 0.07, 0.05], lobes: [[0.12 * (zi % 2 ? 1 : -1), 790, 320], [-1.3 + 0.1 * zi, 750, 290], [1.35 - 0.08 * zi, 730, 280]], pillars: zi === 4 ? 3 : 4 }
        : { R: 540, seed: sd, amp: [0.08, 0.06, 0.04], lobes: [[0.785, 650, 230], [2.356, 630, 220], [3.93, 660, 235], [5.5, 640, 215]], pillars: 3 };
    });
  });
})();
function decoNew(Z, t, n, x, y) {
  for (var i = 0; i < Z.deco.length; i++) { var d = Z.deco[i]; if (t < d.p) { var img = Array.isArray(d.img) ? d.img[n % d.img.length] : d.img; return { img: img, x: x, y: y, light: d.light || null, lr: d.lr, flat: d.flat, emis: d.emis }; } }
  return null;
}
function pickTypeNew(Z) {
  var w = {}, k, tot = 0;
  for (k in Z.mons) { var m = Z.mons[k]; w[k] = T >= m[1] ? m[0] * (1 + T / 900) : 0; tot += w[k]; }
  if (Z.zi === 0) { w[Object.keys(Z.mons)[0]] += 2; tot += 2; }
  var r = Math.random() * tot; for (k in w) { r -= w[k]; if (r <= 0) return k; }
  return Object.keys(Z.mons)[0];
}

// ---- progress (saved): prog[mapId] = [zone1, zone2, zone3, zone4] finished
function progOf(id) { if (!prog || typeof prog !== 'object') prog = {}; var p = prog[id]; if (!p || !p.length || p.length !== 4) p = prog[id] = [false, false, false, false]; return p; }
function mapDoneN(n) { var p = progOf(MAPS[n].id); return p[0] && p[1] && p[2] && p[3]; }
function mapCount(n) { return progOf(MAPS[n].id).filter(function (q) { return q; }).length; }
function mapUnlocked(n) { if (demo || n === 0) return true; if (n === 1 && ach.bossall) return true; return mapDoneN(n - 1); }
function zoneOpenN(zi) { return demo || zi <= 1 || progOf(MAPS[MAPN].id)[zi - 2]; }
function markZone(n, zi) {
  var p = progOf(MAPS[n].id), was = mapDoneN(n), wasNext = n + 1 < MAPS.length ? mapUnlocked(n + 1) : true;
  p[zi - 1] = true; store('prog', prog);
  if (!was && mapDoneN(n) && n + 1 < MAPS.length && !wasNext && mapUnlocked(n + 1)) { addToast('The Maw loosens its grip — NEW MAP: ' + MAPS[n + 1].name + '!', MAPS[n + 1].col, 7); }
}

// ---- generation for the new maps: compact layout, wide hub lanes plus wide shortcuts between neighbouring zones
function genMapN(M) {
  var t0 = performance.now(), D = M.D, zi;
  GN = M.GN; HALF = GN * CELL / 2;
  if (GZ.length !== GN * GN) { GZ = new Uint8Array(GN * GN); MASK = new Uint8Array(GN * GN); }
  GZ.fill(0); MAPINFO = { side: {}, tunnels: {}, lane: {}, genMs: 0, shortcuts: [] }; NX = 0; NY = 0;
  var ctrl = [];
  for (zi = 1; zi < 4; zi++) { var A0 = ZONES[M.keys[zi]], B0 = ZONES[M.keys[zi + 1]]; ctrl[zi] = { x: (A0.cx + B0.cx) / 2 * 1.16, y: (A0.cy + B0.cy) / 2 * 1.16 }; }
  M.keys.forEach(function (k, zi2) {
    var S = ZSPEC[k], Z = ZONES[k], rng = mulberry(S.seed * 9973), gx, gy;
    S.cx = Z.cx; S.cy = Z.cy; S.ao = zi2 === 0 ? 0 : Math.atan2(Z.cy, Z.cx); S.nx = 0; S.ny = 0;
    S.ph = [rng() * 6.28, rng() * 6.28, rng() * 6.28];
    S.C = S.lobes.map(function (l) { var a = S.ao + l[0]; return { x: S.cx + Math.cos(a) * l[1], y: S.cy + Math.sin(a) * l[1], r: l[2], p: rng() * 6.28, a: a }; });
    S.L = []; S.P = [];
    var avoid = zi2 === 0 ? [0, Math.PI / 2, Math.PI, -Math.PI / 2] : [S.ao + Math.PI];
    if (zi2 && ctrl[zi2]) avoid.push(Math.atan2(ctrl[zi2].y - S.cy, ctrl[zi2].x - S.cx));
    if (zi2 > 1 && ctrl[zi2 - 1]) avoid.push(Math.atan2(ctrl[zi2 - 1].y - S.cy, ctrl[zi2 - 1].x - S.cx));
    avoid = avoid.concat(S.C.map(function (c) { return c.a; }));
    for (var t = 0; t < 90 && S.P.length < S.pillars; t++) {
      var a = rng() * 6.283, d = 330 + rng() * (S.R * 0.9 - 330), pr = 34 + rng() * 34, px = S.cx + Math.cos(a) * d, py = S.cy + Math.sin(a) * d;
      if (d < 260 + pr) continue;
      if (zfield(S, px, py, false) < pr + 270) continue;
      var bad = false;
      S.P.forEach(function (q) { if (Math.hypot(q.x - px, q.y - py) < pr + q.r + 300) bad = true; });
      avoid.forEach(function (aa) { var al = Math.cos(aa) * (px - S.cx) + Math.sin(aa) * (py - S.cy), pe = Math.abs(-Math.sin(aa) * (px - S.cx) + Math.cos(aa) * (py - S.cy)); if (al > 0 && pe < pr + 230) bad = true; });
      if (!bad) S.P.push({ x: px, y: py, r: pr, p: rng() * 6.28 });
    }
    var rr = S.R * 1.32 + 60;
    var gx0 = Math.max(0, Math.floor((S.cx - rr + HALF) / CELL)), gx1 = Math.min(GN - 1, Math.floor((S.cx + rr + HALF) / CELL));
    var gy0 = Math.max(0, Math.floor((S.cy - rr + HALF) / CELL)), gy1 = Math.min(GN - 1, Math.floor((S.cy + rr + HALF) / CELL));
    for (gy = gy0; gy <= gy1; gy++) for (gx = gx0; gx <= gx1; gx++) if (zfield(S, cellX(gx), cellX(gy), true) > 0) GZ[gy * GN + gx] = 1;
    S.C.forEach(function (c, ci) {
      blob(c.x, c.y, c.r, S.seed * 10 + ci, 1, false);
      var ux = Math.cos(c.a), uy = Math.sin(c.a), L = Math.hypot(c.x - S.cx, c.y - S.cy), pts = [], f = rng() * 6.28, f2 = rng() * 6.28;
      for (var q = 200; q <= L; q += 6) { var tt = (q - 200) / (L - 200), lat = Math.sin(Math.PI * tt) * 80 * Math.sin(6.283 * tt * 0.9 + f); pts.push([S.cx + ux * q - uy * lat, S.cy + uy * q + ux * lat, 170 + 16 * Math.sin(6.283 * q / 300 + f2), true]); }
      pathCarve(pts);
    });
  });
  // hub lanes: wide (about 540-640), gentle bends, zones 2 and 4 get a fork around a rock island
  var GDN = 760, UE = D - 450;
  for (zi = 1; zi <= 4; zi++) {
    var k = M.keys[zi], ux = ZDIR[zi][0], uy = ZDIR[zi][1], vx = -uy, vy = ux, rng = mulberry(M.seed * 31 + zi), pts = [], alt = [];
    var f1 = rng() * 6.28, f2 = rng() * 6.28, f3 = rng() * 6.28, fork = zi % 2 === 0 ? [1250, 950] : null;
    var sst = function (a) { a = clamp(a, 0, 1); return a * a * (3 - 2 * a); };
    for (var u = 300; u <= UE; u += 6) {
      var bv = sst((u - GDN - 300) / 500) * (1 - sst((u - UE + 600) / 400)) * (95 * Math.sin(6.283 * u / 1900 + f1) + 45 * Math.sin(6.283 * u / 900 + f2));
      var g = Math.abs(u - GDN), hwN = 300 + 22 * Math.sin(6.283 * u / 430 + f3) + 9 * Math.sin(6.283 * u / 170 + f1), hw = 270 + (hwN - 270) * clamp((g - 70) / 260, 0, 1), nz = g > 110;
      if (fork && u > fork[0] && u < fork[0] + fork[1]) {
        var env = Math.pow(Math.sin(Math.PI * (u - fork[0]) / fork[1]), 0.9), hb = hw - 16 * env;
        pts.push([ux * u + vx * (bv - 470 * env), uy * u + vy * (bv - 470 * env), hb, nz]); alt.push([ux * u + vx * (bv + 470 * env), uy * u + vy * (bv + 470 * env), hb, nz]);
      } else pts.push([ux * u + vx * bv, uy * u + vy * bv, hw, nz]);
    }
    pathCarve(pts); pathCarve(alt);
    MAPINFO.tunnels[k] = { x: ux * (GDN + 470), y: uy * (GDN + 470) };
    MAPINFO.lane[k] = { pts: pts.filter(function (q, qi) { return qi % 16 === 0; }).map(function (q) { return [Math.round(q[0]), Math.round(q[1]), Math.round(q[2])]; }), alt: alt.filter(function (q, qi) { return qi % 16 === 0; }).map(function (q) { return [Math.round(q[0]), Math.round(q[1]), Math.round(q[2])]; }) };
  }
  // shortcuts between neighbouring zones (about 400 wide)
  var sc = [];
  for (zi = 1; zi < 4; zi++) {
    var A = ZONES[M.keys[zi]], B = ZONES[M.keys[zi + 1]], Cc = ctrl[zi], rs = mulberry(M.seed * 17 + zi), w1 = rs() * 6.28, sp = [], q2 = 0, px0 = A.cx, py0 = A.cy;
    for (var s = 0; s <= 1.00001; s += 1 / 1400) {
      var x = (1 - s) * (1 - s) * A.cx + 2 * s * (1 - s) * Cc.x + s * s * B.cx, y = (1 - s) * (1 - s) * A.cy + 2 * s * (1 - s) * Cc.y + s * s * B.cy;
      q2 += Math.hypot(x - px0, y - py0); px0 = x; py0 = y;
      sp.push([x, y, 200 + 14 * Math.sin(q2 / 170 + w1) + 6 * Math.sin(q2 / 53), true, s]);
    }
    pathCarve(sp); sc.push({ from: zi, to: zi + 1, pts: sp });
  }
  v14Layout(M, sc);
  finishMap(t0);
  // gates: hub lanes to zones 2-4, and the start of each shortcut (opens with the zone it leads to)
  GATES = [];
  for (zi = 2; zi <= 4; zi++) { var dx = ZDIR[zi][0], dy = ZDIR[zi][1], gs = gateSpan(dx * GDN, dy * GDN, -dy, dx); GATES.push({ zone: M.keys[zi], x: dx * GDN - dy * gs.c, y: dy * GDN + dx * gs.c, w: dx ? 18 : gs.w, h: dx ? gs.w : 18, key: null }); }
  sc.forEach(function (c) {
    var P = c.pts, found = null;
    for (var i = 60; i < P.length - 60 && !found; i += 4) {
      var p = P[i], pn = P[i + 4], tx = pn[0] - p[0], ty = pn[1] - p[1], tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
      var axv = -ty, ayv = tx, ok = true;
      for (var sl = -16; sl <= 16 && ok; sl += 16) {
        var cxs = p[0] + tx * sl, cys = p[1] + ty * sl, run = 0, runs = 0, prevF = false, edgeF = false;
        for (var l = -360; l <= 360; l += 6) { var f = bil(cxs + axv * l, cys + ayv * l) > 0.5; if (f && !prevF) runs++; if (f) run++; if (f && Math.abs(l) > 300) edgeF = true; prevF = f; }
        if (runs !== 1 || edgeF || run * 6 > 470) ok = false;
      }
      if (ok) found = { x: p[0], y: p[1], a: Math.atan2(ayv, axv) };
    }
    if (!found) { var pm = P[Math.floor(P.length * 0.3)], pn2 = P[Math.floor(P.length * 0.3) + 4]; found = { x: pm[0], y: pm[1], a: Math.atan2(pn2[0] - pm[0], -(pn2[1] - pm[1])) }; }
    var gsp = gateSpan(found.x, found.y, Math.cos(found.a), Math.sin(found.a));
    found.x += Math.cos(found.a) * gsp.c; found.y += Math.sin(found.a) * gsp.c;
    GATES.push({ zone: M.keys[c.to], x: found.x, y: found.y, w: gsp.w, h: 18, a: found.a, key: null, short: true });
    MAPINFO.shortcuts.push({ from: M.keys[c.from], to: M.keys[c.to], gate: [Math.round(found.x), Math.round(found.y)], pts: P.filter(function (q, qi) { return qi % 40 === 0; }).map(function (q) { return [Math.round(q[0]), Math.round(q[1])]; }) });
  });
  v14Wings(M);
  placeHazards(M);
  MAPINFO.genMs = Math.round(performance.now() - t0);
}

// ---- v14 maps: per-map layouts, shifting wings, secret rooms, themed hazards, landmarks
var WINGS = [], LMARKS = [], V14P = [], v14Arrow = null, chestArr = [];
var V14 = {
  frost: { style: 'arena', haz: 'icefall', lm: 'crystal', tint: 'cyan', col: '#bfe8ff', shift: 'Frozen walls crack apart' },
  sunk: { style: 'rooms', haz: 'geyser', lm: 'statue', tint: 'teal', col: '#7fe0d0', shift: 'Sunken walls give way to the tide' },
  root: { style: 'chokes', haz: 'spikes', lm: 'heart', tint: 'green', col: '#b8e878', shift: 'The roots pull back' },
  forge: { style: 'halls', haz: 'crusher', lm: 'anvil', tint: 'orange', col: '#ffb060', shift: 'A forge wall grinds open' },
  star: { style: 'orbits', haz: 'collapse', lm: 'star', tint: 'void', col: '#c8a0ff', shift: 'The void folds open a new hollow' }
};
function v14Cfg() { return MAPN ? V14[MAPS[MAPN].id] || V14.frost : null; }
function v14Cells(x, y, r, fn) {
  var gx0 = Math.max(1, Math.floor((x - r + HALF) / CELL)), gx1 = Math.min(GN - 2, Math.floor((x + r + HALF) / CELL));
  var gy0 = Math.max(1, Math.floor((y - r + HALF) / CELL)), gy1 = Math.min(GN - 2, Math.floor((y + r + HALF) / CELL));
  for (var gy = gy0; gy <= gy1; gy++) for (var gx = gx0; gx <= gx1; gx++) fn(gy * GN + gx, cellX(gx) - x, cellX(gy) - y);
}
function v14Prot(x, y) { for (var i = 0; i < V14P.length; i++) { var p = V14P[i], dx = x - p[0], dy = y - p[1]; if (dx * dx + dy * dy < p[2] * p[2]) return true; } return false; }
function v14Fill(x, y, r, sq) { if (v14Prot(x, y)) return; v14Cells(x, y, r, function (i, dx, dy) { if (sq || dx * dx + dy * dy < r * r) GZ[i] = 0; }); }
function v14Floor(x, y, r) { var ok = true; v14Cells(x, y, r, function (i) { if (GZ[i] === 0) ok = false; }); return ok; }
// a wall along a polyline: every floor run it crosses keeps a doorway (one per ~520 units), so nothing is cut off
function v14Wall(pts, th, gap) {
  var step = 8, P = [], i, j;
  for (i = 0; i < pts.length - 1; i++) { var a = pts[i], b2 = pts[i + 1], L = Math.hypot(b2[0] - a[0], b2[1] - a[1]), n = Math.max(1, Math.round(L / step)); for (j = 0; j < n; j++) P.push([a[0] + (b2[0] - a[0]) * j / n, a[1] + (b2[1] - a[1]) * j / n]); }
  var runs = [], cur = null;
  for (i = 0; i < P.length; i++) { var c = cellOf(P[i][0], P[i][1]), f = c >= 0 && GZ[c] !== 0; if (f) { if (!cur) cur = []; cur.push(P[i]); } else if (cur) { runs.push(cur); cur = null; } }
  if (cur) runs.push(cur);
  runs.forEach(function (run) {
    var L = run.length * step; if (L < gap + 90) return;
    var ng = Math.max(1, Math.round(L / 520));
    for (var q = 0; q < run.length; q++) {
      var s = q * step, inGap = false;
      for (var g = 0; g < ng; g++) if (Math.abs(s - (g + 0.5) / ng * L) < gap / 2) inGap = true;
      if (!inGap) v14Fill(run[q][0], run[q][1], th / 2);
    }
  });
}
function v14Ring(x, y, r) { var p = []; for (var a = 0; a <= 6.2832 + 0.001; a += 0.02) p.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); return p; }
function v14Layout(M, sc) {
  var C = V14[M.id] || V14.frost, rng = mulberry(M.seed * 13 + 5), zi, k, Z, i;
  V14P = [[0, 0, 360]];
  M.keys.forEach(function (k2, z2) { if (z2) V14P.push([ZONES[k2].cx, ZONES[k2].cy, 330]); });
  for (zi = 1; zi <= 4; zi++) V14P.push([ZDIR[zi][0] * 760, ZDIR[zi][1] * 760, 300]);
  sc.forEach(function (c) { c.pts.forEach(function (p, pi) { if (pi % 30 === 0) V14P.push([p[0], p[1], 250]); }); });
  for (zi = 1; zi <= 4; zi++) {
    k = M.keys[zi]; Z = ZONES[k]; var ao = Math.atan2(Z.cy, Z.cx), ux = Math.cos(ao), uy = Math.sin(ao);
    if (C.style === 'arena') {
      stamp(Z.cx, Z.cy, 540, true, 1);
      for (i = 0; i < 120; i++) { var a = rng() * 6.283, rr = 560 + rng() * 460, px = Z.cx + Math.cos(a) * rr, py = Z.cy + Math.sin(a) * rr, pr = 26 + rng() * 18; if (v14Floor(px, py, pr + 70)) v14Fill(px, py, pr); }
    } else if (C.style === 'rooms') {
      [-1.25, 0, 1.25].forEach(function (da) {
        var a = ao + da, cx = Z.cx + Math.cos(a) * 560, cy = Z.cy + Math.sin(a) * 560, h = 170 + rng() * 30;
        v14Wall([[cx - h, cy - h], [cx + h, cy - h], [cx + h, cy + h], [cx - h, cy + h], [cx - h, cy - h]], 26, 130);
      });
    } else if (C.style === 'chokes') {
      v14Wall(v14Ring(Z.cx, Z.cy, 470), 36, 150);
      var dx = ZDIR[zi][0], dy = ZDIR[zi][1];
      [1300, 1850].forEach(function (u) { v14Wall([[dx * u + dy * 820, dy * u - dx * 820], [dx * u - dy * 820, dy * u + dx * 820]], 44, 170); });
    } else if (C.style === 'halls') {
      for (var gy = -1000; gy <= 1000; gy += 190) for (var gx = -1000; gx <= 1000; gx += 190) {
        var d = Math.hypot(gx, gy); if (d < 400 || d > 920) continue;
        var qx = Z.cx + gx, qy = Z.cy + gy; if (v14Floor(qx, qy, 90)) v14Fill(qx, qy, 26, true);
      }
      var wx = Z.cx + ux * 330, wy = Z.cy + uy * 330;
      v14Wall([[wx - uy * 900, wy + ux * 900], [wx + uy * 900, wy - ux * 900]], 30, 170);
    } else if (C.style === 'orbits') {
      v14Wall(v14Ring(Z.cx, Z.cy, 430), 30, 140);
      v14Wall(v14Ring(Z.cx, Z.cy, 830), 30, 150);
    }
  }
  if (C.style === 'arena') stamp(0, 0, 440, true, 1);
  if (C.style === 'rooms') [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(function (s) { var cx = s[0] * 450, cy = s[1] * 450, h = 140; v14Wall([[cx - h, cy - h], [cx + h, cy - h], [cx + h, cy + h], [cx - h, cy + h], [cx - h, cy - h]], 24, 120); });
  if (C.style === 'orbits') for (i = 0; i < 30; i++) { var a2 = rng() * 6.283, r2 = 420 + rng() * 220, ax = Math.cos(a2) * r2, ay = Math.sin(a2) * r2, ar = 34 + rng() * 34; if (v14Floor(ax, ay, ar + 80)) v14Fill(ax, ay, ar); }
  if (C.style === 'halls') for (i = 0; i < 8; i++) { var a3 = i / 8 * 6.283 + 0.39, hx = Math.cos(a3) * 420, hy = Math.sin(a3) * 420; if (v14Floor(hx, hy, 80)) v14Fill(hx, hy, 24, true); }
}
// wings: closed areas carved beyond the outer walls (GZ 16+); they join the map when the cave shifts or a secret is found
function v14Wing(M, zi, kind, angs, R, hw, dist) {
  var k = M.keys[zi], Z = ZONES[k], ao = zi ? Math.atan2(Z.cy, Z.cx) : 0, code = 16 + WINGS.length;
  for (var t = 0; t < angs.length; t++) {
    var a = ao + angs[t], dx = Math.cos(a), dy = Math.sin(a), rl = -1, r;
    for (r = 150; r < 2000; r += 6) { var c = cellOf(Z.cx + dx * r, Z.cy + dy * r); if (c >= 0 && MASK[c] && GZ[c] === 1 + zi) rl = r; }
    if (rl < 0) continue;
    var W = { x: Z.cx + dx * rl, y: Z.cy + dy * rl }, Rc = { x: W.x + dx * dist, y: W.y + dy * dist }, ok = Math.abs(Rc.x) < HALF - R - 120 && Math.abs(Rc.y) < HALF - R - 120;
    for (var oy = -R - 70; oy <= R + 70 && ok; oy += 16) for (var ox = -R - 70; ox <= R + 70 && ok; ox += 16) { if (ox * ox + oy * oy > (R + 70) * (R + 70)) continue; var cc = cellOf(Rc.x + ox, Rc.y + oy); if (cc < 0 || GZ[cc] !== 0) ok = false; }
    for (var pq = 40; pq < dist && ok; pq += 8) for (var pl = -hw - 50; pl <= hw + 50 && ok; pl += 12) { var c2 = cellOf(W.x + dx * pq - dy * pl, W.y + dy * pq + dx * pl); if (c2 < 0 || GZ[c2] !== 0) ok = false; }
    if (!ok) continue;
    blob(Rc.x, Rc.y, R, M.seed + code * 7, code, true);
    for (var s = -24; s <= dist; s += 6) stamp(W.x + dx * s, W.y + dy * s, hw, true, code);
    var w = { i: WINGS.length, code: code, k: k, zi: zi, kind: kind, x: Rc.x, y: Rc.y, r: R, mx: W.x - dx * 12, my: W.y - dy * 12, a: a, open: false, warn: 0, box: [Math.min(W.x, Rc.x) - R - 90, Math.min(W.y, Rc.y) - R - 90, Math.max(W.x, Rc.x) + R + 90, Math.max(W.y, Rc.y) + R + 90], mouths: [] };
    w.mouths.push({ x: w.mx, y: w.my });
    WINGS.push(w); return w;
  }
  return null;
}
// a secret tunnel from the hub to zone 1 (always open, so no gate is skipped)
function v14Tunnel(M) {
  var Z1 = ZONES[M.keys[1]], code = 16 + WINGS.length;
  var tries = [[5.5, 1], [3.93, -1], [5.2, 1], [4.2, -1]];
  for (var t = 0; t < tries.length; t++) {
    var a = tries[t][0], sg = tries[t][1], rl = -1, r;
    for (r = 100; r < 1100; r += 6) { var c = cellOf(Math.cos(a) * r, Math.sin(a) * r); if (c >= 0 && MASK[c] && GZ[c] === 1) rl = r; else if (rl > 0 && c >= 0 && GZ[c] === 0) break; }
    if (rl < 0) continue;
    var P = { x: Math.cos(a) * rl, y: Math.sin(a) * rl };
    for (var off = 350; off <= 650; off += 100) {
      var Tg = { x: Z1.cx + sg * off, y: Z1.cy + 380 }, L = Math.hypot(Tg.x - P.x, Tg.y - P.y), ux = (Tg.x - P.x) / L, uy = (Tg.y - P.y) / L, tr = [], prev = true, ok = true, rock = 0;
      for (var s = 0; s <= L; s += 6) {
        var cc = cellOf(P.x + ux * s, P.y + uy * s), f = cc >= 0 && MASK[cc] === 1;
        if (cc < 0) { ok = false; break; }
        if (f && GZ[cc] !== 1 && GZ[cc] !== 2) { ok = false; break; }
        if (!f) { rock += 6; for (var pl = -100; pl <= 100; pl += 20) { var c3 = cellOf(P.x + ux * s - uy * pl, P.y + uy * s + ux * pl); if (c3 < 0 || GZ[c3] >= 6) ok = false; } }
        if (f !== prev) tr.push({ s: s, f: f }); prev = f;
      }
      if (!ok || tr.length !== 2 || rock < 500 || tr[1].s - tr[0].s < 500) continue;
      var e0 = cellOf(P.x + ux * (tr[1].s + 30), P.y + uy * (tr[1].s + 30)); if (e0 < 0 || GZ[e0] !== 2) continue;
      for (var s2 = tr[0].s - 20; s2 <= tr[1].s + 20; s2 += 6) stamp(P.x + ux * s2, P.y + uy * s2, 46, true, code);
      var A = { x: P.x + ux * (tr[0].s - 12), y: P.y + uy * (tr[0].s - 12) }, B = { x: P.x + ux * (tr[1].s + 12), y: P.y + uy * (tr[1].s + 12) }, mid = (tr[0].s + tr[1].s) / 2;
      var w = { i: WINGS.length, code: code, k: M.keys[0], zi: 0, kind: 'tunnel', x: P.x + ux * mid, y: P.y + uy * mid, r: 46, mx: A.x, my: A.y, a: Math.atan2(uy, ux), open: false, warn: 0, box: [Math.min(A.x, B.x) - 120, Math.min(A.y, B.y) - 120, Math.max(A.x, B.x) + 120, Math.max(A.y, B.y) + 120], mouths: [A, B] };
      WINGS.push(w); return w;
    }
  }
  return null;
}
function v14Wings(M) {
  WINGS = []; LMARKS = [];
  var C = V14[M.id] || V14.frost, zi;
  for (zi = 1; zi <= 4; zi++) { var w = v14Wing(M, zi, 'shift', [0, 0.45, -0.45, 0.8, -0.8, 1.1, -1.1], 310, 88, 420); if (w) { w.at = [0, 0.22, 0.6, 0.4, 0.8][zi]; LMARKS.push({ x: w.x, y: w.y - 30, t: C.lm, w: w.i }); } }
  var nsec = 0; [2, 3, 1, 4].forEach(function (z) { if (nsec < 2 && v14Wing(M, z, 'secret', [1.7, -1.7, 2.0, -2.0, 1.4, -1.4, 2.3, -2.3, 2.6, -2.6], 150, 50, 250)) nsec++; });
  v14Tunnel(M);
  // hub landmark on open floor near the spawn
  var rng = mulberry(M.seed * 3 + 1);
  for (var t = 0; t < 200; t++) { var a = rng() * 6.283, r = 200 + rng() * 200, x = Math.cos(a) * r, y = Math.sin(a) * r; if (clearAt(x, y) >= 70 && !nearGate(x, y, 120)) { LMARKS.push({ x: x, y: y, t: C.lm, w: -1 }); break; } }
  for (zi = 1; zi <= 4; zi++) { var Zl = ZONES[M.keys[zi]]; for (var t2 = 0; t2 < 200; t2++) { var a2 = rng() * 6.283, r2 = 380 + rng() * 300, x2 = Zl.cx + Math.cos(a2) * r2, y2 = Zl.cy + Math.sin(a2) * r2; if (layoutZone(x2, y2) === M.keys[zi] && clearAt(x2, y2) >= 70 && !nearGate(x2, y2, 160)) { LMARKS.push({ x: x2, y: y2, t: C.lm, w: -1 }); break; } } }
}
function wingMask(w, on) {
  var gx0 = Math.max(0, Math.floor((w.box[0] + HALF) / CELL)), gx1 = Math.min(GN - 1, Math.floor((w.box[2] + HALF) / CELL));
  var gy0 = Math.max(0, Math.floor((w.box[1] + HALF) / CELL)), gy1 = Math.min(GN - 1, Math.floor((w.box[3] + HALF) / CELL));
  for (var gy = gy0; gy <= gy1; gy++) for (var gx = gx0; gx <= gx1; gx++) { var i = gy * GN + gx; if (GZ[i] === w.code) MASK[i] = on ? 1 : 0; }
}
function v14Reset() {
  var any = false;
  WINGS.forEach(function (w) { if (w.open) { w.open = false; wingMask(w, 0); any = true; } w.warn = 0; w.src = null; });
  if (any) { EDT = edtOf(MASK); chunkCache.clear(); mmSig = ''; }
  v14Arrow = null;
  WINGS.forEach(function (w) { if (w.kind === 'shift') return; w.mouths.forEach(function (m) { var e = spawnEnemy('crack', m.x, m.y, true); if (e) { e.hp = e.maxHp = 60; e.wing = w.i; } }); });
}
function openWing(i) {
  var w = WINGS[i]; if (!w || w.open) return;
  w.open = true; w.warn = 0; wingMask(w, 1); EDT = edtOf(MASK); chunkCache.clear(); mmSig = '';
  var C = v14Cfg() || V14.frost;
  enemies.forEach(function (e) { if (e.wing === i && !e.dead) { e.dead = true; burst(e.x, e.y, ET[e.type].burst, 12, 60, true); } });
  w.mouths.forEach(function (m) { burst(m.x, m.y, [C.col, '#ffffff', '#8a8098'], 26, 90, true); });
  shake = Math.max(shake, w.kind === 'shift' ? 6 : 4);
  if (w.kind === 'shift') {
    banner = { text: 'THE CAVE SHIFTS', life: 3, big: true }; addToast(C.shift + ' in ' + ZONES[w.k].name + '. Follow the arrow.', C.col, 5); sfx('boom');
    items.push({ kind: 'chest', x: w.x, y: w.y + 20, ph: 0 });
    for (var g = 0; g < 8; g++) dropShard(w.x + rand(-60, 60), w.y + rand(-40, 60), 4);
  } else {
    award('secret');
    banner = { text: w.kind === 'tunnel' ? 'A SECRET PASSAGE!' : 'A SECRET ROOM!', life: 3, big: true }; addToast(w.kind === 'tunnel' ? 'The wall crumbles into a hidden tunnel.' : 'The wall crumbles... treasure glows within.', '#d8b0ff', 4.5); sfx('level');
    items.push({ kind: 'chest', rare: w.kind !== 'tunnel', x: w.x, y: w.y, ph: 0 });
    if (w.kind === 'secret') shards.push({ x: w.x + 18, y: w.y + 10, v: 0, heart: true, att: false, spd: 0, ph: 0 });
  }
  v14Arrow = { x: w.x, y: w.y, t: 8, c: C.col };
}
function v14QuestWon(zi) { WINGS.forEach(function (w) { if (w.kind === 'shift' && w.zi === zi && !w.open && !w.warn) { w.warn = 3; w.src = 'quest'; } }); }
function v14Update(dt) {
  var C = v14Cfg(); if (!C) return;
  WINGS.forEach(function (w) {
    if (w.kind !== 'shift' || w.open) return;
    if (!w.warn && elapsed >= w.at * GOAL - 5) { w.warn = 5; w.src = 'time'; }
    if (w.warn > 0) {
      var w0 = w.warn; w.warn -= dt;
      if (w0 >= 4.99 || (w.src === 'quest' && w0 >= 2.99)) addToast('The cave rumbles... a wall is shifting in ' + ZONES[w.k].name + '.', C.col, 4);
      if (Math.floor(w0) !== Math.floor(w.warn)) shake = Math.max(shake, 1.5);
      if (w.warn <= 0) openWing(w.i);
    }
  });
  if (v14Arrow) { v14Arrow.t -= dt; if (v14Arrow.t <= 0 || Math.hypot(player.x - v14Arrow.x, player.y - v14Arrow.y) < 90) v14Arrow = null; else if (!qActive) qArrows.push({ x: v14Arrow.x, y: v14Arrow.y, c: v14Arrow.c }); }
  v14Haz(dt);
}

// themed hazards: telegraphed, hurt monsters too, respect reduce motion
function v14HazPlace(M) {
  var C = V14[M.id] || V14.frost, rng = mulberry(M.seed * 11 + 9), t = C.haz;
  M.keys.forEach(function (k, zi) {
    var Z = ZONES[k], n = zi ? 4 : 1, made = 0;
    for (var tr = 0; tr < 500 && made < n; tr++) {
      var a = rng() * 6.283, rr = zi ? 320 + rng() * 700 : 330 + rng() * 260, x = Z.cx + Math.cos(a) * rr, y = Z.cy + Math.sin(a) * rr;
      var r = t === 'crusher' ? 24 : t === 'collapse' ? 46 : t === 'spikes' ? 30 : t === 'geyser' ? 32 : 30;
      if (layoutZone(x, y) !== k || clearAt(x, y) < r + 26 || Math.hypot(x - Z.cx, y - Z.cy) < 300 + r || nearGate(x, y, 200 + r)) continue;
      var bad = false; hazards.forEach(function (h) { if (Math.hypot(h.x - x, h.y - y) < h.r + r + 80) bad = true; }); LMARKS.forEach(function (L) { if (Math.hypot(L.x - x, L.y - y) < r + 90) bad = true; }); if (bad) continue;
      var h = { t: t, x: x, y: y, r: r, k: k, vx: 0, vy: 0, ph: rng() * 6, cv: null, et: 2 + rng() * 3, st: 0, sT: 0, v14: true };
      if (t === 'crusher') {
        var best = null;
        for (var q = 0; q < 8; q++) { var ca = q / 8 * 3.1416, ux = Math.cos(ca), uy = Math.sin(ca), ok = true; for (var s = -150; s <= 150 && ok; s += 12) if (clearAt(x + ux * s, y + uy * s) < 40) ok = false; if (ok) { best = { ux: ux, uy: uy }; break; } }
        if (!best) continue;
        h.ux = best.ux; h.uy = best.uy; h.len = 150; h.r = 150 + 24; h.u = -1; h.dir = 1; h.st = 0; h.sT = 1;
      }
      hazards.push(h); made++;
    }
  });
}
function v14HurtE(x, y, r, dmg, push) {
  for (var i = 0; i < enemies.length; i++) {
    var e = enemies[i]; if (e.dead || e.isBoss || e.qboss || e.q || e.mini || e.wing !== undefined || ET[e.type].still) continue;
    var dx = e.x - x, dy = e.y - y, rr = r + (e.r || 6); if (dx * dx + dy * dy > rr * rr) continue;
    var d = Math.hypot(dx, dy) || 1;
    e.hp -= dmg; e.flash = 0.1; if (push) { e.kx += dx / d * push; e.ky += dy / d * push; }
    if (e.hp <= 0) killEnemy(e);
  }
}
function v14HitP(x, y, r, dmg) { var dx = player.x - x, dy = player.y - y; if (dx * dx + dy * dy < r * r && state === 'play') { damagePlayer(dmg); return true; } return false; }
function v14Haz(dt) {
  for (var i = 0; i < hazards.length; i++) {
    var h = hazards[i]; if (!h.v14) continue;
    var near = Math.abs(h.x - player.x) < 560 && Math.abs(h.y - player.y) < 560;
    if (h.t === 'icefall' || h.t === 'geyser') {
      if (h.st === 0) { if (near) { h.et -= dt; if (h.et <= 0) { h.st = 1; h.sT = h.t === 'icefall' ? 1.3 : 1.2; } } }
      else if (h.st === 1) { h.sT -= dt; if (h.sT <= 0) {
        h.st = 2; h.sT = 0.45;
        v14HitP(h.x, h.y, h.r, (h.t === 'icefall' ? 11 : 9) + T / 45);
        v14HurtE(h.x, h.y, h.r, 45 + T / 5, h.t === 'geyser' ? 60 : 20);
        burst(h.x, h.y, h.t === 'icefall' ? ['#e8f8ff', '#9ad8ff', '#ffffff'] : ['#bff8ff', '#5fd4c8', '#ffffff'], 18, 80, true);
        if (near) { sfx(h.t === 'icefall' ? 'frost' : 'wave'); shake = Math.max(shake, 2); }
      } }
      else { h.sT -= dt; if (h.sT <= 0) { h.st = 0; h.et = 3.2 + Math.random() * 3; } }
    } else if (h.t === 'spikes') {
      if (!near && h.st === 0) continue;
      h.sT -= dt;
      if (h.st === 0 && h.sT <= 0) { h.st = 1; h.sT = 0.85; }
      else if (h.st === 1 && h.sT <= 0) { h.st = 2; h.sT = 1.1; h.hitP = false; h.tick = 0; }
      else if (h.st === 2) {
        h.tick -= dt; if (h.tick <= 0) { h.tick = 0.35; v14HurtE(h.x, h.y, h.r, 18 + T / 10, 0); }
        if (!h.hitP && v14HitP(h.x, h.y, h.r, 8 + T / 50)) h.hitP = true;
        if (h.sT <= 0) { h.st = 0; h.sT = 2.2 + Math.random() * 1.4; }
      }
    } else if (h.t === 'crusher') {
      h.sT -= dt;
      if (h.st === 0) { if (h.sT <= 0) { h.st = 1; h.sT = 1.25; } }
      else { var spd = 2 / 1.25; h.u += h.dir * spd * dt; if (h.u >= 1 || h.u <= -1) { h.u = clamp(h.u, -1, 1); h.dir = -h.dir; h.st = 0; h.sT = 0.9; if (near) { sfx('boom'); shake = Math.max(shake, 1.5); } } }
      var bx = h.x + h.ux * h.u * h.len, by = h.y + h.uy * h.u * h.len;
      h.pT = (h.pT || 0) - dt; if (h.st === 1 && h.pT <= 0 && v14HitP(bx, by, 26, 10 + T / 40)) h.pT = 0.8;
      if (h.st === 1) { h.eT = (h.eT || 0) - dt; if (h.eT <= 0) { h.eT = 0.25; v14HurtE(bx, by, 24, 30 + T / 8, 50); } }
    } else if (h.t === 'collapse') {
      var inP = Math.hypot(player.x - h.x, player.y - h.y) < h.r * 0.85;
      if (h.st === 0) { if (inP) { h.st = 1; h.sT = 0.9; sfx('warn'); } }
      else if (h.st === 1) { h.sT -= dt; if (h.sT <= 0) { h.st = 2; h.sT = 3; h.tick = 0; burst(h.x, h.y, ['#b070ff', '#2a1040', '#ffffff'], 20, 70, true); } }
      else if (h.st === 2) { h.sT -= dt; h.tick -= dt; if (h.tick <= 0) { h.tick = 0.5; v14HitP(h.x, h.y, h.r * 0.9, 7 + T / 60); v14HurtE(h.x, h.y, h.r * 0.9, 25 + T / 10, 0); } if (h.sT <= 0) { h.st = 3; h.sT = 1.5; } }
      else { h.sT -= dt; if (h.sT <= 0) h.st = 0; }
    }
  }
}
function v14DrawHaz(h, cx, cy, lights) {
  var x = Math.round(h.x - cx), y = Math.round(h.y - cy), mo = OPT.motion, blink = mo ? 1 : Math.floor(realT * 10) % 2;
  if (h.t === 'icefall' || h.t === 'geyser') {
    var ice = h.t === 'icefall';
    if (artOn() && ART.applied.environment && artHazIdle(h, x, y, ice)) {} else if (ice) { for (var q = 0; q < 6; q++) { var a = q * 1.05 + h.ph; b.fillStyle = 'rgba(200,236,255,0.35)'; b.fillRect(Math.round(x + Math.cos(a) * h.r * 0.7), Math.round(y + Math.sin(a) * h.r * 0.6), 2, 1); } }
    else { b.fillStyle = 'rgba(20,60,70,0.55)'; b.fillRect(x - 5, y - 3, 11, 7); b.fillStyle = 'rgba(120,220,220,0.6)'; b.fillRect(x - 3, y - 1, 7, 3); }
    if (h.st === 1) {
      var tot = ice ? 1.3 : 1.2, p = clamp(1 - h.sT / tot, 0, 1), rr = Math.max(3, Math.round(h.r * (mo ? 1 : 0.4 + 0.6 * p)));
      b.globalAlpha = 0.25 + 0.35 * p; b.fillStyle = ice ? '#203048' : '#0a3038'; b.beginPath(); b.ellipse(x, y, rr, rr * 0.75, 0, 0, 6.283); b.fill(); b.globalAlpha = 1;
      dotCircle(x, y, h.r, blink ? (ice ? '#e0f6ff' : '#a0fff0') : '#ff8080', 4, 0);
      if (mo) { b.fillStyle = '#ffffff'; b.fillRect(x - Math.round(h.r * p), y + Math.round(h.r * 0.8) + 2, Math.round(2 * h.r * p), 1); }
      if (ice) { var fy = mo ? y - 46 : Math.round(y - 120 * (1 - p)), ICL = artOn() && ART.applied.environment ? efr('haz_icicle') : null; if (ICL) { adraw(ICL, x, fy + 3); artGlowPush(ICL, Math.round(x - ICL.ax), Math.round(fy + 3 - ICL.ay)); } else { b.fillStyle = '#e8f8ff'; b.fillRect(x - 1, fy - 9, 3, 9); b.fillRect(x, fy, 1, 3); b.fillStyle = '#7ec8ff'; b.fillRect(x + 1, fy - 8, 1, 7); } }
      else if (!mo) for (var k = 0; k < 5; k++) { b.fillStyle = '#bff8ff'; b.fillRect(Math.round(x + Math.sin(realT * 9 + k * 2) * h.r * 0.6), Math.round(y + Math.cos(k * 1.7) * h.r * 0.5), 1, 1); }
      lights.push({ x: h.x, y: h.y, r: 12 + 10 * p, tint: ice ? 'cyan' : 'teal', small: true });
    } else if (h.st === 2) {
      b.fillStyle = ice ? 'rgba(230,248,255,0.8)' : 'rgba(170,250,240,0.75)';
      if (artOn() && ART.applied.environment && artHazErupt(h, x, y, ice)) {} else if (ice) { b.fillRect(x - 6, y - 2, 12, 4); b.fillRect(x - 2, y - 7, 4, 12); }
      else { var hh = Math.round(34 * clamp(h.sT / 0.45, 0, 1)); b.fillRect(x - 4, y - hh, 9, hh); b.fillStyle = '#ffffff'; b.fillRect(x - 1, y - hh, 3, hh); }
      lights.push({ x: h.x, y: h.y, r: 26, tint: ice ? 'cyan' : 'teal', small: true });
    }
  } else if (h.t === 'spikes') {
    b.fillStyle = 'rgba(40,24,10,0.5)'; b.beginPath(); b.ellipse(x, y, h.r, h.r * 0.7, 0, 0, 6.283); b.fill();
    var up = h.st === 2 ? 5 : h.st === 1 ? 1 : 0;
    var SPK = artOn() && ART.applied.environment ? artVar('haz_spike') : null; if (SPK && SPK.length < 3) SPK = null;
    for (var s = 0; s < 14; s++) { var sx = x + Math.round((hash(s, h.x | 0) - 0.5) * h.r * 1.6), sy = y + Math.round((hash(h.y | 0, s) - 0.5) * h.r * 1.1); if (SPK) { var spc = SPK[h.st === 2 ? 2 : h.st === 1 ? 1 : 0]; adraw(spc, sx, sy + 1); artGlowPush(spc, Math.round(sx - spc.ax), Math.round(sy + 1 - spc.ay)); continue; } b.fillStyle = '#2a1a0c'; b.fillRect(sx - 1, sy, 3, 1); if (up) { b.fillStyle = h.st === 2 ? '#d8e0b0' : (blink ? '#ffe060' : '#a08040'); b.fillRect(sx, sy - up, 1, up); } }
    if (h.st === 1) dotCircle(x, y, h.r, blink ? '#ffd060' : '#ff6040', 4, 0);
  } else if (h.t === 'crusher') {
    var ex = h.ux * h.len, ey = h.uy * h.len;
    if (artOn() && ART.applied.environment && artRail(x, y, ex, ey)) {} else for (var u = -1; u <= 1.001; u += 0.08) { var tx = Math.round(x + ex * u), ty = Math.round(y + ey * u); b.fillStyle = (Math.round(u * 12.5) & 1) ? '#ffcc30' : '#1a1410'; b.fillRect(tx - 1, ty - 1, 3, 3); }
    var bx = Math.round(x + ex * h.u), by = Math.round(y + ey * h.u);
    if (h.st === 0 && h.sT < 0.6) { var nx = Math.round(bx + h.ux * h.dir * 30), ny = Math.round(by + h.uy * h.dir * 30); b.fillStyle = blink ? '#ff5030' : '#ffcc30'; b.fillRect(nx - 2, ny - 2, 5, 5); }
    b.fillStyle = 'rgba(0,0,0,0.4)'; b.fillRect(bx - 20, by - 14, 42, 32);
    var CRU = artOn() && ART.applied.environment ? efr('haz_crusher') : null;
    if (CRU) adraw(CRU, bx, by); else {
    b.fillStyle = '#3a3036'; b.fillRect(bx - 22, by - 22, 44, 40); b.fillStyle = '#5a4c50'; b.fillRect(bx - 22, by - 22, 44, 6); b.fillStyle = '#241c20'; b.fillRect(bx - 22, by + 14, 44, 4);
    for (var st = -18; st < 18; st += 8) { b.fillStyle = '#ffcc30'; b.fillRect(bx + st, by + 8, 4, 4); b.fillStyle = '#1a1410'; b.fillRect(bx + st + 4, by + 8, 4, 4); } }
    lights.push({ x: h.x + ex * h.u, y: h.y + ey * h.u, r: 16, tint: 'orange', small: true });
  } else if (h.t === 'collapse') {
    if (h.st === 2) { if (!(artOn() && artPit(h, x, y))) { b.fillStyle = '#05000c'; b.beginPath(); b.ellipse(x, y, h.r * 0.9, h.r * 0.68, 0, 0, 6.283); b.fill(); b.fillStyle = 'rgba(176,112,255,0.5)'; for (var vq = 0; vq < 10; vq++) b.fillRect(Math.round(x + (hash(vq, 3) - 0.5) * h.r * 1.4), Math.round(y + (hash(3, vq) - 0.5) * h.r), 1, 1); } lights.push({ x: h.x, y: h.y, r: 14, tint: 'void', small: true }); }
    else {
      var cr = h.st === 1 ? '#ffffff' : h.st === 3 ? '#6a4a90' : '#8a6ab8';
      if (!(artOn() && artCrack(h, x, y))) for (var c2 = 0; c2 < 7; c2++) { var a2 = c2 * 0.9 + h.ph, len = h.r * (0.5 + hash(c2, 7) * 0.4); for (var l = 4; l < len; l += 2) { b.fillStyle = cr; b.fillRect(Math.round(x + Math.cos(a2 + Math.sin(l * 0.2) * 0.2) * l), Math.round(y + Math.sin(a2) * l * 0.7), 1, 1); } }
      if (h.st === 1) dotCircle(x, y, h.r, blink ? '#ffffff' : '#b070ff', 4, 0);
    }
  }
}
// landmarks: one per map in the hub, one in each shifting wing
var LMIMG = {};
function lmImg(t) {
  if (LMIMG[t]) return LMIMG[t];
  var c = mk(32, 40), x = c.getContext('2d'), R = function (col, a, b2, w, h) { x.fillStyle = col; x.fillRect(a, b2, w, h); };
  if (t === 'crystal') { R('#1a2a40', 6, 34, 20, 5); [[14, 2, 5, 33, '#bfe8ff'], [8, 12, 4, 23, '#7ec8ff'], [20, 9, 4, 26, '#9ad8ff'], [4, 22, 3, 13, '#5aa0e0'], [25, 20, 3, 15, '#5aa0e0']].forEach(function (s) { R(s[4], s[0], s[1], s[2], s[3]); R('#ffffff', s[0] + 1, s[1] + 1, 1, Math.floor(s[3] / 2)); R('#204060', s[0] + s[2] - 1, s[1] + 2, 1, s[3] - 2); }); }
  else if (t === 'statue') { R('#1c2a2c', 4, 33, 24, 6); R('#4a5a58', 10, 10, 12, 23); R('#5f7270', 11, 4, 10, 8); R('#3a4846', 7, 14, 4, 12); R('#3a4846', 21, 14, 4, 6); R('#7fe0d0', 13, 7, 2, 2); R('#7fe0d0', 17, 7, 2, 2); R('#2f6a50', 10, 26, 3, 7); R('#2f6a50', 18, 20, 2, 13); R('#3a8a60', 12, 30, 8, 3); R('#5f7270', 24, 6, 3, 3); }
  else if (t === 'heart') { R('#2a1a0c', 2, 32, 28, 7); R('#5a3a1c', 8, 12, 16, 22); R('#6a4a24', 10, 6, 12, 8); R('#3a2410', 3, 28, 7, 6); R('#3a2410', 22, 28, 7, 6); R('#3a2410', 6, 18, 3, 12); R('#b8e878', 13, 16, 6, 7); R('#f0ffc0', 15, 18, 2, 3); R('#6a8a30', 6, 4, 6, 4); R('#6a8a30', 20, 2, 7, 5); R('#8ab040', 12, 1, 8, 4); }
  else if (t === 'anvil') { R('#1a1210', 3, 33, 26, 6); R('#3a3036', 11, 22, 10, 11); R('#4a4048', 4, 15, 24, 8); R('#6a5c64', 4, 15, 24, 2); R('#4a4048', 0, 16, 5, 4); R('#ff7020', 8, 30, 16, 3); R('#ffd060', 12, 31, 8, 1); R('#2a2226', 14, 4, 4, 11); R('#5a4c50', 10, 2, 12, 4); }
  else { R('#14082a', 6, 34, 20, 5); R('#2a1848', 10, 24, 12, 10); R('#3a2460', 12, 20, 8, 4); R('#c8a0ff', 14, 6, 4, 12); R('#c8a0ff', 10, 10, 12, 4); R('#ffffff', 15, 8, 2, 8); R('#ffffff', 12, 11, 8, 2); }
  LMIMG[t] = c; return c;
}
function v14Ground(cx, cy, lights) {
  var C = v14Cfg(); if (!C) return;
  for (var i = 0; i < hazards.length; i++) { var h = hazards[i]; if (h.v14 && inView(h.x, h.y, h.r + 30, cx, cy)) v14DrawHaz(h, cx, cy, lights); }
  LMARKS.forEach(function (L) {
    if (L.w >= 0 && !WINGS[L.w].open) return; if (!inView(L.x, L.y, 40, cx, cy)) return;
    var img = lmImg(L.t), x = Math.round(L.x - cx - 16), y = Math.round(L.y - cy - 36);
    b.fillStyle = 'rgba(0,0,0,0.35)'; b.fillRect(x + 4, y + 37, 24, 3);
    b.drawImage(img, x, y); artGlowPush(img, x, y);
    lights.push({ x: L.x, y: L.y - 14, r: 46 + (OPT.motion ? 0 : Math.sin(realT * 1.6) * 4), tint: C.tint, small: true });
    if (L.t === 'star' && !OPT.motion) for (var m = 0; m < 4; m++) { var a = realT * 1.2 + m * 1.57; b.fillStyle = '#e0c8ff'; b.fillRect(Math.round(L.x - cx + Math.cos(a) * 18), Math.round(L.y - cy - 20 + Math.sin(a) * 6), 1, 1); }
  });
  WINGS.forEach(function (w) {
    if (w.open) return;
    w.mouths.forEach(function (m) {
      if (!inView(m.x, m.y, 40, cx, cy)) return;
      var x = Math.round(m.x - cx), y = Math.round(m.y - cy);
      if (w.kind === 'shift') {
        if (w.warn > 0) { var p = 1 - w.warn / 5, SHA = artOn() && ART.applied.environment ? aanim('environment', 'shift_' + MAPS[MAPN].id) : null; if (SHA) { var shc = SHA[Math.min(SHA.length - 1, Math.floor(p * SHA.length))]; b.save(); b.translate(x, y); b.rotate(w.a + Math.PI); b.drawImage(shc, -Math.round(shc.ax), -Math.round(shc.ay)); b.restore(); } else for (var c3 = 0; c3 < 9; c3++) { var a3 = w.a + Math.PI + (c3 - 4) * 0.28, l3 = 10 + p * 30 * hash(c3, 5); b.fillStyle = (OPT.motion || Math.floor(realT * 8) % 2) ? C.col : '#ffffff'; for (var l = 2; l < l3; l += 2) b.fillRect(Math.round(x - Math.cos(a3) * l), Math.round(y - Math.sin(a3) * l), 1, 1); } lights.push({ x: m.x, y: m.y, r: 20 + p * 20, tint: C.tint, small: true }); }
      } else {
        // subtle hint for secrets: a faint glint now and then near the cracked wall
        var gl = OPT.motion ? 0.5 : Math.sin(realT * 1.3 + w.i * 2);
        if (gl > 0.35 && artOn() && ART.applied.environment && efr('secret_glint_0')) { var SGC = efr(gl > 0.8 ? 'secret_glint_1' : 'secret_glint_0'); adraw(SGC, x, y - 4); artGlowPush(SGC, Math.round(x - SGC.ax), Math.round(y - 4 - SGC.ay)); }
        else if (gl > 0.35) { b.fillStyle = '#e8d8ff'; b.fillRect(x + 3, y - 6, 1, 1); b.fillRect(x - 4, y - 2, 1, 1); if (gl > 0.8) { b.fillRect(x + 2, y - 7, 3, 1); b.fillRect(x + 3, y - 8, 1, 3); } }
      }
    });
  });
}
// chest arrows (like Vampire Survivors): dropped chests that are off screen get an arrow on the screen edge
function chestArrowList(cx, cy) {
  var out = [], m = uiOn() ? 16 : 12, top = 30, bot = uiOn() ? 17 : 14;
  for (var i = 0; i < items.length; i++) {
    var it = items[i]; if (it.kind !== 'chest' || it.world) continue;
    var sx = it.x - cx, sy = it.y - cy;
    if (sx > -6 && sx < BW + 6 && sy > -6 && sy < BH + 6) continue;
    var px = player.x - cx, py = player.y - cy, dx = sx - px, dy = sy - py, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
    var tx = ux > 0 ? (BW - m - px) / ux : ux < 0 ? (m - px) / ux : 1e9, ty = uy > 0 ? (BH - bot - py) / uy : uy < 0 ? (top - py) / uy : 1e9, t = Math.min(tx, ty);
    out.push({ x: Math.round(px + ux * t), y: Math.round(py + uy * t), ux: ux, uy: uy, d: d, rare: !!it.rare });
  }
  out.sort(function (a, b2) { return a.d - b2.d; });
  return out.slice(0, 6);
}
function drawChestArrows(cx, cy) {
  chestArr = chestArrowList(cx, cy);
  chestArr.forEach(function (A, n) {
    var pu = OPT.motion ? 0 : Math.round(Math.sin(realT * 4 + n) * 1.5), x = A.x + Math.round(A.ux * pu), y = A.y + Math.round(A.uy * pu);
    if (uiOn() && skinChestArrow(A, x, y)) return;
    var img = A.rare ? ICONS.rchest : ICONS.chest, col = A.rare ? '#ff9aff' : '#ffd060';
    b.fillStyle = 'rgba(14,9,24,0.78)'; b.fillRect(x - 8, y - 7, 16, 13);
    b.fillStyle = col; b.fillRect(x - 8, y - 7, 16, 1); b.fillRect(x - 8, y + 5, 16, 1); b.fillRect(x - 8, y - 7, 1, 13); b.fillRect(x + 7, y - 7, 1, 13);
    b.drawImage(img, x - Math.floor(img.width / 2), y - Math.floor(img.height / 2) - 1);
    var tx = x + A.ux * 11, ty = y + A.uy * 10;
    for (var s = 0; s < 4; s++) for (var w = -s; w <= s; w++) { b.fillStyle = Math.abs(w) === s ? '#000' : col; b.fillRect(Math.round(tx + A.ux * (3 - s) - A.uy * w * 0.8), Math.round(ty + A.uy * (3 - s) + A.ux * w * 0.8), 1, 1); }
  });
}
function placeHazards(M) {
  hazards = [];
  var rng = mulberry(M.seed * 7 + 3);
  M.keys.forEach(function (k, zi) {
    var Z = ZONES[k];
    Z.haz.forEach(function (hz) {
      var n = hz[1], made = 0;
      for (var t = 0; t < 400 && made < n; t++) {
        var a = rng() * 6.283, rr = (zi ? 300 : 300) + rng() * (zi ? 750 : 280), x = Z.cx + Math.cos(a) * rr, y = Z.cy + Math.sin(a) * rr;
        var r = hz[0] === 'current' ? 90 + rng() * 40 : hz[0] === 'vent' ? 26 : hz[0] === 'pool' ? 60 + rng() * 30 : 55 + rng() * 55;
        if (layoutZone(x, y) !== k || clearAt(x, y) < Math.min(r * 0.7, 90)) continue;
        if (Math.hypot(x - Z.cx, y - Z.cy) < 280 + r) continue;
        if (nearGate(x, y, 200 + r)) continue;
        var bad = false; hazards.forEach(function (h) { if (Math.hypot(h.x - x, h.y - y) < h.r + r + 90) bad = true; }); if (bad) continue;
        var ca = rng() * 6.283;
        hazards.push({ t: hz[0], x: x, y: y, r: r, k: k, vx: Math.cos(ca), vy: Math.sin(ca), ph: rng() * 6, cv: null, et: 2 + rng() * 4 });
        made++;
      }
    });
  });
  v14HazPlace(M);
}
function nearGate(x, y, r) { for (var i = 0; i < GATES.length; i++) if (gateDist(GATES[i], x, y) < r) return true; return false; }
function gateDist(g, x, y) {
  var dx = x - g.x, dy = y - g.y;
  if (g.a) { var c = Math.cos(g.a), s = Math.sin(g.a), lx = dx * c + dy * s, ly = -dx * s + dy * c; dx = lx; dy = ly; }
  var ax = Math.max(0, Math.abs(dx) - g.w / 2), ay = Math.max(0, Math.abs(dy) - g.h / 2); return Math.sqrt(ax * ax + ay * ay);
}
function inGate(g, x, y) {
  var dx = x - g.x, dy = y - g.y;
  if (g.a) { var c = Math.cos(g.a), s = Math.sin(g.a), lx = dx * c + dy * s, ly = -dx * s + dy * c; dx = lx; dy = ly; }
  return Math.abs(dx) < g.w / 2 && Math.abs(dy) < g.h / 2;
}
function walkable(x, y) {
  if (bil(x, y) <= 0.5) return false;
  for (var i = 0; i < GATES.length; i++) { var g = GATES[i]; if (!gOpen[g.zone] && inGate(g, x, y)) return false; }
  return true;
}
function applyMap(n) {
  n = clamp(n | 0, 0, MAPS.length - 1);
  if (mapGen === n && MAPN === n && GZ.length === GN * GN) return;
  MAPN = n; var M = MAPS[n];
  if (n === 0) {
    ZKEYS = ZKEYS0.slice(); GATES = GATES0; CAVES = CAVES0; CKEYS = CKEYS0.slice(); ZO = ZO0; LBND = LBND0; GN = GN0; HALF = GN * CELL / 2;
    if (GZ.length !== GN * GN) { GZ = new Uint8Array(GN * GN); MASK = new Uint8Array(GN * GN); }
    MAPINFO = { side: {}, tunnels: {}, lane: {}, genMs: 0 }; hazards = [];
    HUBK = 'hollow'; WINGS = []; LMARKS = []; genMap();
  } else {
    ZKEYS = M.keys.slice(); HUBK = ZKEYS[0]; CAVES = {}; CKEYS = []; ZO = M.D; LBND = M.lb;
    genMapN(M);
  }
  HUBK = ZKEYS[0]; mapGen = n; chunkCache.clear(); mmSig = ''; mmCanvas = null;
  musicResetPhrase();
}

function gateSpan(x, y, ax, ay) { var a = 0, b2 = 0; while (a < 720 && bil(x + ax * (a + 4), y + ay * (a + 4)) > 0.2) a += 4; while (b2 < 720 && bil(x - ax * (b2 + 4), y - ay * (b2 + 4)) > 0.2) b2 += 4; return { c: (a - b2) / 2, w: a + b2 + 64 }; }


// ---- environment: hazards and quest floors (new maps only; map 1 has none)
function segT(px, py, ax, ay, bx, by) { var vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy || 1, t = ((px - ax) * vx + (py - ay) * vy) / l2; return t; }
function segD(px, py, ax, ay, bx, by) { var t = clamp(segT(px, py, ax, ay, bx, by), 0, 1), qx = ax + (bx - ax) * t, qy = ay + (by - ay) * t; return Math.hypot(px - qx, py - qy); }
function envAt(x, y) {
  var E = { slip: 0, px: 0, py: 0, slow: 1, dmg: 0, dark: 1, deep: false, thorn: false };
  for (var i = 0; i < hazards.length; i++) {
    var h = hazards[i], dx = x - h.x, dy = y - h.y;
    if (Math.abs(dx) > h.r || Math.abs(dy) > h.r || (h.arm > 0)) continue;
    var d = Math.hypot(dx, dy); if (d > h.r) continue;
    if (h.t === 'ice') E.slip = 1;
    else if (h.t === 'current') { var s = (qActive && qActive.k === h.k ? 64 : 40) * (1 - d / h.r * 0.4); E.px += h.vx * s; E.py += h.vy * s; }
    else if (h.t === 'pool') { E.slow = Math.min(E.slow, 0.62); E.deep = true; }
    else if (h.t === 'kelp') E.slow = Math.min(E.slow, 0.68);
    else if (h.t === 'thorn') { E.slow = Math.min(E.slow, 0.72); E.dmg = Math.max(E.dmg, 5); E.thorn = true; }
    else if (h.t === 'void') { E.dark = Math.min(E.dark, 0.6); E.px -= dx / (d || 1) * 12; E.py -= dy / (d || 1) * 12; }
  }
  if (qActive && QT[qActive.type].env) QT[qActive.type].env(qActive, x, y, E);
  return E;
}
function envMove(v, sp, dt) {
  var tx = v.x * sp, ty = v.y * sp;
  if (!MAPN) return { x: tx, y: ty };
  var E = envAt(player.x, player.y); player.env = E;
  if (smRoot > 0) { player.vx = 0; player.vy = 0; return { x: 0, y: 0 }; }
  if (rootGrip && !rootGrip.dead) {
    player.struggle = (player.struggle || 0) + Math.hypot(v.x - (player.lvx || 0), v.y - (player.lvy || 0)); player.lvx = v.x; player.lvy = v.y;
    player.vx = 0; player.vy = 0; return { x: 0, y: 0 };
  }
  var sl = E.slow * (player.carry ? 0.94 : 1), sure = !!trait.sure;
  if (sure) sl = Math.max(sl, 0.85);
  tx *= sl; ty *= sl;
  if (E.slip && !sure) { var kk = 1 - Math.exp(-2.4 * dt); player.vx += (tx - player.vx) * kk; player.vy += (ty - player.vy) * kk; }
  else { player.vx = tx; player.vy = ty; }
  return { x: player.vx + (sure ? E.px * 0.25 : E.px), y: player.vy + (sure ? E.py * 0.25 : E.py) };
}
function updateHazards(dt) {
  for (var i = hazards.length - 1; i >= 0; i--) {
    var h = hazards[i];
    if (h.arm > 0) h.arm -= dt;
    if (h.life !== undefined) { h.life -= dt; if (h.life <= 0) { hazards.splice(i, 1); continue; } }
    if (h.t === 'vent' && Math.abs(h.x - player.x) < 420 && Math.abs(h.y - player.y) < 420) {
      h.et -= dt;
      if (h.et <= 0) {
        h.et = 4.2 + Math.random() * 3; h.bT = realT;
        poolAt(h.x, h.y, 30, 9 + T / 45, 1.9, '#ff6020', 0);
        burst(h.x, h.y, ['#ff7020', '#ffd060', '#fff0a0'], 16, 80, true); sfx('boom');
      }
    }
    if (h.t === 'void' && Math.random() < dt * 3 && Math.abs(h.x - player.x) < 300 && Math.abs(h.y - player.y) < 300) { var a = Math.random() * 6.283; parts.push({ x: h.x + Math.cos(a) * h.r, y: h.y + Math.sin(a) * h.r, vx: -Math.cos(a) * h.r * 0.8, vy: -Math.sin(a) * h.r * 0.8, life: 1.1, max: 1.1, c: '#b070ff', glow: true }); }
  }
}
function addHaz(t, x, y, r, o) { var h = { t: t, x: x, y: y, r: r, k: layoutZone(x, y) || curZone, vx: 0, vy: 0, ph: Math.random() * 6, cv: null, tmp: true, et: 3 }; for (var q in o || {}) h[q] = o[q]; hazards.push(h); return h; }
function initWorldN() {
  envLight = 1; smRoot = 0; qActive = null; qTrack = null; qArrows = []; rootGrip = null; waves = []; seeds = []; thornP = []; whirls = []; beamSegs = []; rsQ = 0;
  player.vx = 0; player.vy = 0; player.carry = 0; player.struggle = 0; player.env = null;
  hazards = hazards.filter(function (h) { return !h.tmp; });
  if (!MAPN) return;
  var id = MAPS[MAPN].id;
  ZKEYS.forEach(function (k, zi) { if (!zi) return; wz[k].q = { k: k, st: progOf(id)[zi - 1] ? 'done' : 'idle', cool: 0 }; gOpen[k] = zoneOpenN(zi); });
  hazards.forEach(function (h) { h.et = 2 + Math.random() * 4; if (h.v14) { h.st = 0; h.sT = 1; if (h.t === 'crusher') { h.u = -1; h.dir = 1; } } });
  v14Reset();
}
function discoverZoneN(k) {
  var Z = ZONES[k]; scatterChests(k, 3);
  if (QZONE[k]) addToast(Z.name + ' — ' + QINFO[Z.quest].brief + ' The beacon waits.', MAPS[MAPN].col, 6.5);
}
function gateHintN(g) {
  var zi = ZKEYS.indexOf(g.zone); if (zi < 2) return 'Sealed';
  return 'Sealed: finish ' + ZONES[ZKEYS[zi - 1]].name + ' to open';
}
function updateWorldN(dt) {
  if (!MAPN) { refreshQuestTrack(); return; }
  var E = player.env || envAt(player.x, player.y);
  if (E.dmg > 0 && state === 'play') { player.envT = (player.envT || 0) + dt; if (player.envT > 0.6) { player.envT = 0; damagePlayer((E.dmg * 0.6 + T / 300) * (qActive ? V20.env : 1)); } } else player.envT = 0;
  var tl = E.dark * (qActive && QT[qActive.type].light ? QT[qActive.type].light(qActive) : 1);
  envLight += (tl - envLight) * Math.min(1, dt * 3);
  updateHazards(dt);
  qArrows = [];
  var z = curZone;
  ZKEYS.forEach(function (k, zi) {
    if (!zi) return;
    var Z = ZONES[k], Q = wz[k].q;
    wz[k].boss = qActive === Q ? 'alive' : Q.st === 'done' ? 'dead' : 'none';
    if (Q.cool > 0) Q.cool -= dt;
    if (qActive) return;
    var d = Math.hypot(player.x - Z.cx, player.y - Z.cy);
    if (z === k && d > 60) qArrows.push({ x: Z.cx, y: Z.cy, c: Q.st === 'done' ? '#a0ffb0' : '#ffd070' });
    if (d < 130) {
      hint = { x: Z.cx, y: Z.cy - 30, t: (Q.st === 'done' ? 'Reclaimed. Beacon to replay. ' : 'Beacon — ') + QINFO[Z.quest].brief, c: Q.st === 'done' ? '#a0ffb0' : '#ffd070' };
      if (d < 22 && Q.cool <= 0) qStart(k);
    }
  });
  if (qActive) qUpdate(dt);
  refreshQuestTrack();
  v14Update(dt);
}
var QINFO = {
  seals: { brief: 'Frozen vows seal the warmth. Break three ice seals before the floor claims you.', how: 'Break the 3 ice seals. Ice forms under your feet: keep moving!' },
  hail: { brief: 'The Deeps exhale hunger as hail. Survive inside the shrinking safe circle.', how: 'Stay inside the glowing circle. Hail pounds everything outside it.' },
  mirror: { brief: 'Ice learned your face. Slay the Mirror Shade before it claims the last heat.', how: 'The Shade splits into copies. Only the one with a reflection is real.' },
  wyrm: { brief: 'Wake the Frost Wyrm coiled on the last spark of heat.', how: 'Its charge leaves ice behind. Dodge the falling icicles.' },
  locks: { brief: 'The sanctum floods on purpose. Open four sluices in order before hunger wins.', how: 'Stand on sluice levers 1, 2, 3 and 4 in order. Each one drains the flood.' },
  kelp: { brief: 'Faith sank with the idols. Recover three and bring light home.', how: 'Idols flash every few seconds. Find all 3, then bring them back here.' },
  bells: { brief: 'Ring drowned bells. Each peal calls what the tide kept for the Maw.', how: 'Stand at a bell to ring it. Beat its wave before the next bell will ring.' },
  king: { brief: 'Face the Drowned King while the tide finishes the broken bargain.', how: 'When the tide rises, stand on a glowing platform or you will drown.' },
  pods: { brief: 'Unborn hungers glow in the dark. Burn 12 pods before they hatch.', how: 'Burn 12 pods. If 6 hatch, the nursery is lost. Big pods hatch soon!' },
  bridges: { brief: 'Light three shrines. Growth without sun snaps the bridges behind you.', how: 'Walk the vine bridges to each shrine. Bridges snap behind you!' },
  lanterns: { brief: 'Snuffers hunt every flame. Keep three grove lanterns lit against the dark.', how: 'Stand near a lantern to refill it. Keep all three lit for the full time.' },
  elder: { brief: 'Cut free of the Elder Root — a cage of leaves that forgot the sun.', how: 'Green rings mean roots. If caught, wiggle: your weapons cut you free.' },
  slag: { brief: 'Divert three lava channels before fire-appetite eats the hall.', how: 'Lava channels block the hall. Stand on each valve to divert its flow.' },
  anvil: { brief: 'The hall still forges war for the dark. Survive the marked hammer strikes.', how: 'Red marks show where hammers fall next. Hammers crush monsters too.' },
  embers: { brief: 'Steal heat from appetite. Ferry embers to four braziers before they cool.', how: 'Grab an ember at the forge and run it to a brazier before it cools.' },
  titan: { brief: 'Break the Forge Titan as heat learns to hunger.', how: 'Dodge the hammer marks. The arena gets hotter in each phase.' },
  echo: { brief: 'Your flame leaves ghosts. Follow five light-echoes to the stones.', how: 'Your light sends glowing echoes toward the next stone. Follow them.' },
  void: { brief: 'Void drinks your lantern radius. Relight five purple braziers.', how: 'The void eats your light. Relight the purple braziers to restore it.' },
  shades: { brief: 'Three waves of your shadow — then duel the you that stayed.', how: 'Beat three shadow waves. Then the Shadow Man rises: every hit can end your run, so dodge the marked attacks.' },
  maw: { brief: 'Starve the Starved Maw — hunger given a mouth at the heart.', how: 'It drags you in and drains your light. Run against the pull!' }
};
// Short hunger/light spine for the always-on tracker beat slot (≤48 chars; never full brief)
var QBEAT = {
  seals: 'Break frozen vows — reclaim warmth here.',
  hail: 'Hold the circle. Starve the storm.',
  mirror: 'Shatter the ice that wears your face.',
  wyrm: 'Wake the last heat under the Wyrm.',
  locks: 'Drain the flood. Starve the tide.',
  kelp: 'Recover idols — bring light home.',
  bells: 'Ring bells. Each peal feeds a wave.',
  king: 'Stay lit on platforms. End the king.',
  pods: 'Burn pods before hunger hatches.',
  bridges: 'Light shrines. Growth forgot the sun.',
  lanterns: 'Guard three lanterns against snuffers.',
  elder: 'Cut free — growth without sun cages.',
  slag: 'Divert lava before appetite eats.',
  anvil: 'Survive hammers. Fire forges hunger.',
  embers: 'Ferry heat. Steal fire from appetite.',
  titan: 'Break the Titan. Heat learns hunger.',
  echo: 'Follow your flame’s ghosts to stones.',
  void: 'Relight braziers. Void drinks radius.',
  shades: 'Duel the you that stayed in dark.',
  maw: 'Starve the Maw. Hunger has a mouth.'
};
function qdur(s) { return s; }
function qsec(s) { return Math.ceil(s / SIM); }
function qStart(k) {
  var Z = ZONES[k]; if (!Z || !wz[k]) return;
  if (!wz[k].q) { if (!MAPN) return; wz[k].q = { k: k, st: 'idle', cool: 0 }; }
  var old = wz[k].q, Q = { k: k, type: Z.quest, st: 'run', t: 0, away: 0, ents: [], replay: old.st === 'done', cool: 0, meters: null };
  wz[k].q = Q; qActive = Q;
  banner = { text: Z.name.toUpperCase(), life: 2.6, big: true }; addToast(QINFO[Q.type].how, '#ffd070', 7); sfx('charge'); shake = Math.max(shake, 3);
  burst(Z.cx, Z.cy, ['#ffd070', '#ffffff', ZONES[k].map], 30, 90, true);
  QT[Q.type].start(Q, Z);
}
function qUpdate(dt) {
  var Q = qActive, Z = ZONES[Q.k];
  Q.t += dt;
  if (curZone !== Q.k) { Q.away += dt; if (Q.away > 12) { qFail('You left ' + Z.name + '.'); return; } } else Q.away = 0;
  Q.ents = Q.ents.filter(function (e) { return !e.dead; });
  Q.meters = null;
  QT[Q.type].update(Q, Z, dt);
  if (qActive === Q) v20Pressure(Q, dt);
  if (qActive !== Q) return;
  qTrack = { title: Z.name, line: QT[Q.type].hud(Q), meters: Q.meters, warn: Q.warn || (Q.away > 0 ? 'Go back to ' + Z.name + ' (' + qsec(12 - Q.away) + 's)' : null) };
  Q.warn = null;
}
function qCleanup(Q) {
  Q.ents.forEach(function (e) { if (!e.dead) { e.dead = true; burst(e.x, e.y, ET[e.type].burst, 6, 40, true); } });
  Q.ents = []; hazards = hazards.filter(function (h) { return h.q !== Q; });
  rootGrip = null; player.carry = 0; Q.boss = null;
}
function qWin(Q) {
  if (qActive !== Q) return;
  var Z = ZONES[Q.k], zi = Z.zi; qActive = null; Q.st = 'done'; Q.cool = 6;
  qCleanup(Q); rsQ++;
  banner = { text: Z.name.toUpperCase() + ' CLEARED!', life: 3.4, big: true }; sfx('victory'); shake = Math.max(shake, 8);
  pending += 1; player.hp = Math.min(player.maxHp, player.hp + player.maxHp * 0.3); v14QuestWon(zi);
  [[22, 10], [-22, 10]].forEach(function (o) { var x = player.x + o[0], y = player.y + o[1]; if (!walkable(x, y)) { x = player.x; y = player.y; } items.push({ kind: 'chest', x: x, y: y, ph: Math.random() * 6 }); });
  award('quest1');
  if (!Q.replay) {
    var nk = zi < 4 ? ZKEYS[zi + 1] : null, wasOpen = nk ? gOpen[nk] : true;
    markZone(MAPN, zi);
    if (nk) { gOpen[nk] = true; addToast(wasOpen ? 'Next: ' + ZONES[nk].name + ' — shortcut from here is fastest.' : ZONES[nk].name.toUpperCase() + ' OPENS. The Maw lost a door — take the shortcut.', MAPS[MAPN].col, 6.5); }
    if (zi === 2) {
      var nc = NEWCHAR[MAPN];
      if (nc) { unlockChar(nc); var ni = mapNewItems(MAPN); if (ni && ni.w && WDEF[ni.w]) addToast('New light to carry: ' + WDEF[ni.w].name + (ni.p && PDEF[ni.p] ? ' + ' + PDEF[ni.p].name : '') + '.', MAPS[MAPN].col, 6); }
    }
    if (zi === 4) { award('map_' + MAPS[MAPN].id); banner = { text: MAPS[MAPN].name.toUpperCase() + ' RECLAIMED!', life: 4, big: true }; addToast('A place remembered light. The hunger thins here.', MAPS[MAPN].col, 6); }
    if (MAPS.every(function (M, n) { return n === 0 || mapDoneN(n); })) { award('allmaps'); addToast('LIGHTBRINGER — every deep is lit. The cave exhales.', '#fff0a0', 8); }
  } else {
    addToast('Beacon replay done — the Maw only starves for a while.', MAPS[MAPN].col, 4.5);
  }
}
function qFail(msg) {
  var Q = qActive; if (!Q) return;
  qActive = null; qCleanup(Q); Q.st = Q.replay ? 'done' : 'idle'; Q.cool = 4;
  banner = { text: 'QUEST FAILED', life: 2.6, big: true }; addToast(msg + ' Step on the beacon to try again.', '#ff9898', 7); sfx('hurt');
}
function qSpots(Q, n, rmin, rmax, clr, sep, avoid) {
  var Z = ZONES[Q.k], out = [], tries = 0;
  while (out.length < n && tries < 3000) {
    tries++;
    var lim = tries > 2000 ? 0.55 : tries > 1000 ? 0.8 : 1;
    var a = Math.random() * 6.283, r = rand(rmin, rmax * (tries > 2000 ? 1.15 : 1)), x = Z.cx + Math.cos(a) * r, y = Z.cy + Math.sin(a) * r;
    if (layoutZone(x, y) !== Q.k || clearAt(x, y) < clr * lim || nearGate(x, y, 140) || !walkable(x, y)) continue;
    var bad = false;
    out.concat(avoid || []).forEach(function (p) { if (Math.hypot(p.x - x, p.y - y) < sep * lim) bad = true; });
    if (Math.hypot(x - Z.cx, y - Z.cy) < 150) bad = true;
    if (!bad) out.push({ x: x, y: y });
  }
  while (out.length < n) { var p = randFloor(Q.k, 200, 900, 30) || { x: Z.cx + 60, y: Z.cy + 60 }; out.push(p); }
  return out;
}
function qEnt(Q, type, x, y) { var e = spawnEnemy(type, x, y, true); if (!e) return null; e.q = Q; e.noFar = true; Q.ents.push(e); return e; }
function qRingSpawn(Q, types, n, cx, cy, rad, track) {
  var out = []; n = Math.round(n * V20.ring);
  for (var i = 0; i < n; i++) {
    var a = i / n * 6.283 + Math.random() * 0.4, ok = null;
    for (var t = 0; t < 8 && !ok; t++) { var rr = rad * (1 - t * 0.09), x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr; if (walkable(x, y) && clearAt(x, y) > 8) ok = { x: x, y: y }; a += 0.35; }
    if (!ok) continue;
    var e = spawnEnemy(types[i % types.length], ok.x, ok.y, true);
    if (e) { e.noFar = true; if (track) { e.q = Q; Q.ents.push(e); } out.push(e); }
  }
  return out;
}
function qElite(Q, type, x, y, name, hpM, onDie) {
  var p = { x: x, y: y }; if (!walkable(x, y)) p = randFloor(Q.k, 100, 500, 40) || { x: player.x + 60, y: player.y };
  var e = qEnt(Q, type, p.x, p.y); if (!e) return null;
  e.elite = true; e.hp *= hpM * V20.eliteHp; e.maxHp = e.hp; e.dmg *= V20.eliteDmg; e.sc *= 1.9; e.r *= 1.5; e.onDie = onDie; e.nm = name;
  banner = { text: name.toUpperCase() + ' APPEARS', life: 2.8, big: true }; sfx('boss'); shake = Math.max(shake, 5); burst(e.x, e.y, ET[type].burst, 30, 80, true);
  return e;
}
var BOSSLORE = {
  mirrorshade: 'Ice that learned your face.',
  frostwyrm: 'The last heat sleeps under its coils.',
  drownedking: 'He kept the bargain the tide broke.',
  elderroot: 'Growth without sun — a cage with leaves.',
  forgetitan: 'The forge that fed on its own fire.',
  starvedmaw: 'Hunger given a mouth.'
};
function qBoss(Q, type, x, y) {
  var e = spawnEnemy(type, x, y, true); e.qboss = true; e.q = Q; e.noFar = true; e.zone = Q.k; Q.ents.push(e); Q.boss = e;
  var hm = (1 + 0.15 * (MAPN - 1)) * (type === 'shadowman' ? 1 : V20.bossHp); e.hp *= hm; e.maxHp = e.hp; e.a = 2.5; e.b = 5; e.c = 3; e.g = 4; e.ph = 'walk'; e.pt = 5; e.dl = 0; e.ddx = 0; e.ddy = 0; e.pf = 0; e.heat = 1;
  banner = { text: BOSSDEF[type].name + ' AWAKENS', life: 3.4, big: true, boss: type }; sfx('boss'); shake = Math.max(shake, 7); burst(x, y, ET[type].burst, 40, 90, true);
  // Shadow Man gets a single dedicated toast in smSpawn (avoids lore + how stacking)
  if (type !== 'shadowman' && BOSSLORE[type]) addToast(BOSSLORE[type], BOSSDEF[type].col || '#ffd070', 5.5);
  return e;
}
function qBossDead(e) {
  banner = { text: BOSSDEF[e.type].name + ' DEFEATED!', life: 3.4, big: true }; eprojs = []; sfx('victory'); shake = 10;
  award('boss1'); unlockChar('marrow'); if (e.type === 'shadowman') v20ShadowDown(e);
  for (var g = 0; g < 14; g++) dropShard(e.x + rand(-16, 16), e.y + rand(-16, 16), 6);
  qWin(e.q);
}
function qHold(o, near, need, dt) { if (near) { o.hold = (o.hold || 0) + dt; } else o.hold = Math.max(0, (o.hold || 0) - dt * 2); return o.hold >= need; }
function near(o, r) { return Math.hypot(player.x - o.x, player.y - o.y) < r; }
function slamAt(x, y, r, arm, dmg) { poolAt(x, y, r, dmg * V20.slam, arm + 0.2, '#ff4020', arm); var p = eprojs[eprojs.length - 1]; if (p && p.arm0 === arm && p.x === x) { p.slam = true; p.fx = true; } }
function hailAt(x, y, r, arm, dmg, col) { poolAt(x, y, r, dmg * V20.haz, arm + 0.22, col || '#d8f4ff', arm); var p = eprojs[eprojs.length - 1]; if (p && p.x === x) { p.ice = true; p.fx = true; } }
function poolFx(p) {
  if (p.slam) { ofxAdd(fxa('slam_dust'), p.x, p.y); shake = Math.max(shake, 3); rings.push({ x: p.x, y: p.y, r: 3, max: p.r * 1.5, life: 0.3, c: '#ffb070' }); burst(p.x, p.y, ['#ffb070', '#ffffff', '#806050'], 12, 70, true); sfx('boom');
    query(p.x, p.y, p.r, function (e) { if (!e.isBoss && !ET[e.type].still) hurt(e, 45 + T / 6, 'hammerfall', 0, 0); }); }
  else if (p.ice) { burst(p.x, p.y, ['#ffffff', '#c0f0ff', '#80c0e0'], 7, 50, true); if (Math.random() < 0.4) sfx('frost'); }
}
var QT = {};


// ---- quest object sprites
var QS = {
  lever: [sprite(['...kk...', '..kAk...', '..kAk...', '...kA...', '....kA..', '.kkkkkkk', 'kSSSSSSk', 'kSsssssk', '.kkkkkk.'], { k: '#101418', A: '#d0c060', S: '#6a7a80', s: '#3a4a50' }),
    sprite(['......kk', '.....kAk', '....kAk.', '...kAk..', '..kAk...', '.kkkkkkk', 'kSSSSSSk', 'kSsssssk', '.kkkkkk.'], { k: '#101418', A: '#80ffd0', S: '#6a8a80', s: '#3a5a50' })],
  bell: sprite(['kkkkkkkkkk', 'k.kkkkkk.k', 'k..kYYk..k', 'k.kYYYYk.k', 'k.kYyYYk.k', 'k.kYyYYk.k', 'k.kYYYYYkk', 'kkYYYYYYYk', 'k.kkkkkk.k', 'k...kk...k'], { k: '#3a2a18', Y: '#e0b040', y: '#fff0a0' }),
  idol: sprite(['..yy..', '.yYYy.', '.ykky.', '..yy..', '.yYYy.', 'yYYYYy', '.yyyy.'], { y: '#c08a20', Y: '#ffd860', k: '#40e0c0' }),
  lantern: [sprite(['..kk..', '.k..k.', 'kkkkkk', 'kyYYyk', 'kYwwYk', 'kyYYyk', 'kkkkkk', '..bb..', '..bb..', '..bb..', '.bbbb.'], { k: '#3a3020', y: '#ffb040', Y: '#ffe080', w: '#ffffff', b: '#5a4630' }),
    sprite(['..kk..', '.k..k.', 'kkkkkk', 'k....k', 'k....k', 'k....k', 'kkkkkk', '..bb..', '..bb..', '..bb..', '.bbbb.'], { k: '#3a3020', b: '#5a4630' })],
  brazier: [sprite(['.o.yo..', 'oyYyYo.', '.oYwYo.', 'kkkkkkk', '.kSSSk.', '..kSk..', '..kSk..', '.kkkkk.'], { o: '#e04818', y: '#ffa030', Y: '#ffe080', w: '#ffffff', k: '#2a2024', S: '#6a5a60' }),
    sprite(['.......', '.......', '...p...', 'kkkkkkk', '.kSSSk.', '..kSk..', '..kSk..', '.kkkkk.'], { k: '#2a2024', S: '#6a5a60', p: '#a060ff' })],
  stone: [sprite(['..kk..', '.kSSk.', '.kSsk.', 'kSSssk', 'kSsSsk', 'kSSssk', 'kkkkkk'], { k: '#141020', S: '#3a3450', s: '#2a2440' }), sprite(['..kk..', '.kCCk.', '.kCck.', 'kCWcck', 'kCcCck', 'kCCcck', 'kkkkkk'], { k: '#141020', C: '#60e0ff', c: '#2a90c0', W: '#ffffff' })],
  valve: [sprite(['..kkk..', '.k.R.k.', 'k..R..k', 'kRRkRRk', 'k..R..k', '.k.R.k.', '..kkk..', '...k...', '.kkkkk.'], { k: '#2a2a30', R: '#e04030' }), sprite(['..kkk..', '.kR.Rk.', 'k.R.R.k', 'k..k..k', 'k.R.R.k', '.kR.Rk.', '..kkk..', '...k...', '.kkkkk.'], { k: '#2a2a30', R: '#60e0a0' })],
  forge: sprite(['..o..o...', '.oyo.oyo.', 'oyYYoyYyo', 'kkkkkkkkk', 'kAAAAAAAk', '.kAaaaAk.', '..kAAAk..', '.kkkkkkk.'], { o: '#e04818', y: '#ffa030', Y: '#fff0a0', k: '#1a1414', A: '#6a6a76', a: '#44444e' }),
  ember: sprite(['.o.', 'oYo', '.y.'], { o: '#ff6020', Y: '#fff0a0', y: '#ffa030' }),
  shrine: [sprite(['..gg..', '.gGGg.', 'gG..Gg', 'g....g', 'gGGGGg', '.kkkk.'], { g: '#406030', G: '#608040', k: '#202a18' }), sprite(['..yy..', '.yYYy.', 'yYwwYy', 'yYwwYy', 'gGGGGg', '.kkkk.'], { y: '#80e040', Y: '#d0ff80', w: '#ffffff', g: '#406030', G: '#608040', k: '#202a18' })]
};
var DIG = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'];
function pdigit(n, x, y, col) {
  var s = DIG[n], i; x = Math.round(x); y = Math.round(y);
  b.fillStyle = '#000'; for (i = 0; i < 15; i++) if (s[i] === '1') { var px = x + i % 3, py = y + ((i / 3) | 0); b.fillRect(px - 1, py, 3, 1); b.fillRect(px, py - 1, 1, 3); }
  b.fillStyle = col; for (i = 0; i < 15; i++) if (s[i] === '1') b.fillRect(x + i % 3, y + ((i / 3) | 0), 1, 1);
}
function ringArc(x, y, r, f, col) { var n = Math.max(12, Math.floor(r * 6.3 * f)); b.fillStyle = col; for (var i = 0; i < n; i++) { var a = -1.5708 + i / n * 6.2832 * f; b.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), 1, 1); } }
function dspr(img, x, y, cx, cy, flat) { var X = Math.round(x - img.width / 2 - cx), Y = Math.round((flat ? y - img.height / 2 : y - img.height) - cy); b.drawImage(img, X, Y); if (artOn()) artGlowPush(img, X, Y); }
function inView(x, y, m, cx, cy) { return x - cx > -m && x - cx < BW + m && y - cy > -m && y - cy < BH + m; }
function dotCircle(x, y, r, col, step, ph) { var n = Math.max(16, Math.floor(r * 6.283 / (step || 3))); b.fillStyle = col; for (var i = 0; i < n; i++) { var a = (i / n) * 6.2832 + (ph || 0); var px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; if (px < -4 || py < -4 || px > BW + 4 || py > BH + 4) continue; b.fillRect(Math.round(px), Math.round(py), 2, 2); } }
function waterTileAt(tx, ty, a) { var t = TILESZ.grotto[3], alt = (Math.floor(realT * 2) & 1) === 1, wt = artOn() ? artWater() : null; b.globalAlpha = a; b.drawImage(wt || (t.alt && alt ? t.alt : t), tx, ty); b.globalAlpha = 1; }
function tilesWhere(cx, cy, fn) {
  var tx0 = Math.floor(cx / 16), ty0 = Math.floor(cy / 16), tx1 = Math.floor((cx + BW) / 16), ty1 = Math.floor((cy + BH) / 16);
  for (var ty = ty0; ty <= ty1; ty++) for (var tx = tx0; tx <= tx1; tx++) fn(tx * 16 + 8, ty * 16 + 8, tx * 16 - cx, ty * 16 - cy, tx, ty);
}

// ================= FROSTBOUND DEEPS
QT.seals = {
  start: function (Q) {
    Q.broken = 0; Q.iceT = 1.5; Q.still = 0; Q.need = 3;
    Q.seals = qSpots(Q, 3, 380, 900, 70, 430).map(function (p) {
      var e = qEnt(Q, 'seal', p.x, p.y); if (!e) return null; e.hp = e.maxHp = 220 + T * 0.9;
      e.onDie = function () { Q.broken++; burst(e.x, e.y, ['#ffffff', '#c0f0ff', '#5aa0d0'], 40, 100, true); shake = Math.max(shake, 5); addToast('Seal shattered! (' + Q.broken + '/' + Q.need + ')', '#c0f0ff', 3.5); qRingSpawn(Q, ['icebat', 'shardspider', 'icebat'], 9, e.x, e.y, 120, false); };
      return e;
    }).filter(function (e) { return !!e; });
    // Softlock guard: if spawn failed, place remaining seals near the player
    var guard = 0;
    while (Q.seals.length < Q.need && guard++ < 12) {
      var p2 = randFloor(Q.k, 200, 700, 40) || { x: player.x + 80 + Q.seals.length * 40, y: player.y }; var e2 = qEnt(Q, 'seal', p2.x, p2.y);
      if (!e2) continue; e2.hp = e2.maxHp = 220 + T * 0.9;
      (function (ent) {
        ent.onDie = function () { Q.broken++; burst(ent.x, ent.y, ['#ffffff', '#c0f0ff', '#5aa0d0'], 40, 100, true); shake = Math.max(shake, 5); addToast('Seal shattered! (' + Q.broken + '/' + Q.need + ')', '#c0f0ff', 3.5); qRingSpawn(Q, ['icebat', 'shardspider', 'icebat'], 9, ent.x, ent.y, 120, false); };
      })(e2);
      Q.seals.push(e2);
    }
    if (!Q.seals.length) Q.need = 1;
    else Q.need = Q.seals.length;
  },
  update: function (Q, Z, dt) {
    Q.iceT -= dt;
    if (Q.iceT <= 0) {
      Q.iceT = 1.3;
      var ax = player.x + (player.vx || 0) * 0.5 + rand(-14, 14), ay = player.y + (player.vy || 0) * 0.5 + rand(-14, 14);
      if (walkable(ax, ay)) addHaz('ice', ax, ay, rand(36, 52), { arm: 0.9, life: 32, q: Q, fresh: true });
      var mine = hazards.filter(function (h) { return h.q === Q; }); if (mine.length > 24) hazards.splice(hazards.indexOf(mine[0]), 1);
    }
    var E = player.env;
    if (E && E.slip && Math.hypot(player.vx || 0, player.vy || 0) < 12) { Q.still += dt; if (Q.still > 1.1) { Q.still = 0.4; damagePlayer(9 + T / 40); addToast('Frostbite! Keep moving on the ice.', '#c0f0ff', 2.5); } } else Q.still = Math.max(0, Q.still - dt);
    if (Q.broken >= Q.need && !Q.warden) Q.warden = qElite(Q, 'snowboar', player.x + 130, player.y, 'Frost Warden', 9, function () { qWin(Q); });
    if (Q.warden && !Q.warden.dead) qArrows.push({ x: Q.warden.x, y: Q.warden.y, c: '#ff8080' });
    else Q.seals.forEach(function (s) { if (s && !s.dead) qArrows.push({ x: s.x, y: s.y, c: '#c0f0ff' }); });
  },
  hud: function (Q) { return Q.warden ? 'Defeat the Frost Warden' : 'Ice seals broken: ' + Q.broken + ' / ' + Q.need; }
};
QT.hail = {
  start: function (Q, Z) { Q.dur = qdur(75); Q.r = 430; Q.hT = 0; Q.pT = 1; Q.wT = 14; Q.cx = Z.cx; Q.cy = Z.cy; },
  update: function (Q, Z, dt) {
    var f = Math.min(1, Q.t / Q.dur); Q.r = 430 - 320 * f;
    var din = Math.hypot(player.x - Q.cx, player.y - Q.cy), inside = din < Q.r;
    Q.hT -= dt;
    while (Q.hT <= 0) {
      Q.hT += 0.085;
      var hx = player.x + rand(-BW * 0.6, BW * 0.6), hy = player.y + rand(-BH * 0.6, BH * 0.6), dd = Math.hypot(hx - Q.cx, hy - Q.cy);
      if ((dd > Q.r + 6 || Math.random() < 0.045) && walkable(hx, hy)) hailAt(hx, hy, 11, 0.95, 8 + T / 45);
    }
    Q.pT -= dt;
    if (Q.pT <= 0) { Q.pT = inside ? 3.2 : 0.75; if (!inside || Math.random() < 0.5) hailAt(player.x + (player.vx || 0) * 0.6, player.y + (player.vy || 0) * 0.6, 13, 1.0, 8 + T / 45); }
    Q.wT -= dt;
    if (Q.wT <= 0) { Q.wT = 16; qRingSpawn(Q, ['icebat', 'icebat', 'snowboar', 'frostslime'], 12, player.x, player.y, Math.max(BW, BH) * 0.55, false); banner = { text: 'Something rides the storm!', life: 2 }; }
    if (!inside) { qArrows.push({ x: Q.cx, y: Q.cy, c: '#80e0ff' }); Q.warn = 'Get back inside the circle!'; }
    Q.meters = [{ f: f, c: '#9ad8ff', l: 'STORM' }];
    if (Q.t >= Q.dur) qWin(Q);
  },
  glow: function (Q, cx, cy) {
    dotCircle(Q.cx - cx, Q.cy - cy, Q.r, Math.floor(realT * 4) % 2 ? '#9ae8ff' : '#e0f8ff', 5, realT * 0.3);
    dotCircle(Q.cx - cx, Q.cy - cy, Q.r - 4, 'rgba(160,230,255,0.35)', 7, -realT * 0.2);
    for (var i = 0; i < 26; i++) {
      var sx = hash(i, Math.floor(realT * 6)) * BW, sy = ((hash(i + 9, 3) * BH + realT * 260 * (0.8 + hash(i, 1) * 0.4)) % (BH + 20)) - 10;
      if (Math.hypot(sx + cx - Q.cx, sy + cy - Q.cy) < Q.r) continue;
      b.fillStyle = 'rgba(220,245,255,0.7)'; b.fillRect(Math.round(sx), Math.round(sy), 1, 4);
    }
  },
  hud: function (Q) { return 'Survive the hailstorm: ' + Math.max(0, qsec(Q.dur - Q.t)) + 's'; }
};
QT.mirror = {
  start: function (Q, Z) { Q.rit = 1.6; Q.cx = Z.cx; Q.cy = Z.cy; addHaz('ice', Z.cx, Z.cy, 300, { q: Q }); Q.decoys = []; Q.tip = false; },
  update: function (Q, Z, dt) {
    if (Q.rit > 0) { Q.rit -= dt; if (Q.rit <= 0) { var e = qBoss(Q, 'mirrorshade', Z.cx, Z.cy - 40); Q.split = 7; Q.lastHp = e.hp; Q.hits = 0; } return; }
    var B = Q.boss; if (!B || B.dead) return;
    Q.split -= dt;
    if (Q.split <= 0 || B.hp < Q.lastHp - B.maxHp * 0.16) this.doSplit(Q, B);
    if (Q.decoys.length && Q.hits >= 7) { Q.decoys.forEach(function (d) { if (!d.dead) { d.dead = true; burst(d.x, d.y, ['#d0c8ff', '#ffffff'], 18, 70, true); } }); Q.decoys = []; addToast('The copies shatter!', '#e0d8ff', 2.5); sfx('frost'); }
    Q.decoys.forEach(function (d) { if (d.dead) return; d.ft2 = (d.ft2 || rand(1.5, 2.6)) - dt; if (d.ft2 <= 0) { d.ft2 = rand(2.4, 3.2); var a = Math.atan2(player.y - d.y, player.x - d.x); for (var k = -1; k <= 1; k++) fireEnemyShot(d, a + k * 0.25, 80, B.dmg * 0.3, '#d8d0ff', 4); } });
    qArrows.push({ x: B.x, y: B.y, c: '#e0d8ff' });
  },
  doSplit: function (Q, B) {
    Q.decoys.forEach(function (d) { d.dead = true; }); Q.decoys = [];
    var low = B.hp < B.maxHp * 0.5; Q.split = low ? 7 : 9; Q.hits = 0;
    var base = Math.random() * 6.283, n = low ? 4 : 3, spots = [];
    for (var i = 0; i <= n; i++) { var a = base + i / (n + 1) * 6.283; for (var t = 0; t < 6; t++) { var rr = 150 - t * 15, x = player.x + Math.cos(a) * rr, y = player.y + Math.sin(a) * rr; if (walkable(x, y)) { spots.push({ x: x, y: y }); break; } } }
    if (!spots.length) return;
    var ri = Math.floor(Math.random() * spots.length);
    burst(B.x, B.y, ['#d0c8ff', '#ffffff'], 20, 70, true);
    B.x = spots[ri].x; B.y = spots[ri].y;
    spots.forEach(function (s, i) {
      burst(s.x, s.y, ['#d0c8ff', '#ffffff'], 14, 60, true);
      if (i === ri) return;
      var d = qEnt(Q, 'mirrorshade', s.x, s.y); if (!d) return;
      d.isBoss = false; d.decoy = true; d.hp = d.maxHp = 1e9; d.spd = B.spd * 1.1; d.dmg = B.dmg * 0.6; d.sc = B.sc; d.r = B.r;
      Q.decoys.push(d);
    });
    Q.lastHp = B.hp; sfx('charge'); shake = Math.max(shake, 3);
    if (!Q.tip) { Q.tip = true; addToast('Only the true Shade casts a reflection on the ice!', '#e0d8ff', 5); }
  },
  glow: function (Q, cx, cy) {
    var B = Q.boss; if (!B || B.dead) return;
    var set = ENEMY_SPR.mirrorshade, img = set.r[Math.floor(B.anim * 4) % 2], w = img.width * B.sc, h = img.height * B.sc;
    b.save(); b.globalAlpha = 0.32 + 0.12 * Math.sin(realT * 5); b.translate(Math.round(B.x - cx), Math.round(B.y - cy + h * 0.5 + 2)); b.scale(1, -0.6); b.drawImage(img, -w / 2, -h, w, h); b.restore();
    for (var i = 0; i < 3; i++) dotCircle(B.x - cx, B.y - cy + h * 0.5 + 2, 10 + ((realT * 14 + i * 7) % 20), 'rgba(220,210,255,0.35)', 6);
  },
  hud: function (Q) { return Q.rit > 0 ? 'The lake stirs...' : 'Defeat the Mirror Shade: only the one with a reflection is real'; }
};
QT.wyrm = {
  start: function (Q, Z) { Q.rit = 2.4; Q.cx = Z.cx; Q.cy = Z.cy; },
  update: function (Q, Z, dt) {
    if (Q.rit > 0) { Q.rit -= dt; if (Math.random() < 0.7) { var a = Math.random() * 6.283; parts.push({ x: Z.cx + Math.cos(a) * 40, y: Z.cy + Math.sin(a) * 40, vx: -Math.cos(a) * 30, vy: -Math.sin(a) * 30, life: 0.7, max: 0.7, c: '#c0f0ff', glow: true }); } if (Q.rit <= 0) qBoss(Q, 'frostwyrm', Z.cx, Z.cy); return; }
    if (Q.boss && !Q.boss.dead) qArrows.push({ x: Q.boss.x, y: Q.boss.y, c: '#c0f0ff' });
  },
  hud: function (Q) { return Q.rit > 0 ? 'The glacier cracks...' : 'Defeat the Frost Wyrm'; }
};


// ================= SUNKEN SANCTUM
QT.locks = {
  start: function (Q, Z) {
    Q.cx = Z.cx; Q.cy = Z.cy; Q.next = 0; Q.flood = 0.05; Q.rate = 1 / qdur(130); Q.eT = 6;
    var sp = qSpots(Q, 4, 300, 760, 60, 320), a0 = Math.random() * 6.283, dir = Math.random() < 0.5 ? 1 : -1;
    sp.sort(function (p, q) { var ap = (Math.atan2(p.y - Q.cy, p.x - Q.cx) - a0) * dir, aq = (Math.atan2(q.y - Q.cy, q.x - Q.cx) - a0) * dir; ap = ((ap % 6.283) + 6.283) % 6.283; aq = ((aq % 6.283) + 6.283) % 6.283; return ap - aq; });
    Q.levers = sp.map(function (p, i) { return { x: p.x, y: p.y, n: i, open: false, hold: 0 }; });
  },
  rf: function (Q) { return 1350 * (1 - Q.flood) + 110; },
  env: function (Q, x, y, E) { if (Math.hypot(x - Q.cx, y - Q.cy) > this.rf(Q) && voronoiZone(x, y) === Q.k) { E.slow = Math.min(E.slow, 0.58); E.deep = true; } },
  update: function (Q, Z, dt) {
    if (!Q.keeper) Q.flood += Q.rate * dt;
    if (Q.flood >= 1) { qFail('The sanctum flooded.'); return; }
    var self = this;
    Q.levers.forEach(function (L) {
      if (L.open || Q.keeper) return;
      if (L.hold < 0) { L.hold = Math.min(0, L.hold + dt); if (!near(L, 26)) L.hold = 0; return; }
      if (qHold(L, near(L, 24), 1.0, dt)) {
        if (L.n === Q.next) {
          L.open = true; Q.next++; Q.flood = Math.max(0, Q.flood - 0.26); sfx('level'); burst(L.x, L.y, ['#80ffd0', '#ffffff', '#40a0c0'], 26, 80, true); shake = Math.max(shake, 3);
          addToast('Sluice ' + Q.next + ' open! The water drains.', '#80ffd0', 3);
          if (Q.next === 4) Q.keeper = qElite(Q, 'barnacle', L.x + 100, L.y, 'Lock Keeper', 8, function () { qWin(Q); });
        } else {
          L.hold = -1.5; Q.flood = Math.min(0.98, Q.flood + 0.08); shake = Math.max(shake, 4); sfx('hurt');
          addToast('Wrong sluice! Open number ' + (Q.next + 1) + ' next. The water surges!', '#ff9898', 3.5);
          qRingSpawn(Q, ['drownling'], 6, player.x, player.y, 120, false);
        }
      }
    });
    Q.eT -= dt; if (Q.eT <= 0) { Q.eT = 7; if (Q.flood > 0.4) qRingSpawn(Q, ['murkeel'], 4, player.x, player.y, Math.max(BW, BH) * 0.55, false); }
    if (Q.keeper && !Q.keeper.dead) qArrows.push({ x: Q.keeper.x, y: Q.keeper.y, c: '#ff8080' });
    else if (Q.next < 4) qArrows.push({ x: Q.levers[Q.next].x, y: Q.levers[Q.next].y, c: '#80ffd0' });
    Q.meters = [{ f: Q.flood, c: '#3ab0e0', l: 'FLOOD' }];
    if (Q.flood > 0.75) Q.warn = 'The water is almost at the top!';
  },
  tiles: function (Q, cx, cy) {
    var rf = this.rf(Q);
    tilesWhere(cx, cy, function (wx, wy, sx, sy, tx, ty) {
      var d = Math.hypot(wx - Q.cx, wy - Q.cy) + (hash(tx, ty) - 0.5) * 24;
      if (d > rf && voronoiZone(wx, wy) === Q.k) { waterTileAt(sx, sy, 0.85); if (d < rf + 14 && Math.floor(realT * 3 + tx) % 2) { b.fillStyle = 'rgba(220,255,250,0.6)'; b.fillRect(sx + 2, sy + 7, 12, 1); } }
    });
  },
  draw: function (Q, cx, cy, lights) {
    Q.levers.forEach(function (L) {
      if (!inView(L.x, L.y, 30, cx, cy)) return;
      dspr(QS.lever[L.open ? 1 : 0], L.x, L.y + 4, cx, cy);
      lights.push({ x: L.x, y: L.y - 4, r: L.n === Q.next && !L.open ? 30 : 16, tint: L.open ? 'teal' : 'gold', small: true });
    });
  },
  glow: function (Q, cx, cy) {
    Q.levers.forEach(function (L) {
      if (!inView(L.x, L.y, 30, cx, cy)) return;
      pdigit(L.n + 1, L.x - 1 - cx, L.y - 19 - cy, L.open ? '#80ffd0' : L.n === Q.next ? '#ffe070' : '#d0c8e0');
      if (L.hold > 0 && !L.open) ringArc(L.x - cx, L.y - 4 - cy, 13, Math.min(1, L.hold / 1.0), '#ffe070');
      if (L.n === Q.next && !L.open && Math.floor(realT * 3) % 2) dotCircle(L.x - cx, L.y - 4 - cy, 16, '#ffe070', 6);
    });
  },
  hud: function (Q) { return Q.keeper ? 'Defeat the Lock Keeper' : 'Open sluice ' + (Q.next + 1) + ' of 4 (in order)'; }
};
QT.kelp = {
  start: function (Q, Z) {
    Q.cx = Z.cx; Q.cy = Z.cy; Q.got = 0; Q.pT = 1; Q.tT = 14;
    Q.idols = qSpots(Q, 3, 450, 1000, 55, 460).map(function (p) { addHaz('kelp', p.x, p.y, 78, { q: Q }); return { x: p.x, y: p.y, got: false, ping: -9 }; });
    var extra = qSpots(Q, 4, 300, 1000, 60, 260, Q.idols);
    extra.forEach(function (p, i) { if (i < 2) addHaz('kelp', p.x, p.y, 70, { q: Q }); else { var a = Math.random() * 6.283; addHaz('current', p.x, p.y, 100, { q: Q, vx: Math.cos(a), vy: Math.sin(a) }); } });
  },
  update: function (Q, Z, dt) {
    Q.pT -= dt;
    if (Q.pT <= 0) { Q.pT = 4.5; Q.idols.forEach(function (I) { if (I.got) return; I.ping = realT; rings.push({ x: I.x, y: I.y, r: 4, max: 80, life: 1.0, c: '#ffe070' }); }); sfx('select'); }
    Q.tT -= dt;
    if (Q.tT <= 0) { Q.tT = 14; hazards.forEach(function (h) { if (h.t === 'current' && h.k === Q.k) { var s = Math.random() < 0.5 ? 1 : -1, vx = h.vx; h.vx = -h.vy * s; h.vy = vx * s; } }); addToast('The currents turn!', '#80e0ff', 2.5); }
    Q.idols.forEach(function (I) {
      if (I.got || !near(I, 16)) return;
      I.got = true; Q.got++; sfx('level'); burst(I.x, I.y, ['#ffd860', '#ffffff', '#40e0c0'], 26, 80, true);
      addToast('Idol found! (' + Q.got + '/3)' + (Q.got === 3 ? ' Bring them back to the beacon.' : ''), '#ffd860', 4);
      qRingSpawn(Q, ['murkeel', 'drownling', 'barnacle'], 7, I.x, I.y, 120, false);
    });
    if (Q.got >= 3) { qArrows.push({ x: Q.cx, y: Q.cy, c: '#ffd860' }); if (Math.hypot(player.x - Q.cx, player.y - Q.cy) < 26) qWin(Q); }
    else Q.idols.forEach(function (I) { if (!I.got && realT - I.ping < 1.6) qArrows.push({ x: I.x, y: I.y, c: '#ffe070' }); });
  },
  draw: function (Q, cx, cy, lights) {
    Q.idols.forEach(function (I) {
      if (I.got || !inView(I.x, I.y, 20, cx, cy)) return;
      dspr(QS.idol, I.x, I.y + 3, cx, cy);
      if (Math.hypot(player.x - I.x, player.y - I.y) < 170 || realT - I.ping < 0.8) lights.push({ x: I.x, y: I.y - 3, r: 16, tint: 'gold', small: true });
    });
  },
  hud: function (Q) { return Q.got < 3 ? 'Idols found: ' + Q.got + ' / 3 (watch for their flash)' : 'Bring the 3 idols back to the beacon'; }
};
QT.bells = {
  start: function (Q, Z) { Q.rung = 0; Q.wave = []; Q.bells = qSpots(Q, 4, 360, 900, 70, 380).map(function (p) { return { x: p.x, y: p.y, rung: false, hold: 0, sw: 0 }; }); },
  update: function (Q, Z, dt) {
    Q.wave = Q.wave.filter(function (e) { return !e.dead; });
    var busy = Q.wave.length > 0;
    if (!busy && Q.rung >= 4) { qWin(Q); return; }
    Q.bells.forEach(function (B) {
      B.sw = Math.max(0, B.sw - dt);
      if (B.rung) return;
      var nr = near(B, 26);
      if (busy) { if (nr) Q.warn = 'Beat the wave first (' + Q.wave.length + ' left)'; B.hold = 0; return; }
      if (qHold(B, nr, 1.0, dt)) {
        B.rung = true; Q.rung++; B.sw = 2; sfx('boss'); shake = Math.max(shake, 6);
        rings.push({ x: B.x, y: B.y, r: 4, max: 160, life: 0.7, c: '#ffe080' }); rings.push({ x: B.x, y: B.y, r: 4, max: 100, life: 0.5, c: '#ffffff' });
        query(B.x, B.y, 150, function (e, dx, dy) { var dd = Math.hypot(dx, dy) || 1; if (!e.isBoss) { e.kx += dx / dd * 120; e.ky += dy / dd * 120; } });
        var Zm = Object.keys(ZONES[Q.k].mons), n = 9 + Q.rung * 5;
        Q.wave = qRingSpawn(Q, Zm, n, B.x, B.y, 165, true);
        for (var i = 0; i < 1 + Math.floor(Q.rung / 2); i++) { var el = qRingSpawn(Q, ['barnacle'], 1, B.x, B.y, 120, true)[0]; if (el) { el.elite = true; el.hp *= 2.5; el.maxHp = el.hp; el.sc *= 1.3; el.r *= 1.2; Q.wave.push(el); } }
        banner = { text: 'BELL ' + Q.rung + ' TOLLS: A WAVE ANSWERS!', life: 2.4 };
      }
    });
    if (busy) Q.wave.slice(0, 40).forEach(function (e) { if (Math.hypot(e.x - player.x, e.y - player.y) > 200) qArrows.push({ x: e.x, y: e.y, c: '#ff9090' }); });
    else Q.bells.forEach(function (B) { if (!B.rung) qArrows.push({ x: B.x, y: B.y, c: '#ffe080' }); });
    if (qArrows.length > 3) { qArrows.sort(function (a, c) { return Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(c.x - player.x, c.y - player.y); }); qArrows.length = 3; }
  },
  draw: function (Q, cx, cy, lights) {
    Q.bells.forEach(function (B) {
      if (!inView(B.x, B.y, 30, cx, cy)) return;
      var sw = B.sw > 0 ? Math.round(Math.sin(realT * 20) * 2 * B.sw) : 0;
      dspr(QS.bell, B.x + sw, B.y + 4, cx, cy);
      lights.push({ x: B.x, y: B.y - 5, r: B.rung ? 26 : 18, tint: 'gold', small: true });
    });
  },
  glow: function (Q, cx, cy) { Q.bells.forEach(function (B) { if (!B.rung && B.hold > 0) ringArc(B.x - cx, B.y - 5 - cy, 14, Math.min(1, B.hold), '#ffe080'); if (B.rung) pdigit(1 + Q.bells.filter(function (q) { return q.rung; }).indexOf(B), B.x - 1 - cx, B.y - 20 - cy, '#ffe080'); }); },
  hud: function (Q) { return Q.wave.length ? 'Bell ' + Q.rung + '/4: beat the wave (' + Q.wave.length + ' left)' : 'Ring the bells: ' + Q.rung + ' / 4'; }
};
QT.king = {
  start: function (Q, Z) {
    Q.cx = Z.cx; Q.cy = Z.cy; Q.rit = 1.8; Q.ph = 'dry'; Q.pt = 8; Q.n = 0; Q.R = 430;
    Q.plat = [[0, 0]].concat([[1, 0], [0, 1], [-1, 0], [0, -1]].map(function (d) { return [d[0] * 200, d[1] * 200]; })).map(function (o, i) {
      var x = Z.cx + o[0], y = Z.cy + o[1]; for (var t = 0; t < 6 && !walkable(x, y); t++) { x = Z.cx + o[0] * (0.85 - t * 0.12); y = Z.cy + o[1] * (0.85 - t * 0.12); }
      return { x: x, y: y, r: 58, i: i };
    });
  },
  risen: function (Q, P) { if (Q.ph === 'dry') return true; var even = Q.n % 2 === 0; return even ? (P.i === 0 || P.i === 1 || P.i === 3) : (P.i === 2 || P.i === 4); },
  onPlat: function (Q, x, y) { for (var i = 0; i < Q.plat.length; i++) { var P = Q.plat[i]; if (this.risen(Q, P) && Math.hypot(x - P.x, y - P.y) < P.r) return true; } return false; },
  env: function (Q, x, y, E) { if (Q.ph === 'flood' && Math.hypot(x - Q.cx, y - Q.cy) < Q.R && !this.onPlat(Q, x, y)) { E.slow = Math.min(E.slow, 0.55); E.deep = true; E.dmg = Math.max(E.dmg, 8); } },
  update: function (Q, Z, dt) {
    if (Q.rit > 0) { Q.rit -= dt; if (Q.rit <= 0) qBoss(Q, 'drownedking', Z.cx, Z.cy - 120); return; }
    Q.pt -= dt;
    if (Q.pt <= 0) {
      if (Q.ph === 'dry') { Q.ph = 'warn'; Q.pt = 2.4; sfx('warn'); addToast('The tide is rising! Get on a glowing platform.', '#80e0ff', 2.6); }
      else if (Q.ph === 'warn') { Q.ph = 'flood'; Q.pt = 7; shake = Math.max(shake, 4); sfx('boom'); }
      else { Q.ph = 'dry'; Q.pt = 8; Q.n++; }
    }
    if (Q.ph !== 'dry') { var self = this; Q.warn = Q.ph === 'warn' ? 'TIDE RISING: get on a glowing platform!' : (this.onPlat(Q, player.x, player.y) ? 'FLOOD: stay on the platform' : 'FLOOD: you are drowning! Get on a platform!'); Q.plat.forEach(function (P) { if (self.risen(Q, P) && !self.onPlat(Q, player.x, player.y)) qArrows.push({ x: P.x, y: P.y, c: '#ffe080' }); }); }
    if (qArrows.length > 2) { qArrows.sort(function (a, c) { return Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(c.x - player.x, c.y - player.y); }); qArrows.length = 1; }
    if (Q.boss && !Q.boss.dead && Q.ph === 'dry') qArrows.push({ x: Q.boss.x, y: Q.boss.y, c: '#c0f0d0' });
  },
  tiles: function (Q, cx, cy) {
    if (Q.ph === 'dry' || !inView(Q.cx, Q.cy, Q.R + 20, cx, cy)) return;
    var self = this, a = Q.ph === 'warn' ? 0.25 + 0.2 * Math.sin(realT * 10) : 0.9;
    tilesWhere(cx, cy, function (wx, wy, sx, sy, tx, ty) {
      var d = Math.hypot(wx - Q.cx, wy - Q.cy) + (hash(tx, ty) - 0.5) * 20;
      if (d < Q.R && !self.onPlat(Q, wx, wy)) waterTileAt(sx, sy, a);
    });
  },
  draw: function (Q, cx, cy, lights) {
    var self = this;
    Q.plat.forEach(function (P) {
      if (!inView(P.x, P.y, 70, cx, cy)) return;
      var up = self.risen(Q, P), glowP = Q.ph !== 'dry' && up;
      if (Q.ph === 'flood' && !up) return;
      var px = P.x - cx, py = P.y - cy;
      var PLT = artOn() && ART.applied.environment ? efr(glowP ? 'q_platform_1' : 'q_platform_0') : null;
      if (PLT) { var pls = P.r / 58; if (Math.abs(pls - 1) < 0.05) { adraw(PLT, px, py); artGlowPush(PLT, Math.round(px - PLT.ax), Math.round(py - PLT.ay)); } else adrawS(PLT, px, py, pls); } else {
      for (var dy = -P.r; dy <= P.r; dy += 2) { var hw = Math.sqrt(P.r * P.r - dy * dy); b.fillStyle = Math.abs(dy) > P.r - 4 ? '#3a4a50' : (dy & 4 ? '#5a6a68' : '#526260'); b.fillRect(Math.round(px - hw), Math.round(py + dy), Math.round(hw * 2), 2); }
      pcircle(px, py, P.r, glowP ? '#ffe080' : '#2a3a40'); pcircle(px, py, P.r - 1, glowP ? '#ffe080' : '#2a3a40'); }
      if (glowP) lights.push({ x: P.x, y: P.y, r: 40, tint: 'gold', small: true });
      if (Q.ph === 'warn' && !up && Math.floor(realT * 8) % 2) pcircle(px, py, P.r - 3, '#ff6060');
    });
  },
  hud: function (Q) { return Q.rit > 0 ? 'The waters churn...' : 'Defeat the Drowned King'; }
};


// ================= ROOTBOUND HOLLOW
QT.pods = {
  start: function (Q, Z) { Q.burnt = 0; Q.hatched = 0; Q.need = 12; Q.sT = 6; Q.pods = []; for (var i = 0; i < 5; i++) this.add(Q, i < 3 ? 12 : 0); },
  add: function (Q, extra) {
    var live = Q.pods.filter(function (p) { return !p.dead; }); if (live.length >= 6) return;
    var Z = ZONES[Q.k], sp = null;
    for (var t = 0; t < 200 && !sp; t++) { var a = Math.random() * 6.283, r = rand(120, 380), x = player.x + Math.cos(a) * r, y = player.y + Math.sin(a) * r; if (layoutZone(x, y) !== Q.k || clearAt(x, y) < 24 || !walkable(x, y) || Math.hypot(x - Z.cx, y - Z.cy) > 1000) continue; if (live.some(function (p) { return Math.hypot(p.x - x, p.y - y) < 90; })) continue; sp = { x: x, y: y }; }
    if (!sp) sp = qSpots(Q, 1, 200, 800, 26, 90, live)[0];
    var e = qEnt(Q, 'pod', sp.x, sp.y); if (!e) return;
    e.hp = e.maxHp = 34 + T * 0.12; e.hatch = e.h0 = rand(26, 33) + (extra || 0) + (mode === 'quick' ? 4 : 0);
    e.onDie = function () { if (e.hatched) return; Q.burnt++; burst(e.x, e.y, ['#ff9a30', '#ffe080', '#80c040'], 16, 60, true); if (Q.burnt >= Q.need) qWin(Q); };
    burst(sp.x, sp.y, ['#80c040', '#d0ff80'], 8, 40, true);
    Q.pods.push(e);
  },
  update: function (Q, Z, dt) {
    var self = this; Q.pods = Q.pods.filter(function (p) { return !p.dead; });
    Q.sT -= dt; if (Q.sT <= 0) { Q.sT = 6; this.add(Q); }
    Q.pods.forEach(function (p) {
      p.hatch -= dt;
      if (p.hatch <= 0) {
        p.hatched = true; p.dead = true; Q.hatched++; sfx('wave'); shake = Math.max(shake, 3);
        burst(p.x, p.y, ['#a0e050', '#ffe080', '#406020'], 26, 90, true); qRingSpawn(Q, ['sporebat', 'thornbug', 'sporebat', 'thornbug'], 4 + Math.floor(T / 180), p.x, p.y, 40, false);
        addToast('A pod hatched! (' + Q.hatched + '/6)', '#ff9898', 2.5);
        if (Q.hatched >= 6) { qFail('Six pods hatched. The nursery is overrun.'); return; }
      }
    });
    if (qActive !== Q) return;
    if (Q.pods.length < 3) this.add(Q);
    Q.pods.slice().sort(function (a, c) { return a.hatch - c.hatch; }).slice(0, 3).forEach(function (p) { qArrows.push({ x: p.x, y: p.y, c: p.hatch < 7 ? '#ff7050' : '#c0ff80' }); });
    Q.meters = [{ f: Q.burnt / Q.need, c: '#ffa030', l: 'BURNT' }, { f: Q.hatched / 6, c: '#ff5050', l: 'HATCHED' }];
    var soon = Q.pods.filter(function (p) { return p.hatch < 6; }).length; if (soon) Q.warn = soon + (soon > 1 ? ' pods are' : ' pod is') + ' about to hatch!';
  },
  glow: function (Q, cx, cy) {
    Q.pods.forEach(function (p) {
      if (p.dead || !inView(p.x, p.y, 20, cx, cy)) return;
      var f = 1 - p.hatch / p.h0; ringArc(p.x - cx, p.y - 4 - cy, 10, Math.max(0.02, f), p.hatch < 6 ? (Math.floor(realT * 8) % 2 ? '#ff5040' : '#ffe080') : '#a0e050');
    });
  },
  hud: function (Q) { return 'Pods burnt: ' + Q.burnt + ' / ' + Q.need + '   Hatched: ' + Q.hatched + ' / 6'; }
};
QT.bridges = {
  start: function (Q, Z) {
    Q.i = 0; Q.tT = 0; Q.bT = 0.4; Q.lit = 0; Q.hold = 0;
    var spots = [], prev = { x: Z.cx, y: Z.cy };
    for (var n = 0; n < 3; n++) {
      var best = null, bs = -1;
      for (var t = 0; t < 400; t++) {
        var a = Math.random() * 6.283, r = rand(330, 470), x = prev.x + Math.cos(a) * r, y = prev.y + Math.sin(a) * r;
        if (layoutZone(x, y) !== Q.k || clearAt(x, y) < 40 || nearGate(x, y, 150) || !walkable(x, y) || Math.hypot(x - Z.cx, y - Z.cy) > 1000) continue;
        var ok = true, steps = Math.ceil(r / 20);
        for (var s = 1; s < steps; s++) { var u = s / steps; if (clearAt(prev.x + (x - prev.x) * u, prev.y + (y - prev.y) * u) < 22) { ok = false; break; } }
        if (!ok) continue;
        var sc = Math.min.apply(null, spots.concat([{ x: Z.cx, y: Z.cy }]).map(function (p) { return Math.hypot(p.x - x, p.y - y); }));
        if (sc > bs) { bs = sc; best = { x: x, y: y }; }
      }
      if (!best) best = randFloor(Q.k, 300, 700, 40) || { x: prev.x + 200, y: prev.y };
      spots.push(best); prev = best;
    }
    Q.shr = spots.map(function (p) { return { x: p.x, y: p.y, lit: false, hold: 0 }; });
    Q.seg = null; this.grow(Q, { x: Z.cx, y: Z.cy }, Q.shr[0]);
  },
  grow: function (Q, a, c) {
    Q.seg = { ax: a.x, ay: a.y, bx: c.x, by: c.y, cut: 0, t: 0 }; Q.tT = qdur(22);
    hazards = hazards.filter(function (h) { return !(h.q === Q && segD(h.x, h.y, a.x, a.y, c.x, c.y) < h.r + 30); });
    addToast('A vine bridge grows toward the next shrine. Hurry!', '#c0ff80', 3);
  },
  onBridge: function (Q, x, y) { var S = Q.seg; if (!S || S.t < 0.6) return false; var u = segT(x, y, S.ax, S.ay, S.bx, S.by); return u >= S.cut && segD(x, y, S.ax, S.ay, S.bx, S.by) < 26; },
  env: function (Q, x, y, E) { if (this.onBridge(Q, x, y)) { E.slow = 1.25; E.dmg = 0; E.thorn = false; } },
  update: function (Q, Z, dt) {
    var S = Q.seg;
    if (S) {
      S.t += dt;
      var u = segT(player.x, player.y, S.ax, S.ay, S.bx, S.by);
      if (this.onBridge(Q, player.x, player.y) && u - 0.2 > S.cut) { var old = S.cut; S.cut = Math.min(0.85, u - 0.2); if (Math.floor(old * 10) !== Math.floor(S.cut * 10)) { var sx = S.ax + (S.bx - S.ax) * S.cut, sy = S.ay + (S.by - S.ay) * S.cut; burst(sx, sy, ['#80c040', '#406020'], 6, 40, false); sfx('hit'); addHaz('thorn', sx, sy, 30, { q: Q, life: 30 }); } }
      Q.tT -= dt;
      if (Q.tT <= 0) {
        damagePlayer(14 + T / 40); shake = Math.max(shake, 5); burst(player.x, player.y, ['#80c040', '#ff6050'], 20, 80, true);
        qRingSpawn(Q, ['bramble', 'thornbug', 'thornbug'], 6, player.x, player.y, 110, false);
        addToast('The brambles lash out! The bridge regrows.', '#ff9898', 3);
        S.cut = 0; S.t = 0.6; Q.tT = qdur(18);
      }
      if (Q.tT < 6) Q.warn = 'Brambles strike in ' + qsec(Q.tT) + 's!';
    }
    Q.bT -= dt;
    if (Q.bT <= 0) {
      Q.bT = 0.5;
      for (var t = 0; t < 6; t++) {
        var a = Math.random() * 6.283, r = rand(30, 140), x = player.x + (player.vx || 0) * 0.6 + Math.cos(a) * r, y = player.y + (player.vy || 0) * 0.6 + Math.sin(a) * r;
        if (!walkable(x, y) || layoutZone(x, y) !== Q.k || (S && segD(x, y, S.ax, S.ay, S.bx, S.by) < 60)) continue;
        if (Math.hypot(x - Z.cx, y - Z.cy) < 70) continue;
        addHaz('thorn', x, y, rand(26, 40), { q: Q, arm: 1.1, life: 16 }); break;
      }
      var mine = hazards.filter(function (h) { return h.q === Q; }); if (mine.length > 70) hazards.splice(hazards.indexOf(mine[0]), 1);
    }
    var nx = Q.shr[Q.i];
    if (nx) {
      if (qHold(nx, near(nx, 24), 0.8, dt)) {
        nx.lit = true; Q.lit++; Q.i++; sfx('level'); burst(nx.x, nx.y, ['#d0ff80', '#ffffff', '#80e040'], 30, 90, true); shake = Math.max(shake, 3);
        hazards = hazards.filter(function (h) { return !(h.q === Q && Math.hypot(h.x - nx.x, h.y - nx.y) < 120); });
        qRingSpawn(Q, ['mossboar', 'thornbug', 'sporebat'], 6 + Q.lit * 2, nx.x, nx.y, 150, false);
        if (Q.i < 3) { addToast('Shrine ' + Q.lit + '/3 lit!', '#d0ff80', 3); this.grow(Q, nx, Q.shr[Q.i]); }
        else { Q.seg = null; Q.heart = qElite(Q, 'bramble', nx.x + 90, nx.y, 'Bramble Heart', 9, function () { qWin(Q); }); }
      }
      if (nx) qArrows.push({ x: nx.x, y: nx.y, c: '#d0ff80' });
    } else if (Q.heart && !Q.heart.dead) qArrows.push({ x: Q.heart.x, y: Q.heart.y, c: '#ff8080' });
    if (S) Q.meters = [{ f: Math.max(0, Q.tT) / qdur(22), c: '#c0ff80', l: 'VINES' }];
  },
  draw: function (Q, cx, cy, lights) {
    var S = Q.seg;
    if (S) {
      var L = Math.hypot(S.bx - S.ax, S.by - S.ay), n = Math.floor(L / 3), grow = Math.min(1, S.t / 0.6);
      var nx = -(S.by - S.ay) / L, ny = (S.bx - S.ax) / L;
      if (artOn() && artBridge(S, L, grow, cx, cy)) {} else
      for (var i = 0; i <= n; i++) {
        var u = i / n; if (u < S.cut || u > grow) continue;
        var x = S.ax + (S.bx - S.ax) * u, y = S.ay + (S.by - S.ay) * u;
        if (!inView(x, y, 30, cx, cy)) continue;
        var sx = x - cx, sy = y - cy, wob = Math.sin(u * 40) * 1.5;
        b.fillStyle = '#2a4018'; b.fillRect(Math.round(sx + nx * (-22 + wob)), Math.round(sy + ny * (-22 + wob)), 2, 2); b.fillRect(Math.round(sx + nx * (22 + wob)), Math.round(sy + ny * (22 + wob)), 2, 2);
        if (i % 2 === 0) for (var w = -20; w <= 20; w += 2) { b.fillStyle = (i >> 1) % 4 === 0 ? '#5a3a20' : (Math.abs(w) > 17 ? '#4a7a2a' : '#7a5a34'); b.fillRect(Math.round(sx + nx * w), Math.round(sy + ny * w), 2, 2); }
        if (i % 9 === 0) { b.fillStyle = '#80c040'; b.fillRect(Math.round(sx + nx * 23), Math.round(sy + ny * 23 - 2), 2, 3); }
      }
      if (S.cut > 0) { var cxp = S.ax + (S.bx - S.ax) * S.cut, cyp = S.ay + (S.by - S.ay) * S.cut; if (inView(cxp, cyp, 20, cx, cy)) for (var k = 0; k < 4; k++) { b.fillStyle = '#4a7a2a'; b.fillRect(Math.round(cxp - cx + nx * (k * 10 - 15)), Math.round(cyp - cy + ny * (k * 10 - 15) + Math.sin(realT * 6 + k) * 2), 2, 4); } }
    }
    Q.shr.forEach(function (s, i) {
      if (!inView(s.x, s.y, 30, cx, cy)) return;
      dspr(QS.shrine[s.lit ? 1 : 0], s.x, s.y + 3, cx, cy);
      lights.push({ x: s.x, y: s.y - 3, r: s.lit ? 34 : i === Q.i ? 20 : 10, tint: 'green', small: true });
    });
  },
  glow: function (Q, cx, cy) { var nx = Q.shr[Q.i]; if (nx && inView(nx.x, nx.y, 30, cx, cy)) { if (nx.hold > 0) ringArc(nx.x - cx, nx.y - 3 - cy, 13, Math.min(1, nx.hold / 0.8), '#d0ff80'); pdigit(Q.i + 1, nx.x - 1 - cx, nx.y - 17 - cy, '#d0ff80'); } },
  hud: function (Q) { return Q.i < 3 ? 'Cross the vine bridge to shrine ' + (Q.i + 1) + ' of 3' : 'Destroy the Bramble Heart'; }
};
QT.lanterns = {
  start: function (Q, Z) { Q.prog = 0; Q.need = qdur(95); Q.sT = 3; Q.L = qSpots(Q, 3, 180, 380, 50, 260).map(function (p) { return { x: p.x, y: p.y, f: 100, out: false, lantern: true }; }); },
  update: function (Q, Z, dt) {
    var lit = 0, self = this;
    Q.L.forEach(function (L) {
      var snuff = 0;
      query(L.x, L.y, 26, function (e) { if (e.type === 'snuffer') snuff++; });
      L.snuff = snuff;
      L.f -= dt * (1 + snuff * 3);
      if (near(L, 46)) L.f += dt * 40;
      L.f = Math.max(0, Math.min(100, L.f));
      if (L.f <= 0 && !L.out) { L.out = true; sfx('hurt'); addToast('A lantern went out! Stand next to it to relight it.', '#ff9898', 3); }
      if (L.out && L.f >= 30) { L.out = false; sfx('select'); burst(L.x, L.y, ['#ffe080', '#ffffff'], 14, 60, true); }
      if (!L.out) lit++;
    });
    if (lit === 0) { Q.dark = (Q.dark || 0) + dt; Q.warn = 'All lanterns are out! Relight one now! (' + Math.max(0, qsec(4 - Q.dark)) + 's)'; if (Q.dark > 4) { qFail('All three lanterns went out.'); return; } } else Q.dark = 0;
    Q.prog += dt * lit / 3;
    Q.sT -= dt;
    if (Q.sT <= 0) {
      Q.sT = Math.max(4, 5.5 - Q.t / 50);
      var tg = Q.L.filter(function (L) { return !L.out; }); tg = tg[Math.floor(Math.random() * tg.length)];
      if (tg) qRingSpawn(Q, ['snuffer'], Q.t > 35 ? 2 : 1, tg.x, tg.y, 230, false).forEach(function (e) { e.tgt = tg; });
      if (Math.random() < 0.5) qRingSpawn(Q, ['mossboar', 'sporebat'], 3, player.x, player.y, Math.max(BW, BH) * 0.55, false);
    }
    Q.L.forEach(function (L) { if (L.f < 40 || L.snuff) qArrows.push({ x: L.x, y: L.y, c: L.out ? '#ff5050' : '#ffb040' }); });
    Q.meters = [{ f: Q.prog / Q.need, c: '#ffe080', l: 'DAWN' }].concat(Q.L.map(function (L, i) { return { f: L.f / 100, c: L.out ? '#ff5050' : L.f < 30 ? '#ff9040' : '#ffd060', l: 'LAMP ' + (i + 1), small: true }; }));
    var low = Q.L.filter(function (L) { return L.snuff; }).length; if (low) Q.warn = 'Snuffers are at a lantern!';
    if (Q.prog >= Q.need) qWin(Q);
  },
  draw: function (Q, cx, cy, lights) {
    Q.L.forEach(function (L) {
      if (inView(L.x, L.y, 30, cx, cy)) dspr(QS.lantern[L.out ? 1 : 0], L.x, L.y + 3, cx, cy);
      if (!L.out) lights.push({ x: L.x, y: L.y - 7, r: 22 + L.f * 0.42 + Math.sin(realT * 9 + L.x) * 2, tint: 'warm' });
    });
  },
  glow: function (Q, cx, cy) {
    Q.L.forEach(function (L, i) {
      if (!inView(L.x, L.y, 40, cx, cy)) return;
      var x = Math.round(L.x - cx - 8), y = Math.round(L.y - cy - 22);
      b.fillStyle = '#000'; b.fillRect(x - 1, y - 1, 18, 4); b.fillStyle = L.out ? '#ff5050' : L.f < 30 ? '#ff9040' : '#ffd060'; b.fillRect(x, y, Math.round(16 * L.f / 100), 2);
      if (L.out) pdigit(i + 1, L.x - 1 - cx, L.y - 30 - cy, '#ff8080');
    });
  },
  hud: function (Q) { return 'Keep the lanterns lit until dawn: ' + Math.floor(Q.prog / Q.need * 100) + '%'; }
};
QT.elder = {
  start: function (Q, Z) { Q.rit = 2; Q.gT = 4; Q.marks = []; },
  update: function (Q, Z, dt) {
    if (Q.rit > 0) { Q.rit -= dt; if (Q.rit <= 0) qBoss(Q, 'elderroot', Z.cx, Z.cy - 60); return; }
    var B = Q.boss; if (!B || B.dead) return;
    Q.gT -= dt;
    if (Q.gT <= 0 && !rootGrip) {
      var low = B.hp < B.maxHp * 0.5; Q.gT = low ? 3.4 : 4.6;
      var n = low ? 3 : 1;
      for (var i = 0; i < n; i++) { var a = Math.random() * 6.283, x = player.x + (player.vx || 0) * 0.55 + (i ? Math.cos(a) * 60 : 0), y = player.y + (player.vy || 0) * 0.55 + (i ? Math.sin(a) * 60 : 0); Q.marks.push({ x: x, y: y, t: 1.15, r: 30 }); }
      sfx('warn');
    }
    for (var m = Q.marks.length - 1; m >= 0; m--) {
      var M = Q.marks[m]; M.t -= dt;
      if (M.t <= 0) {
        Q.marks.splice(m, 1); burst(M.x, M.y, ['#80c040', '#5a3a20', '#d0ff80'], 16, 70, false); shake = Math.max(shake, 2);
        if (!rootGrip && Math.hypot(player.x - M.x, player.y - M.y) < M.r + 4 && !(player.inv > 0.3)) {
          var g = qEnt(Q, 'rootgrip', player.x, player.y + 1);
          if (g) { g.hp = g.maxHp = 60 + T * 0.2; g.life = 4; rootGrip = g; player.struggle = 0; damagePlayer(8 + T / 50); addToast('Roots grab you! Wiggle to break free!', '#c0ff80', 2.5); g.onDie = function () { rootGrip = null; burst(g.x, g.y, ['#80c040', '#5a3a20'], 18, 70, false); }; }
        }
      }
    }
    if (rootGrip && !rootGrip.dead) {
      rootGrip.x = player.x; rootGrip.y = player.y + 1; rootGrip.life -= dt;
      if (player.struggle > 1) { hurt(rootGrip, rootGrip.maxHp * 0.09 * player.struggle, 'struggle', 0, 0); player.struggle = 0; }
      if (rootGrip.life <= 0 && !rootGrip.dead) killEnemy(rootGrip);
      Q.warn = 'CAUGHT! Wiggle (move back and forth) to break free!';
    } else if (rootGrip) rootGrip = null;
    qArrows.push({ x: B.x, y: B.y, c: '#c0ff80' });
  },
  glow: function (Q, cx, cy) {
    Q.marks.forEach(function (M) {
      var f = 1 - M.t / 1.15; pcircle(M.x - cx, M.y - cy, M.r, Math.floor(realT * 12) % 2 ? '#d0ff80' : '#60a030'); pcircle(M.x - cx, M.y - cy, M.r * f, '#a0e050');
      for (var k = 0; k < 5; k++) { var a = k * 1.256 + realT; b.fillStyle = '#5a3a20'; b.fillRect(Math.round(M.x - cx + Math.cos(a) * M.r * f * 0.7), Math.round(M.y - cy + Math.sin(a) * M.r * f * 0.7), 2, 2); }
    });
  },
  hud: function (Q) { return Q.rit > 0 ? 'The roots awaken...' : 'Defeat the Elder Root. Step out of the green rings!'; }
};


// ================= OBSIDIAN FORGE
QT.slag = {
  start: function (Q, Z) {
    Q.cx = Z.cx; Q.cy = Z.cy; Q.done = 0; Q.sT = 9; Q.ch = [];
    var base = Math.random() * 6.283;
    for (var i = 0; i < 3; i++) {
      var best = null;
      for (var t = 0; t < 40 && !best; t++) {
        var a = base + i * 2.094 + rand(-0.3, 0.3), dist = rand(260, 480), px = Z.cx + Math.cos(a) * dist, py = Z.cy + Math.sin(a) * dist;
        if (!walkable(px, py) || clearAt(px, py) < 40) continue;
        var tx = -Math.sin(a), ty = Math.cos(a), ends = [];
        [1, -1].forEach(function (s) { var L = 0; while (L < 1000 && walkable(px + tx * s * (L + 8), py + ty * s * (L + 8))) L += 8; ends.push({ x: px + tx * s * (L + 24), y: py + ty * s * (L + 24) }); });
        var vx = px - Math.cos(a) * 85, vy = py - Math.sin(a) * 85;
        if (!walkable(vx, vy) || clearAt(vx, vy) < 18) { vx = px + Math.cos(a) * 85; vy = py + Math.sin(a) * 85; }
        if (!walkable(vx, vy)) continue;
        best = { ax: ends[0].x, ay: ends[0].y, bx: ends[1].x, by: ends[1].y, hw: 20, hot: true, surge: 0, sw: 0, valve: { x: vx, y: vy, hold: 0 } };
      }
      if (best) Q.ch.push(best);
    }
    // Softlock guard: ensure 3 divertable channels even on cramped layouts
    var gi = 0;
    while (Q.ch.length < 3 && gi < 3) {
      var ga = base + Q.ch.length * 2.094, gr = 220 + gi * 40;
      var gx = Z.cx + Math.cos(ga) * gr, gy = Z.cy + Math.sin(ga) * gr;
      if (!walkable(gx, gy)) { gx = Z.cx + (Q.ch.length - 1) * 90; gy = Z.cy + 80; }
      var gvx = gx + Math.cos(ga) * 70, gvy = gy + Math.sin(ga) * 70;
      if (!walkable(gvx, gvy)) { gvx = gx; gvy = gy; }
      Q.ch.push({ ax: gx - 120, ay: gy, bx: gx + 120, by: gy, hw: 20, hot: true, surge: 0, sw: 0, valve: { x: gvx, y: gvy, hold: 0 } });
      gi++;
    }
  },
  w: function (C) { return C.hw * (C.surge > 0 ? 1.7 : 1); },
  env: function (Q, x, y, E) { for (var i = 0; i < Q.ch.length; i++) { var C = Q.ch[i]; if (C.hot && segD(x, y, C.ax, C.ay, C.bx, C.by) < this.w(C)) { E.slow = Math.min(E.slow, 0.6); E.dmg = Math.max(E.dmg, 13 + T / 60); } } },
  update: function (Q, Z, dt) {
    var self = this;
    Q.sT -= dt;
    if (Q.sT <= 0) { Q.sT = 8; var hot = Q.ch.filter(function (C) { return C.hot; }); var C = hot[Math.floor(Math.random() * hot.length)]; if (C) { C.sw = 1.6; sfx('warn'); } }
    Q.ch.forEach(function (C, i) {
      if (C.sw > 0) { C.sw -= dt; if (C.sw <= 0) { C.surge = 3.2; shake = Math.max(shake, 3); sfx('boom'); } }
      if (C.surge > 0) C.surge -= dt;
      if (!C.hot) return;
      if (Math.random() < dt * 2) { var u = Math.random(), x = C.ax + (C.bx - C.ax) * u, y = C.ay + (C.by - C.ay) * u; if (Math.abs(x - player.x) < 300 && Math.abs(y - player.y) < 300) parts.push({ x: x, y: y, vx: rand(-10, 10), vy: -rand(20, 50), life: 0.8, max: 0.8, c: '#ffb040', glow: true }); }
      if (qHold(C.valve, near(C.valve, 24), 1.4, dt)) {
        C.hot = false; Q.done++; sfx('level'); shake = Math.max(shake, 4);
        for (var k = 0; k < 10; k++) { var u2 = k / 9; burst(C.ax + (C.bx - C.ax) * u2, C.ay + (C.by - C.ay) * u2, ['#806050', '#ffb040', '#3a2a24'], 5, 40, false); }
        addToast('Channel ' + Q.done + '/3 diverted! The lava cools.', '#ffb070', 3);
        qRingSpawn(Q, ['magmite', 'forgeimp', 'magmite'], 7 + Q.done * 2, player.x, player.y, 140, false);
        if (Q.done >= 3) Q.brute = qElite(Q, 'slagboar', player.x + 120, player.y, 'Slag Brute', 9, function () { qWin(Q); });
      }
      if (C.hot) qArrows.push({ x: C.valve.x, y: C.valve.y, c: '#ffb070' });
    });
    if (Q.brute && !Q.brute.dead) qArrows.push({ x: Q.brute.x, y: Q.brute.y, c: '#ff8080' });
    if (player.env && player.env.dmg > 10) Q.warn = 'You are standing in lava!';
    else if (Q.ch.some(function (C) { return C.sw > 0; })) Q.warn = 'A lava surge is coming!';
  },
  tiles: function (Q, cx, cy) {
    var self = this;
    Q.ch.forEach(function (C) {
      var L = Math.hypot(C.bx - C.ax, C.by - C.ay), a = Math.atan2(C.by - C.ay, C.bx - C.ax), w = self.w(C);
      b.save(); b.translate(Math.round(C.ax - cx), Math.round(C.ay - cy)); b.rotate(a);
      if (artOn() && artSlag(C, L, w)) { b.restore(); return; }
      if (C.hot) {
        b.fillStyle = '#3a1008'; b.fillRect(0, -w - 3, L, w * 2 + 6);
        b.fillStyle = '#b8300c'; b.fillRect(0, -w, L, w * 2);
        b.fillStyle = '#ff6a1a'; b.fillRect(0, -w * 0.55, L, w * 1.1);
        for (var s = 0; s < L / 7; s++) { var sx = ((s * 37 + realT * 26) % L), sy = (hash(s, 5) - 0.5) * w * 1.6; b.fillStyle = s % 3 ? '#ffc040' : '#fff0a0'; b.fillRect(Math.round(sx), Math.round(sy), 3, 1); }
        if (C.sw > 0 && Math.floor(realT * 10) % 2) { b.fillStyle = 'rgba(255,240,160,0.5)'; b.fillRect(0, -C.hw * 1.7, L, 2); b.fillRect(0, C.hw * 1.7 - 2, L, 2); }
      } else {
        b.fillStyle = '#1a1210'; b.fillRect(0, -C.hw - 2, L, C.hw * 2 + 4);
        b.fillStyle = '#2e2420'; b.fillRect(0, -C.hw, L, C.hw * 2);
        for (var s2 = 0; s2 < L / 9; s2++) { b.fillStyle = s2 % 4 ? '#3e3028' : '#5a2a14'; b.fillRect(Math.round(s2 * 9 + hash(s2, 2) * 4), Math.round((hash(s2, 7) - 0.5) * C.hw * 1.6), 4, 1); }
      }
      b.restore();
    });
  },
  draw: function (Q, cx, cy, lights) {
    Q.ch.forEach(function (C) {
      var L = Math.hypot(C.bx - C.ax, C.by - C.ay);
      if (C.hot) for (var d = 0; d < L; d += 46) { var x = C.ax + (C.bx - C.ax) * d / L, y = C.ay + (C.by - C.ay) * d / L; if (inView(x, y, 40, cx, cy)) lights.push({ x: x, y: y, r: 34 + (C.surge > 0 ? 12 : 0), tint: 'orange', small: true }); }
      var V = C.valve; if (inView(V.x, V.y, 30, cx, cy)) { dspr(QS.valve[C.hot ? 0 : 1], V.x, V.y + 4, cx, cy); lights.push({ x: V.x, y: V.y - 4, r: 18, tint: C.hot ? 'red' : 'teal', small: true }); }
    });
  },
  glow: function (Q, cx, cy) { Q.ch.forEach(function (C) { var V = C.valve; if (C.hot && V.hold > 0 && inView(V.x, V.y, 30, cx, cy)) ringArc(V.x - cx, V.y - 4 - cy, 13, Math.min(1, V.hold / 1.4), '#ffe070'); }); },
  hud: function (Q) { return Q.brute ? 'Defeat the Slag Brute' : 'Lava channels diverted: ' + Q.done + ' / 3 (stand on the valves)'; }
};
QT.anvil = {
  start: function (Q, Z) { Q.dur = qdur(95); Q.sT = 1.5; Q.lT = 9; Q.wT = 6; Q.cx = Z.cx; Q.cy = Z.cy; },
  update: function (Q, Z, dt) {
    var f = Q.t / Q.dur, dmg = 10 + T / 40;
    Q.sT -= dt;
    if (Q.sT <= 0) {
      Q.sT = 1.3 - f * 0.4;
      var n = 1 + Math.floor(f * 2.2);
      for (var i = 0; i < n; i++) { var lead = i === 0 ? 0.7 : 0, x = player.x + (player.vx || 0) * lead + (i ? rand(-110, 110) : rand(-12, 12)), y = player.y + (player.vy || 0) * lead + (i ? rand(-90, 90) : rand(-12, 12)); if (walkable(x, y)) slamAt(x, y, rand(22, 30), 1.15, dmg); }
    }
    Q.lT -= dt;
    if (Q.lT <= 0) {
      Q.lT = 12 - f * 3; var a = Math.random() * 3.1416, ca = Math.cos(a), sa = Math.sin(a), ofs = rand(-50, 50);
      for (var k = -6; k <= 6; k++) { var x2 = player.x - sa * ofs + ca * k * 34, y2 = player.y + ca * ofs + sa * k * 34; if (walkable(x2, y2)) slamAt(x2, y2, 22, 1.45, dmg); }
      addToast('Hammer line!', '#ffb070', 1.6); sfx('warn');
    }
    Q.wT -= dt;
    if (Q.wT <= 0) { Q.wT = 8; qRingSpawn(Q, ['forgeimp', 'magmite', 'slagboar', 'magmite'], 7 + Math.floor(f * 6), player.x, player.y, Math.max(BW, BH) * 0.55, false); }
    Q.meters = [{ f: Math.min(1, f), c: '#ffb070', l: 'ANVIL' }];
    if (Q.t >= Q.dur) qWin(Q);
  },
  hud: function (Q) { return 'Survive the hammers: ' + Math.max(0, qsec(Q.dur - Q.t)) + 's (they crush monsters too)'; }
};
QT.embers = {
  start: function (Q, Z) { Q.f = { x: Z.cx + 40, y: Z.cy }; if (!walkable(Q.f.x, Q.f.y)) Q.f = { x: Z.cx, y: Z.cy + 30 }; Q.lit = 0; Q.emberT = mode === 'quick' ? 42 : 36; Q.bT = 0; Q.B = qSpots(Q, 4, 380, 880, 50, 330).map(function (p) { return { x: p.x, y: p.y, lit: false }; }); player.carry = 0; },
  update: function (Q, Z, dt) {
    if (!player.carry && near(Q.f, 28)) { player.carry = Q.emberT; sfx('pickup'); burst(player.x, player.y, ['#ffb040', '#fff0a0'], 12, 50, true); addToast('Ember picked up! Run it to a brazier.', '#ffb070', 2.4); }
    if (player.carry) {
      player.carry -= dt;
      if (Math.random() < dt * 14) parts.push({ x: player.x + rand(-3, 3), y: player.y - 10, vx: rand(-8, 8), vy: -rand(10, 30), life: 0.5, max: 0.5, c: player.carry < 8 ? '#a05030' : '#ffb040', glow: true });
      Q.bT -= dt;
      if (Q.bT <= 0) { Q.bT = 4; qRingSpawn(Q, ['emberbat', 'emberbat', 'forgeimp'], 4, player.x, player.y, Math.max(BW, BH) * 0.5, false); }
      var self = this;
      Q.B.forEach(function (B) {
        if (B.lit || !near(B, 26) || !player.carry) return;
        B.lit = true; Q.lit++; player.carry = 0; sfx('level'); shake = Math.max(shake, 3); burst(B.x, B.y, ['#ff6020', '#ffe080', '#ffffff'], 30, 90, true);
        rings.push({ x: B.x, y: B.y, r: 4, max: 90, life: 0.5, c: '#ffb040' });
        query(B.x, B.y, 90, function (e) { if (!e.isBoss) hurt(e, 40 + T / 5, 'ember', 0, 0); });
        addToast('Brazier ' + Q.lit + '/4 lit!' + (Q.lit < 4 ? ' Get another ember from the forge.' : ''), '#ffe080', 3);
        if (Q.lit >= 4) qWin(Q);
      });
      if (qActive !== Q) return;
      if (player.carry <= 0) { player.carry = 0; burst(player.x, player.y, ['#5a4a40', '#806050'], 12, 40, false); sfx('hurt'); addToast('The ember cooled. Grab a new one at the forge.', '#ff9898', 3); }
      if (player.carry) { var un = Q.B.filter(function (B) { return !B.lit; }).sort(function (a, c) { return Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(c.x - player.x, c.y - player.y); }); if (un[0]) qArrows.push({ x: un[0].x, y: un[0].y, c: '#ffb040' }); if (player.carry < 8) Q.warn = 'The ember is cooling!'; }
    } else qArrows.push({ x: Q.f.x, y: Q.f.y, c: '#ffe080' });
    Q.meters = player.carry ? [{ f: player.carry / Q.emberT, c: player.carry < 8 ? '#ff5040' : '#ffb040', l: 'EMBER' }] : null;
  },
  draw: function (Q, cx, cy, lights) {
    if (inView(Q.f.x, Q.f.y, 30, cx, cy)) dspr(QS.forge, Q.f.x, Q.f.y + 4, cx, cy);
    lights.push({ x: Q.f.x, y: Q.f.y - 4, r: 40 + Math.sin(realT * 8) * 3, tint: 'orange' });
    Q.B.forEach(function (B) { if (inView(B.x, B.y, 30, cx, cy)) dspr(QS.brazier[B.lit ? 0 : 1], B.x, B.y + 4, cx, cy); if (B.lit) lights.push({ x: B.x, y: B.y - 6, r: 44 + Math.sin(realT * 9 + B.x) * 3, tint: 'warm' }); else lights.push({ x: B.x, y: B.y - 4, r: 12, tint: 'warm', small: true }); });
    if (player.carry) lights.push({ x: player.x, y: player.y - 10, r: 16 + player.carry * 0.6, tint: 'orange', small: true });
  },
  glow: function (Q, cx, cy) { if (player.carry) { var im = QS.ember; b.drawImage(im, Math.round(player.x - cx - 1), Math.round(player.y - cy - 18 + Math.sin(realT * 6))); } },
  hud: function (Q) { return player.carry ? 'Carry the ember to a dark brazier (' + qsec(player.carry) + 's)' : 'Braziers lit: ' + Q.lit + ' / 4. Grab an ember at the forge'; }
};
QT.titan = {
  start: function (Q, Z) { Q.rit = 2.2; Q.cx = Z.cx; Q.cy = Z.cy; Q.sT = 3; Q.pT = 2; Q.rT = 6; Q.heat = 1; },
  light: function (Q) { return 1; },
  update: function (Q, Z, dt) {
    if (Q.rit > 0) { Q.rit -= dt; shake = Math.max(shake, 1.5); if (Q.rit <= 0) qBoss(Q, 'forgetitan', Z.cx, Z.cy - 80); return; }
    var B = Q.boss; if (!B || B.dead) return;
    var h = B.hp > B.maxHp * 0.66 ? 1 : B.hp > B.maxHp * 0.33 ? 2 : 3;
    if (h > Q.heat) { Q.heat = h; B.heat = h; banner = { text: 'HEAT RISES: PHASE ' + h, life: 2.4, big: true }; sfx('boss'); shake = Math.max(shake, 8); eprojs = eprojs.filter(function (p) { return !p.pool; }); }
    var dmg = 13 + T / 35;
    Q.sT -= dt; if (Q.sT <= 0) { Q.sT = [0, 2.4, 1.8, 1.4][h]; slamAt(player.x + (player.vx || 0) * 0.6, player.y + (player.vy || 0) * 0.6, 28, 1.15, dmg); }
    if (h >= 2) { Q.pT -= dt; if (Q.pT <= 0) { Q.pT = h === 3 ? 1.1 : 1.6; var a = Math.random() * 6.283, r = rand(60, 260), x = Q.cx + Math.cos(a) * r, y = Q.cy + Math.sin(a) * r; if (walkable(x, y) && Math.hypot(x - player.x, y - player.y) > 40) poolAt(x, y, rand(22, 32), dmg * 0.6, 6, '#ff6020', 0.9); } }
    if (h >= 3) { Q.rT -= dt; if (Q.rT <= 0) { Q.rT = 5; var g = Math.atan2(player.y - B.y, player.x - B.x) + rand(-1.2, 1.2), n = 30; for (var k = 0; k < n; k++) { var aa = k / n * 6.283; var df = Math.atan2(Math.sin(aa - g), Math.cos(aa - g)); if (Math.abs(df) < 0.42) continue; fireEnemyShot(B, aa, 70, dmg * 0.5, '#ffb040', 6); } sfx('shoot'); addToast('Fire ring! Find the gap.', '#ffb070', 1.6); } }
    Q.meters = [{ f: h / 3, c: ['#ffb040', '#ffb040', '#ff7020', '#ff3010'][h], l: 'HEAT' }];
    qArrows.push({ x: B.x, y: B.y, c: '#ffb070' });
  },
  tiles: function (Q, cx, cy) {
    if (!Q.boss || Q.heat < 2 || !inView(Q.cx, Q.cy, 500, cx, cy)) return;
    var a = Q.heat === 3 ? 0.22 : 0.12;
    tilesWhere(cx, cy, function (wx, wy, sx, sy, tx, ty) { if (Math.hypot(wx - Q.cx, wy - Q.cy) < 460 && hash(tx, ty) < (Q.heat === 3 ? 0.45 : 0.25)) { if (!g19Heat(sx, sy, tx, ty, a)) { b.fillStyle = 'rgba(255,90,20,' + (a + 0.08 * Math.sin(realT * 3 + tx)) + ')'; b.fillRect(sx + 3, sy + 7, 10, 1); b.fillRect(sx + 7, sy + 3, 1, 10); } } });
  },
  hud: function (Q) { return Q.rit > 0 ? 'The forge roars to life...' : 'Defeat the Forge Titan (heat phase ' + Q.heat + '/3)'; }
};


// ================= THE HOLLOW STAR
QT.echo = {
  start: function (Q, Z) {
    Q.i = 0; Q.pT = 0.5; Q.ping = -9; Q.motes = [];
    var pts = qSpots(Q, 5, 260, 820, 40, 280);
    while (pts.length < 5) { var fb = randFloor(Q.k, 200, 700, 30) || { x: Z.cx + 80 * pts.length, y: Z.cy }; pts.push(fb); }
    Q.S = this.order(Z, pts).map(function (p) { return { x: p.x, y: p.y, lit: false }; });
    Q.need = Math.max(1, Q.S.length);
  },
  order: function (Z, pts) { var out = [], cur = { x: Z.cx, y: Z.cy }, left = pts.slice(); while (left.length) { left.sort(function (a, c) { return Math.hypot(a.x - cur.x, a.y - cur.y) - Math.hypot(c.x - cur.x, c.y - cur.y); }); cur = left.shift(); out.push(cur); } return out; },
  light: function (Q) { return 0.68; },
  update: function (Q, Z, dt) {
    var nx = Q.S[Q.i];
    Q.pT -= dt;
    if (nx && Q.pT <= 0) {
      Q.pT = 3.2; Q.ping = realT; sfx('select'); rings.push({ x: player.x, y: player.y, r: 4, max: 70, life: 0.6, c: '#80e0ff' });
      var path = this.path(player, nx);
      for (var m = 0; m < 6; m++) Q.motes.push({ path: path, d: -m * 14, life: 2.6 });
    }
    for (var i = Q.motes.length - 1; i >= 0; i--) { var M = Q.motes[i]; M.d += dt * 140; M.life -= dt; if (M.life <= 0) Q.motes.splice(i, 1); }
    if (nx && near(nx, 22)) {
      nx.lit = true; Q.i++; sfx('level'); burst(nx.x, nx.y, ['#80e0ff', '#ffffff', '#a070ff'], 26, 90, true); rings.push({ x: nx.x, y: nx.y, r: 4, max: 110, life: 0.6, c: '#80e0ff' });
      addToast('Echo stone ' + Q.i + '/' + Q.need + ' awakened!', '#80e0ff', 3); Q.pT = 0.8;
      qRingSpawn(Q, ['voidbat', 'nullslime', 'voidbat', 'starspider'], 6 + Q.i * 2, nx.x, nx.y, 150, false);
      if (Q.i >= Q.need) Q.wraith = qElite(Q, 'voidmage', nx.x + 100, nx.y, 'Echo Wraith', 6, function () { qWin(Q); });
    }
    if (Q.wraith && !Q.wraith.dead) qArrows.push({ x: Q.wraith.x, y: Q.wraith.y, c: '#ff8080' });
    else if (nx && realT - Q.ping < 1.2) qArrows.push({ x: nx.x, y: nx.y, c: '#80e0ff' });
  },
  path: function (from, to) {
    var pts = [{ x: from.x, y: from.y }], x = from.x, y = from.y;
    for (var s = 0; s < 120; s++) {
      var dx = to.x - x, dy = to.y - y, d = Math.hypot(dx, dy); if (d < 12) break;
      var best = null, bd = 1e9;
      for (var k = -3; k <= 3; k++) { var a = Math.atan2(dy, dx) + k * 0.4, x2 = x + Math.cos(a) * 12, y2 = y + Math.sin(a) * 12; if (!walkable(x2, y2)) continue; var sc = Math.hypot(to.x - x2, to.y - y2) + Math.abs(k) * 3 - clearAt(x2, y2) * 0.15; if (sc < bd) { bd = sc; best = { x: x2, y: y2 }; } }
      if (!best) break; x = best.x; y = best.y; pts.push(best);
    }
    return pts;
  },
  glow: function (Q, cx, cy) {
    Q.motes.forEach(function (M) {
      if (M.d < 0) return; var idx = Math.floor(M.d / 12); if (idx >= M.path.length) return;
      var p = M.path[idx], a = Math.min(1, M.life);
      b.globalAlpha = a; b.fillStyle = '#c0f4ff'; b.fillRect(Math.round(p.x - cx) - 1, Math.round(p.y - cy) - 1, 3, 3); b.fillStyle = '#ffffff'; b.fillRect(Math.round(p.x - cx), Math.round(p.y - cy), 1, 1); b.globalAlpha = 1;
    });
    Q.S.forEach(function (s, i) { if (!s.lit && i === Q.i && inView(s.x, s.y, 20, cx, cy) && realT - Q.ping < 1) dotCircle(s.x - cx, s.y - 4 - cy, 8 + (realT - Q.ping) * 30, '#80e0ff', 4); });
  },
  draw: function (Q, cx, cy, lights) {
    Q.S.forEach(function (s) { if (inView(s.x, s.y, 20, cx, cy)) dspr(QS.stone[s.lit ? 1 : 0], s.x, s.y + 3, cx, cy); if (s.lit) lights.push({ x: s.x, y: s.y - 3, r: 30, tint: 'cyan', small: true }); });
    Q.motes.forEach(function (M, i) { if (i % 3 || M.d < 0) return; var idx = Math.floor(M.d / 12); if (idx < M.path.length) lights.push({ x: M.path[idx].x, y: M.path[idx].y, r: 12, tint: 'cyan', small: true }); });
  },
  hud: function (Q) { return Q.wraith ? 'Defeat the Echo Wraith' : 'Follow the echoes: stone ' + Math.min(Q.i + 1, Q.need) + ' of ' + Q.need; }
};
QT.void = {
  start: function (Q, Z) {
    Q.lv = 1; Q.lit = 0; Q.gT = 0; Q.sT = 5;
    Q.B = qSpots(Q, 5, 260, 820, 45, 280).map(function (p) { return { x: p.x, y: p.y, lit: false, hold: 0 }; });
    qSpots(Q, 7, 250, 1000, 70, 220, Q.B).forEach(function (p) { addHaz('void', p.x, p.y, rand(70, 100), { q: Q }); });
  },
  light: function (Q) { return Q.lv; },
  update: function (Q, Z, dt) {
    var inVoid = player.env && player.env.dark < 1;
    Q.lv = Math.max(0.38, Q.lv - dt * (0.62 / qdur(16)) * (inVoid ? 2.5 : 1));
    if (Q.lv <= 0.4) { Q.gT += dt; Q.warn = 'The void gnaws at you! Relight a brazier!'; if (Q.gT > 1) { Q.gT = 0; damagePlayer(9 + T / 35); } } else Q.gT = 0;
    var self = this;
    Q.B.forEach(function (B) {
      if (B.lit) return;
      if (qHold(B, near(B, 24), 0.8, dt)) {
        B.lit = true; Q.lit++; Q.lv = 1; sfx('level'); burst(B.x, B.y, ['#c080ff', '#ffffff', '#ffe080'], 30, 90, true); rings.push({ x: B.x, y: B.y, r: 4, max: 120, life: 0.6, c: '#c080ff' });
        query(B.x, B.y, 110, function (e, dx, dy) { if (!e.isBoss) { var dd = Math.hypot(dx, dy) || 1; e.kx += dx / dd * 150; e.ky += dy / dd * 150; } });
        addToast('Brazier ' + Q.lit + '/5 lit! Your light returns.', '#d0a0ff', 3);
        qRingSpawn(Q, ['gazer', 'voidbat', 'nullslime'], 5 + Q.lit, player.x, player.y, Math.max(BW, BH) * 0.5, false);
        if (Q.lit >= 5) qWin(Q);
      }
    });
    if (qActive !== Q) return;
    Q.sT -= dt; if (Q.sT <= 0) { Q.sT = 6; qRingSpawn(Q, ['voidbat', 'voidbat', 'gazer'], 5, player.x, player.y, Math.max(BW, BH) * 0.55, false); }
    var un = Q.B.filter(function (B) { return !B.lit; }).sort(function (a, c) { return Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(c.x - player.x, c.y - player.y); });
    un.slice(0, 2).forEach(function (B) { qArrows.push({ x: B.x, y: B.y, c: '#c080ff' }); });
    Q.meters = [{ f: (Q.lv - 0.38) / 0.62, c: Q.lv < 0.5 ? '#ff5050' : '#c080ff', l: 'LIGHT' }];
  },
  draw: function (Q, cx, cy, lights) { Q.B.forEach(function (B) { if (inView(B.x, B.y, 30, cx, cy)) dspr(QS.brazier[B.lit ? 0 : 1], B.x, B.y + 4, cx, cy); lights.push({ x: B.x, y: B.y - 5, r: B.lit ? 46 : 14, tint: B.lit ? 'warm' : 'void', small: !B.lit }); }); },
  glow: function (Q, cx, cy) { Q.B.forEach(function (B) { if (!B.lit && B.hold > 0) ringArc(B.x - cx, B.y - 4 - cy, 13, Math.min(1, B.hold / 0.8), '#d0a0ff'); }); },
  hud: function (Q) { return 'Braziers lit: ' + Q.lit + ' / 5. Your light is fading'; }
};
QT.shades = {
  start: function (Q, Z) { Q.w = 0; Q.wave = []; Q.gap = 1.5; refreshShadeSprite(); },
  update: function (Q, Z, dt) {
    Q.wave = Q.wave.filter(function (e) { return !e.dead; });
    if (!Q.wave.length && !Q.big) {
      Q.gap -= dt;
      if (Q.gap <= 0) {
        if (Q.w < 3) {
          Q.w++; var n = 3 + Q.w * 2; Q.gap = 2.5;
          Q.wave = qRingSpawn(Q, ['shade'], n, player.x, player.y, 150, true);
          Q.wave.forEach(function (e) { e.hp *= 1 + Q.w * 0.35; e.maxHp = e.hp; e.shT = rand(1.5, 3); });
          banner = { text: 'SHADOW WAVE ' + Q.w + ' / 3', life: 2.2, big: true }; sfx('wave');
        } else Q.big = qElite(Q, 'shade', player.x + 120, player.y, 'Your Shadow', 14, function () { qWin(Q); });
      }
    }
    Q.wave.concat(Q.big && !Q.big.dead ? [Q.big] : []).forEach(function (e) {
      e.shT = (e.shT || 2) - dt;
      if (e.shT <= 0) { e.shT = e.elite ? 1.4 : rand(2.4, 3.6); var a = Math.atan2(player.y - e.y, player.x - e.x); var n = e.elite ? 5 : 1; for (var k = 0; k < n; k++) fireEnemyShot(e, a + (k - (n - 1) / 2) * 0.22, 85, e.dmg * 0.55, '#c080ff', 4); }
      if (Math.hypot(e.x - player.x, e.y - player.y) > 220) qArrows.push({ x: e.x, y: e.y, c: '#c080ff' });
    });
    if (qArrows.length > 3) qArrows.length = 3;
  },
  hud: function (Q) { return Q.sm ? 'THE SHADOW MAN' : Q.big ? 'Defeat your Shadow' : Q.w ? 'Shadow wave ' + Q.w + ' / 3: ' + Q.wave.length + ' left' : 'Your shadows gather...'; }
};
QT.maw = {
  start: function (Q, Z) { Q.rit = 2.6; Q.cx = Z.cx; Q.cy = Z.cy; },
  light: function (Q) { var B = Q.boss; if (!B || B.dead) return 1; var d = Math.hypot(player.x - B.x, player.y - B.y); return 1 - 0.4 * Math.max(0, 1 - d / 240); },
  update: function (Q, Z, dt) {
    if (Q.rit > 0) { Q.rit -= dt; if (Math.random() < 0.8) { var a = Math.random() * 6.283; parts.push({ x: Z.cx + Math.cos(a) * 70, y: Z.cy + Math.sin(a) * 70, vx: -Math.cos(a) * 60, vy: -Math.sin(a) * 60, life: 1.1, max: 1.1, c: '#a060ff', glow: true }); } if (Q.rit <= 0) qBoss(Q, 'starvedmaw', Z.cx, Z.cy - 60); return; }
    var B = Q.boss; if (!B || B.dead) return;
    if (B.ph === 'tele') Q.warn = 'THE MAW INHALES: run away from it!';
    if (B.ph === 'pull') Q.warn = 'Run against the pull!';
    qArrows.push({ x: B.x, y: B.y, c: '#c080ff' });
  },
  glow: function (Q, cx, cy) {
    var B = Q.boss; if (!B || B.dead || (B.ph !== 'pull' && B.ph !== 'tele')) return;
    for (var i = 0; i < 4; i++) { var r = (B.ph === 'pull' ? 200 : 140) - ((realT * 90 + i * 50) % 200); if (r > 4) dotCircle(B.x - cx, B.y - cy, r, B.ph === 'pull' ? '#c080ff' : 'rgba(200,140,255,0.5)', 6, realT); }
  },
  hud: function (Q) { return Q.rit > 0 ? 'Hunger gathers a mouth...' : 'Starve the Starved Maw'; }
};
function refreshShadeSprite() {
  var P = PLAYERS[curChar] || PLAYER;
  ENEMY_SPR.shade = withVariants(P.frames.map(function (f) { var o = mk(f.width, f.height), x = o.getContext('2d'); x.drawImage(f, 0, 0); x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(40,10,70,0.72)'; x.fillRect(0, 0, f.width, f.height); x.globalCompositeOperation = 'source-over'; x.fillStyle = '#ff60ff'; return o; }));
}

// ================= BOSS AIs
function aiShade(e, dt, dx, dy, d) {
  var low = e.hp < e.maxHp * 0.5;
  e.a -= dt; e.pt -= dt;
  if (e.ph === 'walk') {
    bossApproach(e, dt, dx, dy, d, 80);
    if (e.a <= 0) { e.a = low ? 2 : 2.8; var a0 = Math.atan2(dy, dx); for (var k = -2; k <= 2; k++) fireEnemyShot(e, a0 + k * 0.2, 90, e.dmg * 0.45, '#e0d8ff', 4); sfx('shoot'); }
    if (e.pt <= 0) { e.ph = 'tele'; e.pt = 0.75; e.ddx = dx / d; e.ddy = dy / d; e.tl = 120; sfx('warn'); }
  } else if (e.ph === 'tele') { if (e.pt > 0.25) { e.ddx = dx / d; e.ddy = dy / d; } if (e.pt <= 0) { e.ph = 'dash'; e.pt = 0.45; sfx('dash'); } }
  else { e.x += e.ddx * 240 * dt; e.y += e.ddy * 240 * dt; if (e.pt <= 0) { e.ph = 'walk'; e.pt = low ? 4 : 5.5; e.tl = 0; } }
}
function aiWyrm(e, dt, dx, dy, d) {
  var low = e.hp < e.maxHp * 0.5, k, Q = e.q;
  e.a -= dt; e.pt -= dt; e.c -= dt;
  if (low && e.c <= 0) { e.c = 1.7; for (k = 0; k < 4; k++) { var x = player.x + (k ? rand(-90, 90) : (player.vx || 0) * 0.5), y = player.y + (k ? rand(-70, 70) : (player.vy || 0) * 0.5); if (walkable(x, y)) hailAt(x, y, 14, 1.05, e.dmg * 0.6); } }
  if (e.ph === 'walk') {
    bossApproach(e, dt, dx, dy, d, 90);
    if (e.a <= 0) { e.a = low ? 2.2 : 3; var a0 = Math.atan2(dy, dx), n = low ? 5 : 3; for (k = 0; k < n; k++) fireEnemyShot(e, a0 + (k - (n - 1) / 2) * 0.25, 95, e.dmg * 0.5, '#9ae8ff', 4); sfx('frost'); }
    if (e.pt <= 0) { e.ph = 'tele'; e.pt = 0.95; e.ddx = dx / d; e.ddy = dy / d; e.tl = 150; sfx('warn'); }
  } else if (e.ph === 'tele') { if (e.pt > 0.3) { e.ddx = dx / d; e.ddy = dy / d; } if (e.pt <= 0) { e.ph = 'dash'; e.pt = 0.6; sfx('dash'); } }
  else {
    e.x += e.ddx * 245 * dt; e.y += e.ddy * 245 * dt; e.pf -= dt;
    if (e.pf <= 0) { e.pf = 0.1; if (Q) { addHaz('ice', e.x, e.y, 24, { q: Q, life: 12 }); var mine = hazards.filter(function (h) { return h.q === Q; }); if (mine.length > 60) hazards.splice(hazards.indexOf(mine[0]), 1); } }
    if (e.pt <= 0) { for (k = 0; k < 14; k++) fireEnemyShot(e, k / 14 * 6.283, 72, e.dmg * 0.4, '#9ae8ff', 4); sfx('frost'); shake = Math.max(shake, 3); e.ph = 'walk'; e.pt = low ? 4.5 : 6.5; e.tl = 0; }
  }
}
function aiKing(e, dt, dx, dy, d) {
  var Q = e.q, fl = Q && Q.ph === 'flood', low = e.hp < e.maxHp * 0.5, k;
  e.a -= dt; e.c -= dt; e.g -= dt;
  bossApproach(e, dt * (fl ? 1.5 : 1), dx, dy, d, 70);
  if (e.a <= 0) { e.a = low ? 2 : 2.8; var a0 = Math.atan2(dy, dx); for (k = -1; k <= 1; k++) fireEnemyShot(e, a0 + k * 0.18, 105, e.dmg * 0.5, '#80ffd0', 4); sfx('shoot'); }
  if (fl && e.g <= 0) { e.g = 2.2; var off = Math.random(); for (k = 0; k < 12; k++) fireEnemyShot(e, (k + off) / 12 * 6.283, 60, e.dmg * 0.4, '#a0e8ff', 5); }
  if (e.c <= 0) { e.c = 10; if (Q) qRingSpawn(Q, ['drownling', 'murkeel'], low ? 5 : 3, e.x, e.y, 70, false); }
}
function aiElder(e, dt, dx, dy, d) {
  var low = e.hp < e.maxHp * 0.5, k;
  e.a -= dt; e.c -= dt; e.g -= dt;
  bossApproach(e, dt, dx, dy, d, 110);
  if (e.a <= 0) { e.a = low ? 2.3 : 3.1; var a0 = Math.atan2(dy, dx); for (k = -3; k <= 3; k++) fireEnemyShot(e, a0 + k * 0.17, 80, e.dmg * 0.45, '#a0e050', 4.5); sfx('shoot'); }
  if (e.c <= 0) { e.c = 9; if (e.q) qRingSpawn(e.q, ['mossboar', 'thornbug', 'thornbug'], low ? 6 : 4, e.x, e.y, 80, false); }
  if (low && e.g <= 0) { e.g = 5.5; var ux = dx / d, uy = dy / d; for (k = 1; k <= 8; k++) { var x = e.x + ux * k * 30, y = e.y + uy * k * 30; if (walkable(x, y)) poolAt(x, y, 13, e.dmg * 0.6, 1.4 + k * 0.05, '#80c040', 0.8 + k * 0.06); } sfx('warn'); }
}
function aiTitan(e, dt, dx, dy, d) {
  var h = e.heat || 1, k;
  e.a -= dt; e.pt -= dt;
  if (e.ph === 'walk') {
    bossApproach(e, dt * (0.8 + h * 0.15), dx, dy, d, 50);
    if (e.a <= 0) { e.a = 3.4 - h * 0.5; var a0 = Math.atan2(dy, dx); for (k = -2; k <= 2; k++) fireEnemyShot(e, a0 + k * 0.22, 85, e.dmg * 0.45, '#ffb040', 4); sfx('shoot'); }
    if (e.pt <= 0) { e.ph = 'tele'; e.pt = 1.0; sfx('warn'); poolAt(e.x, e.y, 64, 0, 1.0, '#ffb040', 1.0); }
  } else if (e.ph === 'tele') {
    if (e.pt <= 0) {
      if (d < 70) damagePlayer(e.dmg * 1.1);
      for (k = 0; k < 16 + h * 4; k++) fireEnemyShot(e, k / (16 + h * 4) * 6.283, 70, e.dmg * 0.4, '#ff7020', 4);
      shake = Math.max(shake, 7); sfx('boom'); rings.push({ x: e.x, y: e.y, r: 4, max: 90, life: 0.4, c: '#ffb040' });
      e.ph = 'walk'; e.pt = 6 - h;
    }
  }
}
function aiMaw(e, dt, dx, dy, d) {
  var low = e.hp < e.maxHp * 0.4, k;
  e.a -= dt; e.c -= dt; e.pt -= dt; e.g -= dt;
  if (e.ph === 'walk') {
    bossApproach(e, dt * 0.8, dx, dy, d, 120);
    if (e.a <= 0) { e.a = low ? 2.1 : 3; var off = Math.random(); for (k = 0; k < 18; k++) fireEnemyShot(e, (k + off) / 18 * 6.283, 62, e.dmg * 0.4, '#c080ff', 6); sfx('shoot'); }
    if (e.c <= 0) { e.c = 8; if (e.q) qRingSpawn(e.q, ['voidbat'], low ? 7 : 5, e.x, e.y, 60, false); }
    if (e.pt <= 0) { e.ph = 'tele'; e.pt = 1.3; sfx('warn'); banner = { text: 'THE MAW INHALES', life: 1.5 }; }
  } else if (e.ph === 'tele') { if (e.pt <= 0) { e.ph = 'pull'; e.pt = 2.6; sfx('charge'); } }
  else {
    var pull = 34 * dt, nx = player.x - dx / d * pull, ny = player.y - dy / d * pull;
    if (d > 26 && walkable(nx, ny)) { player.x = nx; player.y = ny; }
    query(e.x, e.y, 70, function (o) { if (o === e || o.isBoss || o.elite || ET[o.type].still) return; o.dead = true; burst(o.x, o.y, ['#c080ff', '#ffffff'], 6, 40, true); e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.004); });
    if (d < 34) damagePlayer(e.dmg * 0.8);
    if (e.pt <= 0) { e.ph = 'walk'; e.pt = low ? 7 : 9.5; }
  }
  if (low && e.g <= 0) { e.g = 1.3; for (k = 0; k < 3; k++) { var x = player.x + (k ? rand(-100, 100) : (player.vx || 0) * 0.5), y = player.y + (k ? rand(-80, 80) : (player.vy || 0) * 0.5); if (walkable(x, y)) hailAt(x, y, 13, 1.0, e.dmg * 0.55, '#d0a0ff'); } }
}
BOSSAI.mirrorshade = aiShade; BOSSAI.frostwyrm = aiWyrm; BOSSAI.drownedking = aiKing; BOSSAI.elderroot = aiElder; BOSSAI.forgetitan = aiTitan; BOSSAI.starvedmaw = aiMaw;


// ---------------------------------------------------------------- map weapons, supports, characters
WDEF.icicle = { name: 'Icicle Lance', desc: ['Fires an ice lance for 15 damage that pierces 3 foes.', 'Damage +25%.', '+1 lance, pierce 4.', 'Damage +30%, cooldown -10%.', '+1 lance, pierce 6, damage +25%.'] };
WDEF.tide = { name: 'Tidal Wave', desc: ['A wave in front of you hits for 14 and knocks foes back.', 'Wider wave, damage +30%.', 'Damage +20%, reach +10%.', 'Wider wave, damage +20%, cooldown -10%.', 'Wider wave, damage +25%, cooldown -12%.'] };
WDEF.seed = { name: 'Seed Bomb', desc: ['Lobs a seed that leaves a slowing thorn patch (11 damage per second).', 'Thorns +35%.', '+1 seed, bigger patches.', 'Thorns +25%, patches last 1s longer.', '+1 seed, thorns +25%, cooldown -15%.'] };
WDEF.hammer = { name: 'Forge Hammer', desc: ['A hammer slams the biggest crowd for 30 damage.', 'Damage +25%.', 'Damage +15%, wider slam, cooldown -10%.', 'Damage +25%.', '+1 hammer, damage +20%, wider slam.'] };
WDEF.beam = { name: 'Star Beam', desc: ['A starlight beam sweeps around you for 9 damage.', 'Longer beam, damage +35%.', '+1 beam.', 'Longer beam, damage +25%, faster spin.', '+1 beam, damage +25%.'] };
WSTAT.icicle = { count: [0, 1, 1, 2, 2, 3, 4], dmg: [0, 15, 19, 19, 25, 31, 40], pierce: [0, 3, 3, 4, 4, 6, 99], cd: [0, 1.6, 1.5, 1.45, 1.3, 1.15, 0.9] };
WSTAT.tide = { dmg: [0, 14, 18, 22, 26, 32, 40], range: [0, 90, 100, 112, 120, 135, 150], arc: [0, 1.6, 1.9, 1.9, 2.2, 2.5, 6.2832], cd: [0, 2.6, 2.4, 2.25, 2.0, 1.75, 1.6] };
WSTAT.seed = { count: [0, 1, 1, 2, 2, 3, 4], dps: [0, 11, 15, 15, 19, 24, 34], r: [0, 18, 19, 22, 23, 26, 34], life: [0, 3, 3, 3.2, 4.2, 4.4, 5.5], cd: [0, 2.8, 2.6, 2.5, 2.4, 2.0, 1.7] };
WSTAT.hammer = { count: [0, 1, 1, 1, 1, 2, 3], dmg: [0, 30, 38, 44, 54, 66, 100], r: [0, 24, 26, 29, 30, 33, 42], cd: [0, 2.8, 2.7, 2.4, 2.3, 2.0, 1.6] };
WSTAT.beam = { count: [0, 1, 1, 2, 2, 3, 4], len: [0, 60, 70, 72, 84, 90, 120], dmg: [0, 9, 12, 12, 15, 19, 26], spd: [0, 1.5, 1.5, 1.6, 1.85, 1.95, 2.2] };
EVO.icicle = { req: 'chill', name: 'Glacier Spear', desc: 'Four spears that pierce without end and burst into frost on their first 4 hits.' };
EVO.tide = { req: 'coral', name: 'Maelstrom', desc: 'A full ring of water that leaves a pulling whirlpool.' };
EVO.seed = { req: 'bloom', name: 'Overgrowth', desc: 'Huge thorn fields that root foes and heal you inside.' };
EVO.hammer = { req: 'bellows', name: "Titan's Maul", desc: 'Three massive slams that leave burning rings.' };
EVO.beam = { req: 'starseed', name: 'Supernova Beam', desc: 'Four long beams with exploding star tips.' };
PDEF.chill = { name: 'Frost Charm', desc: 'Hits have a 6% chance to slow a foe by half.' };
PDEF.coral = { name: 'Coral Plate', desc: 'Foes touching you take 8 damage every 0.4s.' };
PDEF.bloom = { name: 'Lifebloom', desc: 'Kills have a 5% chance to heal 3 HP.' };
PDEF.bellows = { name: 'Forge Bellows', desc: 'Blast and nova size +10%.' };
PDEF.starseed = { name: 'Starseed', desc: 'Crits deal +25% damage (x2.25 instead of x2).' };
PMAX.chill = 5; PMAX.coral = 5; PMAX.bloom = 5; PMAX.bellows = 5; PMAX.starseed = 5;
(function () {
  var P = { k: '#140c1c', w: '#ffffff', c: '#9ae8ff', C: '#3a90d0', b: '#2a5aa0', t: '#40c0e0', T: '#a0f0ff', g: '#60c040', G: '#b0f070', d: '#3a6a20', r: '#ff5060', y: '#ffd060', Y: '#fff0a0', o: '#ff8030', a: '#9a9aa8', A: '#5a5a66', m: '#7a4a24', p: '#a060ff', P: '#e0c0ff', s: '#ff90b0' };
  ICONS.icicle = sprite(['.......w', '......wc', '.....wc.', '....wcC.', '...wcC..', '..wcC...', '.cCC....', 'C.......'], P);
  ICONS.tide = sprite(['..TTT...', '.TttTT..', 'Tt...tT.', 't..TT.t.', '...TttT.', 'b.TtbbtT', 'bbtbbbbt', 'bbbbbbbb'], P);
  ICONS.seed = sprite(['...g....', '..gGg...', '...d....', '..mmm...', '.mymmm..', '.mmmmm..', 'g.mmm.g.', '.g...g..'], P);
  ICONS.hammer = sprite(['.aaaaaa.', '.aAAAAa.', '.aaaaaa.', '...mm...', '...mm...', '...mm..o', '...mm.oy', '...mm..o'], P);
  ICONS.beam = sprite(['.......P', '......Pw', '.....Pw.', '..p.Pw..', '.pPPw...', '.PwPp...', 'PwPp....', 'wp......'], P);
  ICONS.chill = sprite(['...w....', '.w.c.w..', '..wcw...', 'wccwccw.', '..wcw...', '.w.c.w..', '...w....', '........'], P);
  ICONS.coral = sprite(['.s...s..', '.ss.ss..', '..sss...', 's..s..s.', 'ss.s.ss.', '.sssss..', '..sss...', '..kkk...'], P);
  ICONS.bloom = sprite(['..s.s...', '.sYsYs..', '..sYs...', '.sYsYs..', '..s.s...', '...g....', '.gGg....', '...g....'], P);
  ICONS.bellows = sprite(['....o...', '...oyo..', 'mmm.o...', 'mAAm.y..', 'mAAAm...', 'mAAm.o..', 'mmm.....', '........'], P);
  ICONS.starseed = sprite(['...Y....', '...y....', 'YyYwYyY.', '..YwY...', '..y.y...', '.y...y..', 'Y.....Y.', '........'], P);
  ['icicle', 'tide', 'seed', 'hammer', 'beam', 'chill', 'coral', 'bloom', 'bellows', 'starseed'].forEach(function (k) { ICON_FOR[k] = k; });
  var BASE = { k: '#140c1c', s: '#f0c49a', e: '#140c1c', b: '#d0983c', f: '#5a3424', l: '#241a30' };
  function mk3(top, extra) {
    var pal = {}, q; for (q in BASE) pal[q] = BASE[q]; for (q in extra) pal[q] = extra[q];
    var legs = [['...kl..lk...', '...kf..fk...'], ['..kl....lk..', '..kf....fk..'], ['....kllk....', '....kffk....']];
    return withVariants(legs.map(function (lg) { return sprite(top.concat(lg), pal); }));
  }
  PLAYERS.brina = mk3(['..kkkkkkkk..', '.kWWWWWWWWk.', '.kWwwwwwwWk.', '.kWkkkkkkWk.', '..kssssssk..', '..kssesesk..', '...kssssk...', '..kCCCCCCk..', '.kCCccccCCk.', '.kCcWWWWcCk.', '.kCCccccCCk.', '..kccccccK..'.replace('K', 'k')], { W: '#e8f8ff', w: '#a8d8f0', C: '#2a6ab0', c: '#3a8ad0' });
  PLAYERS.maris = mk3(['..k.kkkk.k..', '.kTkTTTTkTk.', '..kTTttTTk..', '..kTTTTTTk..', '..kssssssk..', '..kssesesk..', '...kssssk...', '..kGGGGGGk..', '.kGGggggGGk.', '.kGgSSSSgGk.', '.kGGggggGGk.', '..kggggggk..'], { T: '#1a7a7a', t: '#60d0c0', G: '#206a6a', g: '#2a8a80', S: '#ff90b0' });
  PLAYERS.sorrel = mk3(['...kLLLLk...', '..kLlLLlLk..', '.kLLLLLLLLk.', '.kkkkkkkkkk.', '..kssssssk..', '..kssesesk..', '...kssssk...', '..kVVVVVVk..', '.kVVvvvvVVk.', '.kVvyyyyvVk.', '.kVVvvvvVVk.', '..kvvvvvvk..'], { L: '#4a8a2a', l: '#90d050', V: '#5a3a1a', v: '#7a5a2a', y: '#d0e060' });
  PLAYERS.brann = mk3(['...kkkkkk...', '..kRRRRRRk..', '.kRRRRRRRRk.', '.kkAAAAAAkk.', '..kssssssk..', '..kssesesk..', '..kRssssRk..', '.kAAAAAAAAk.', '.kAaaaaaaAk.', '.kAaooooaAk.', '.kAAaaaaAAk.', '..kaaaaaak..'], { R: '#b04018', A: '#4a4a56', a: '#6a6a78', o: '#ff9030' });
  PLAYERS.vesper = mk3(['.....YY.....', '....kVVk....', '...kVVVVk...', '..kVVVVVVk..', '..kVssssVk..', '..kVsesesk..', '..kVsssssk..', '..kNNNNNNk..', '.kNNnnnnNNk.', '.kNnYYYYnNk.', '.kNNnnnnNNk.', '..knnnnnnk..'], { Y: '#ffe080', V: '#d0c0ff', N: '#3a2a7a', n: '#5a40a0' });
})();
CHARS.push(
  { id: 'brina', name: 'Brina', role: 'Ice Diver', weapon: 'icicle', trait: 'Sure Footing: ice and currents barely move you, damage +6%.', tr: { sure: 1, dmg: 0.06 }, hint: 'Clear Hail Gallery (map 2, zone 2).' },
  { id: 'maris', name: 'Maris', role: 'Tide Warden', weapon: 'tide', trait: 'Tidewall: +20 HP, take 6% less damage.', tr: { hp: 20, armor: 0.06 }, hint: 'Clear Kelp Maze (map 3, zone 2).' },
  { id: 'sorrel', name: 'Sorrel', role: 'Grove Keeper', weapon: 'seed', trait: 'Green Thumb: regen 0.8 HP/s, pickup range +25%.', tr: { regen: 0.8, mag: 0.25 }, hint: 'Clear Vine Bridges (map 4, zone 2).' },
  { id: 'brann', name: 'Brann', role: 'Forgehand', weapon: 'hammer', trait: 'Anvil Arms: damage +15%, 8% less damage taken, speed -6%.', tr: { dmg: 0.15, armor: 0.08, spd: -0.06 }, hint: 'Clear Anvil Hall (map 5, zone 2).' },
  { id: 'vesper', name: 'Vesper', role: 'Starborn', weapon: 'beam', trait: 'Starlit: light +15%, crit +8%, cooldowns -6%.', tr: { light: 0.15, crit: 0.08, cd: 0.06 }, hint: 'Clear Void Pockets (map 6, zone 2).' }
);
var NEWCHAR = [null, 'brina', 'maris', 'sorrel', 'brann', 'vesper'];
var WMAP = { icicle: 1, chill: 1, tide: 2, coral: 2, seed: 3, bloom: 3, hammer: 4, bellows: 4, beam: 5, starseed: 5 };
function itemOpen(k) { return !WMAP[k] || demo || mapUnlocked(WMAP[k]); }
function aM() { return 1 + 0.1 * (passives.bellows || 0); }
var lances = [], hams = [];
function chillOnHit(e) { if (passives.chill && !e.isBoss && Math.random() < 0.06 * passives.chill) { e.slow = 1.5; e.slowF = 0.5; if (Math.random() < 0.3) parts.push({ x: e.x, y: e.y - 4, vx: 0, vy: -12, life: 0.4, max: 0.4, c: '#c0f0ff', glow: true }); } }
function bloomOnKill() { if (passives.bloom && Math.random() < 0.05 * passives.bloom && player.hp < player.maxHp) { player.hp = Math.min(player.maxHp, player.hp + 3); texts.push({ x: player.x, y: player.y - 14, t: '+3', c: '#a0ff90', life: 0.8 }); } }
function updateMapWeapons(dt, R, m, h) {
  var w, l, S, i, k;
  // Icicle Lance
  w = weapons.icicle; l = w.lvl;
  if (l > 0) {
    w.t -= dt;
    if (w.t <= 0) {
      S = WSTAT.icicle; var tg = nearest(player.x, player.y, 210);
      if (!tg) w.t = 0.2;
      else {
        w.t = S.cd[l] * h; var n = S.count[l] + passives.multi, base = Math.atan2(tg.y - player.y, tg.x - player.x);
        for (i = 0; i < n; i++) { var a = base + (i - (n - 1) / 2) * 0.16; lances.push({ x: player.x, y: player.y - 3, vx: Math.cos(a) * 215, vy: Math.sin(a) * 215, life: 1.3, dmg: S.dmg[l] * m, left: S.pierce[l], hit: new Set(), evo: l > MAXLV, sh: 0 }); }
        fxbIceLaunch(base, n, l > MAXLV); sfx('frost');
      }
    }
  }
  for (i = lances.length - 1; i >= 0; i--) {
    var L = lances[i]; L.x += L.vx * dt; L.y += L.vy * dt; L.life -= dt; L.age = (L.age || 0) + dt;
    if (L.life <= 0 || !walkable(L.x, L.y)) { burst(L.x, L.y, ['#c0f0ff', '#ffffff'], 4, 30, true); fxbIceBreak(L); lances.splice(i, 1); continue; }
    query(L.x, L.y, 4, function (e) {
      if (L.left <= 0 || L.hit.has(e)) return; L.hit.add(e); L.left--;
      e.slow = Math.max(e.slow > 0 ? e.slow : 0, 1.2); e.slowF = Math.min(e.slowF || 1, 0.5);
      hurt(e, L.dmg, 'icicle', L.vx * 0.15, L.vy * 0.15); fxbIceHit(L, e);
      if (L.evo && L.sh < 4) { L.sh++; var ex = e.x, ey = e.y; fxbIceShatter(ex, ey, 22 * aM()); burst(ex, ey, ['#ffffff', '#9ae8ff'], 8, 50, true); query(ex, ey, 22 * aM(), function (o) { if (o !== e) { o.slow = 1.5; o.slowF = 0.4; hurt(o, L.dmg * 0.5, 'icicle', 0, 0); } }); }
    });
    if (L.left <= 0) { fxbIceBreak(L); lances.splice(i, 1); }
  }
  // Tidal Wave
  w = weapons.tide; l = w.lvl;
  if (l > 0) {
    w.t -= dt;
    if (w.t <= 0) {
      S = WSTAT.tide; var tw = nearest(player.x, player.y, S.range[l] * aM() + 20);
      if (!tw) w.t = 0.25;
      else { w.t = S.cd[l] * h; waves.push({ x: player.x, y: player.y, a: Math.atan2(tw.y - player.y, tw.x - player.x), arc: S.arc[l], r: 6, max: S.range[l] * aM(), dmg: S.dmg[l] * m, hit: new Set(), evo: l > MAXLV }); sfx('wave'); c19waveFire(waves[waves.length - 1]); }
    }
  }
  for (i = waves.length - 1; i >= 0; i--) {
    var W = waves[i], r0 = W.r; W.r += 160 * dt;
    query(W.x, W.y, W.r, function (e, dx, dy) {
      if (W.hit.has(e)) return; var d = Math.hypot(dx, dy) || 1; if (d < r0 - 12) return;
      var df = Math.atan2(Math.sin(Math.atan2(dy, dx) - W.a), Math.cos(Math.atan2(dy, dx) - W.a)); if (W.arc < 6 && Math.abs(df) > W.arc / 2) return;
      W.hit.add(e); hurt(e, W.dmg, 'tide', dx / d * 120, dy / d * 120); c19waveHit(W, e, dx / d, dy / d);
    });
    if (W.r >= W.max) { if (W.evo) { var c = nearest(player.x, player.y, 160); if (c) { whirls.push({ x: c.x, y: c.y, life: 3, dmg: W.dmg * 0.6, r: 40 * aM(), t: 0 }); c19whirlSpawn(whirls[whirls.length - 1]); } } c19waveEnd(W); waves.splice(i, 1); }
  }
  for (i = whirls.length - 1; i >= 0; i--) {
    var Wh = whirls[i]; Wh.life -= dt; Wh.t -= dt;
    var tick = Wh.t <= 0; if (tick) Wh.t = 0.35;
    query(Wh.x, Wh.y, Wh.r, function (e, dx, dy) { var d = Math.hypot(dx, dy) || 1; if (!e.isBoss && !ET[e.type].still) { e.x -= dx / d * 40 * dt; e.y -= dy / d * 40 * dt; } if (tick) hurt(e, Wh.dmg * 0.35, 'tide', 0, 0); });
    if (Wh.life <= 0) whirls.splice(i, 1);
  }
  // Seed Bomb
  w = weapons.seed; l = w.lvl;
  if (l > 0) {
    w.t -= dt;
    if (w.t <= 0) {
      S = WSTAT.seed; var t0 = nearest(player.x, player.y, 180);
      if (!t0) w.t = 0.25;
      else {
        w.t = S.cd[l] * h; var sc = S.count[l] + passives.multi, used = [];
        for (i = 0; i < sc; i++) { var ts = nearest(player.x, player.y, 180, used) || t0; used.push(ts); seeds.push({ sx: player.x, sy: player.y, x: player.x, y: player.y, tx: ts.x + rand(-8, 8), ty: ts.y + rand(-8, 8), t: 0, tt: 0.55 + i * 0.07, S: l }); }
        sfx('shoot');
      }
    }
  }
  for (i = seeds.length - 1; i >= 0; i--) {
    var Sd = seeds[i]; Sd.t += dt; var u = Math.min(1, Sd.t / Sd.tt);
    Sd.x = Sd.sx + (Sd.tx - Sd.sx) * u; Sd.y = Sd.sy + (Sd.ty - Sd.sy) * u; Sd.z = Math.sin(u * 3.1416) * 26;
    if (u >= 1) { var SS = WSTAT.seed, ev = Sd.S > MAXLV; thornP.push({ x: Sd.tx, y: Sd.ty, r: SS.r[Sd.S] * aM(), life: SS.life[Sd.S], max: SS.life[Sd.S], dps: SS.dps[Sd.S] * m, t: 0, evo: ev, fire: false }); burst(Sd.tx, Sd.ty, ['#60c040', '#b0f070', '#3a6a20'], 10, 50, false); c19seedLand(thornP[thornP.length - 1]); seeds.splice(i, 1); }
  }
  // Forge Hammer
  w = weapons.hammer; l = w.lvl;
  if (l > 0) {
    w.t -= dt;
    if (w.t <= 0) {
      S = WSTAT.hammer; var cand = [];
      query(player.x, player.y, 190, function (e) { if (!ET[e.type].still) cand.push(e); });
      if (!cand.length) w.t = 0.3;
      else {
        w.t = S.cd[l] * h; var hc = S.count[l] + (l > MAXLV ? 0 : 0), picked = [];
        for (k = 0; k < hc; k++) {
          var best = null, bs = -1;
          for (var q = 0; q < Math.min(cand.length, 24); q++) { var e0 = cand[Math.floor(Math.random() * cand.length)], sc2 = 0; if (picked.some(function (p) { return Math.hypot(p.x - e0.x, p.y - e0.y) < 40; })) continue; for (var j = 0; j < cand.length; j++) if (Math.abs(cand[j].x - e0.x) < 30 && Math.abs(cand[j].y - e0.y) < 30) sc2++; if (sc2 > bs) { bs = sc2; best = e0; } }
          if (!best) break; picked.push({ x: best.x, y: best.y });
          hams.push({ x: best.x, y: best.y, t: 0.5 + k * 0.12, tt: 0.5 + k * 0.12, dmg: S.dmg[l] * m, r: S.r[l] * aM(), evo: l > MAXLV });
        }
        sfx('charge');
      }
    }
  }
  for (i = hams.length - 1; i >= 0; i--) {
    var H = hams[i]; H.t -= dt;
    if (H.t <= 0) {
      query(H.x, H.y, H.r, function (e, dx, dy) { var d = Math.hypot(dx, dy) || 1; hurt(e, H.dmg, 'hammer', dx / d * 90, dy / d * 90); });
      shake = Math.max(shake, 2.5); sfx('boom'); burst(H.x, H.y, ['#ffb070', '#ffffff', '#806050'], 16, 80, true); ofxAdd(fxa('slam_dust'), H.x, H.y); rings.push({ x: H.x, y: H.y, r: 3, max: H.r * 1.3, life: 0.3, c: '#ffb070' }); c19hamHit(H);
      if (H.evo) thornP.push({ x: H.x, y: H.y, r: H.r * 0.8, life: 2.5, max: 2.5, dps: H.dmg * 0.3, t: 0, evo: false, fire: true });
      hams.splice(i, 1);
    }
  }
  for (i = thornP.length - 1; i >= 0; i--) {
    var Tp = thornP[i]; Tp.life -= dt; Tp.t -= dt;
    var tk = Tp.t <= 0; if (tk) Tp.t = 0.3;
    if (tk) query(Tp.x, Tp.y, Tp.r, function (e) { if (!Tp.fire) { e.slow = 0.5; e.slowF = Tp.evo ? 0.12 : 0.55; } hurt(e, Tp.dps * 0.3, Tp.fire ? 'hammer' : 'seed', 0, 0); if (Tp.evo) c19root(e); }); if (tk && Tp.fire) c19ember(Tp);
    if (Tp.evo && tk && Math.hypot(player.x - Tp.x, player.y - Tp.y) < Tp.r) { player.hp = Math.min(player.maxHp, player.hp + 0.6); c19heal(); }
    if (Tp.life <= 0) thornP.splice(i, 1);
  }
  if (thornP.length > 40) thornP.splice(0, thornP.length - 40);
  // Star Beam
  w = weapons.beam; l = w.lvl; beamSegs = [];
  if (l > 0) {
    S = WSTAT.beam; w.ang = (w.ang || 0) + S.spd[l] * dt / Math.max(0.6, h);
    var bc = S.count[l], len = S.len[l], bd = S.dmg[l] * m, evo = l > MAXLV;
    for (i = 0; i < bc; i++) {
      var ba = w.ang + i * 6.2832 / bc, ex = Math.cos(ba), ey = Math.sin(ba), end = len;
      for (var st = 10; st <= len; st += 8) { var px = player.x + ex * st, py = player.y - 3 + ey * st; if (!walkable(px, py)) { end = st; break; } query(px, py, 5, function (e) { if (elapsed - (e.lb || -9) < 0.35) return; e.lb = elapsed; hurt(e, bd, 'beam', ex * 30, ey * 30); c19beamHit(e, evo); }); }
      beamSegs.push({ a: ba, len: end, evo: evo, cut: end < len });
      if (evo) { w.nt = w.nt || []; w.nt[i] = (w.nt[i] || 0) - dt; if (w.nt[i] <= 0) { w.nt[i] = 1.1; var tx = player.x + ex * end, ty = player.y - 3 + ey * end; rings.push({ x: tx, y: ty, r: 2, max: 22 * aM(), life: 0.3, c: '#e0c0ff' }); query(tx, ty, 22 * aM(), function (e) { hurt(e, bd * 1.4, 'beam', 0, 0); }); c19nova(tx, ty, 22 * aM()); } }
    }
  }
  // Coral Plate
  if (passives.coral) {
    player.coralT = (player.coralT || 0) - dt;
    if (player.coralT <= 0) { player.coralT = 0.4; query(player.x, player.y, 9, function (e) { if (!ET[e.type].still) { hurt(e, 8 * passives.coral, 'coral', 0, 0); if (Math.random() < 0.3) burst(e.x, e.y, ['#ff90b0', '#ffd0e0'], 3, 30, false); } }); }
  }
}
/* v19 fx C */
// Presentation-only effects for Falling Stars, Tidal Wave, Seed Bomb, Forge Hammer and Star Beam (and their evolutions).
// Nothing here changes damage, timing, hitboxes or targeting. It never calls Math.random or rand(): it has its own
// generator (c19r), so the game's random stream, and every seeded run, stays exactly the same as v18.
var C19 = { t: 0, s: 9137, p: [], f: [], ref: null, rootN: 0, fl: 0 }, C19B = {};
var C19S = ['#ffffff', '#fff0a0', '#ffd060', '#ffb040', '#ff6020'], C19SE = ['#ffffff', '#ffd0ff', '#ff90ff', '#c080ff', '#8040c0'];
var C19H = ['#ffffff', '#ffe0a0', '#ffb070', '#ff7030', '#804030'], C19HE = ['#ffffff', '#fff0a0', '#ffd060', '#ff7020', '#c03010'];
var C19W = ['#ffffff', '#e0f8ff', '#a0e8ff', '#60c8f0', '#2a70b0'], C19WE = ['#ffffff', '#c8fff4', '#80f0e0', '#40b8d0', '#1a5a90'];
var C19G = ['#f0ffd0', '#d0ffa0', '#b0f070', '#60c040', '#3a6a20'], C19B2 = ['#ffffff', '#e8f0ff', '#b8d0ff', '#80b0ff', '#4060c0'], C19BE = ['#ffffff', '#f0e0ff', '#e0c0ff', '#c080ff', '#8040c0'];
function c19r() { C19.s = (C19.s * 1664525 + 1013904223) >>> 0; return C19.s / 4294967296; }
function c19lcg(s) { s = s >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
// particles: k 0 pixel, 1 streak, 2 chunk (bounces), 3 leaf, 4 sparkle, 5 droplet, 6 heal plus
function c19p(x, y, vx, vy, z, vz, life, c, k, g) {
  if (C19.p.length >= 120) return;
  C19.p.push({ x: x, y: y, vx: vx, vy: vy, z: z, vz: vz, life: life, max: life, c: c, k: k, g: g || 0, ph: c19r() * 6.28 });
}
// one-shot shapes: fl flash disc, ry ray burst, ck cracks, rg expanding ring, rt roots. lr/ld/lt = light pop radius/time/tint
function c19add(o) { o.t0 = C19.t; if (C19.f.length >= 90) C19.f.shift(); C19.f.push(o); return o; }
function c19update(dt) {
  if (C19.ref !== metas) { C19.ref = metas; C19.p.length = 0; C19.f.length = 0; }
  C19.t += dt; C19.rootN = 0;
  var i, p, dr = Math.max(0, 1 - 1.6 * dt);
  for (i = C19.p.length - 1; i >= 0; i--) {
    p = C19.p[i]; p.life -= dt;
    if (p.life <= 0) { C19.p[i] = C19.p[C19.p.length - 1]; C19.p.pop(); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= dr; p.vy *= dr;
    if (p.g) { p.vz -= p.g * dt; p.z += p.vz * dt; if (p.z < 0) { p.z = 0; if (p.k === 2 && p.vz < -25) { p.vz = -p.vz * 0.35; p.vx *= 0.5; p.vy *= 0.5; } else { p.vz = 0; p.vx *= 0.3; p.vy *= 0.3; if (p.k === 5) p.life = Math.min(p.life, 0.06); } } }
    else p.z += p.vz * dt;
  }
  for (i = C19.f.length - 1; i >= 0; i--) { var f = C19.f[i]; if (C19.t - f.t0 > Math.max(f.d || 0, f.ld || 0)) C19.f.splice(i, 1); }
}
function c19lights(L) {
  var n = 0;
  for (var i = C19.f.length - 1; i >= 0 && n < 3; i--) { var f = C19.f[i]; if (!f.lr) continue; var u = (C19.t - f.t0) / f.ld; if (u >= 1) continue; n++; L.push({ x: f.x, y: f.y, r: Math.min(40, f.lr) * (1 - u * 0.7), tint: f.lt, small: true }); }
}
function c19bake(key, w, h, ax, ay, fn) { var c = C19B[key]; if (c) return c; c = mk(w, h); fn(c.getContext('2d')); c.ax = ax; c.ay = ay; return (C19B[key] = c); }
// ray burst, drawn at radius 32 and scaled to the live blast radius
function c19rays(n, P, tag) {
  return c19bake('ry|' + tag + '|' + n, 67, 67, 33, 33, function (g) {
    for (var i = 0; i < n; i++) {
      var a = i / n * 6.2832 + (tag === 'nova' ? 0 : 0.26), L = i % 2 ? (tag === 'nova' ? 15 : 21) : 32;
      for (var s = 2; s <= L; s++) {
        var u = s / L, x = 33 + Math.round(Math.cos(a) * s), y = 33 + Math.round(Math.sin(a) * s);
        g.fillStyle = u < 0.3 ? P[0] : u < 0.6 ? P[1] : u < 0.85 ? P[2] : P[3]; g.fillRect(x, y, 1, 1);
        if (u < 0.4) { g.fillRect(x + 1, y, 1, 1); g.fillRect(x, y + 1, 1, 1); }
      }
    }
    g.fillStyle = P[1]; g.fillRect(30, 31, 7, 5); g.fillRect(31, 30, 5, 7); g.fillStyle = P[0]; g.fillRect(31, 31, 5, 5);
  });
}
// glowing ground cracks, a few baked variants per size
function c19cracks(r, P, v, n) {
  var rb = Math.max(8, Math.round(r / 4) * 4), sz = rb * 2 + 7, o = rb + 3;
  return c19bake('ck|' + P[2] + '|' + rb + '|' + v + '|' + n, sz, sz, o, o, function (g) {
    var R = c19lcg(rb * 131 + v * 977 + n * 7 + 5);
    function line(x, y, dir, L, w) {
      for (var d = 0; d < L; d++) {
        dir += (R() - 0.5) * 0.55; x += Math.cos(dir); y += Math.sin(dir) * 0.8;
        var u = d / L, px = o + Math.round(x), py = o + Math.round(y);
        g.fillStyle = P[4]; g.fillRect(px, py + 1, 1, 1);
        g.fillStyle = u < 0.35 * w ? P[1] : u < 0.75 ? P[2] : P[3]; g.fillRect(px, py, 1, 1);
        if (w > 1 && u < 0.3) g.fillRect(px + 1, py, 1, 1);
        if (w > 1 && d === Math.floor(L * 0.45) && R() < 0.7) line(x, y, dir + (R() < 0.5 ? -0.8 : 0.8), Math.floor(L * 0.4), 1);
      }
    }
    for (var i = 0; i < n; i++) { var a = (i + R() * 0.7) / n * 6.2832, s = rb * 0.18; line(Math.cos(a) * s, Math.sin(a) * s * 0.8, a, Math.floor(rb * (0.55 + R() * 0.4)), 2); }
    g.fillStyle = P[1]; g.fillRect(o - 2, o - 1, 5, 3); g.fillStyle = P[0]; g.fillRect(o - 1, o - 1, 3, 2);
  });
}
function c19dots(x, y, r, col, step, ph) {
  var n = Math.max(12, Math.floor(r * 6.283 / step)); b.fillStyle = col;
  for (var i = 0; i < n; i++) { var a = i / n * 6.2832 + ph, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; if (px < -2 || py < -2 || px > BW + 2 || py > BH + 2) continue; b.fillRect(Math.round(px), Math.round(py), 1, 1); }
}
function c19ring(x, y, r, col, a) { if (a <= 0 || r <= 0) return; b.globalAlpha = Math.min(1, a); b.strokeStyle = col; b.lineWidth = 1; b.beginPath(); b.arc(x, y, r, 0, 6.2832); b.stroke(); }
function c19disc(x, y, r, col, a) { if (a <= 0 || r <= 0) return; b.globalAlpha = Math.min(1, a); b.fillStyle = col; b.beginPath(); b.arc(x, y, r, 0, 6.2832); b.fill(); }
function c19burstP(x, y, n, P, spd, vz, g, life, k) {
  for (var i = 0; i < n; i++) { var a = c19r() * 6.2832, v = spd * (0.45 + c19r() * 0.55); c19p(x, y, Math.cos(a) * v, Math.sin(a) * v * 0.8, 1, vz * (0.5 + c19r() * 0.5), life * (0.7 + c19r() * 0.5), P[1 + (i % 3)], k, g); }
}

// ---- Falling Stars / Cataclysm
// visual height of a falling star: starts slow, accelerates into the ground (lands at the same moment as v18)
function c19fallH(m) { var f = clamp(m.t / m.tt, 0, 1); return Math.round(70 * f * (2 - f)); }
function c19starMark(m, x, y, f) {
  var P = m.evo ? C19SE : C19S;
  if (f < 0.14) { c19ring(x, y, m.r, Math.floor(realT * 30) % 2 ? '#ffffff' : P[2], 0.9); b.globalAlpha = 1; }
}
function c19starFall(m, SF, x, y, f) {
  var fr = aframe(SF, realT), k;
  for (k = 2; k >= 1; k--) { var fk = Math.min(1, f + k * 0.06); b.globalAlpha = 0.4 / k; adraw(fr, x, y - Math.round(70 * fk * (2 - fk))); }
  b.globalAlpha = 1;
  adraw(fr, x, y - c19fallH(m));
}
function c19starHit(mm) {
  var E = mm.evo, P = E ? C19SE : C19S;
  c19add({ k: 'ck', x: mm.x, y: mm.y, img: c19cracks(mm.r * 0.8, P, Math.floor(c19r() * 3), E ? 7 : 5), d: E ? 0.4 : 0.5 });
  c19add({ k: 'fl', x: mm.x, y: mm.y, r: mm.r, c1: '#ffffff', c2: P[2], d: 0.2, lr: mm.r * 2.6, ld: 0.32, lt: E ? 'mag' : 'warm' });
  c19add({ k: 'ry', x: mm.x, y: mm.y, img: c19rays(E ? 8 : 6, P, E ? 'se' : 's'), s0: mm.r / 32 * 0.5, s1: mm.r / 32 * 1.45, d: 0.26 });
  c19burstP(mm.x, mm.y, E ? 10 : 7, P, 70, 95, 230, 0.55, 1);
}

// ---- Tidal Wave / Maelstrom
function c19waveBody(W, cx, cy, fade) {
  if (W.r < 5) return;
  var full = W.arc >= 6, a0 = full ? 0 : W.a - W.arc / 2, a1 = full ? 6.2832 : W.a + W.arc / 2, x = W.x - cx, y = W.y - cy, P = W.evo ? C19WE : C19W;
  b.globalAlpha = 0.38 * fade; b.strokeStyle = P[4]; b.lineWidth = 6; b.beginPath(); b.arc(x, y, Math.max(1, W.r - 4), a0, a1); b.stroke();
  if (!full) {
    b.fillStyle = P[1];
    for (var s = -1; s <= 1; s += 2) for (var j = 0; j < 4; j++) {
      var ph = (realT * 5 + j / 4) % 1, rr = W.r - 1 - ph * 7, ao = W.a + s * (W.arc / 2 + ph * 0.1);
      b.globalAlpha = fade * (1 - ph); b.fillRect(Math.round(x + Math.cos(ao) * rr), Math.round(y + Math.sin(ao) * rr - ph * 3), 1, 1);
    }
  }
  b.globalAlpha = 1;
}
function c19waveFire(W) {
  var P = W.evo ? C19WE : C19W, n = W.evo ? 10 : 6;
  for (var i = 0; i < n; i++) { var a = W.arc >= 6 ? i / n * 6.2832 : W.a + (c19r() - 0.5) * W.arc, v = 55 + c19r() * 40; c19p(W.x + Math.cos(a) * 5, W.y + Math.sin(a) * 4, Math.cos(a) * v, Math.sin(a) * v, 2, 40 + c19r() * 40, 0.5, P[1 + (i % 3)], 5, 240); }
  c19add({ k: 'rg', x: W.x, y: W.y, r: 14, c: P[2], d: 0.18 });
}
function c19waveHit(W, e, ux, uy) {
  W.sp = (W.sp || 0) + 1; if (W.sp > 18) return;
  var P = W.evo ? C19WE : C19W;
  for (var k = 0; k < 2; k++) c19p(e.x, e.y - 2, ux * (35 + c19r() * 40) + (c19r() - 0.5) * 30, uy * (35 + c19r() * 40) + (c19r() - 0.5) * 30, 3, 45 + c19r() * 50, 0.5, P[1 + k], 5, 260);
}
function c19waveEnd(W) {
  var P = W.evo ? C19WE : C19W, full = W.arc >= 6, n = full ? 14 : 7;
  for (var i = 0; i < n; i++) { var a = full ? i / n * 6.2832 : W.a - W.arc / 2 + W.arc * (i + 0.5) / n; c19p(W.x + Math.cos(a) * W.max, W.y + Math.sin(a) * W.max, Math.cos(a) * 20, Math.sin(a) * 20, 1, 30 + c19r() * 30, 0.45, P[1 + (i % 2)], 5, 200); }
}
function c19whirlSpawn(Wh) { c19add({ k: 'rg', x: Wh.x, y: Wh.y, r: Wh.r, c: '#a0e8ff', d: 0.25, inw: true }); }
function c19whirlDraw(Wh, cx, cy) {
  var a = Math.min(1, (3 - Wh.life) / 0.25, Wh.life / 0.4), x = Wh.x - cx, y = Wh.y - cy;
  if (a <= 0) return;
  b.globalAlpha = a;
  var WHA = artOn() && ART.applied.fx ? fxa('whirl') : null;
  if (WHA) { var wsc = Wh.r / 40; if (Math.abs(wsc - 1) < 0.05) adraw(aframe(WHA, realT), x, y); else adrawS(aframe(WHA, realT), x, y, wsc); }
  else for (var q = 0; q < 3; q++) { var rq = Wh.r * (1 - ((realT * 1.5 + q / 3) % 1)); dotCircle(x, y, rq, q % 2 ? '#60c8f0' : '#a0e8ff', 5, realT * 4 + q); }
  c19ring(x, y, Wh.r, '#60c8f0', a * 0.45);
  for (var k = 0; k < 6; k++) {
    var u = (realT * 0.9 + k / 6) % 1, rr = Wh.r * (1 - u), an = k * 1.047 + u * 4.5 + realT * 2;
    b.globalAlpha = a * Math.min(1, u * 3) * 0.9; b.fillStyle = k % 2 ? '#e0f8ff' : '#a0e8ff';
    b.fillRect(Math.round(x + Math.cos(an) * rr), Math.round(y + Math.sin(an) * rr * 0.8), 2, 1);
  }
  b.globalAlpha = 1;
}

// ---- Seed Bomb / Overgrowth
function c19seedDraw(Sd, cx, cy) {
  var u = Math.min(1, Sd.t / Sd.tt), ev = Sd.S > MAXLV, gx = Math.round(Sd.x - cx), gy = Math.round(Sd.y - cy), x = gx, y = Math.round(Sd.y - cy - Sd.z), k;
  // where it will land: the exact thorn-patch radius
  var pr = WSTAT.seed.r[Sd.S] * aM();
  c19ring(Sd.tx - cx, Sd.ty - cy, pr * (1.25 - 0.25 * u), ev ? '#d0ff90' : '#90d060', 0.2 + 0.4 * u); b.globalAlpha = 1;
  // shadow grows as the seed comes down
  var sw = 1 + Math.round(2 * (1 - Sd.z / 26)); b.fillStyle = 'rgba(0,0,0,0.6)'; b.fillRect(gx - sw, gy, sw * 2 + 1, 1);
  // leafy trail
  for (k = 1; k <= 2; k++) { var uk = Math.max(0, u - k * 0.07), tx = Sd.sx + (Sd.tx - Sd.sx) * uk, ty = Sd.sy + (Sd.ty - Sd.sy) * uk - Math.sin(uk * 3.1416) * 26; b.globalAlpha = 0.6 / k; b.fillStyle = k === 1 ? '#b0f070' : '#60c040'; b.fillRect(Math.round(tx - cx), Math.round(ty - cy), 1, 1); }
  b.globalAlpha = 1;
  var SDA = artOn() && ART.applied.fx ? fxa('seed') : null;
  if (SDA) adraw(aframe(SDA, realT), x, y); else { b.fillStyle = '#7a4a24'; b.fillRect(x - 1, y - 1, 3, 3); b.fillStyle = '#b0f070'; b.fillRect(x, y - 2, 1, 1); }
}
function c19seedLand(Tp) {
  if (!Tp) return;
  var P = Tp.evo ? ['#ffffff', '#e0ffb0', '#c0ff70', '#80d040', '#3a6a20'] : C19G;
  c19add({ k: 'rg', x: Tp.x, y: Tp.y, r: Tp.r, c: P[2], d: 0.2 });
  c19add({ k: 'fl', x: Tp.x, y: Tp.y, r: Tp.r * 0.45, c1: P[1], c2: P[3], d: 0.12 });
  c19burstP(Tp.x, Tp.y, Tp.evo ? 11 : 7, P, 45, 70, 130, 0.7, 3);
  for (var i = 0; i < 3; i++) { var a = c19r() * 6.2832; c19p(Tp.x, Tp.y, Math.cos(a) * 25, Math.sin(a) * 20, 1, 50 + c19r() * 30, 0.5, i % 2 ? '#7a4a24' : '#5a3a20', 2, 260); }
}
function c19thornDraw(Tp, TA, x, y, a0) {
  var age = Tp.max - Tp.life, fr = aframe(TA, realT), sc = age < 0.16 ? 0.55 + 0.45 * age / 0.16 : 1;
  b.globalAlpha = a0;
  if (sc < 1) adrawS(fr, x, y, sc); else adraw(fr, x, y);
  // thorns flare on each damage tick (every 0.3 s)
  if (Tp.t > 0.22 && sc >= 1 && C19.fl++ < 4) { b.globalCompositeOperation = 'lighter'; b.globalAlpha = a0 * 0.45 * Math.min(1, (Tp.t - 0.22) / 0.08); adraw(fr, x, y); b.globalCompositeOperation = 'source-over'; }
  // exact damage edge
  if (age < 0.4) c19ring(x, y, Tp.r, Tp.fire ? '#ffb040' : Tp.evo ? '#c0ff70' : '#80c050', 0.6 * (1 - age / 0.4));
  b.globalAlpha = 1;
}
function c19root(e) { if (C19.rootN >= 8) return; C19.rootN++; c19add({ k: 'rt', x: e.x, y: e.y + (e.r || 4) * 0.6, d: 0.3, sd: Math.floor(c19r() * 99) }); }
function c19heal() { for (var i = 0; i < 2; i++) c19p(player.x + (c19r() - 0.5) * 12, player.y - 2 + (c19r() - 0.5) * 6, 0, 0, 2, 16 + c19r() * 8, 0.6, i ? '#c0ff90' : '#80f060', 6, 0); }

// ---- Forge Hammer / Titan's Maul
function c19hamH(f) { if (f < 0.3) return 50 + 10 * Math.sin(f / 0.3 * 1.5708); var u = (f - 0.3) / 0.7; return 60 * (1 - u * u * u); }
function c19hamRot(f) { if (f < 0.3) return -1.1 * Math.sin(f / 0.3 * 1.5708); var u = (f - 0.3) / 0.7; return -1.1 * (1 - u * u * u); }
function c19rotDraw(img, x, y, rot, art) { b.save(); b.translate(Math.round(x), Math.round(y)); b.rotate(rot); if (art) b.drawImage(img, -Math.round(img.ax), -Math.round(img.ay)); else b.drawImage(img, -4, -4, 8, 8); b.restore(); }
function c19hamDraw(H, cx, cy) {
  var x = H.x - cx, y = H.y - cy, f = 1 - H.t / H.tt, art = !!(artOn() && ART.applied.fx && fxa('hammer') && fxa('maul')), k;
  if (art) { if (Math.floor(realT * 12) % 2) artRing({ x: H.x, y: H.y, r: H.r, c: '#ffb070', max: 0 }, cx, cy); artRing({ x: H.x, y: H.y, r: Math.max(6, H.r * f), c: '#ffd060', max: 0 }, cx, cy); }
  else { pcircle(x, y, H.r, Math.floor(realT * 12) % 2 ? '#ffb070' : '#ff7030'); pcircle(x, y, H.r * f, '#ffe0a0'); }
  // lock-on: the exact slam radius flashes just before it lands
  if (H.t < 0.09) { c19ring(x, y, H.r, Math.floor(realT * 30) % 2 ? '#ffffff' : '#ffd060', 0.9); b.globalAlpha = 1; }
  var hgt = c19hamH(f), sh = Math.max(0, 1 - hgt / 60);
  b.globalAlpha = 0.2 + 0.35 * sh; b.fillStyle = '#000'; b.beginPath(); b.ellipse(x, y, 2 + sh * (H.evo ? 9 : 6), 1 + sh * (H.evo ? 3 : 2), 0, 0, 6.2832); b.fill(); b.globalAlpha = 1;
  var img = art ? fxa(H.evo ? 'maul' : 'hammer')[0] : ICONS.hammer;
  if (f > 0.55) { b.globalCompositeOperation = 'lighter'; for (k = 1; k >= 1; k--) { var fk = Math.max(0, f - 0.07); b.globalAlpha = 0.3; c19rotDraw(img, x, y - c19hamH(fk) - 10, c19hamRot(fk), art); } b.globalCompositeOperation = 'source-over'; b.globalAlpha = 1; }
  c19rotDraw(img, x, y - hgt - 10, c19hamRot(f), art);
}
function c19hamHit(H) {
  var E = H.evo, P = E ? C19HE : C19H;
  c19add({ k: 'ck', x: H.x, y: H.y, img: c19cracks(H.r * 0.9, P, Math.floor(c19r() * 3), E ? 8 : 6), d: E ? 0.8 : 0.55 });
  c19add({ k: 'fl', x: H.x, y: H.y, r: H.r, c1: '#ffffff', c2: P[2], d: 0.16, lr: H.r * 2.3, ld: 0.3, lt: 'warm' });
  for (var i = 0; i < (E ? 9 : 6); i++) { var a = c19r() * 6.2832, v = 25 + c19r() * 40; c19p(H.x, H.y, Math.cos(a) * v, Math.sin(a) * v * 0.8, 2, 70 + c19r() * 60, 0.9, i % 2 ? '#6a4a3a' : '#4a3028', 2, 280); }
  c19burstP(H.x, H.y, E ? 8 : 5, P, 60, 80, 240, 0.45, 1);
}
function c19ember(Tp) { for (var i = 0; i < 2; i++) { var a = c19r() * 6.2832, rr = Math.sqrt(c19r()) * Tp.r; c19p(Tp.x + Math.cos(a) * rr, Tp.y + Math.sin(a) * rr * 0.8, (c19r() - 0.5) * 8, 0, 1, 22 + c19r() * 22, 0.55, i ? '#ffd060' : '#ff9030', 1, 0); } }

// ---- Star Beam / Supernova Beam
function c19beamSpd() { var l = weapons.beam.lvl; return l > 0 ? WSTAT.beam.spd[Math.min(l, WSTAT.beam.spd.length - 1)] / Math.max(0.6, hasteM()) : 0; }
function c19beamUnder(B, x0, y0, ex, ey) {
  if (fxLo()) return;
  var L = B.len, LG = B.cut ? L * 0.88 : L * 0.96, lag = c19beamSpd() * 0.035;
  b.lineWidth = 2; b.strokeStyle = B.evo ? '#c080ff' : '#80b0ff';
  var a = B.a - lag * 1.5, gx = Math.cos(a), gy = Math.sin(a); b.globalAlpha = 0.28; b.beginPath(); b.moveTo(x0 + gx * 8, y0 + gy * 8); b.lineTo(x0 + gx * LG, y0 + gy * LG); b.stroke();
  b.globalAlpha = 1;
}
function c19beamOver(B, x0, y0, ex, ey) {
  var L = B.len, c = B.evo ? '#e0c0ff' : '#b8d0ff', k;
  b.fillStyle = '#ffffff'; if (L > 14) for (k = 0; k < 2; k++) { var s = 8 + ((realT * 120 + k * L * 0.5) % (L - 10)); b.fillRect(Math.round(x0 + ex * s), Math.round(y0 + ey * s), 1, 1); }
  var rx = Math.round(x0 + ex * 6), ry = Math.round(y0 + ey * 6), fl = 1 + (Math.floor(realT * 16) % 2);
  b.fillStyle = c; b.fillRect(rx - fl, ry, fl * 2 + 1, 1); b.fillRect(rx, ry - fl, 1, fl * 2 + 1); b.fillStyle = '#ffffff'; b.fillRect(rx, ry, 1, 1);
  if (B.cut) { var tx = x0 + ex * L, ty = y0 + ey * L, tk = Math.floor(realT * 24); for (k = 0; k < 4; k++) { var h1 = hash(k * 7 + 1, tk), h2 = hash(tk, k * 5 + 3); b.fillStyle = k % 2 ? '#ffffff' : c; b.fillRect(Math.round(tx - ex * (1 + h1 * 5) - ey * (h2 - 0.5) * 8), Math.round(ty - ey * (1 + h1 * 5) + ex * (h2 - 0.5) * 8), 1, 1); } }
}
function c19beamHit(e, evo) { var P = evo ? C19BE : C19B2; c19p(e.x + (c19r() - 0.5) * 6, e.y - 2, (c19r() - 0.5) * 20, (c19r() - 0.5) * 12, 2, 14 + c19r() * 14, 0.35, P[1 + Math.floor(c19r() * 3)], 4, 0); }
function c19nova(x, y, r) {
  c19add({ k: 'fl', x: x, y: y, r: r, c1: '#ffffff', c2: '#c080ff', d: 0.15, lr: r * 2, ld: 0.28, lt: 'mag' });
  c19add({ k: 'ry', x: x, y: y, img: c19rays(8, C19BE, 'nova'), s0: r / 32 * 0.5, s1: r / 32 * 1.3, d: 0.22 });
  c19burstP(x, y, 6, C19BE, 50, 30, 0, 0.4, 4);
}

// ---- drawing of the shared one-shots and particles
function c19drawUnder(cx, cy) {
  var i, f, u, n = 0, nk;
  C19.fl = 0;
  for (i = C19.f.length - 1, nk = fxLo() ? 1 : 4; i >= 0 && n < nk; i--) {
    f = C19.f[i]; if (f.k !== 'ck') continue; u = (C19.t - f.t0) / f.d; if (u >= 1 || !inView(f.x, f.y, f.img.width, cx, cy)) continue;
    n++; b.globalAlpha = u < 0.12 ? 1 : 0.95 * (1 - (u - 0.12) / 0.88); adraw(f.img, f.x - cx, f.y - cy);
  }
  b.globalAlpha = 1;
}
function c19drawOver(cx, cy) {
  var i, f, u, x, y, nf = 0, nr = 0, lo = fxLo(), pst = lo ? 2 : 1;
  for (i = C19.f.length - 1; i >= 0; i--) {
    f = C19.f[i]; if (f.k === 'ck' || !f.d) continue; u = (C19.t - f.t0) / f.d; if (u >= 1 || u < 0) continue;
    x = f.x - cx; y = f.y - cy; if (!inView(f.x, f.y, (f.r || 40) + 30, cx, cy)) continue;
    if (f.k === 'fl') { if (nf++ >= (lo ? 2 : 4)) continue; var fa = Math.min(1, Math.sqrt(30 / Math.max(1, f.r))); b.globalCompositeOperation = 'lighter'; c19disc(x, y, f.r, f.c2, 0.36 * fa * (1 - u) * (1 - u)); c19disc(x, y, f.r * 0.32 * (1 - u * 0.4), f.c1, 0.8 * (1 - u)); b.globalCompositeOperation = 'source-over'; }
    else if (f.k === 'ry') { if (lo || nr++ >= 3) continue; b.globalAlpha = 1 - u * u; adrawS(f.img, x, y, f.s0 + (f.s1 - f.s0) * (1 - (1 - u) * (1 - u))); }
    else if (f.k === 'rg') { var e2 = 1 - (1 - u) * (1 - u); c19ring(x, y, f.inw ? f.r * (1 - 0.7 * e2) : f.r * (0.3 + 0.7 * e2), f.c, 1 - u); }
    else if (f.k === 'rt') { b.globalAlpha = Math.min(1, (1 - u) * 2); for (var q = 0; q < 3; q++) { var sx = Math.round(x) - 3 + q * 3 + (f.sd + q) % 2, hgt = 2 + ((f.sd >> q) & 1) + Math.round(Math.min(1, u * 4) * 1); b.fillStyle = '#3a6a20'; b.fillRect(sx, Math.round(y) - hgt, 1, hgt); b.fillStyle = '#b0f070'; b.fillRect(sx + (q === 1 ? 0 : q ? 1 : -1), Math.round(y) - hgt, 1, 1); } }
  }
  b.globalAlpha = 1;
  for (i = 0; i < C19.p.length; i += pst) {
    var p = C19.p[i]; x = Math.round(p.x - cx); y = Math.round(p.y - p.z - cy);
    if (x < -3 || y < -3 || x > BW + 3 || y > BH + 3) continue;
    b.globalAlpha = Math.min(1, p.life / p.max * 2); b.fillStyle = p.c;
    if (p.k === 1) b.fillRect(x, y, 1, 2);
    else if (p.k === 2) b.fillRect(x - 1, y, 2, 2);
    else if (p.k === 3) { if (Math.sin(realT * 14 + p.ph) > 0) b.fillRect(x - 1, y, 2, 1); else b.fillRect(x, y - 1, 1, 2); }
    else if (p.k === 4) { b.fillRect(x, y, 1, 1); if (Math.floor(realT * 18 + p.ph) % 2) { b.fillRect(x - 1, y, 3, 1); b.fillRect(x, y - 1, 1, 3); } }
    else if (p.k === 6) { b.fillRect(x - 1, y, 3, 1); b.fillRect(x, y - 1, 1, 3); }
    else b.fillRect(x, y, 1, 1);
  }
  b.globalAlpha = 1;
}
/* end v19 fx C */
function drawMapWeapons(cx, cy) {
  var i;
  c19drawUnder(cx, cy);
  thornP.forEach(function (Tp) {
    if (!inView(Tp.x, Tp.y, Tp.r + 4, cx, cy)) return;
    var x = Tp.x - cx, y = Tp.y - cy, n = Math.floor(Tp.r * 1.6), a0 = Math.min(1, Tp.life * 2);
    if (artOn() && ART.applied.fx) { var TA = Tp.fire ? fxa('fire_ring_r34') : Tp.evo ? fxa('thorns_evo_r34') : artNear('thorns_r', Tp.r, [18, 22, 26]); if (TA) { c19thornDraw(Tp, TA, x, y, a0); return; } }
    b.globalAlpha = a0;
    for (var k = 0; k < n; k++) { var a = hash(k, Tp.x | 0) * 6.283, rr = Math.sqrt(hash(k + 3, Tp.y | 0)) * Tp.r; var px = Math.round(x + Math.cos(a) * rr), py = Math.round(y + Math.sin(a) * rr * 0.8); if (Tp.fire) { b.fillStyle = k % 3 ? '#ff6020' : (Math.floor(realT * 8 + k) % 2 ? '#ffd060' : '#ff9030'); b.fillRect(px, py, 1, 2); } else { b.fillStyle = k % 4 === 0 ? '#b0f070' : Tp.evo ? '#80d040' : '#4a8a2a'; b.fillRect(px, py, 1, 2); if (k % 5 === 0) { b.fillStyle = '#d0e0a0'; b.fillRect(px, py - 1, 1, 1); } } }
    pcircle(x, y, Tp.r, Tp.fire ? '#ff7020' : Tp.evo ? '#a0e050' : '#3a6a20');
    b.globalAlpha = 1;
  });
  seeds.forEach(function (Sd) { c19seedDraw(Sd, cx, cy); });
  hams.forEach(function (H) { c19hamDraw(H, cx, cy); });
  lances.forEach(function (L) { fxbIceTrail(L, cx, cy); if (artOn() && ART.applied.fx) { var LA = fxa(L.evo ? 'glacier' : 'icicle'); if (LA) { adraw(adir(LA, Math.atan2(L.vy, L.vx)), L.x - cx, L.y - cy); return; } } var d = Math.hypot(L.vx, L.vy), ux = L.vx / d, uy = L.vy / d, x = L.x - cx, y = L.y - cy; for (var k = 0; k < 8; k++) { b.fillStyle = k < 2 ? '#ffffff' : k < 5 ? (L.evo ? '#c0f8ff' : '#9ae8ff') : '#3a90d0'; b.fillRect(Math.round(x - ux * k), Math.round(y - uy * k), L.evo ? 2 : 1, L.evo ? 2 : 1); } });
  waves.forEach(function (W) {
    var n = Math.max(10, Math.floor(W.r * W.arc / 2.5)), fade = 1 - W.r / W.max * 0.6;
    c19waveBody(W, cx, cy, fade);
    if (artOn() && ART.applied.fx) { var WF = fxa(W.evo ? 'wave_foam_evo' : 'wave_foam'); if (WF) { var nn = Math.max(6, Math.floor(W.r * W.arc / 4)), wfc = aframe(WF, realT); b.globalAlpha = fade; for (var kk = 0; kk <= nn; kk++) { var aa = W.a - W.arc / 2 + W.arc * kk / nn, wx2 = W.x - cx + Math.cos(aa) * W.r, wy2 = W.y - cy + Math.sin(aa) * W.r; if (wx2 < -6 || wy2 < -6 || wx2 > BW + 6 || wy2 > BH + 6) continue; adraw(wfc, wx2, wy2); } b.globalAlpha = 1; return; } }
    for (var k = 0; k <= n; k++) { var a = W.a - W.arc / 2 + W.arc * k / n, x = W.x - cx + Math.cos(a) * W.r, y = W.y - cy + Math.sin(a) * W.r; if (x < -2 || y < -2 || x > BW + 2 || y > BH + 2) continue; b.globalAlpha = fade; b.fillStyle = k % 3 ? '#60c8f0' : '#e0f8ff'; b.fillRect(Math.round(x), Math.round(y), 2, 2); b.fillStyle = '#2a70b0'; b.fillRect(Math.round(x - Math.cos(a) * 3), Math.round(y - Math.sin(a) * 3), 1, 1); }
    b.globalAlpha = 1;
  });
  whirls.forEach(function (Wh) { c19whirlDraw(Wh, cx, cy); });
  beamSegs.forEach(function (B) {
    var ex = Math.cos(B.a), ey = Math.sin(B.a), x0 = player.x - cx, y0 = player.y - 3 - cy, nx = -ey, ny = ex;
    if (artOn() && ART.applied.fx) { var BSG = fxa(B.evo ? 'beam_seg_evo' : 'beam_seg'), BTP = fxa(B.evo ? 'beam_tip_evo' : 'beam_tip'); if (BSG && BTP) { c19beamUnder(B, x0, y0, ex, ey); artStrip(aframe(BSG, realT), x0 + ex * 6, y0 + ey * 6, x0 + ex * B.len, y0 + ey * B.len, false); adraw(aframe(BTP, realT), x0 + ex * B.len, y0 + ey * B.len); c19beamOver(B, x0, y0, ex, ey); return; } }
    for (var s = 6; s < B.len; s += 1) { var x = x0 + ex * s, y = y0 + ey * s, fl = Math.floor(realT * 20 + s) % 3; b.fillStyle = B.evo ? '#f0e0ff' : '#e8f0ff'; b.fillRect(Math.round(x), Math.round(y), 1, 1); b.fillStyle = fl ? (B.evo ? '#c080ff' : '#80b0ff') : '#ffffff'; b.fillRect(Math.round(x + nx), Math.round(y + ny), 1, 1); if (B.evo && s % 2) b.fillRect(Math.round(x - nx), Math.round(y - ny), 1, 1); }
    var tx = x0 + ex * B.len, ty = y0 + ey * B.len; b.fillStyle = '#ffffff'; b.fillRect(Math.round(tx) - 1, Math.round(ty) - 1, 3, 3);

  });
  c19drawOver(cx, cy);
}


// ---------------------------------------------------------------- map rendering
function hzTiles(h, cx, cy, fn) {
  var x0 = Math.max(Math.floor((h.x - h.r) / 16), Math.floor(cx / 16)), x1 = Math.min(Math.floor((h.x + h.r) / 16), Math.floor((cx + BW) / 16));
  var y0 = Math.max(Math.floor((h.y - h.r) / 16), Math.floor(cy / 16)), y1 = Math.min(Math.floor((h.y + h.r) / 16), Math.floor((cy + BH) / 16));
  for (var ty = y0; ty <= y1; ty++) for (var tx = x0; tx <= x1; tx++) { var wx = tx * 16 + 8, wy = ty * 16 + 8, d = Math.hypot(wx - h.x, wy - h.y) + (hash(tx * 3, ty * 7) - 0.5) * 14; if (d < h.r) fn(tx * 16 - cx, ty * 16 - cy, tx, ty, d); }
}
function drawMapTiles(cx, cy) {
  if (!MAPN) return;
  for (var i = 0; i < hazards.length; i++) {
    var h = hazards[i]; if (!inView(h.x, h.y, h.r + 8, cx, cy)) continue;
    if (h.arm > 0) continue;
    if (h.t === 'ice') hzTiles(h, cx, cy, function (sx, sy, tx, ty, d) { var HT = artTileHaz('haz_ice', tx, ty); if (HT) { b.globalAlpha = d > h.r - 12 ? 0.65 : 1; b.drawImage(HT, sx, sy); b.globalAlpha = 1; return; } b.fillStyle = d > h.r - 12 ? 'rgba(170,220,250,0.22)' : 'rgba(190,235,255,0.34)'; b.fillRect(sx, sy, 16, 16); var s = hash(tx, ty); if (s < 0.5) { b.fillStyle = 'rgba(255,255,255,0.55)'; b.fillRect(sx + Math.floor(s * 28), sy + Math.floor(hash(ty, tx) * 14), 3, 1); } if (s > 0.85 && Math.floor(realT * 2 + tx) % 3 === 0) { b.fillStyle = '#ffffff'; b.fillRect(sx + 8, sy + 6, 1, 1); } });
    else if (h.t === 'pool') hzTiles(h, cx, cy, function (sx, sy) { waterTileAt(sx, sy, 0.92); });
    else if (h.t === 'current') hzTiles(h, cx, cy, function (sx, sy) { waterTileAt(sx, sy, 0.55); });
    else if (h.t === 'kelp') hzTiles(h, cx, cy, function (sx, sy, tx, ty) { var HT = artTileHaz('haz_kelpfloor', tx, ty); if (HT) { b.drawImage(HT, sx, sy); return; } b.fillStyle = 'rgba(20,60,30,0.45)'; b.fillRect(sx, sy, 16, 16); });
    else if (h.t === 'thorn') hzTiles(h, cx, cy, function (sx, sy, tx, ty) { var HT = artTileHaz('haz_thorn', tx, ty); if (HT) { b.drawImage(HT, sx, sy); return; } b.fillStyle = 'rgba(40,24,10,0.55)'; b.fillRect(sx, sy, 16, 16); for (var k = 0; k < 5; k++) { var px = sx + Math.floor(hash(tx + k, ty) * 15), py = sy + Math.floor(hash(ty + k, tx) * 15); b.fillStyle = k % 2 ? '#6a4a24' : '#4a7a2a'; b.fillRect(px, py, 2, 1); b.fillStyle = '#c0d090'; b.fillRect(px + 1, py - 1, 1, 1); } });
    else if (h.t === 'void') hzTiles(h, cx, cy, function (sx, sy, tx, ty, d) { var HT = artTileHaz('haz_void', tx, ty); if (HT) { b.globalAlpha = d > h.r - 14 ? 0.65 : 1; b.drawImage(HT, sx, sy); b.globalAlpha = 1; return; } b.fillStyle = d > h.r - 14 ? 'rgba(30,0,50,0.4)' : 'rgba(12,0,24,0.62)'; b.fillRect(sx, sy, 16, 16); if (hash(tx, ty) < 0.15) { b.fillStyle = '#a070ff'; b.fillRect(sx + 7, sy + 7, 1, 1); } });
  }
  if (qActive && QT[qActive.type].tiles) QT[qActive.type].tiles(qActive, cx, cy);
}
var BEACON = [sprite(['...yy...', '..yYYy..', '..yYwy..', '...yy...', '..kSSk..', '..kSsk..', '..kSsk..', '.kSSssk.', 'kkkkkkkk'], { y: '#e0a030', Y: '#ffe080', w: '#ffffff', k: '#141020', S: '#5a5470', s: '#3a3450' }),
  sprite(['...gg...', '..gGGg..', '..gGwg..', '...gg...', '..kSSk..', '..kSsk..', '..kSsk..', '.kSSssk.', 'kkkkkkkk'], { g: '#40b060', G: '#a0ffb0', w: '#ffffff', k: '#141020', S: '#5a5470', s: '#3a3450' })];
var VENT = sprite(['..kkkk..', '.kddddk.', 'kdoOOodk', 'kdOyyOdk', 'kdoOOodk', '.kddddk.', '..kkkk..'], { k: '#141010', d: '#2a1a14', o: '#a02a0c', O: '#ff6a1a', y: '#ffd060' });
function drawMapGround(cx, cy, lights) {
  if (!MAPN) return;
  v14Ground(cx, cy, lights);
  for (var i = 0; i < hazards.length; i++) {
    var h = hazards[i]; if (!inView(h.x, h.y, h.r + 10, cx, cy)) continue;
    if (h.arm > 0) { if (Math.floor(realT * 10) % 2) pcircle(h.x - cx, h.y - cy, h.r, h.t === 'thorn' ? '#c0ff80' : h.t === 'ice' ? '#c0f0ff' : '#ffffff'); continue; }
    if (h.t === 'kelp') { var n = Math.floor(h.r * h.r / 90), KS = artOn() && ART.applied.environment ? [aanim('environment', 'kelp_0'), aanim('environment', 'kelp_1')] : null; if (KS && (!KS[0] || !KS[1])) KS = null; for (var k = 0; k < n; k++) { var a = hash(k, h.x | 0) * 6.283, rr = Math.sqrt(hash(k + 5, h.y | 0)) * h.r * 0.95, x = Math.round(h.x - cx + Math.cos(a) * rr), y = Math.round(h.y - cy + Math.sin(a) * rr), hh = 5 + Math.floor(hash(k, 3) * 6), sw = Math.sin(realT * 1.6 + k) * 1.5; if (KS) { var kf = KS[k % 2]; adraw(kf[(Math.floor(realT * kf.fps) + k) % kf.length], x, y + 1); continue; } for (var j = 0; j < hh; j++) { b.fillStyle = j > hh - 3 ? '#7ad060' : '#3a8a3a'; b.fillRect(Math.round(x + sw * j / hh), y - j, 1, 1); } } }
    else if (h.t === 'vent') { var VNA = artOn() && ART.applied.environment ? artVar('haz_vent') : null; if (VNA && VNA.length >= 3) { var vnc = VNA[h.bT !== undefined && realT - h.bT < 0.45 ? 2 : h.et < 1.1 ? 1 : 0]; adraw(vnc, h.x - cx, h.y - cy); artGlowPush(vnc, Math.round(h.x - cx - vnc.ax), Math.round(h.y - cy - vnc.ay)); } else b.drawImage(VENT, Math.round(h.x - cx - 4), Math.round(h.y - cy - 3)); lights.push({ x: h.x, y: h.y, r: 18 + (h.et < 1 ? 14 : 0), tint: 'red', small: true }); if (h.et < 1.1 && Math.abs(h.x - player.x) < 420 && Math.abs(h.y - player.y) < 420 && Math.floor(realT * 10) % 2) pcircle(h.x - cx, h.y - cy, 30, '#ffb040'); }
    else if (h.t === 'void') lights.push({ x: h.x, y: h.y, r: 10, tint: 'void', small: true });
  }
  ZKEYS.forEach(function (k, zi) {
    if (!zi) return; var Z = ZONES[k], Q = wz[k].q; if (!Q || !inView(Z.cx, Z.cy, 40, cx, cy)) return;
    var act = qActive === Q, done = Q.st === 'done';
    if (!act) { var BIM = BEACON[done ? 1 : 0], BX = Math.round(Z.cx - cx - Math.floor(BIM.width / 2)), BY = Math.round(Z.cy - cy - BIM.height + Math.sin(realT * 2) * 0.5); b.drawImage(BIM, BX, BY); artGlowPush(BIM, BX, BY); dotCircle(Z.cx - cx, Z.cy - cy, 20, done ? 'rgba(160,255,176,0.5)' : 'rgba(255,208,112,0.55)', 5, realT * 0.8); }
    lights.push({ x: Z.cx, y: Z.cy - 6, r: act ? 18 : 30 + Math.sin(realT * 3) * 3, tint: done ? 'teal' : 'gold', small: true });
  });
  if (qActive && QT[qActive.type].draw) QT[qActive.type].draw(qActive, cx, cy, lights);
  thornP.forEach(function (Tp) { if (Tp.fire && inView(Tp.x, Tp.y, 30, cx, cy)) lights.push({ x: Tp.x, y: Tp.y, r: Tp.r + 6, tint: 'orange', small: true }); });
  beamSegs.forEach(function (B) { lights.push({ x: player.x + Math.cos(B.a) * B.len, y: player.y - 3 + Math.sin(B.a) * B.len, r: 14, tint: 'void', small: true }); });
}
function drawMapOver(cx, cy) {
  if (MAPN) {
    for (var i = 0; i < hazards.length; i++) {
      var h = hazards[i]; if (h.t !== 'current' || !inView(h.x, h.y, h.r, cx, cy)) continue;
      for (var k = 0; k < 14; k++) { var u = ((realT * 0.7 + hash(k, h.x | 0)) % 1), ox = (hash(k + 7, h.y | 0) - 0.5) * h.r * 1.4, oy = (hash(k + 3, 9) - 0.5) * h.r * 1.4; var px = h.x + ox + h.vx * (u - 0.5) * h.r * 1.4, py = h.y + oy + h.vy * (u - 0.5) * h.r * 1.4; if (Math.hypot(px - h.x, py - h.y) > h.r) continue; b.globalAlpha = Math.sin(u * 3.14) * 0.8; b.fillStyle = '#c0f4ff'; b.fillRect(Math.round(px - cx), Math.round(py - cy), 1, 1); b.fillRect(Math.round(px - cx - h.vx * 3), Math.round(py - cy - h.vy * 3), 1, 1); b.fillStyle = '#60b0d0'; b.fillRect(Math.round(px - cx - h.vx * 6), Math.round(py - cy - h.vy * 6), 1, 1); }
      b.globalAlpha = 1;
    }
    if (qActive && QT[qActive.type].glow) QT[qActive.type].glow(qActive, cx, cy);
  }
  drawMapWeapons(cx, cy);
  if (rootGrip && !rootGrip.dead) { var x = player.x - cx, y = player.y - cy; for (var r = 0; r < 6; r++) { var a = r * 1.05 + Math.sin(realT * 6 + r) * 0.2; b.fillStyle = r % 2 ? '#5a3a20' : '#6a8a30'; for (var j = 0; j < 7; j++) b.fillRect(Math.round(x + Math.cos(a) * (9 - j)), Math.round(y - j * 1.4 + 2), 2, 1); } }
}
function drawQArrows(cx, cy) {
  qArrows.forEach(function (A) {
    var sx = A.x - cx, sy = A.y - cy, m = 10;
    if (sx > m && sx < BW - m && sy > m + 14 && sy < BH - m) {
      var bob = Math.round(Math.sin(realT * 5) * 2), x = Math.round(sx), y = Math.round(sy - 22 + bob);
      b.fillStyle = '#000'; b.fillRect(x - 3, y - 1, 7, 1); b.fillRect(x - 2, y + 2, 5, 1);
      b.fillStyle = A.c; b.fillRect(x - 2, y, 5, 1); b.fillRect(x - 1, y + 1, 3, 1); b.fillRect(x, y + 2, 1, 1);
      return;
    }
    var px = player.x - cx, py = player.y - cy, dx = sx - px, dy = sy - py, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
    var tx = ux > 0 ? (BW - m - px) / ux : ux < 0 ? (m - px) / ux : 1e9, ty = uy > 0 ? (BH - m - py) / uy : uy < 0 ? (m + 14 - py) / uy : 1e9, t = Math.min(tx, ty);
    var ax = px + ux * t, ay = py + uy * t, pulse = Math.floor(realT * 4) % 2;
    for (var s = 0; s < 6; s++) for (var w = -s; w <= s; w++) { var qx = Math.round(ax - ux * s * 0.9 + -uy * w * 0.7), qy = Math.round(ay - uy * s * 0.9 + ux * w * 0.7); b.fillStyle = Math.abs(w) === s ? '#000' : (pulse ? A.c : '#ffffff'); b.fillRect(qx, qy, 1, 1); }
  });
}
// ---------------------------------------------------------------- quest tracker (always-on during runs; feel styles the slot)
function refreshQuestTrack() {
  var M = MAPS[MAPN] || MAPS[0], col = M.col || '#f2c76e';
  if (qActive && QT[qActive.type] && QT[qActive.type].hud) {
    var Z = ZONES[qActive.k], qtype = qActive.type;
    var isBoss = !!(qActive.boss || qActive.sm || V20.bossQ[qtype] || qtype === 'shades' || qtype === 'maw');
    qTrack = {
      title: Z.name,
      beat: QBEAT[qtype] || '',
      line: QT[qtype].hud(qActive),
      meters: qActive.meters,
      warn: qActive.warn || (qActive.away > 0 ? 'Go back to ' + Z.name + ' (' + qsec(12 - qActive.away) + 's)' : null),
      mode: isBoss ? 'boss' : 'zone',
      mapId: M.id,
      col: col
    };
    return;
  }
  if (bossSpawned && boss && !boss.dead) {
    qTrack = {
      title: 'The Shadow Maw',
      beat: 'Starve the Maw before your wick dies.',
      line: 'Defeat the Shadow Maw',
      meters: boss.maxHp ? [{ l: 'Maw', f: clamp(boss.hp / boss.maxHp, 0, 1), c: '#ff6090' }] : null,
      warn: null,
      mode: 'boss',
      mapId: M.id,
      col: '#ff6090'
    };
    return;
  }
  if (!MAPN) {
    var hubs = ['crystal', 'grotto', 'mush', 'lava'], doneH = glowProg(0), aliveK = null, holdK = null, iH, BH;
    for (iH = 0; iH < hubs.length; iH++) {
      var hk = hubs[iH], HS = wz[hk];
      if (!HS) continue;
      if (HS.boss === 'alive' || HS.ritual > 0) aliveK = hk;
      BH = ZBOSS[hk];
      if (BH && inv[BH.relic]) holdK = hk;
    }
    if (aliveK) {
      BH = ZBOSS[aliveK];
      qTrack = {
        title: ZONES[aliveK].name,
        beat: 'A warden wakes — starve the bargain.',
        line: 'Defeat ' + ((BOSSDEF[BH.type] && BOSSDEF[BH.type].name) || 'the warden'),
        meters: [{ l: 'Wardens', f: doneH / 4, c: col }],
        warn: null,
        mode: 'hub',
        mapId: M.id,
        progressText: doneH + '/4 wardens',
        col: col
      };
      return;
    }
    if (holdK) {
      BH = ZBOSS[holdK];
      qTrack = {
        title: ZONES[holdK].name,
        beat: 'Relics wake wardens — light before appetite.',
        line: 'Carry the ' + ITEMS[BH.relic].name + ' to the altar',
        meters: [{ l: 'Wardens', f: doneH / 4, c: col }],
        warn: null,
        mode: 'hub',
        mapId: M.id,
        progressText: doneH + '/4 wardens',
        col: ITEMS[BH.relic].col || col
      };
      return;
    }
    var keyHold = null;
    for (iH = 0; iH < hubs.length; iH++) {
      BH = ZBOSS[hubs[iH]];
      if (BH && inv[BH.drop]) { keyHold = hubs[iH]; break; }
    }
    if (keyHold) {
      BH = ZBOSS[keyHold];
      qTrack = {
        title: 'Glow Hollow',
        beat: 'Keys open the next wing of light.',
        line: 'Find the gate for the ' + ITEMS[BH.drop].name,
        meters: [{ l: 'Wardens', f: doneH / 4, c: col }],
        warn: null,
        mode: 'hub',
        mapId: M.id,
        progressText: doneH + '/4 wardens',
        col: ITEMS[BH.drop].col || col
      };
      return;
    }
    qTrack = {
      title: 'Glow Hollow',
      beat: 'Learn the bargain: relics, keys, wardens.',
      line: doneH >= 4 ? 'Hollow reclaimed — survive until the Maw stirs' : 'Explore a wing: relic, gate, then warden',
      meters: [{ l: 'Zones', f: doneH / 4, c: col }],
      warn: null,
      mode: 'hub',
      mapId: M.id,
      progressText: doneH + '/4 zones',
      col: col
    };
    return;
  }
  var cnt = mapCount(MAPN), nextK = null, nextOpen = true;
  ZKEYS.forEach(function (k, zi) {
    if (!zi || nextK) return;
    var Q = wz[k] && wz[k].q;
    if (!Q || Q.st === 'done') return;
    nextK = k;
    nextOpen = !!gOpen[k] || zi <= 1;
  });
  if (cnt >= 4) {
    qTrack = {
      title: M.name,
      beat: 'Hunger thins here. Beacon to train.',
      line: 'Zones reclaimed — survive, or replay a beacon',
      meters: [{ l: 'Zones', f: 1, c: col }],
      warn: null,
      mode: 'hub',
      mapId: M.id,
      progressText: '4/4 zones',
      col: col
    };
    return;
  }
  if (nextK) {
    var ZN = ZONES[nextK], qtypeN = ZN.quest;
    qTrack = {
      title: ZN.name,
      beat: QBEAT[qtypeN] || M.sub,
      line: nextOpen ? ('Beacon ready — ' + (QSHORT[qtypeN] || 'begin the trial')) : ('Sealed — finish prior zone to open ' + ZN.name),
      meters: [{ l: 'Zones', f: cnt / 4, c: col }],
      warn: null,
      mode: 'hub',
      mapId: M.id,
      progressText: cnt + '/4 zones',
      col: col
    };
    return;
  }
  qTrack = {
    title: M.name,
    beat: M.sub,
    line: 'Clear four zone beacons to starve the Maw here',
    meters: [{ l: 'Zones', f: cnt / 4, c: col }],
    warn: null,
    mode: 'hub',
    mapId: M.id,
    progressText: cnt + '/4 zones',
    col: col
  };
}
function replayHookLines() {
  // Spec priority: unfinished → locked next → Shadow → Lightbringer → locked chars → map kit → beacon. Max 3.
  var lines = [], i, unfinished = null, left = 0, nextLock = null, lockedChar = null, kitTease = null;
  for (i = 0; i < MAPS.length; i++) {
    if (!mapUnlocked(i)) { if (nextLock == null) nextLock = i; continue; }
    var leftI = 4 - glowProg(i);
    if (leftI > 0 && unfinished == null) { unfinished = i; left = leftI; }
    if (!kitTease && i > 0) {
      var ni = mapNewItems(i);
      if (ni && ni.w && WDEF[ni.w] && !(weapons && weapons[ni.w] && weapons[ni.w].lvl > 0)) kitTease = 'New: ' + WDEF[ni.w].name + ' builds';
    }
  }
  for (i = 0; i < CHARS.length; i++) {
    if (!isUnlocked(CHARS[i].id) && !lockedChar) lockedChar = CHARS[i];
  }
  var starTouched = mapUnlocked(5) || glowProg(5) > 0 || !!ach.shadowman;
  if (unfinished != null) {
    var uShort = ({ glow: 'Glow Hollow', frost: 'Frostbound', sunk: 'Sunken', root: 'Rootbound', forge: 'Forge', star: 'Hollow Star' })[MAPS[unfinished].id] || MAPS[unfinished].name;
    lines.push(uShort + ': ' + left + ' zone' + (left === 1 ? '' : 's') + ' left');
  }
  if (nextLock != null && lines.length < 3) {
    var openId = MAPS[nextLock].id, shortOpen = ({ frost: 'Frostbound', sunk: 'Sunken', root: 'Rootbound', forge: 'Forge', star: 'Hollow Star' })[openId] || MAPS[nextLock].name;
    lines.push('Clear map to open ' + shortOpen);
  }
  if (!unlocks.shadow && starTouched && lines.length < 3) lines.push(ach.shadowman ? 'Duel as Shadow' : 'Shadow Man still waits');
  else if (unlocks.shadow && lines.length < 3 && starTouched) lines.push('Duel as Shadow');
  if (!ach.allmaps && lines.length < 3) {
    var mapsLeft = 0; for (i = 1; i < MAPS.length; i++) if (!mapDoneN(i)) mapsLeft++;
    if (mapsLeft > 0) lines.push('Lightbringer: ' + mapsLeft + ' map' + (mapsLeft === 1 ? '' : 's') + ' left');
  }
  if (lockedChar && lockedChar.id !== 'shadow' && lines.length < 3) {
    var hint = lockedChar.hint ? lockedChar.hint.replace(/\s*\(.*?\)\s*/g, '').trim() : '';
    var chLine = 'Unlock ' + lockedChar.name + (hint ? ' — ' + hint : '');
    if (chLine.length > 36) chLine = 'Unlock ' + lockedChar.name;
    lines.push(chLine);
  }
  if (kitTease && lines.length < 3) lines.push(kitTease.length > 36 ? kitTease.slice(0, 34) + '…' : kitTease);
  if (unfinished == null && nextLock == null && lines.length < 3) lines.push('Re-beacon zones to train');
  if (!lines.length) lines.push('Descend again — Maw returns');
  return lines.slice(0, 3);
}
function drawQuestTracker(bd, topY) {
  var Qt = qTrack; if (!Qt) return;
  var portrait = cvs.height > cvs.width * 1.05;
  // Side plaque — wrap the readable beat to about two lines, right HUD above minimap
  var w = Math.min(portrait ? cvs.width * 0.42 : cvs.width * 0.20, 156 * U), pad = 5 * U, fs = 8 * U;
  var accent = Qt.col || (MAPS[MAPN] && MAPS[MAPN].col) || '#f2c76e';
  var body = Qt.line || Qt.beat || '';
  var tw0 = w - pad * 2, all = wrapBal(body, tw0, fs);
  while (all.length > 2 && fs > 6.2 * U) { fs -= 0.4 * U; all = wrapBal(body, tw0, fs); }
  var lines = all.slice(0, 2);
  var meter0 = (Qt.meters || []).filter(function (m) { return !m.small; })[0];
  var h = pad * 2 + 10 * U + lines.length * 10 * U + (meter0 ? 7 * U : 0) + (Qt.warn ? 8 * U : 0);
  var x = bd.R - w;
  var y = topY || (bd.T + 48 * U);
  if (portrait && y + h > bd.B - 56 * U) y = Math.max(bd.T + 52 * U, bd.B - h - 56 * U);
  HUDM.qTop = y;
  var breath = OPT.motion ? 0.5 : (0.32 + 0.18 * Math.sin(realT * 2.4));
  thinFrame(x, y, w, h, 'rgba(10,8,14,0.88)', hexA(accent, 0.65), hexA(accent, breath));
  HUDM.qB = y + h;
  var tx = x + pad, tw = w - pad * 2, yy = y + pad + 2 * U;
  var title = (Qt.title || '').toUpperCase();
  text(title, tx, yy, fitSize(title, tw, 8 * U), accent, 'left'); yy += 10 * U;
  lines.forEach(function (l) { text(l, tx, yy, fitSize(l, tw, fs), '#d6ddd8', 'left'); yy += 10 * U; });
  if (meter0) {
    meter(tx, yy - 2 * U, tw, 5 * U, meter0.f, meter0.c || accent, null, 'rgba(6,8,10,0.9)', '#2a3230');
    yy += 7 * U;
  }
  if (Qt.warn) {
    ctx.globalAlpha = 0.7 + 0.3 * Math.sin(realT * 8);
    text(Qt.warn, tx, yy, fitSize(Qt.warn, tw, 7 * U), '#ff9a8a', 'left');
    ctx.globalAlpha = 1;
  }
}

// --- MAP_PHOTO_B64 (thematic map-select icons) ---
var MAP_PHOTO_B64 = {
  glow: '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',
  frost: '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',
  sunk: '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',
  root: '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',
  forge: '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',
  star: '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',
  locked: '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',
};
var MAP_PHOTO_IMG = {}, MAP_PHOTO_CV = {}, MAP_PHOTO_PENDING = 0;
function mapPhotoBake(id, im) {
  if (!im || !im.naturalWidth) return null;
  var cv = document.createElement('canvas');
  cv.width = im.naturalWidth; cv.height = im.naturalHeight;
  cv.getContext('2d').drawImage(im, 0, 0);
  MAP_PHOTO_CV[id] = cv;
  return cv;
}
function mapPhoto(id) {
  if (!id) return null;
  if (MAP_PHOTO_CV[id]) return MAP_PHOTO_CV[id];
  if (MAP_PHOTO_IMG[id]) return MAP_PHOTO_IMG[id];
  var s = MAP_PHOTO_B64 && MAP_PHOTO_B64[id];
  if (!s) return null;
  var im = new Image();
  MAP_PHOTO_IMG[id] = im;
  im.onload = function () {
    mapPhotoBake(id, im);
    MAP_PHOTO_PENDING = Math.max(0, MAP_PHOTO_PENDING - 1);
  };
  im.onerror = function () { MAP_PHOTO_PENDING = Math.max(0, MAP_PHOTO_PENDING - 1); };
  MAP_PHOTO_PENDING++;
  im.src = 'data:image/png;base64,' + s;
  if (im.complete && im.naturalWidth) {
    mapPhotoBake(id, im);
    MAP_PHOTO_PENDING = Math.max(0, MAP_PHOTO_PENDING - 1);
    im.onload = null;
  }
  return MAP_PHOTO_CV[id] || im;
}
['glow','frost','sunk','root','forge','star','locked'].forEach(function (k) { mapPhoto(k); });
function mapPhotoReady(id) {
  if (MAP_PHOTO_CV[id]) return MAP_PHOTO_CV[id];
  var im = MAP_PHOTO_IMG[id] || mapPhoto(id);
  if (im && im.tagName === 'CANVAS') return im;
  if (im && im.complete && im.naturalWidth > 0) return mapPhotoBake(id, im) || im;
  return null;
}
// --- /MAP_PHOTO_B64 ---
// ---------------------------------------------------------------- map select
var msPage = 0;
function mapLockText(n) { if (n === 1) return 'Reclaim Glow Hollow first — clear its 4 zones (or beat its 4 wardens).'; return 'Reclaim all 4 zones of ' + MAPS[n - 1].name + ' to descend further.'; }
function mapNewItems(n) { if (!n) return null; var w = Object.keys(WMAP).filter(function (k) { return WMAP[k] === n; }); return { w: w.filter(function (k) { return WDEF[k]; })[0], p: w.filter(function (k) { return PDEF[k]; })[0], c: NEWCHAR[n] }; }
function glowProg(n) { if (n) return mapCount(n); var c = 0; ['crystal', 'grotto', 'mush', 'lava'].forEach(function (k, i) { if (progOf('glow')[i]) c++; }); return c; }
var QSHORT = { seals: 'Break 3 frozen vows', hail: 'Survive the hail circle', mirror: 'Boss: Mirror Shade', wyrm: 'Boss: Frost Wyrm', locks: 'Open 4 sluices', kelp: 'Recover 3 idols', bells: 'Ring 4 drowned bells', king: 'Boss: Drowned King', pods: 'Burn 12 pods', bridges: 'Light 3 shrines', lanterns: 'Guard 3 lanterns', elder: 'Boss: Elder Root', slag: 'Divert 3 channels', anvil: 'Survive the hammers', embers: 'Ferry 4 embers', titan: 'Boss: Forge Titan', echo: 'Follow 5 light-echoes', void: 'Relight 5 braziers', shades: 'Shadow Man duel', maw: 'Boss: Starved Maw' };
// Compact lore/layout for map-select cards + selected detail strip (no clutter on the card face)
var MAPDETAIL = {
  glow: { layout: 'Hub + 4 warden wings', haz: 'Relic gates', lore: 'Learn the lantern. Relics open gates; wardens wake where hunger chewed.' },
  frost: { layout: 'Rime Gate · N E S W zones', haz: 'Ice / hail', lore: 'Warmth sealed away. Break vows, hold the circle, wake the last heat.' },
  sunk: { layout: 'Sanctum Steps · cross hubs', haz: 'Currents / pools', lore: 'Prayers drowned with bells. Drain floods, reclaim idols, starve the tide.' },
  root: { layout: 'Rootgate · living tunnels', haz: 'Thorns', lore: 'Growth forgot the sun. Burn pods, light shrines, keep grove lanterns lit.' },
  forge: { layout: 'Forge Gate · slag halls', haz: 'Vents / heat', lore: 'Fire learned to hunger. Divert slag, survive hammers, ferry stolen heat.' },
  star: { layout: 'Starfall Rim · void spokes', haz: 'Void pull', lore: 'Dark remembers your name. Echoes, void light, Shadow Man, Starved Maw.' }
};
function tcase(t) { return String(t).toLowerCase().replace(/(^|\s)\S/g, function (m) { return m.toUpperCase(); }); }
function mapZoneRows(mi) {
  var M = MAPS[mi], p = progOf(M.id);
  if (!mi) return M.zn.map(function (n, j) { var bt = ZBOSS[['crystal', 'grotto', 'mush', 'lava'][j]].type; return { n: n, q: 'Boss: ' + tcase(BOSSDEF[bt].name), done: !!p[j], boss: true }; });
  return (MCFG[M.id] ? MCFG[M.id].z : []).map(function (z, j) { var q = QSHORT[z[1]] || ''; return { n: z[0], q: q, done: !!p[j], boss: /^Boss|Shadow Man|duel/i.test(q) }; });
}
function mapDetailOf(mi) { return MAPDETAIL[MAPS[mi].id] || { layout: 'Hub + four zones', haz: 'Cave hazards', lore: MAPS[mi].sub }; }
function mapUnlockLine(mi) {
  if (!mi) return 'Final boss: Shadow Maw';
  var NI = mapNewItems(mi); if (!NI || !NI.w || !NI.p || !NI.c) return '';
  var wd = WDEF[NI.w], pd = PDEF[NI.p], ch = charDef(NI.c);
  if (!wd || !pd || !ch) return '';
  return 'Unlocks: ' + wd.name + ' · ' + pd.name + ' · ' + ch.name;
}
function drawMapZoneList(zr, M, zx, zy, zw, zl, zs, limY, locked) {
  if (!zr || !zr.length || zy + 4 * U > limY) return zy;
  // Soft rule above the rows — kept clear of the content above (caller leaves ~8–10×U)
  var ruleY = Math.round(zy - Math.min(5 * U, zl * 0.42));
  ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.fillRect(Math.round(zx), ruleY, Math.round(zw), Math.max(1, Math.round(U)));
  var nameW = zw * 0.44 - 8 * U, questW = zw * 0.48;
  zr.forEach(function (r, j) {
    var ry = zy + j * zl; if (ry + zs * 0.55 > limY) return;
    var bs2 = Math.round(Math.min(6.5 * U, zl * 0.55)), bx = Math.round(zx), byy = Math.round(ry - bs2 / 2);
    if (r.done) { ctx.fillStyle = UI.green; ctx.fillRect(bx, byy, bs2, bs2); }
    else { var u1 = Math.max(1, Math.round(U)); ctx.fillStyle = hexA(M.col, locked ? 0.32 : 0.7); ctx.fillRect(bx, byy, bs2, u1); ctx.fillRect(bx, byy + bs2 - u1, bs2, u1); ctx.fillRect(bx, byy, u1, bs2); ctx.fillRect(bx + bs2 - u1, byy, u1, bs2); }
    text(r.n, zx + bs2 + 5 * U, ry, fitSize(r.n, Math.max(24 * U, nameW - bs2), zs), r.done ? UI.green : (locked ? UI.dim : UI.ink), 'left');
    text(r.q, zx + zw, ry, fitSize(r.q, questW, zs), locked ? UI.dim : (r.boss ? UI.coral : '#c4b8d8'), 'right');
  });
  return zy + zr.length * zl;
}
function drawMapSelect() {
  overlay(0.86);
  var bd = bounds(), wide = cvs.width > cvs.height * 1.15, n = MAPS.length;
  selMap = clamp(selMap | 0, 0, n - 1);
  // soft descent-tint wash behind chrome (selected cave color)
  var washCol = MAPS[selMap].col;
  var wash = ctx.createRadialGradient(cvs.width / 2, bd.T + 20 * U, 8 * U, cvs.width / 2, bd.T + 110 * U, Math.max(cvs.width, cvs.height) * 0.55);
  wash.addColorStop(0, hexA(washCol, 0.14)); wash.addColorStop(0.55, hexA(washCol, 0.04)); wash.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = wash; ctx.fillRect(0, 0, cvs.width, cvs.height);
  var hsz = fitSize('CHOOSE YOUR DESCENT', cvs.width * 0.9, 24 * U);
  heading('CHOOSE YOUR DESCENT', cvs.width / 2, bd.T + 15 * U, hsz, UI.gold);
  var divY = bd.T + 15 * U + hsz * 0.55 + 4 * U, divW = Math.min(cvs.width * 0.2, 88 * U), u1 = Math.max(1, Math.round(U));
  ctx.globalAlpha = OPT.motion ? 0.45 : (0.38 + 0.22 * Math.sin(realT * 2.1));
  ctx.fillStyle = hexA(washCol, 0.7);
  ctx.fillRect(Math.round(cvs.width / 2 - divW), Math.round(divY), Math.round(divW - 7 * U), u1);
  ctx.fillRect(Math.round(cvs.width / 2 + 7 * U), Math.round(divY), Math.round(divW - 7 * U), u1);
  ctx.fillStyle = UI.gold; ctx.fillRect(Math.round(cvs.width / 2 - 2 * U), Math.round(divY - 1.5 * U), Math.round(4 * U), Math.round(4 * U));
  ctx.globalAlpha = 1;
  var rhs = replayHookLines(), rh = rhs[0];
  if (rh) text(rh, cvs.width / 2, divY + 12 * U, fitSize(rh, cvs.width * 0.92, 11 * U), '#e8dcc8');
  if (rhs[1]) text(rhs[1], cvs.width / 2, divY + 24 * U, fitSize(rhs[1], cvs.width * 0.92, 10 * U), UI.dim);
  var bh = Math.round(Math.max(48 * DPR, 44 * U)), gap = 9 * U;
  // Reserve a detail strip under the cards for the selected cave (richer lore/zones without packing every card)
  var detailH = Math.round(Math.min(wide ? 148 * U : 156 * U, (bd.B - bd.T) * (wide ? 0.34 : 0.40)));
  var top = bd.T + (rhs[1] ? 66 : 54) * U, botNav = bd.B - bh - 10 * U;
  var availH = botNav - top - detailH - 12 * U, availW = bd.R - bd.L;
  var cols = wide ? 3 : (availW > 520 * U ? 2 : 1), rows = Math.ceil(n / cols);
  var minH = wide ? 108 * U : 70 * U;
  var fitRows = Math.max(1, Math.floor((availH + gap) / (minH + gap))); if (fitRows < rows) rows = fitRows;
  var per = cols * rows, pages = Math.ceil(n / per);
  if (stateT < 0.05 || selMap < msPage * per || selMap >= (msPage + 1) * per) msPage = Math.floor(selMap / per);
  msPage = clamp(msPage, 0, pages - 1);
  var cw = Math.min(wide ? 300 * U : 460 * U, (availW - gap * (cols - 1)) / cols);
  var ch = Math.min(wide ? 168 * U : 100 * U, (availH - gap * (rows - 1)) / rows);
  var list = MAPS.slice(msPage * per, (msPage + 1) * per), nr = Math.ceil(list.length / cols);
  var x0 = (cvs.width - (cols * cw + gap * (cols - 1))) / 2, y0 = top + Math.max(0, (availH - (nr * ch + gap * (nr - 1))) / 2);
  ctx.imageSmoothingEnabled = false;
  list.forEach(function (M, idx) {
    var mi = msPage * per + idx, col = idx % cols, row = Math.floor(idx / cols), x = x0 + col * (cw + gap), y = y0 + row * (ch + gap);
    var locked = !mapUnlocked(mi), sel = selMap === mi, pad = 8 * U, cnt = glowProg(mi), done = cnt >= 4, D = mapDetailOf(mi);
    buttons.push({ id: 'map_' + mi, x: x, y: y, w: cw, h: ch, cb: function () { if (locked) { sfx('hurt'); addToast(mapLockText(mi), '#ff9898', 3); return; } selMap = mi; store('map', selMap); sfx('select'); }, disabled: false });
    panel(x, y, cw, ch, sel ? UI.panelSel : locked ? 'rgba(22,15,34,0.95)' : UI.panel, sel ? UI.lineHi : locked ? '#463b60' : hexA(M.col, 0.6), { glow: sel ? UI.lineHi : null });
    var sw = Math.min(ch - pad * 2, wide ? 56 * U : 58 * U), sx = x + pad, sy = y + pad;
    var pal = mi ? MPAL[M.id] : { mid: '#4a3a6a', lo: '#140c22', hi: '#8a6ab0', sh: '#2a1e40' };
        var PH = mapPhotoReady(locked ? 'locked' : M.id), TH = null;
    ctx.fillStyle = locked ? '#1a1428' : pal.lo; ctx.fillRect(Math.round(sx), Math.round(sy), Math.round(sw), Math.round(sw));
    if (PH) { ctx.imageSmoothingEnabled = false; ctx.globalAlpha = locked ? 0.55 : 1; ctx.drawImage(PH, Math.round(sx), Math.round(sy), Math.round(sw), Math.round(sw)); ctx.globalAlpha = 1; }
    else if (TH) { ctx.globalAlpha = locked ? 0.55 : 1; ctx.drawImage(TH, Math.round(sx), Math.round(sy), Math.round(sw), Math.round(sw)); ctx.globalAlpha = 1; }
    else if (!locked) { ctx.fillStyle = pal.mid; ctx.beginPath(); ctx.arc(sx + sw / 2, sy + sw / 2, sw * 0.36, 0, 6.283); ctx.fill(); }
    // soft photo rim so thematic photos read as lantern slides
    if (PH && !locked) {
      var rim = ctx.createLinearGradient(sx, sy, sx, sy + sw);
      rim.addColorStop(0, 'rgba(255,230,170,0.18)'); rim.addColorStop(0.55, 'rgba(0,0,0,0)'); rim.addColorStop(1, 'rgba(0,0,0,0.35)');
      ctx.fillStyle = rim; ctx.fillRect(Math.round(sx), Math.round(sy), Math.round(sw), Math.round(sw));
    }
    ctx.strokeStyle = locked ? '#463b60' : hexA(M.col, sel ? 0.98 : 0.55); ctx.lineWidth = Math.max(1, Math.round(sel ? 1.5 * U : U));
    ctx.strokeRect(Math.round(sx) + 0.5, Math.round(sy) + 0.5, Math.round(sw) - 1, Math.round(sw) - 1);
    if (sel && !locked) {
      ctx.globalAlpha = OPT.motion ? 0.28 : (0.22 + 0.12 * Math.sin(realT * 2.4));
      ctx.strokeStyle = M.col; ctx.lineWidth = Math.max(2, Math.round(2 * U));
      ctx.strokeRect(Math.round(sx) - 1, Math.round(sy) - 1, Math.round(sw) + 2, Math.round(sw) + 2);
      ctx.globalAlpha = 1;
    }
    if (locked) icon(ICONS.lock, sx + sw * 0.25, sy + sw * 0.25, sw * 0.5);
    else {
      var pip = Math.max(2, Math.round(sw * 0.12)), gapP = Math.max(2, Math.round(U * 1.2));
      var pipsW = 4 * pip + 3 * gapP, px0 = sx + (sw - pipsW) / 2, py = sy + sw - pip - Math.max(2, Math.round(U));
      for (var pi = 0; pi < 4; pi++) {
        ctx.fillStyle = (pi < cnt || !mi) ? M.col : 'rgba(0,0,0,0.45)';
        ctx.fillRect(Math.round(px0 + pi * (pip + gapP)), Math.round(py), pip, pip);
      }
    }
    var tx = sx + sw + 8 * U, tw = x + cw - pad - tx, ty = y + pad + 7 * U, zs = 10 * U;
    var nm = (mi + 1) + '. ' + M.name;
    text(nm, tx, ty, fitSize(nm, tw, 14 * U), locked ? UI.dim : M.col, 'left');
    var sub = locked ? (mi === 1 ? 'Locked — reclaim Glow Hollow first' : 'Locked — clear the previous cave') : M.sub;
    var subMax = (ch >= 100 * U) ? 3 : 2, subSz = zs;
    var sl = wrapBal(sub, tw, subSz);
    while (sl.length > subMax && subSz > 8 * U) { subSz -= 0.4 * U; sl = wrapBal(sub, tw, subSz); }
    sl = sl.slice(0, subMax);
    sl.forEach(function (l, j) { text(l, tx, ty + 13 * U + j * 11.5 * U, fitSize(l, tw, subSz), locked ? UI.coral : '#ded4f0', 'left'); });
    var metaY = ty + 13 * U + sl.length * 11.5 * U + 3 * U;
    if (!locked) {
      var meta = D.layout + '  ·  ' + D.haz, metaSz = 9.5 * U, ml = wrapBal(meta, tw, metaSz);
      while (ml.length > 2 && metaSz > 7.5 * U) { metaSz -= 0.4 * U; ml = wrapBal(meta, tw, metaSz); }
      ml = ml.slice(0, 2);
      var chipNeed = ml.length * 11 * U;
      if (metaY + chipNeed <= y + ch - pad) {
        ml.forEach(function (l, j) { text(l, tx, metaY + j * 11 * U, fitSize(l, tw, metaSz), hexA(M.col, 0.95), 'left'); });
        metaY += chipNeed + 2 * U;
      }
    }
    var pr = done ? 'ALL ZONES CLEARED' : 'Zones ' + cnt + ' / 4';
    if (metaY + 8 * U <= y + ch - pad) text(pr, tx, metaY, fitSize(pr, tw, 10 * U), done ? UI.green : UI.gold, 'left');
    // Zone checklist lives only in the detail strip (cards stay: name / lore / layout·haz / progress)
  });
  // ---- selected cave detail strip (lore + layout + all 4 zones + unlocks)
  var SM = MAPS[selMap], SDtl = mapDetailOf(selMap), Slocked = !mapUnlocked(selMap), SNI = mapNewItems(selMap);
  var dx = bd.L, dw = bd.R - bd.L, dy = botNav - detailH, dh2 = detailH;
  var hasRew = !!(SNI && SNI.w && WDEF[SNI.w] && PDEF[SNI.p] && PLAYERS[SNI.c]);
  panel(dx, dy, dw, dh2, Slocked ? 'rgba(20,14,32,0.97)' : 'rgba(16,11,28,0.97)', Slocked ? '#4a4060' : hexA(SM.col, 0.55), { noShadow: true });
  // descent accent: left rail + soft breath so the strip feels like a lantern plaque
  if (!Slocked) {
    var railA = OPT.motion ? 0.5 : (0.38 + 0.22 * Math.sin(realT * 2.3));
    ctx.fillStyle = hexA(SM.col, railA);
    ctx.fillRect(Math.round(dx + 2 * U), Math.round(dy + 4 * U), Math.max(2, Math.round(2.5 * U)), Math.round(dh2 - 8 * U));
    ctx.fillStyle = hexA(SM.col, railA * 0.7);
    ctx.fillRect(Math.round(dx + 8 * U), Math.round(dy + 2 * U), Math.round(dw - 16 * U), Math.max(1, Math.round(U)));
  }
  var dpad = 11 * U, dtx = dx + dpad, dtw = dw - dpad * 2;
  var botPad = dpad + 2 * U, stripBot = dy + dh2 - botPad;
  var icoS = 13 * U, icoGap = 4 * U, icoBand = hasRew ? (icoS * 3 + icoGap * 2 + 8 * U) : 0;
  var dyy = dy + dpad + 7 * U;
  var dtitle = SM.name + (Slocked ? '  (locked)' : '');
  var spr = doneStrip(selMap), sprSz = fitSize(spr, Math.min(dtw * 0.28, 90 * U), 10.5 * U);
  var sprW = textW(spr, sprSz), headRight = dx + dw - dpad - icoBand;
  var titleMax = Math.max(60 * U, headRight - dtx - sprW - 14 * U);
  text(dtitle, dtx, dyy, fitSize(dtitle, titleMax, 14.5 * U), Slocked ? UI.dim : SM.col, 'left');
  text(spr, headRight - 6 * U, dyy, sprSz, glowProg(selMap) >= 4 ? UI.green : UI.gold, 'right');
  if (hasRew) {
    var ix = dx + dw - dpad - icoBand + 4 * U, iy = dyy - icoS / 2;
    ctx.globalAlpha = Slocked ? 0.38 : 0.92;
    icon(ICONS[SNI.w], ix, iy, icoS); icon(ICONS[SNI.p], ix + icoS + icoGap, iy, icoS);
    var ps = artPortrait(SNI.c) || (PLAYERS[SNI.c].r && PLAYERS[SNI.c].r[2]);
    if (ps) {
      var ph = Math.round(icoS * ps.height / ps.width);
      ctx.drawImage(Slocked || !isUnlocked(SNI.c) ? silOf(SNI.c, ps) : ps, Math.round(ix + icoS * 2 + icoGap * 2), Math.round(dyy - ph / 2), Math.round(icoS), ph);
    }
    ctx.globalAlpha = 1;
  }
  dyy += 15 * U;
  var loreSz = 10.5 * U, loreGap = 12 * U;
  var loreLines = wrapBal(Slocked ? mapLockText(selMap) : SDtl.lore, hasRew ? dtw * 0.78 : dtw, loreSz).slice(0, 2);
  loreLines.forEach(function (l, j) { text(l, dtx, dyy + j * loreGap, loreSz, Slocked ? UI.coral : '#d8cee8', 'left'); });
  dyy += loreLines.length * loreGap + 4 * U;
  var ul = mapUnlockLine(selMap) || (!selMap ? 'Final boss: Shadow Maw' : '');
  var lay = SDtl.layout + '  ·  Hazards: ' + SDtl.haz;
  text(lay, dtx, dyy, fitSize(lay, dtw, 10 * U), hexA(SM.col, Slocked ? 0.55 : 0.85), 'left');
  dyy += 12 * U;
  if (ul) {
    var ulSz = 9.5 * U, ulL = wrapBal(ul, dtw, ulSz).slice(0, 2);
    ulL.forEach(function (l, j) { text(l, dtx, dyy + j * 11 * U, fitSize(l, dtw, ulSz), Slocked ? hexA(UI.pink, 0.55) : UI.pink, 'left'); });
    dyy += ulL.length * 11 * U + 1 * U;
  }
  // All 4 zones — size rows to the remaining strip height (no foot clip)
  var zr = mapZoneRows(selMap), zoneBudget = Math.max(44 * U, stripBot - dyy - 2 * U);
  var zl = Math.min(13.5 * U, Math.max(10.5 * U, zoneBudget / Math.max(1, zr.length)));
  drawMapZoneList(zr, SM, dtx, dyy + 2 * U, dtw, zl, Math.min(10.5 * U, zl * 0.85), stripBot + 4 * U, Slocked);
  var by = bd.B - bh, tw2 = Math.min(cvs.width * 0.94, 600 * U), bx0 = (cvs.width - tw2) / 2, g2 = 8 * U;
  var go = function () { if (!mapUnlocked(selMap)) selMap = 0; setState('charselect'); };
  if (pages > 1) {
    var wBack = tw2 * 0.22, wNext = tw2 * 0.3, wArr = Math.max(tw2 * 0.12, 44 * DPR), xx = bx0;
    // Pager must move selMap onto the new page — drawMapSelect snaps msPage back to selMap each frame
    var msTurn = function (dir) {
      msPage = (msPage + dir + pages) % pages;
      var lo = msPage * per, hi = Math.min(n, lo + per), pick = lo, mi;
      for (mi = lo; mi < hi; mi++) if (mapUnlocked(mi)) { pick = mi; break; }
      selMap = pick; store('map', selMap);
    };
    addButton('back', 'BACK', xx, by, wBack, bh, function () { setState('title'); }, {}); xx += wBack + g2;
    addButton('pgprev', '<', xx, by, wArr, bh, function () { msTurn(-1); }, {}); xx += wArr + g2;
    var wLab = tw2 - wBack - wNext - 2 * wArr - 4 * g2;
    text((msPage + 1) + ' / ' + pages, xx + wLab / 2, by + bh / 2, fitSize('0 / 0', wLab, 15 * U), UI.dim); xx += wLab + g2;
    addButton('pgnext', '>', xx, by, wArr, bh, function () { msTurn(1); }, {}); xx += wArr + g2;
    addButton('next', 'NEXT', xx, by, wNext, bh, go, { primary: true });
  } else {
    var bw = Math.min(cvs.width * 0.42, 230 * U);
    addButton('back', 'BACK', cvs.width / 2 - bw - 6 * U, by, bw, bh, function () { setState('title'); }, {});
    addButton('next', 'NEXT', cvs.width / 2 + 6 * U, by, bw, bh, go, { primary: true });
  }
}
function doneStrip(mi) { var c = glowProg(mi); return c >= 4 ? 'RECLAIMED' : ('Zones ' + c + ' / 4'); }
function drawLoading() {
  overlay(0.9);
  var M = MAPS[selMap], t = 'Descending into ' + M.name + '...';
  // soft descent wash + thematic photo so loading feels like stepping into that cave
  var wash = ctx.createRadialGradient(cvs.width / 2, cvs.height * 0.38, 8 * U, cvs.width / 2, cvs.height * 0.4, Math.max(cvs.width, cvs.height) * 0.55);
  wash.addColorStop(0, hexA(M.col, OPT.motion ? 0.16 : (0.12 + 0.06 * Math.sin(realT * 2.8))));
  wash.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = wash; ctx.fillRect(0, 0, cvs.width, cvs.height);
  var PH = mapPhotoReady(M.id), ps = Math.min(72 * U, cvs.width * 0.18);
  if (PH) {
    var px = Math.round((cvs.width - ps) / 2), py = Math.round(cvs.height * 0.22);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = 'rgba(8,4,16,0.85)'; ctx.fillRect(px - 3 * U, py - 3 * U, ps + 6 * U, ps + 6 * U);
    ctx.drawImage(PH, px, py, ps, ps);
    ctx.strokeStyle = hexA(M.col, 0.85); ctx.lineWidth = Math.max(1, Math.round(U));
    ctx.strokeRect(px + 0.5, py + 0.5, ps - 1, ps - 1);
  }
  var hy = cvs.height * 0.48, hsz = fitSize(t, cvs.width * 0.9, 24 * U);
  heading(t, cvs.width / 2, hy, hsz, M.col);
  var subSz = 13 * U, sl = wrapBal(M.sub, cvs.width * 0.88, subSz).slice(0, 3);
  sl.forEach(function (l, i) { text(l, cvs.width / 2, hy + 26 * U + i * (subSz + 3 * U), subSz, UI.dim); });
  var objY = hy + 26 * U + sl.length * (subSz + 3 * U) + 14 * U;
  var zr = mapZoneRows(selMap), nextZ = null;
  for (var zi = 0; zi < zr.length; zi++) if (!zr[zi].done) { nextZ = zr[zi]; break; }
  var obj = nextZ ? (nextZ.n + ' — ' + nextZ.q) : (glowProg(selMap) >= 4 ? 'Reclaimed — starve the Maw, or replay a beacon' : 'Clear four zones to starve the Maw here');
  text(obj, cvs.width / 2, objY, fitSize(obj, cvs.width * 0.9, 12 * U), UI.gold);
  text('Keep the wick warm.', cvs.width / 2, objY + 16 * U, fitSize('Keep the wick warm.', cvs.width * 0.8, 12 * U), '#c4b8dc');
}
var loadFrames = 0;
function updateLoading() { loadFrames++; if (loadFrames < 2) return; loadFrames = 0; applyMap(selMap); startGame(pendMode, selChar); if (MAPN) banner = { text: MAPS[MAPN].name.toUpperCase(), life: 3.4, big: true }; }
// ---------------------------------------------------------------- guide & achievements with pages
var gdPage = 0, acPage = 0;
function pager(id, pages, pg, setPg, bd, bh, backCb) {
  var by = bd.B - bh, tw2 = Math.min(cvs.width * 0.94, 520 * U), bx0 = (cvs.width - tw2) / 2, g2 = 8 * U;
  if (pages > 1) {
    var wBack = tw2 * 0.34, wArr = Math.max(tw2 * 0.14, 44 * DPR), xx = bx0;
    addButton('back', 'BACK', xx, by, wBack, bh, backCb, {}); xx += wBack + g2;
    addButton(id + 'prev', '<', xx, by, wArr, bh, function () { setPg((pg + pages - 1) % pages); }, {}); xx += wArr + g2;
    var wLab = tw2 - wBack - 2 * wArr - 3 * g2;
    text((pg + 1) + ' / ' + pages, xx + wLab / 2, by + bh / 2, fitSize('0 / 0', wLab, 15 * U), UI.dim); xx += wLab + g2;
    addButton(id + 'next', '>', xx, by, wArr, bh, function () { setPg((pg + 1) % pages); }, {});
  } else { var bw = Math.min(cvs.width * 0.6, 260 * U); addButton('back', 'BACK', (cvs.width - bw) / 2, by, bw, bh, backCb, {}); }
}
function drawGuide2() {
  overlay(0.9);
  var bd = bounds(), wide = cvs.width > cvs.height * 1.15, ks = Object.keys(EVO), n = ks.length;
  heading('EVOLUTIONS', cvs.width / 2, bd.T + 17 * U, fitSize('EVOLUTIONS', cvs.width * 0.8, 26 * U), UI.pink, '#b050c0');
  var sub = 'Max a weapon (Lv5) while you hold its partner support.';
  text(sub, cvs.width / 2, bd.T + 38 * U, fitSize(sub, cvs.width * 0.94, 11 * U), UI.dim);
  var top = bd.T + 52 * U, bh = Math.round(Math.max(48 * DPR, 44 * U)), availH = bd.B - top - bh - 12 * U, cols = wide ? 2 : 1;
  var rowsFit = Math.max(1, Math.floor((availH + 6 * U) / (40 * U + 6 * U))), per = rowsFit * cols, pages = Math.ceil(n / per);
  gdPage = clamp(gdPage, 0, pages - 1);
  var list = ks.slice(gdPage * per, (gdPage + 1) * per), rows = Math.ceil(list.length / cols);
  var gx = 12 * U, cw = Math.min((bd.R - bd.L - gx * (cols - 1)) / cols, 480 * U), rh = Math.min(48 * U, (availH + 6 * U) / Math.min(rowsFit, Math.ceil(per / cols)) - 6 * U), x0 = (cvs.width - (cw * cols + gx * (cols - 1))) / 2;
  ctx.imageSmoothingEnabled = false;
  list.forEach(function (k, i) {
    var col = i % cols, row = Math.floor(i / cols), x = x0 + col * (cw + gx), y = top + row * (rh + 6 * U), req = EVO[k].req;
    var open = itemOpen(k), wl = weapons[k].lvl, pl = passives[req], done = wl > MAXLV, ready = wl === MAXLV && pl > 0;
    panel(x, y, cw, rh, done ? UI.panelEvo : UI.panel, done ? UI.lineEvo : ready ? UI.lineHi : '#4a3e66', { noShadow: true });
    var is = Math.min(rh - 10 * U, 26 * U), ix = x + 8 * U;
    ctx.globalAlpha = !open ? 0.3 : wl > 0 ? 1 : 0.55; icon(ICONS[ICON_FOR[k]], ix, y + (rh - is) / 2, is);
    ctx.globalAlpha = 1; text('+', ix + is + 7 * U, y + rh / 2, 13 * U, UI.mute);
    ctx.globalAlpha = !open ? 0.3 : pl > 0 ? 1 : 0.55; icon(ICONS[ICON_FOR[req]], ix + is + 14 * U, y + (rh - is) / 2, is); ctx.globalAlpha = 1;
    var tx = ix + is * 2 + 26 * U, tw = cw - (tx - x) - 8 * U, fs = Math.min(13 * U, rh * 0.3);
    var h1 = EVO[k].name + (done ? '  (EVOLVED)' : ready ? '  (READY!)' : '') + (open ? '' : '  (LOCKED)');
    text(h1, tx, y + rh * 0.3, fitSize(h1, tw, fs * 1.1), done ? UI.pink : ready ? UI.gold : open ? '#ece2fa' : UI.mute, 'left');
    var h2 = open ? WDEF[k].name + (wl > MAXLV ? ' MAX+' : wl > 0 ? ' Lv' + wl : '') + ' + ' + PDEF[req].name + (pl > 0 ? ' Lv' + pl : '') : WDEF[k].name + ' + ' + PDEF[req].name + ': unlock ' + MAPS[WMAP[k]].name;
    text(h2, tx, y + rh * 0.7, fitSize(h2, tw, fs * 0.9), UI.dim, 'left');
  });
  pager('gd', pages, gdPage, function (p) { gdPage = p; }, bd, bh, function () { setState('paused'); });
}
function drawAchv2() {
  overlay(0.86);
  var bd = bounds(), wide = cvs.width > cvs.height * 1.15, n = ACHV.length, done = ACHV.filter(function (a) { return ach[a.id]; }).length;
  var bh = Math.round(Math.max(48 * DPR, 44 * U)), ttl = 'ACHIEVEMENTS  ' + done + '/' + n, top = bd.T + 42 * U;
  heading(ttl, cvs.width / 2, bd.T + 17 * U, fitSize('ACHIEVEMENTS  00/00', cvs.width * 0.9, 26 * U), UI.gold);
  var availH = bd.B - top - bh - 12 * U, cols = wide ? 2 : 1, rowsFit = Math.max(1, Math.floor((availH + 5 * U) / (38 * U + 5 * U))), per = rowsFit * cols, pages = Math.ceil(n / per);
  acPage = clamp(acPage, 0, pages - 1);
  var list = ACHV.slice(acPage * per, (acPage + 1) * per), gx = 12 * U;
  var cw = Math.min((bd.R - bd.L - gx * (cols - 1)) / cols, 470 * U), rh = Math.min(46 * U, (availH + 5 * U) / rowsFit - 5 * U), x0 = (cvs.width - (cw * cols + gx * (cols - 1))) / 2;
  list.forEach(function (a, i) {
    var col = i % cols, row = Math.floor(i / cols), x = x0 + col * (cw + gx), y = top + row * (rh + 5 * U), ok = !!ach[a.id];
    panel(x, y, cw, rh, ok ? 'rgba(26,44,34,0.96)' : UI.panel, ok ? '#58a678' : '#4a3e66', { noShadow: true });
    var fs = Math.min(14 * U, rh * 0.34), cb = Math.min(rh * 0.5, 17 * U), tx = x + 10 * U + cb + 9 * U, tw = cw - (tx - x) - 8 * U;
    panel(x + 10 * U, y + (rh - cb) / 2, cb, cb, ok ? '#2f6044' : '#150e22', ok ? '#8be0ac' : '#5f5080', { noShadow: true });
    if (ok) icon(ICON_CHECK, x + 10 * U + cb * 0.1, y + (rh - cb) / 2 + cb * 0.1, cb * 0.8);
    text(a.name, tx, y + rh * 0.32, fitSize(a.name, tw, fs), ok ? '#b8f4cc' : '#e2d8f2', 'left');
    text(a.desc, tx, y + rh * 0.71, fitSize(a.desc, tw, fs * 0.84), ok ? '#d2eedb' : '#b4a8cf', 'left');
  });
  pager('ac', pages, acPage, function (p) { acPage = p; }, bd, bh, function () { setState('title'); });
}
ACHV.push({ id: 'quest1', name: 'Questing Light', desc: 'Finish any zone quest in the deep maps — reclaim a scrap of warmth.' });
MAPS.forEach(function (M, n) { if (n) ACHV.push({ id: 'map_' + M.id, name: M.name, desc: 'Reclaim all four zones of ' + M.name + '.' }); });
ACHV.push({ id: 'allmaps', name: 'Lightbringer', desc: 'Reclaim every zone on all five deep maps — starve the Maw.' });

// ---------------------------------------------------------------- main loop
/* g19G v19 global feel */
// ================================================================ v19 worker G: global skill feel (presentation only)
// Hit sparks per damage type, crit / big-hit flares, knockback squash, size-scaled death pops, the evolve event
// (flash, hitstop, short slow-mo, evolved icon), passive tells, aura / chest layering, crowd readability,
// a capped smooth screen shake, an EFFECTS setting and cheaper ground drawing. Never touches gameplay numbers:
// no Math.random here (own PRNG), and wrappers only read state before / after the original call.
var G19 = { on: true, ok: true, err: null, A: null, F: {}, C: {}, fx: [], under: [], seed: 19190, crit: false, inHurt: 0,
  hold: 0, slow: 0, slow0: 0.45, evo: null, flashT: -9, lastPX: null, lastPY: null, dist: 0, regT: 0, armT: -9, coralT: -9, gl: 0, spawnN: 0, spawnF: -1,
  ground: true, hits: 0, pops: 0, fid: 0 };
var G19G = { m: typeof Map === 'function' ? new Map() : null, art: null, builds: 0 };
function g19R() { G19.seed = (G19.seed * 1103515245 + 12345) >>> 0; return G19.seed / 4294967296; }
function g19Now() { return (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000; }
function g19Fail(e) { G19.ok = false; G19.err = String(e && e.stack || e); try { console.warn('Glow Cave v19 effects disabled:', G19.err); } catch (q) {} }
function g19Lo() { return OPT.fx !== undefined && OPT.fx < 1; }
// ---- atlas (fx19G_atlas.js -> window.GC_ART.fx19G); every effect has a fallback or is skipped when it is missing
(function g19Load() {
  try {
    var A = window.GC_ART && window.GC_ART.fx19G; if (!A || !A.image || !A.frames) { G19.err = 'fx19G atlas missing'; return; }
    var im = new Image();
    im.onload = function () { try { var cv = mk(im.naturalWidth, im.naturalHeight); cv.getContext('2d').drawImage(im, 0, 0); G19.A = { img: cv, F: A.frames, N: A.anims || {} }; } catch (e) { G19.err = String(e); } };
    im.onerror = function () { G19.err = 'fx19G image failed'; };
    im.src = A.image;
  } catch (e) { G19.err = String(e); }
})();
function g19cut(k) {
  var c = G19.C[k]; if (c !== undefined) return c;
  var A = G19.A, f = A && A.F[k]; if (!f) return (G19.C[k] = null);
  c = mk(f.w, f.h); c.getContext('2d').drawImage(A.img, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h); c.ax = f.ax; c.ay = f.ay; c.f = f;
  return (G19.C[k] = c);
}
function g19a(n) {
  var k = 'A|' + n, c = G19.C[k]; if (c !== undefined) return c;
  var A = G19.A; if (!A) return null;                       // not loaded yet: do not cache the miss
  var N = A.N[n], out = null;
  if (N && N.frames && N.frames.length) { out = N.frames.map(g19cut); if (out.some(function (q) { return !q; })) out = null; else { out.fps = N.fps || 10; out.loop = N.loop !== false; } }
  return (G19.C[k] = out);
}
function g19tint(arr, col) { if (!arr) return null; var k = 'T|' + arr[0].f.x + ',' + arr[0].f.y + '|' + col, c = G19.C[k]; if (c) return c; c = arr.map(function (q) { return atint(q, col); }); c.fps = arr.fps; c.loop = arr.loop; return (G19.C[k] = c); }
// soft round glow (run-time, cached per colour + radius): gem halos
function g19glow(col, r) {
  var k = 'G|' + col + '|' + r, c = G19.C[k]; if (c) return c;
  c = mk(r * 2 + 1, r * 2 + 1); var g = c.getContext('2d'), gr = g.createRadialGradient(r + 0.5, r + 0.5, 0, r + 0.5, r + 0.5, r + 0.5);
  gr.addColorStop(0, hexA(col, 0.55)); gr.addColorStop(0.45, hexA(col, 0.22)); gr.addColorStop(1, hexA(col, 0));
  g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height); c.ax = r + 0.5; c.ay = r + 0.5; return (G19.C[k] = c);
}
// ---- one-shot sprite effects (own list so the v18 ofx cap of 90 is never crowded out)
function g19add(list, a, x, y, o) {
  if (!a) return;
  if (list.length > (g19Lo() ? 40 : 70)) list.shift();
  list.push({ a: a, x: x, y: y, t0: realT, s: o && o.s || 1, rise: o && o.rise || 0, al: o && o.al || 1, g: o && o.g || 0 });
}
function g19drawList(list, cx, cy) {
  for (var i = list.length - 1; i >= 0; i--) {
    var q = list[i], u = (realT - q.t0) * q.a.fps, f = Math.floor(u);
    if (f >= q.a.length || f < 0 || realT - q.t0 > 3) { list.splice(i, 1); continue; }
    var x = q.x - cx, y = q.y - cy - q.rise * (u / q.a.length);
    if (x < -60 || y < -90 || x > BW + 60 || y > BH + 60) continue;
    if (q.al !== 1) b.globalAlpha = q.al;
    if (q.s !== 1) adrawS(q.a[f], x, y, q.s); else adraw(q.a[f], x, y);
    if (q.al !== 1) b.globalAlpha = 1;
  }
}
function g19cap(group, max) { var n = 0; for (var i = 0; i < G19.fx.length; i++) if (G19.fx[i].g === group) n++; return n < max; }
// ---- hit feedback
var G19SRC = { pulse: 'fire', trail: 'fire', meteor: 'fire', spark: 'shock', chain: 'shock', wisps: 'arcane', crystal: 'arcane', beam: 'arcane',
  frost: 'ice', icicle: 'ice', tide: 'water', seed: 'nature', ember: 'fire', bomb: 'fire', hammerfall: 'phys', boomer: 'phys', shield: 'phys', hammer: 'phys', coral: 'phys' };
function g19OnHit(e, dealt, src, kx, ky, crit) {
  if (!G19.on || !G19.ok) return;
  try {
    if (src === 'coral') G19.coralT = realT;
    if ((kx || ky) && !e.isBoss && !(ET[e.type] && ET[e.type].still) && !OPT.motion) { e.g19k = realT; e.g19h = Math.abs(kx) >= Math.abs(ky) ? 1 : 0; }
    if (G19.spawnF !== realT) { G19.spawnF = realT; G19.spawnN = 0; }
    var lo = g19Lo(), big = crit || (dealt >= 30 && dealt >= 0.4 * (e.maxHp || dealt));   // big hit = a real chunk of a tough foe, not every overkill
    if (G19.spawnN >= (lo ? 3 : 7)) return;                              // per-frame budget (busy late runs)
    if (!big && e.g19s !== undefined && realT - e.g19s < 0.07) return;   // ticking weapons: one spark per foe per ~4 frames
    var dx = e.x - player.x, dy = e.y - player.y, LR = lightR() * 1.25;
    if (dx * dx + dy * dy > LR * LR && !e.isBoss) return;                 // in the dark nobody sees it
    e.g19s = realT; G19.spawnN++;
    var jx = (g19R() - 0.5) * Math.min(6, e.r), jy = (g19R() - 0.5) * Math.min(5, e.r) - 2;
    var a = g19a('hs_' + (G19SRC[src] || 'phys')) || fxa('hit_spark');
    if (big) {
      var C = g19a('hs_crit') || fxa('hit_crit');
      if (C && g19cap(2, lo ? 2 : 5)) g19add(G19.fx, (passives.starseed && crit) ? g19tint(C, '#fff0a0') : C, e.x + jx * 0.5, e.y + jy * 0.5, { s: crit ? 1 : 0.8, g: 2 });
      else if (a) g19add(G19.fx, a, e.x + jx, e.y + jy, { g: 1, s: 1.25 });
    } else if (a && g19cap(1, lo ? 8 : 18)) g19add(G19.fx, a, e.x + jx, e.y + jy, { g: 1 });
    G19.hits++;
  } catch (er) { g19Fail(er); }
}
function g19OnKill(e) {
  if (!G19.on || !G19.ok) return;
  try {
    var d = ET[e.type]; if (!d || d.still || e.type === 'crack') return;
    var dx = e.x - player.x, dy = e.y - player.y, LR = lightR() * 1.4; if (dx * dx + dy * dy > LR * LR && !e.isBoss) return;
    var col = d.burst && d.burst[0] || '#ffffff', col2 = d.burst && (d.burst[1] || d.burst[0]) || '#ffffff', lo = g19Lo();
    var sc = clamp((e.r || 5) / 6, 0.6, 2.2) * (e.elite ? 1.35 : 1) * (e.sc ? Math.min(2, e.sc) : 1);
    if (e.isBoss) sc = 3;
    var R1 = g19a('pop_ring'), D1 = g19a('pop_debris');
    if (R1 && g19cap(3, lo ? 6 : 14)) g19add(G19.fx, g19tint(R1, col), e.x, e.y, { s: Math.round(sc * 4) / 4, g: 3, al: 0.85 });
    if (D1 && (sc >= 1 || e.elite) && g19cap(4, lo ? 3 : 8)) g19add(G19.fx, g19tint(D1, col2), e.x, e.y - 1, { s: Math.round(sc * 4) / 4, g: 4 });
    if (e.elite && !OPT.motion) shake = Math.max(shake, 1.5);
    G19.pops++;
  } catch (er) { g19Fail(er); }
}
// ---- the evolve event: flash + hitstop + short slow-mo + icon reveal. In real play the hitstop and slow-mo DO scale the dt
// passed to update() (see g19Time), only on EFFECTS Full with Reduce motion off; Low and Reduce motion skip them.
function g19Evolve(k) {
  try {
    var full = !g19Lo() && !OPT.motion;
    G19.evo = { k: k, t: g19Now() }; G19.flashT = g19Now();
    if (full) { G19.hold = 0.12; G19.slow = G19.slow0; }
    g19add(G19.fx, g19a('evo_flash'), player.x, player.y - 3, { g: 5, al: 0.6 });
    g19add(G19.fx, g19a('evo_pillar'), player.x, player.y + 6, { g: 5 });
  } catch (er) { g19Fail(er); }
}
function g19Level() { try { g19add(G19.fx, g19a('loot_pillar'), player.x, player.y + 6, { g: 5, al: 0.7 }); } catch (er) { g19Fail(er); } }
// main-loop time filter, called by frame() only: during the evolve hitstop it returns 0 and during the slow-mo a scaled-down dt,
// so update() really runs frozen / slowed in real play (Full only, Reduce motion off). GlowCave.step (tests) bypasses it.
function g19Time(dt) {
  if (G19.hold > 0) { G19.hold -= dt; return 0; }
  if (G19.slow > 0) { G19.slow = Math.max(0, G19.slow - dt); var u = 1 - G19.slow / G19.slow0; return dt * (0.35 + 0.65 * u * u); }
  return dt;
}
// ---- screen shake: same RNG draws as v18 (keeps the seeded run identical), smooth, capped at 3 buffer px
var G19SH = { x: 0, y: 0 };
function g19Shake(shk) {
  G19.fid++; G19SH.x = 0; G19SH.y = 0;
  if (!(shk > 0.3)) return G19SH;
  var r1 = rand(-shk, shk), r2 = rand(-shk, shk);
  if (!G19.on || !G19.ok) { G19SH.x = Math.round(r1 * 0.5); G19SH.y = Math.round(r2 * 0.5); return G19SH; }
  var amp = Math.min(3, shk * 0.42) * (g19Lo() ? 0.55 : 1), t = g19Now() * 31;
  G19SH.x = Math.round(Math.sin(t) * amp * (0.7 + 0.3 * Math.sin(t * 0.43 + 1.7)));
  G19SH.y = Math.round(Math.cos(t * 1.17 + 0.6) * amp * (0.7 + 0.3 * Math.sin(t * 0.31)));
  return G19SH;
}
// ---- knockback squash (render transform only)
function g19SqB(e, cx, cy) {
  if (e.g19k === undefined || !G19.ok) return false;
  var t = realT - e.g19k; if (t < 0 || t > 0.1) return false;
  var u = 1 - t / 0.1, a = 0.2 * u, sx = e.g19h ? 1 - a : 1 + a * 0.7, sy = e.g19h ? 1 + a * 0.7 : 1 - a;
  var px = Math.round(e.x - cx), py = Math.round(e.y - cy + e.r * 0.7);
  b.save(); b.translate(px, py); b.scale(sx, sy); b.translate(-px, -py); return true;
}
// golem melee pose (the v18 golem_atk frame was only reachable through enemy shots, which golems never fire)
function g19Atk(e) {
  if (e.type !== 'golem' || state !== 'play') return false;
  var dx = player.x - e.x, dy = player.y - e.y, rr = e.r + 11;
  return dx * dx + dy * dy < rr * rr && Math.floor(realT * 3.2 + (e.x * 0.37 % 1)) % 2 === 0;
}
// ---- player layer: things behind / in front of the character (inside artPlayer, before darkness)
function g19BeforePlayer(cx, cy) {
  if (!G19.on || !G19.ok) return;
  try {
    // chests being opened: y-sort against the player (v18 always drew them on top, over the character)
    for (var i = 0; i < chestOpen.length; i++) {
      var co = chestOpen[i];
      if (co.g19s === undefined) { co.g19s = realT; g19add(G19.fx, g19a('loot_pillar'), co.it.x, co.it.y + 4, { g: 5, al: co.it.rare ? 0.95 : 0.8 }); }
      var behind = co.it.y <= player.y + 2; co.g19b = behind ? G19.fid : -1;
      if (behind && artOn() && ART.applied.fx) { var CA = fxa(co.it.rare ? 'rchest' : 'chest'); if (CA) adraw(CA[Math.min(CA.length - 1, Math.floor(co.t / 0.5 * CA.length))], co.it.x - cx, co.it.y - cy); }
    }
    // Cave Boots: dust puffs at the feet while moving
    if (G19.lastPX !== null && state === 'play') {
      var mv = Math.hypot(player.x - G19.lastPX, player.y - G19.lastPY);
      if (mv < 40) G19.dist += mv;
      if (passives.boots > 0 && player.moving && G19.dist > 17 - 1.5 * passives.boots) { G19.dist = 0; g19add(G19.under, g19a('dust'), player.x - (player.facing || 1) * 3, player.y + 7, { al: 0.55 + 0.06 * passives.boots }); }
    }
    G19.lastPX = player.x; G19.lastPY = player.y;
    g19drawList(G19.under, cx, cy);
  } catch (er) { g19Fail(er); }
}
function g19AfterPlayer(x, y) {
  if (!G19.on || !G19.ok) return;
  try {
    // level-up / evolve aura: v18 drew it only behind the sprite; redraw its front (lower) half over the character
    if (paura) {
      var pf = Math.floor((realT - paura.t0) * paura.a.fps);
      if (pf >= 0 && pf < paura.a.length) { var A0 = paura.a[pf]; b.save(); b.beginPath(); b.rect(Math.round(x - A0.width), Math.round(y + 2), A0.width * 2, A0.height); b.clip(); adraw(A0, x, y); b.restore(); }
    }
    var cx = player.x - x, cy = player.y - y, t;
    // Stone Skin: hex shell flashes when hit
    t = realT - G19.armT; if (passives.armor > 0 && t >= 0 && t < 0.3) { var AS = g19a('armor_shell'); if (AS) { b.globalAlpha = 0.85; adraw(AS[Math.min(AS.length - 1, Math.floor(t / 0.3 * AS.length))], x, y + 1); b.globalAlpha = 1; } }
    // Coral Plate: spines flick out when it damages a foe
    t = realT - G19.coralT; if (passives.coral > 0 && t >= 0 && t < 0.18) { var CS = g19a('coral_spines'); if (CS) adraw(CS[Math.min(CS.length - 1, Math.floor(t / 0.18 * CS.length))], x, y + 3); }
  } catch (er) { g19Fail(er); }
}
// ---- crowd readability: gem halos by tier, magnet trails, fewer glints
function g19Gems(cx, cy) {
  G19.gl = 0;
  if (!G19.on || !G19.ok || !shards.length) return;
  try {
    var mag = passives.magnet > 0, n = 0, max = g19Lo() ? 24 : 50, PX = player.x, PY = player.y, i, s, x, y;
    b.globalCompositeOperation = 'lighter';
    var Hm = g19glow('#40c8ff', 5), Hl = g19glow('#ff50e0', 7);
    for (i = 0; i < shards.length && n < max; i++) {
      s = shards[i]; if (s.heart || s.v < 3) continue;
      x = Math.round(s.x - cx); y = Math.round(s.y - cy); if (x < -8 || y < -8 || x > BW + 8 || y > BH + 8) continue;
      var H = s.v >= 10 ? Hl : Hm; b.drawImage(H, x - H.ax + 0.5, y - H.ay + 0.5); n++;
    }
    b.globalCompositeOperation = 'source-over';
    if (mag) {
      var m = 0, lastC = null;
      for (i = 0; i < shards.length && m < 60; i++) {
        s = shards[i]; if (!s.att || s.heart || s.spd < 60) continue;
        x = s.x - cx; y = s.y - cy; if (x < -8 || y < -8 || x > BW + 8 || y > BH + 8) continue;
        var dx = PX - s.x, dy = PY - s.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, c = shardColor(s.v);
        if (c !== lastC) { b.fillStyle = lastC = c; }
        b.globalAlpha = 0.55; b.fillRect(Math.round(x - ux * 3), Math.round(y - uy * 3), 1, 1);
        b.globalAlpha = 0.28; b.fillRect(Math.round(x - ux * 5), Math.round(y - uy * 5), 1, 1); m++;
      }
      b.globalAlpha = 1;
    }
  } catch (er) { b.globalCompositeOperation = 'source-over'; b.globalAlpha = 1; g19Fail(er); }
}
function g19Glint(s) {
  if (!G19.on || !G19.ok) return Math.sin(realT * 6 + s.ph) > 0.6;
  return !s.heart && s.v >= 3 && Math.sin(realT * 6 + s.ph) > 0.75 && G19.gl++ < (g19Lo() ? 6 : 14);
}
// frost-coloured glowing particles use the v18 frost_flake sprite (the "frost flakes" left procedural in v18)
var G19ICE = { '#c0f0ff': 1, '#e8f8ff': 1, '#9ad8ff': 1, '#9ae8ff': 1, '#80e8ff': 1, '#c8f4ff': 1, '#eafcff': 1, '#bff8ff': 1, '#d8f4ff': 1, '#7fdcf8': 1, '#80c0e0': 1 };
function g19Flake(q, qx, qy) {
  if (!G19ICE[q.c] || !G19.ok) return false;
  var FL = fxa('frost_flake'); if (!FL) return false;
  adraw(FL[(Math.floor(q.life * 9) & 1)], qx, qy); return true;
}
// ---- front layer (after ofxDraw, over the darkness): sparks, pops, pillars, flares, passive pops
function g19Draw(cx, cy) {
  if (!G19.on || !G19.ok) return;
  try {
    g19drawList(G19.fx, cx, cy);
    // Vital Glow / regen trait: a green plus rises now and then while healing
    if (state === 'play' && (passives.heart > 0 || (trait && trait.regen)) && player.hp < player.maxHp) {
      if (realT - G19.regT > 1.7 - 0.15 * (passives.heart || 0)) { G19.regT = realT; var HP = fxa('heal_plus'); if (HP) g19add(G19.fx, HP, player.x + (g19R() - 0.5) * 8, player.y - 9, { rise: 9, al: 0.85 }); }
    }
  } catch (er) { g19Fail(er); }
}
function g19DashHeads(list, cx, cy) {
  if (!G19.ok || !(artOn() && ART.applied.enemies)) return;
  var DH = ena('tele_dashhead'); if (!DH || Math.floor(realT * 12) % 3 === 0) return;
  for (var i = 0; i < list.length; i++) {
    var e = list[i]; if (e.ph !== 'tele' || !(DASH[e.type] || e.tl)) continue;
    var D = DASH[e.type], len = D ? e.spd * D.mult * D.dash : e.tl, steps = Math.floor(len / 3), L = steps * 3 + 4;
    var hx = Math.round(e.x + e.ddx * L - cx), hy = Math.round(e.y + e.ddy * L - cy); if (hx < -10 || hy < -10 || hx > BW + 10 || hy > BH + 10) continue;
    var c = DH[Math.floor(realT * 8) % DH.length];
    b.save(); b.translate(hx, hy); b.rotate(Math.atan2(e.ddy, e.ddx)); b.drawImage(c, -Math.round(c.ax), -Math.round(c.ay)); b.restore();
  }
}
// hail: fall onto the arming ring, then shatter (replaces the yellow-flecked pixel scatter on ice pools)
function g19Hail(p, x, y) {
  if (!G19.ok) return false;
  var FH = artOn() && ART.applied.enemies ? ena('fx_hail') : null, SH = g19a('hail_shatter');
  if (!FH || !SH) return false;
  var tint = p.col && !G19ICE[p.col] ? p.col : null;
  if (p.arm > 0) {
    if (!(artRingT(x, y, p.r, p.col, Math.floor(realT * 10) % 2))) { if (Math.floor(realT * 10) % 2) pcircle(x, y, p.r, p.col); }
    if (p.g19a0 === undefined || p.arm > p.g19a0) p.g19a0 = p.arm;   // arm length seen on the first armed frame (render-only field)
    var u = clamp(1 - p.arm / (p.g19a0 || 1), 0, 1), fy = OPT.motion ? y - 30 : y - Math.round(110 * (1 - u) * (1 - u));
    var hf = FH[Math.floor(realT * FH.fps) % FH.length]; if (tint) hf = atint(hf, tint);
    adraw(hf, x, fy - 6); return true;
  }
  if (p.g19l === undefined) p.g19l = realT;
  var t = realT - p.g19l, f = Math.min(SH.length - 1, Math.floor(t * SH.fps)), S2 = tint ? g19tint(SH, tint) : SH;
  b.globalAlpha = Math.min(1, p.life * 2);
  adraw(S2[f], x, y);
  if (Math.floor(realT * 6) % 2) pcircle(x, y, p.r * 0.9, p.col);
  b.globalAlpha = 1; return true;
}
// Forge Titan heat-phase floor cracks (Blender tiles instead of the 1px orange cross)
function g19Heat(sx, sy, tx, ty, a) {
  if (!G19.ok) return false;
  var v = Math.floor(hash(tx * 7 + 3, ty * 5 + 1) * 3), T0 = g19a('heat_tile_' + v); if (!T0) return false;
  var pulse = Math.sin(realT * 3 + tx * 0.7 + ty * 0.3);
  b.globalAlpha = clamp(a * 2.2 + 0.1 * pulse, 0.15, g19Lo() ? 0.3 : 0.4);
  b.drawImage(T0[pulse > 0.2 ? 1 : 0], sx + 8 - Math.round(T0[0].ax), sy + 8 - Math.round(T0[0].ay));
  b.globalAlpha = 1; return true;
}
// ---- HUD / end screen: evolved weapons show their evolution icon (v16 known issue)
function g19Icon(k, lvl) { if (lvl === undefined) lvl = weapons[k] ? weapons[k].lvl : 0; return EVO[k] && weapons[k] && lvl > MAXLV ? evoIcon(k) : ICONS[ICON_FOR[k] || k]; }
// ---- full-resolution overlay: evolve flash and the evolved icon rising over the player
function g19Screen(off) {
  if (!G19.on || !G19.ok) return;
  try {
    var now = g19Now(), t = now - G19.flashT;
    if (t >= 0 && t < 0.25 && state === 'play') {
      var a = (OPT.motion || g19Lo() ? 0.14 : 0.3) * (1 - t / 0.25); a *= a / (OPT.motion || g19Lo() ? 0.14 : 0.3);
      var px = (player.x - off.cx) * S, py = (player.y - off.cy) * S, R2 = Math.max(cvs.width, cvs.height) * 0.6;
      var g = ctx.createRadialGradient(px, py, 0, px, py, R2); g.addColorStop(0, 'rgba(255,246,220,' + a.toFixed(3) + ')'); g.addColorStop(0.4, 'rgba(240,160,255,' + (a * 0.6).toFixed(3) + ')'); g.addColorStop(1, 'rgba(120,40,160,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, cvs.width, cvs.height);
    }
    var E = G19.evo;
    if (E && (state === 'play' || state === 'levelup')) {
      var te = now - E.t; if (te > 1.6) { G19.evo = null; return; }
      var ic = evoIcon(E.k); if (!ic) return;
      var rise = OPT.motion ? 0 : Math.min(1, te / 0.5), sz = Math.round((18 + 8 * Math.min(1, te / 0.25)) * U), al = te < 1.2 ? 1 : 1 - (te - 1.2) / 0.4;
      var ix = (player.x - off.cx) * S - sz / 2, iy = (player.y - off.cy) * S - (26 + 16 * rise) * U - sz;
      ctx.globalAlpha = clamp(al, 0, 1) * 0.55; ctx.fillStyle = '#ff90ff'; ctx.beginPath(); ctx.arc(ix + sz / 2, iy + sz / 2, sz * 0.78, 0, 6.283); ctx.fill();
      ctx.globalAlpha = clamp(al, 0, 1); icon(ic, ix, iy, sz); ctx.globalAlpha = 1;
    }
  } catch (er) { ctx.globalAlpha = 1; g19Fail(er); }
}
// ---- wrappers (call the original first / always; only read state around it)
(function g19Wrap() {
  var hurt0 = hurt, kill0 = killEnemy, dmgP0 = damagePlayer, apply0 = applyChoice, ofx0 = ofxAdd, text0 = addText, bloom0 = bloomOnKill, artKill0 = artKill;
  hurt = function (e, dmg, src, kx, ky) {
    if (!e || e.dead || e.decoy) return hurt0(e, dmg, src, kx, ky);
    var hp0 = e.hp; G19.inHurt++; G19.crit = false;
    try { hurt0(e, dmg, src, kx, ky); } finally { G19.inHurt--; }
    var dealt = Math.min(hp0 - e.hp, hp0); if (dealt > 0) g19OnHit(e, dealt, src, kx, ky, G19.crit);
  };
  killEnemy = function (e) { var was = e && e.dead; var r = kill0(e); if (e && !was && e.dead) g19OnKill(e); return r; };
  // a new run (or back to title) clears every presentation-only state left from the last run
  var reset0 = resetGame;
  resetGame = function (m, cid) {
    var r = reset0(m, cid);
    G19.evo = null; G19.flashT = -9; G19.hold = 0; G19.slow = 0; G19.fx.length = 0; G19.under.length = 0;
    G19.armT = -9; G19.coralT = -9; G19.regT = 0; G19.lastPX = null; G19.lastPY = null; G19.dist = 0; G19SH.x = 0; G19SH.y = 0;
    return r;
  };
  damagePlayer = function (amount) { var hp0 = player.hp; var r = dmgP0(amount); if (player.hp < hp0) G19.armT = realT; return r; };
  applyChoice = function (i) { var c = choices && choices[i]; var r = apply0(i); if (c && G19.on && G19.ok) { if (c.kind === 'evo') g19Evolve(c.key); else g19Level(); } return r; };
  ofxAdd = function (a, x, y, o) {
    if (G19.inHurt && o && o.cap === 'hit') { if (a && a === fxa('hit_crit')) G19.crit = true; if (G19.on && G19.ok) return; }
    return ofx0(a, x, y, o);
  };
  addText = function (x, y, t, col, crit) { if (G19.inHurt && crit) G19.crit = true; return text0(x, y, t, col, crit); };
  bloomOnKill = function () { var hp0 = player.hp; var r = bloom0(); if (player.hp > hp0 && G19.on && G19.ok) g19add(G19.fx, g19a('bloom_petal'), player.x, player.y - 6, { g: 6 }); return r; };
  // death puff scales with the foe (v18 drew one size for every enemy)
  artKill = function (e) {
    if (!G19.on || !G19.ok || !artOn() || !ART.applied.enemies || e.isBoss) return artKill0(e);
    var col = (ET[e.type] && ET[e.type].burst && ET[e.type].burst[0]) || '#ffffff', a = ena('fx_puff');
    if (a) ofx0(atintA(a, col, 'puff'), e.x, e.y, { s: Math.round(clamp((e.r || 5) / 6.5, 0.6, 1.8) * (e.elite ? 1.3 : 1) * 4) / 4 });
  };
  // ground chunks: rebuild whenever the game drops its rock chunks (map change, wing opened, art toggled)
  var clr = chunkCache.clear;
  chunkCache.clear = function () { G19G.m.clear(); return clr.apply(this, arguments); };
})();
// ---- cheaper ground: 128 px chunks of static floor tiles, animated (water) tiles drawn live on top
function g19Tile(tx, ty) {
  var h = hash(tx, ty), c0 = cellOf(tx * 16 + 8, ty * 16 + 8), z = c0 >= 0 && GZ[c0] >= 6 ? 'cave' : voronoiZone(tx * 16 + 8, ty * 16 + 8);
  var set = artOn() ? artTiles(z) : TILESZ[z]; return set[Math.floor(h * set.length)];
}
function g19Chunk(kx, ky) {
  var key = kx + ',' + ky, c = G19G.m.get(key);
  if (c) { G19G.m.delete(key); G19G.m.set(key, c); return c; }
  c = { cv: mk(128, 128), anim: [] }; var g = c.cv.getContext('2d'); g.imageSmoothingEnabled = false;
  for (var j = 0; j < 8; j++) for (var i = 0; i < 8; i++) {
    var tx = kx * 8 + i, ty = ky * 8 + j, t = g19Tile(tx, ty);
    if (t.wat || t.alt) c.anim.push(tx, ty, t); else g.drawImage(t, i * 16, j * 16);
  }
  G19G.m.set(key, c); G19G.builds++;
  if (G19G.m.size > 48) G19G.m.delete(G19G.m.keys().next().value);
  return c;
}
function drawGround(cx, cy) {
  if (!G19.ground || !G19.ok || !G19G.m) return drawGround0(cx, cy);
  try {
    var ao = artOn(); if (G19G.art !== ao) { G19G.m.clear(); G19G.art = ao; }
    var alt = (Math.floor(realT * 2) & 1) === 1, kx0 = Math.floor(cx / 128), ky0 = Math.floor(cy / 128), kx1 = Math.floor((cx + BW) / 128), ky1 = Math.floor((cy + BH) / 128);
    for (var ky = ky0; ky <= ky1; ky++) for (var kx = kx0; kx <= kx1; kx++) {
      var c = g19Chunk(kx, ky); b.drawImage(c.cv, kx * 128 - cx, ky * 128 - cy);
      for (var q = 0; q < c.anim.length; q += 3) {
        var tx = c.anim[q], ty = c.anim[q + 1], t = c.anim[q + 2], sx = tx * 16 - cx, sy = ty * 16 - cy;
        if (sx < -16 || sy < -16 || sx > BW || sy > BH) continue;
        if (t.wat) t = artWater() || TILESZ.grotto[3];
        b.drawImage(t.alt && alt ? t.alt : t, sx, sy);
      }
    }
  } catch (er) { g19Fail(er); return drawGround0(cx, cy); }
  drawMapTiles(cx, cy);
  drawRock(cx, cy);
}
window.GlowCaveG19 = {
  info: function () { return { on: G19.on, ok: G19.ok, err: G19.err, atlas: !!G19.A, fx: G19.fx.length, under: G19.under.length, hits: G19.hits, pops: G19.pops, hold: G19.hold, slow: G19.slow, evo: G19.evo ? G19.evo.k : null, chunks: G19G.m ? G19G.m.size : 0, builds: G19G.builds, ground: G19.ground, opt: OPT.fx }; },
  set: function (o) { for (var k in o) if (k in G19) G19[k] = o[k]; if (G19G.m) G19G.m.clear(); return this.info(); },
  evolve: function (k) { g19Evolve(k || 'pulse'); return this.info(); }
};

uiLoad();
artLoad();
resize();
applyMap(0);
resetGame('full');
var last = performance.now();
function frame(now) {
  var dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
  if (W !== window.innerWidth || H !== window.innerHeight) resize();
  try { pollPad(); } catch (e) {}
  try { var g19d = g19Time(dt); if (g19d > 0) update(g19d); render(); window.__gcBooted = true; }
  catch (err) {
    if (window.__gcBootError) window.__gcBootError(err && err.message ? err.message : err);
    try { render(); window.__gcBooted = true; } catch (e2) {}
  }
  if (window.requestAnimationFrame) requestAnimationFrame(frame); else setTimeout(function () { frame(performance.now()); }, 16);
}
(window.requestAnimationFrame ? requestAnimationFrame(frame) : setTimeout(function () { frame(performance.now()); }, 16));

// ---------------------------------------------------------------- test / debug hooks
window.GlowCave = {
  get state() { return state; },
  start: startGame,
  mapInfo: function () { return { gates: GATES.map(function (g) { return { zone: g.zone, x: g.x, y: g.y, w: g.w, h: g.h }; }), centres: ZKEYS.map(function (k) { return { k: k, x: ZONES[k].cx, y: ZONES[k].cy }; }), side: MAPINFO.side, tunnels: MAPINFO.tunnels, lanes: MAPINFO.lane, ZO: ZO, caves: CKEYS.map(function (k) { var c = CAVES[k]; return { k: k, wx: c.wx, wy: c.wy, cx: c.cx, cy: c.cy, broken: !!c.broken }; }), genMs: MAPINFO.genMs }; },
  mapCheck: mapCheck,
  badEntities: function () { var be = enemies.filter(function (e) { return !e.dead && !walkable(e.x, e.y); }).map(function (e) { return { t: e.type, x: Math.round(e.x), y: Math.round(e.y) }; }), bi = items.filter(function (q) { return !walkable(q.x, q.y); }).map(function (q) { return { k: q.kind, x: Math.round(q.x), y: Math.round(q.y) }; }); return { enemies: be, items: bi, nEnemies: enemies.length, nItems: items.length }; },
  grid: function () { return { GN: GN, HALF: HALF, GZ: GZ, MASK: MASK }; },
  chunkStats: function () { return { cached: chunkCache.size, builds: chunkBuilds }; },
  walkableAt: function (x, y) { return walkable(x, y); },
  clearAt: function (x, y) { return clearAt(x, y); },
  wardenHp: function (f) { enemies.forEach(function (e) { if (e.mini) e.hp = Math.max(1, e.maxHp * f); }); },
  testBanner: function (t) { banner = { text: t, life: 3, big: true }; },
  peek: function (type) { var e = spawnEnemy(type, player.x + 60, player.y, true); var o = { hp: e.hp, dmg: e.dmg, spd: e.spd }; e.dead = true; return o; },
  lightRadius: function () { return lightR(); },
  speedNow: function () { return speedP(); },
  openCave: function (k) { var cs = cState[k]; if (cs && cs.crack) cs.crack.dead = true; openCave(k); },
  dropRelic: dropRelic,
  hurtP: function (n) { damagePlayer(n); },
  eshot: function (x, y, vx, vy) { eprojs.push({ x: x, y: y, vx: vx, vy: vy, life: 3, dmg: 6, r: 3, col: '#ff6060' }); },
  playerPos: function () { return { x: player.x, y: player.y }; },
  openGuide: function () { setState('paused'); setState('guide'); },
  openPause: function () { pauseGame(); },
  _hudDbg: function () { return { ptr: ptr, slots: pauseSlots.map(function (s) { return { x: s.x, y: s.y, w: s.w, h: s.h, name: s.name }; }), hover: pauseHover && pauseHover.name, U: U }; },
  _forcePauseHover: function (i) { if (!pauseSlots[i]) return null; var s = pauseSlots[i]; ptr.mouse = true; ptr.x = s.x + s.w / 2; ptr.y = s.y + s.h / 2; render(); return pauseHover ? { name: pauseHover.name, tag: pauseHover.tag, tip: pauseHover.tip } : null; },
  clearInv: function () { inv = {}; },
  unlockAll: function () { CHARS.forEach(function (c) { unlockChar(c.id); }); },
  bossHp: function (f) { enemies.forEach(function (e) { if (e.isBoss) e.hp = Math.max(1, e.maxHp * f); }); },
  tp: function (x, y) { player.x = x; player.y = y; },
  giveItem: function (id) { inv[id] = true; },
  dropItem: function (kind, dx, dy) { dropItem(kind, player.x + (dx || 20), player.y + (dy || 0)); },
  nuke: nuke,
  unlocksNow: function () { return JSON.parse(JSON.stringify(unlocks)); },
  achNow: function () { return JSON.parse(JSON.stringify(ach)); },
  openCharSelect: function (m) { pendMode = m || 'full'; setState('charselect'); },
  openAchv: function () { setState('achv'); },
  openTitle: function () { toTitle(); },
  spawn: function (type, n, dist) { n = n || 1; for (var i = 0; i < n; i++) { var a = Math.random() * 6.283, dd = dist || 70; spawnEnemy(type, player.x + Math.cos(a) * dd, player.y + Math.sin(a) * dd); } },
  give: function (key, lvl) { if (weapons[key]) weapons[key].lvl = lvl; else if (passives[key] !== undefined) passives[key] = lvl; },
  setHp: function (v) { player.hp = v; },
  audio: function () { return Object.assign({ muted: muted, ctx: actx ? actx.state : 'none', mode: music.mode, level: music.level, steps: music.steps }, audioLevel() || {}); },
  setMuteTest: setMuted,
  setTime: function (t) { T = t; elapsed = t / TSC; nextWave = Math.floor(t / 60) * 60 + 60; },
  god: function (v) { god = v !== false; },
  addXP: function (v) { gainXP(v / XPM); },
  modeInfo: function () { return { mode: mode, goal: GOAL, tsc: TSC, xpm: XPM, sim: SIM, bossHp: BOSSHP }; },
  choose: function (i) { if (state === 'levelup') { choiceReady = 0; applyChoice(i || 0); } },
  maxAll: function () { var k; for (k in weapons) weapons[k].lvl = MAXLV; for (k in passives) passives[k] = PMAX[k]; player.maxHp = 200; player.hp = 200; },
  step: function (sec) { for (var i = 0; i < Math.round(sec * 60); i++) { if (state === 'levelup') { choiceReady = 0; applyChoice(0); } update(1 / 60); } render(); },
  info: function () {
    return { bannerText: banner ? banner.text : null, bannerQ: bq.length, choiceSubs: state === 'levelup' ? choices.map(function (c) { return pairText(c); }) : [], boomPull: booms.filter(function (q) { return q.pull; }).length, ricoEvo: ricos.filter(function (q) { return q.evo; }).length, curses: Object.keys(inv).filter(function (k) { return k.indexOf('r_') === 0; }), caves: CKEYS.reduce(function (o, k) { var c = cState[k], e = c && c.crack; o[k] = { open: !!cOpen[k], crack: e && !e.dead ? { x: e.x, y: e.y, hp: Math.round(e.hp) } : null }; return o; }, {}), wardens: enemies.filter(function (e) { return e.mini && !e.dead; }).length, metasN: metas.length, boomsN: booms.length, ricosN: ricos.length, projsN: projs.length, patchesN: patches.length, patchEvo: patches.filter(function (q) { return q.evo; }).length, eprojsN: eprojs.length, zone: curZone, gates: Object.assign({}, gOpen), inv: Object.assign({}, inv), char: curChar, toasts: toasts.map(function (t) { return t.t; }), wz: Object.keys(wz).reduce(function (o, k) { o[k] = { v: wz[k].visited, boss: wz[k].boss, ritual: wz[k].ritual, shrine: wz[k].shrine }; return o; }, {}),
      items: items.map(function (q) { return { k: q.kind, id: q.id, x: Math.round(q.x), y: Math.round(q.y) }; }),
      bosses: enemies.filter(function (e) { return e.isBoss && !e.dead; }).map(function (e) { return { t: e.type, hp: Math.round(e.hp), max: Math.round(e.maxHp), ph: e.ph, x: Math.round(e.x), y: Math.round(e.y) }; }),
      elites: enemies.filter(function (e) { return e.elite && !e.dead; }).length, px: Math.round(player.x), py: Math.round(player.y), pending: pending, state: state, mode: mode, elapsed: +elapsed.toFixed(1), T: +T.toFixed(1), level: level, kills: kills, hp: Math.round(player.hp), maxHp: player.maxHp,
      enemies: enemies.length, shards: shards.length, lightR: +lightR().toFixed(1), S: S, BW: BW, BH: BH, DPR: DPR,
      weapons: (function () { var o = {}, k; for (k in weapons) o[k] = weapons[k].lvl; return o; })(), dmgStats: Object.assign({}, stats.dmg), eprojs: eprojs.length, booms: booms.length, ricos: ricos.length, bolts: bolts.length, blocked: stats.blocked,
      ph: enemies.reduce(function (o, e) { if (e.ph) o[e.type + ':' + e.ph] = (o[e.type + ':' + e.ph] || 0) + 1; return o; }, {}), types: enemies.reduce(function (o, e) { o[e.type] = (o[e.type] || 0) + 1; return o; }, {}),
      passives: Object.assign({}, passives), boss: boss ? Math.round(boss.hp) : null, choices: state === 'levelup' ? choices.map(function (c) { return c.kind + ':' + (c.key || ''); }) : [], buttons: buttons.map(function (bt) { return { id: bt.id, x: bt.x / DPR, y: bt.y / DPR, w: bt.w / DPR, h: bt.h / DPR, disabled: bt.disabled }; }) };
  }
};

function markGlow(k) { var i = ['crystal', 'grotto', 'mush', 'lava'].indexOf(k); if (i >= 0) markZone(0, i + 1); }
Object.assign(window.GlowCave, {
  selectMap: function (n) { selMap = n; store('map', selMap); },
  loadMap: function (n) { var t0 = performance.now(); applyMap(n); return Math.round(performance.now() - t0); },
  mapN: function () { return MAPN; },
  mapPhotoReady: function (id) { return mapPhotoReady(id); },
  mapPhotoIds: function () { return MAP_PHOTO_B64 ? Object.keys(MAP_PHOTO_B64) : []; },
  mapPhotosPending: function () { return MAP_PHOTO_PENDING; },
  mapsInfo: function () { return MAPS.map(function (M, n) { return { id: M.id, name: M.name, unlocked: mapUnlocked(n), count: glowProg(n) }; }); },
  questInfo: function () {
    var out = { active: qActive ? { type: qActive.type, k: qActive.k, t: +qActive.t.toFixed(1), ents: qActive.ents.length } : null, track: qTrack ? { title: qTrack.title, line: qTrack.line, warn: qTrack.warn } : null, arrows: qArrows.length, zones: {} };
    ZKEYS.forEach(function (k, zi) { if (zi && wz[k] && wz[k].q) out.zones[k] = { st: wz[k].q.st, quest: ZONES[k].quest, open: !!gOpen[k], cx: Math.round(ZONES[k].cx), cy: Math.round(ZONES[k].cy) }; });
    return out;
  },
  quest: function () { return qActive; },
  questStart: function (zi) {
    try {
      var k = ZKEYS[zi | 0];
      if (!k || !ZONES[k] || !wz[k] || !MAPN || !wz[k].q) return null;
      player.x = ZONES[k].cx; player.y = ZONES[k].cy + 12; curZone = k; wz[k].q.cool = 0; qStart(k); return qActive ? qActive.type : null;
    } catch (e) { return null; }
  },
  questWin: function () { if (qActive) qWin(qActive); },
  questFail: function () { qFail('test'); },
  prog: function () { return JSON.parse(JSON.stringify(prog)); },
  resetProg: function () { prog = {}; store('prog', prog); },
  setDemo: function (v) { setDemo(!!v); },
  demo: function () { return demo; },
  hazards: function () { return hazards.map(function (h) { return { t: h.t, x: Math.round(h.x), y: Math.round(h.y), r: Math.round(h.r), k: h.k, arm: h.arm || 0 }; }); },
  gates: function () { return GATES.map(function (g) { return { zone: g.zone, x: Math.round(g.x), y: Math.round(g.y), w: Math.round(g.w), h: g.h, a: g.a || 0, open: !!gOpen[g.zone], short: !!g.short }; }); },
  shortcuts: function () { return MAPINFO.shortcuts || []; },
  genMs: function () { return MAPINFO.genMs; },
  zoneAt: function (x, y) { return layoutZone(x, y); },
  v14: function () { return { wings: WINGS.map(function (w) { return { i: w.i, k: w.k, zi: w.zi, kind: w.kind, secret: w.kind !== 'shift', x: Math.round(w.x), y: Math.round(w.y), r: w.r, open: w.open, warn: +w.warn.toFixed(2), at: w.at, mouths: w.mouths.map(function (m) { return { x: Math.round(m.x), y: Math.round(m.y) }; }) }; }), hazards: hazards.filter(function (h) { return h.v14; }).map(function (h) { return { t: h.t, x: Math.round(h.x), y: Math.round(h.y), r: h.r, k: h.k, st: h.st }; }), landmarks: LMARKS.map(function (L) { return { x: Math.round(L.x), y: Math.round(L.y), t: L.t, w: L.w }; }), cracks: enemies.filter(function (e) { return !e.dead && e.wing !== undefined; }).map(function (e) { return { w: e.wing, x: Math.round(e.x), y: Math.round(e.y) }; }), chestArrows: chestArr.map(function (A) { return { x: A.x, y: A.y, rare: A.rare, d: Math.round(A.d) }; }), bw: BW, bh: BH }; },
  openWing: function (i) { openWing(i); return WINGS[i] ? WINGS[i].open : false; },
  dropChest: function (x, y, rare) { items.push({ kind: 'chest', x: x, y: y, ph: 0, rare: !!rare }); return items.length; },
  reach: function (pts, allGates) {
    var N = GN * GN, mark = new Uint8Array(N), Q = new Int32Array(N), qh = 0, qt = 0, c0 = cellOf(0, 0), blk = new Uint8Array(N);
    if (!allGates) GATES.forEach(function (g) { if (gOpen[g.zone]) return; v14Cells(g.x, g.y, Math.max(g.w, g.h), function (i, dx, dy) { if (inGate(g, g.x + dx, g.y + dy)) blk[i] = 1; }); });
    mark[c0] = 1; Q[qt++] = c0;
    while (qh < qt) { var j = Q[qh++], x = j % GN, n;
      n = j - 1; if (x > 0 && !mark[n] && MASK[n] && !blk[n]) { mark[n] = 1; Q[qt++] = n; }
      n = j + 1; if (x < GN - 1 && !mark[n] && MASK[n] && !blk[n]) { mark[n] = 1; Q[qt++] = n; }
      n = j - GN; if (n >= 0 && !mark[n] && MASK[n] && !blk[n]) { mark[n] = 1; Q[qt++] = n; }
      n = j + GN; if (n < N && !mark[n] && MASK[n] && !blk[n]) { mark[n] = 1; Q[qt++] = n; } }
    var floorN = 0; for (var q = 0; q < N; q++) if (MASK[q]) floorN++;
    return { ok: pts.map(function (p) { var ok = false; v14Cells(p.x, p.y, 20, function (i) { if (mark[i]) ok = true; }); return ok; }), reached: qt, floor: floorN };
  },
  setOpt: function (k, v) { OPT[k] = v; return OPT[k]; },
  spawnAt: function (t, x, y) { var e = spawnEnemy(t, x, y, true); return e ? Math.round(e.hp) : null; },
  enemiesNear: function (x, y, r) { return enemies.filter(function (e) { return !e.dead && Math.hypot(e.x - x, e.y - y) < r; }).map(function (e) { return { t: e.type, hp: Math.round(e.hp), maxHp: Math.round(e.maxHp), x: Math.round(e.x), y: Math.round(e.y) }; }); },
  hazForce: function (i, st, sT) { var L = hazards.filter(function (h) { return h.v14; }), h = L[i]; if (!h) return null; h.st = st; h.sT = sT; h.et = 0; return { t: h.t, x: h.x, y: h.y, r: h.r, ux: h.ux || 0, uy: h.uy || 0, len: h.len || 0, u: h.u || 0 }; },
  playerHp: function () { return player.hp; },
  art: function (on) { if (on === false) { artRevert(); ART.on = false; } else if (on === true) { ART.on = true; artApply(); } try { chunkCache.clear(); silCache = {}; if (MAPN && ART.applied.characters) refreshShadeSprite(); } catch (e) {} return window.GlowCave.artInfo(); },
  artInfo: function () { var n = 0, k; for (k in ARTC) n++; return { ok: ART.ok, on: ART.on, applied: Object.assign({}, ART.applied), fails: Object.assign({}, ART.fails), err: ART.err, cut: n, slices: Object.keys(ART.S), walls: ARTWALL ? ARTWALL.size : 0, deco: ARTMAP ? ARTMAP.size : 0, glow: ARTGLOW ? ARTGLOW.size : 0, chars: Object.keys(PA).length, ofx: ofx.length, opening: chestOpen.length, aura: !!paura, swaps: ARTSET.length }; },
  artCheck: function () { var out = { enemyArt: [], enemyOld: [], tiles: [], tilesOld: [] }, k; for (k in ENEMY_SPR) (ENEMY_SPR[k].hiSrc ? out.enemyArt : out.enemyOld).push(k); for (k in TILESZ) { var s = artTiles(k); (s !== TILESZ[k] ? out.tiles : out.tilesOld).push(k); } out.chars = CHARS.map(function (c) { return c.id + (PA[c.id] && PLAYERS[c.id] === PA[c.id].walk ? '' : '!'); }); out.shade = ENEMY_SPR.shade && ENEMY_SPR.shade.hiSrc ? 'art' : 'player copy'; return out; },
  levelFx: function (evo) { artChoiceFx({ kind: evo ? 'evo' : 'w' }); },
  itemsN: function (kind) { return items.filter(function (q) { return !kind || q.kind === kind; }).length; },

  envNow: function () { return player.env; },
  envLight: function () { return envLight; },
  rootGrip: function () { return !!(rootGrip && !rootGrip.dead); },
  itemOpen: itemOpen,
  rollNow: function () { return rollChoices().map(function (c) { return c.kind + ':' + (c.key || ''); }); },
  setState: function (s) { setState(s); },
  gotoMapSelect: function (m) { pendMode = m || 'full'; setState('mapselect'); },
  carry: function () { return player.carry; },
  taken: function () { return stats.taken; },
  threats: function (r) { r = r || 160; var o = []; eprojs.forEach(function (p) { if (Math.abs(p.x - player.x) < r && Math.abs(p.y - player.y) < r) o.push({ x: p.x, y: p.y, r: p.r, pool: !!p.pool, arm: p.arm || 0, vx: p.vx, vy: p.vy }); }); var en = []; query(player.x, player.y, 60, function (e) { if (e.dmg > 0) en.push({ x: e.x, y: e.y }); }); return { p: o, e: en }; },
  envAt: function (x, y) { return envAt(x, y); },
  build: function (lv) { var ws = ['pulse', 'spark', 'wisps', 'frost'], ps = ['might', 'armor', 'boots', 'haste']; ws.forEach(function (k, i) { weapons[k].lvl = Math.max(1, lv - (i > 1 ? 1 : 0)); }); ps.forEach(function (k, i) { passives[k] = Math.max(1, lv - 1 - (i > 1 ? 1 : 0)); }); },
  ents: function () { return enemies.filter(function (e) { return !e.dead; }).map(function (e) { return { t: e.type, x: Math.round(e.x), y: Math.round(e.y), hp: Math.round(e.hp), q: !!e.q, still: !!ET[e.type].still, decoy: !!e.decoy, elite: !!e.elite, qboss: !!e.qboss }; }); }
});
window.GlowCave.uiAtlas = function (on) { if (on !== undefined) UIA.on = !!on; return { ok: UIA.ok, on: UIA.on, frames: UIA.n, icons: AICON ? AICON.size : 0, err: UIA.err }; };
/* v19 fx A */
// v19 group A: how Lantern Pulse / Solar Flare, Spark Shots / Storm Volley, Orbiting Wisps / Spirit Ring,
// Glow Trail / Phoenix Wake and Frost Nova / Absolute Zero look. Presentation only: no damage, cooldown, area,
// hitbox, count or timing changes. It never calls Math.random (its own LCG keeps seeded runs identical) and it
// leaves the shared parts / rings / ofx / shake systems alone. Its clock (FXA.t) runs on weapon time, so it
// pauses with the game and speeds up with the 3-minute mode exactly like the weapons do.
var FXA = { t: 0, list: [], cnt: {}, seed: 0x2f6b1d, c: {}, rk: null, hc: 0 };
var FXA_RSET = { gold: ['#ffd070', '#ffa040'], solar: ['#fff0a0', '#f07020'], frost: ['#9ae8ff', '#40a0c0'], zero: ['#eafcff', '#7ad8ff'] };
var FXA_WCOL = { gold: '#ffc860', solar: '#fff0a0', frost: '#8ae0ff', zero: '#d8f8ff', ember: '#ff7a20', phoenix: '#ffd040', cyan: '#40d8ff', violet: '#a070e0' };
var FXA_RB = [8, 12, 16, 24, 32, 44, 58, 72, 96, 120, 150];
var FXA_WB = [8, 11, 13, 17, 24, 32, 44, 58, 72, 96, 120, 150];
var FXA_BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
var FXA_CAP = { hp: 10, hf: 12, sh: 16, sf: 8, wh: 10, bn: 10, mz: 4 };
function fxAR() { FXA.seed = (Math.imul(FXA.seed, 1664525) + 1013904223) >>> 0; return FXA.seed / 4294967296; }
// a new run (startGame makes a new rings array) clears the effects
function fxARun() { if (FXA.rk !== rings) { FXA.rk = rings; FXA.list.length = 0; FXA.cnt = {}; FXA.t = 0; } }
function fxAUpdate(dt) {
  fxARun(); FXA.t += dt;
  var L = FXA.list, j = 0, i, C = {};
  for (i = 0; i < L.length; i++) { var o = L[i]; if (FXA.t - o.t0 < (o.dl || 0) + o.dur) { L[j++] = o; C[o.k] = (C[o.k] || 0) + 1; } }
  L.length = j; FXA.cnt = C;
}
function fxAAdd(o) {
  fxARun();
  var cap = FXA_CAP[o.k]; if (cap && (FXA.cnt[o.k] || 0) >= cap) return null;
  o.t0 = FXA.t; if (FXA.list.length >= 200) FXA.list.shift();
  FXA.list.push(o); FXA.cnt[o.k] = (FXA.cnt[o.k] || 0) + 1; return o;
}
function fxARgb(h) { var v = parseInt(h.slice(1), 16); return [v >> 16 & 255, v >> 8 & 255, v & 255]; }
function fxACv(w, h, ax, ay) { var c = mk(w, h); c.ax = ax; c.ay = ay; return c; }
function fxAEase(u) { u = u < 0 ? 0 : u > 1 ? 1 : u; return 1 - (1 - u) * (1 - u) * (1 - u); }
// ring radius: eases out to the exact hit radius in 'grow' seconds and then holds there
function fxARad(o, age, grow) { return 4 + (o.max - 4) * fxAEase(age / grow); }
function fxAGlint(x, y, L, col, core) {
  x = Math.round(x); y = Math.round(y); b.fillStyle = col;
  if (L > 0) { b.fillRect(x - L, y, 2 * L + 1, 1); b.fillRect(x, y - L, 1, 2 * L + 1); } else b.fillRect(x, y, 1, 1);
  if (core) { b.fillStyle = core; b.fillRect(x, y, 1, 1); }
}
// ---- sprites (built once, on first use)
// pixel ring with the same two-line profile as the Blender rings, at an exact radius
function fxARingMake(set, R) {
  var C = FXA_RSET[set], c1 = fxARgb(C[0]), c2 = fxARgb(C[1]), h = Math.ceil(R) + 3, s = h * 2 + 1;
  var c = fxACv(s, s, h, h), g = c.getContext('2d'), im = g.createImageData(s, s), d = im.data, ro = R + 1.5, ri = R - 4.2, x, y;
  for (y = 0; y < s; y++) {
    var dy = y - h, dy2 = dy * dy; if (dy2 > ro * ro) continue;
    var xo = Math.sqrt(ro * ro - dy2), xi = dy2 < ri * ri ? Math.sqrt(ri * ri - dy2) : 0;
    for (x = Math.max(0, Math.floor(h - xo)); x <= Math.min(s - 1, Math.ceil(h + xo)); x++) {
      var dx = x - h;
      if (xi > 1 && dx > -xi + 1 && dx < xi - 1) { x = Math.floor(h + xi - 1); continue; }
      var dd = Math.sqrt(dx * dx + dy2), q = Math.abs(dd - R), q2 = Math.abs(dd - (R - 2.75)), a = 0, col = c1;
      if (q <= 0.3) a = 255; else if (q <= 0.8) a = 160; else if (q <= 1.3) a = 64;
      if (a < 160) { var a2 = q2 <= 0.3 ? 170 : q2 <= 0.8 ? 125 : q2 <= 1.1 ? 64 : 0; if (a2 > a) { a = a2; col = c2; } }
      if (!a) continue;
      var o = (y * s + x) * 4; d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = a;
    }
  }
  g.putImageData(im, 0, 0); return c;
}
function fxARingB(set, r) { var k = 'r' + set + r; return FXA.c[k] || (FXA.c[k] = fxARingMake(set, r)); }
function fxARingAt(set, r, x, y, o) {
  if (o && r >= o.max - 0.01) { if (!o.rc) o.rc = fxARingMake(set, o.max); adraw(o.rc, x, y); return; }
  var best = FXA_RB[0]; for (var i = 1; i < FXA_RB.length && FXA_RB[i] <= r; i++) best = FXA_RB[i];
  var c = fxARingB(set, best); if (Math.abs(r - best) > 0.5) adrawS(c, x, y, r / best); else adraw(c, x, y);
}
// soft dithered disc: 'front' is bright at the rim (a light or frost wave), 'core' is bright in the middle (embers)
function fxAWashC(col, r, prof) {
  var k = 'w' + col + r + prof, c = FXA.c[k]; if (c) return c;
  var s = r * 2 + 1, rgb = fxARgb(FXA_WCOL[col]), x, y; c = fxACv(s, s, r, r);
  var g = c.getContext('2d'), im = g.createImageData(s, s), d = im.data;
  for (y = 0; y < s; y++) for (x = 0; x < s; x++) {
    var q = Math.sqrt((x - r) * (x - r) + (y - r) * (y - r)) / (r + 0.5); if (q > 1) continue;
    var a = prof === 'front' ? 0.22 + 0.78 * q * q * q * q : (1 - q * q) * (0.6 + 0.4 * (1 - q));
    var lv = Math.min(6, Math.floor(a * 6 + FXA_BAYER[(y & 3) * 4 + (x & 3)] / 16 * 0.4)) / 6; if (lv <= 0) continue;
    var o = (y * s + x) * 4; d[o] = rgb[0]; d[o + 1] = rgb[1]; d[o + 2] = rgb[2]; d[o + 3] = Math.round(lv * 255);
  }
  g.putImageData(im, 0, 0); return (FXA.c[k] = c);
}
function fxAWash(col, r, x, y, prof) {
  if (r < 2) return;
  var best = FXA_WB[0], bd = 1e9; for (var i = 0; i < FXA_WB.length; i++) { var dd = Math.abs(FXA_WB[i] - r); if (dd < bd) { bd = dd; best = FXA_WB[i]; } }
  var c = fxAWashC(col, best, prof || 'front'); if (bd > 0.5) adrawS(c, x, y, r / best); else adraw(c, x, y);
}
// eight-point star burst for the lantern flash and the frost core
function fxAStar(set) {
  var k = 's' + set; if (FXA.c[k]) return FXA.c[k];
  var big = set === 'solar' || set === 'zero', R = big ? 9 : 6, s = R * 2 + 1, c = fxACv(s, s, R, R), g = c.getContext('2d');
  var cols = set === 'gold' ? ['#ffffff', '#fff0c0', '#ffd070', '#ff9a30'] : set === 'solar' ? ['#ffffff', '#fff6d0', '#fff0a0', '#ffb040'] : set === 'frost' ? ['#ffffff', '#eafcff', '#9ae8ff', '#40a0c0'] : ['#ffffff', '#ffffff', '#eafcff', '#7ad8ff'];
  for (var a = 0; a < 8; a++) {
    var L = a % 2 ? Math.round(R * 0.55) : R, dx = Math.round(Math.cos(a * 0.7854)), dy = Math.round(Math.sin(a * 0.7854));
    for (var t = 1; t <= L; t++) { g.fillStyle = cols[Math.min(3, Math.floor(t / L * 4))]; g.fillRect(R + dx * t, R + dy * t, 1, 1); }
  }
  g.fillStyle = cols[1]; g.fillRect(R - 1, R - 1, 3, 3); g.fillStyle = cols[0]; g.fillRect(R, R - 1, 1, 3); g.fillRect(R - 1, R, 3, 1);
  if (set === 'frost' || set === 'zero') { // snowflake side branches
    g.fillStyle = cols[2];
    for (var a2 = 0; a2 < 8; a2 += 2) { var ux = Math.round(Math.cos(a2 * 0.7854)), uy = Math.round(Math.sin(a2 * 0.7854)), m = Math.round(R * 0.6); g.fillRect(R + ux * m + uy, R + uy * m + ux, 1, 1); g.fillRect(R + ux * m - uy, R + uy * m - ux, 1, 1); }
  }
  return (FXA.c[k] = c);
}
function fxAGlow(col, r) { return fxAWashC(col, r, 'core'); }
// four-frame pixel flame (5x8, or 7x11 golden for Phoenix Wake), anchored at the base
function fxAFlames(evo) {
  var k = evo ? 'flE' : 'fl'; if (FXA.c[k]) return FXA.c[k];
  var W = evo ? 7 : 5, H = evo ? 11 : 8, out = [], f, x, y;
  var pal = evo ? ['#b85a10', '#ffa030', '#ffe070', '#fff6d0', '#ffffff'] : ['#8a2a0c', '#e04818', '#ff8a20', '#ffc040', '#fff0a0'];
  for (f = 0; f < 4; f++) {
    var c = fxACv(W, H, Math.floor(W / 2), H - 1), g = c.getContext('2d');
    for (y = 0; y < H; y++) {
      var v = y / (H - 1), wob = Math.sin(f * 1.5708 + y * 0.95) * (1 - v) * 1.05, half = (W / 2) * Math.pow(v, 0.65) * (0.85 + 0.15 * Math.sin(f * 1.5708 + y * 1.3));
      for (x = 0; x < W; x++) {
        var dx = Math.abs(x + 0.5 - W / 2 - wob); if (dx > half + 0.2) continue;
        var heat = (1 - dx / (half + 0.6)) * (0.3 + 0.7 * v); g.fillStyle = pal[Math.max(0, Math.min(4, Math.floor(heat * 5.2)))]; g.fillRect(x, y, 1, 1);
      }
    }
    out.push(c);
  }
  return (FXA.c[k] = out);
}
// cached pixel sprites so busy frames issue one drawImage instead of many fillRects
// small cached sprites (one canvas each, anchored at ax/ay)
function fxASpr(key, w, h, ax, ay, paint) { var c = FXA.c[key]; if (c) return c; c = fxACv(w, h, ax, ay); paint(c.getContext('2d')); return (FXA.c[key] = c); }
function fxAD(s, x, y) { b.drawImage(s, Math.round(x - s.ax), Math.round(y - s.ay)); }
function fxAPut(g, s, x, y) { g.drawImage(s, Math.round(x - s.ax), Math.round(y - s.ay)); }
function fxADir(a) { return ((Math.round(a / 6.2832 * 32) % 32) + 32) % 32; }
function fxAGlintS(L, col, core) {
  return fxASpr('g' + L + col + core, 2 * L + 1, 2 * L + 1, L, L, function (g) { g.fillStyle = col; if (L > 0) { g.fillRect(0, L, 2 * L + 1, 1); g.fillRect(L, 0, 1, 2 * L + 1); } else g.fillRect(0, 0, 1, 1); if (core) { g.fillStyle = core; g.fillRect(L, L, 1, 1); } });
}
function fxASmallRing(r, col) {
  r = Math.max(1, Math.min(8, Math.round(r)));
  return fxASpr('sr' + r + col, 2 * r + 3, 2 * r + 3, r + 1, r + 1, function (g) { g.fillStyle = col; var n = Math.max(12, Math.floor(r * 6.3)); for (var i = 0; i < n; i++) { var a = i / n * 6.2832; g.fillRect(Math.round(r + 1 + Math.cos(a) * r), Math.round(r + 1 + Math.sin(a) * r), 1, 1); } });
}
// a pixel line pointing out along direction d (of 32) from the anchor, coloured by cf(step, len)
function fxARayS(key, d, s0, s1, cf, wob) {
  var R = Math.max(Math.abs(s0), Math.abs(s1)) + 3;
  return fxASpr('ry' + key + d, 2 * R + 1, 2 * R + 1, R, R, function (g) {
    var a = d / 32 * 6.2832, ux = Math.cos(a), uy = Math.sin(a);
    for (var s = s0; s <= s1; s++) { var o = wob ? wob(s) : 0; g.fillStyle = cf(s); g.fillRect(Math.round(R + ux * s - uy * o), Math.round(R + uy * s + ux * o), 1, 1); }
  });
}
function fxATailG(d, evo, v) { // tail plus head glow in one sprite
  var R = (evo ? 12 : 9) + 6;
  return fxASpr('tg' + (evo ? 'e' : 'b') + v + '_' + d, 2 * R + 1, 2 * R + 1, R, R, function (g) {
    var G = fxAGlow(evo ? 'frost' : 'gold', evo ? 4 : 3); fxAPut(g, fxATailS(d, evo, v), R, R);
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.85; g.drawImage(G, R - G.ax, R - G.ay);
  });
}
function fxATailS(d, evo, v) {
  var L = evo ? 12 : 9, cols = evo ? FXA_TAILE : FXA_TAIL;
  return fxARayS((evo ? 'te' + v : 'tb') + '_', d, -L, -1, function (s) { return cols[Math.min(cols.length - 1, Math.floor((-s - 1) / L * cols.length))]; }, evo ? function (s) { return s < -2 ? (hash(v * 13 - s, d) - 0.5) * 2.4 : 0; } : null);
}
// Absolute Zero shard: the shard plus two side barbs, baked into one sprite
function fxAShardE(d, ln) {
  var R2 = ln + 4;
  return fxASpr('sde' + ln + '_' + d, 2 * R2 + 1, 2 * R2 + 1, R2, R2, function (g) {
    fxAPut(g, fxAShardS(d, true, ln), R2, R2); var a = d / 32 * 6.2832, ca = Math.cos(a), sa = Math.sin(a);
    g.fillStyle = '#9ae8ff'; g.fillRect(Math.round(R2 + ca * 2 - sa), Math.round(R2 + sa * 2 + ca), 1, 1); g.fillRect(Math.round(R2 + ca * 2 + sa), Math.round(R2 + sa * 2 - ca), 1, 1);
  });
}
function fxAShardS(d, evo, ln) {
  return fxARayS('sd' + (evo ? 'e' : 'b') + ln + '_', d, -1, ln, function (s) { return s >= ln - 1 ? '#ffffff' : s >= 1 ? (evo ? '#eafcff' : '#b8f4ff') : '#40a0c0'; }, null);
}
// ---- events from the weapon code (all visual)
function fxAPulse(PR, l) { FXA.hc = 0; var ev = l > MAXLV; fxAAdd({ k: 'pulse', x: player.x, y: player.y, max: PR, dur: ev ? 0.42 : 0.35, l: l, evo: ev, rot: fxAR() * 6.2832 }); }
// a hit flare that waits for the visible ring to reach the foe (the damage itself is unchanged and instant)
function fxAHitAt(k, e, d, R, evo, grow) {
  if (FXA.hc >= 18) return; FXA.hc++;
  var f = Math.max(0, Math.min(1, (d - 4) / Math.max(1, R - 4)));
  fxAAdd({ k: k, x: e.x, y: e.y - 2, dl: (1 - Math.cbrt(1 - f)) * grow, dur: 0.2, evo: evo });
}
function fxASparkFire(tg, evo) { fxAAdd({ k: 'mz', x: player.x, y: player.y - 3, a: Math.atan2(tg.y - player.y + 3, tg.x - player.x), dur: 0.1, evo: evo }); }
function fxASparkHit(p, e) { fxAAdd({ k: 'sh', x: e.x - p.vx / 230 * Math.min(3, e.r * 0.5), y: e.y - p.vy / 230 * Math.min(3, e.r * 0.5), a: Math.atan2(p.vy, p.vx), sd: p.sd + p.hit.length * 7, last: p.pierce <= 0, evo: p.ev, dur: p.pierce <= 0 ? 0.24 : 0.14 }); }
function fxASparkEnd(p) { fxAAdd({ k: 'sf', x: p.x, y: p.y, evo: p.ev, dur: 0.14 }); }
function fxAWispHit(wx, wy, e, evo) { fxAAdd({ k: 'wh', x: (wx + e.x) / 2, y: (wy + e.y) / 2, evo: evo, dur: 0.18, sd: Math.floor(fxAR() * 999) }); }
function fxABurn(e, evo) { if (FXA.t - (e.brnA || -9) < 0.22) return; e.brnA = FXA.t; fxAAdd({ k: 'bn', e: e, x: e.x, y: e.y, evo: evo, dur: 0.32, ph: Math.floor(fxAR() * 4) }); }
function fxAFrost(rad, l) {
  FXA.hc = 0; var ev = l > MAXLV, rot = fxAR() * 6.2832;
  fxAAdd({ k: 'frost', x: player.x, y: player.y, max: rad, dur: 0.5, l: l, evo: ev, rot: rot });
  fxAAdd({ k: 'rime', x: player.x, y: player.y, r: rad, dl: 0.2, dur: ev ? 1.4 : 0.9, evo: ev, rot: rot, sd: Math.floor(fxAR() * 9999) });
}
function fxAChill(e, dur, rad, evo) {
  e.fzA = FXA.t + dur; e.fzE = evo; if (e.fzO === undefined) e.fzO = fxAR();
  fxAHitAt('hf', e, Math.max(0, Math.hypot(e.x - player.x, e.y - player.y) - e.r), rad, evo, 0.22);
}
// ---- lights (cut the darkness for a moment)
function fxALights(lights) {
  fxARun(); var L = FXA.list, n = 0;
  for (var i = 0; i < L.length; i++) {
    var o = L[i], age = FXA.t - o.t0 - (o.dl || 0); if (age < 0) continue;
    if (o.k === 'frost' && age < 0.3) lights.push({ x: o.x, y: o.y, r: fxARad(o, age, 0.22) * 1.05, small: true });
    else if (o.k === 'pulse' && o.evo && age < 0.2) lights.push({ x: o.x, y: o.y, r: fxARad(o, age, 0.16), small: true });
    else if (o.k === 'sh' && o.last && n < 3) { n++; lights.push({ x: o.x, y: o.y, r: 10, tint: o.evo ? 'cyan' : 'warm', small: true }); }
  }
}
// ---- drawing
function fxAPulseDraw(o, age, x, y) {
  var u = age / o.dur, r = fxARad(o, age, 0.16), fade = u > 0.55 ? (1 - u) / 0.45 : 1, set = o.evo ? 'solar' : 'gold', mo = OPT.motion, k;
  // the whole lit area flashes: this is exactly what the pulse hits
  if (u < 0.3 && !fxLo()) { b.globalAlpha = (o.evo ? 0.28 : 0.22) * (1 - u) * (mo ? 0.6 : 1); fxAWash(set, r, x, y, 'front'); }
  // Lv4+ doubles the knockback: a second shove ring trails the first
  if (o.l >= 4 && age > 0.04) { b.globalAlpha = 0.5 * fade; fxARingAt(set, 4 + (o.max * 0.84 - 4) * fxAEase((age - 0.04) / 0.2), x, y, null); }
  b.globalAlpha = fade; fxARingAt(set, r, x, y, o);
  // glints ride the rim; Solar Flare grows short sun rays
  var n = fxLo() ? 0 : o.evo ? 6 : 3 + (o.l >> 1), spin = mo ? 0 : age * (o.evo ? 1.4 : 0.8);
  for (k = 0; k < n; k++) {
    var a = o.rot + k * 6.2832 / n + spin, tw = hash(k + o.l * 31, Math.floor(age * 16) + o.l), ca = Math.cos(a), sa = Math.sin(a);
    b.globalAlpha = fade * (0.5 + 0.5 * tw); fxAD(fxAGlintS(tw > 0.6 ? 2 : 1, o.evo ? '#fff6d0' : '#ffe8a0', '#ffffff'), x + ca * r, y + sa * r);
    if (o.evo && !(k & 1)) { var rl = 2 + Math.round(4 * hash(k, 7 + Math.floor(age * 20))), c2 = Math.cos(a + 0.22), s2 = Math.sin(a + 0.22); fxAD(fxARayS('sun' + rl + '_', fxADir(a + 0.22), 2, rl, function () { return '#ffb040'; }, null), x + c2 * r, y + s2 * r); }
  }
  // the lantern flares as it fires
  if (age < 0.12 && !mo) { b.globalAlpha = 1 - age / 0.12; adrawS(fxAStar(set), x, y - 3, 1 - 0.4 * age / 0.12); }
}
function fxAFrostDraw(o, age, x, y) {
  var u = age / o.dur, r = fxARad(o, age, 0.22), fade = u > 0.5 ? (1 - u) / 0.5 : 1, set = o.evo ? 'zero' : 'frost', mo = OPT.motion, k;
  if (u < 0.6 && !fxLo()) { b.globalAlpha = (o.evo ? 0.24 : 0.22) * (1 - u) * (mo ? 0.6 : 1); fxAWash(set, r, x, y, 'front'); }
  b.globalAlpha = fade; fxARingAt(set, r, x, y, o);
  // ice shards ride the edge, pointing out
  var n = fxLo() ? (o.evo ? 6 : 4) : o.evo ? 10 : 6, L = o.evo ? 6 : 4;
  for (k = 0; k < n; k++) {
    var a = o.rot + k * 6.2832 / n, ca = Math.cos(a), sa = Math.sin(a), ln = L - (k % 2) * Math.round(L * 0.4);
    fxAD(o.evo ? fxAShardE(fxADir(a), ln) : fxAShardS(fxADir(a), false, ln), x + ca * r, y + sa * r);
  }
  if (age < 0.3 && !mo) { b.globalAlpha = 1 - age / 0.3; adraw(fxAStar(set), x, y - 3); }
}
function fxARimeDraw(o, age, x, y) {
  var v = age / o.dur; if (v > 0.6 || (fxLo() && v > 0.35)) return; b.globalAlpha = (o.evo ? 0.75 : 0.6) * (1 - v) * (1 - v);
  if (!o.cv) { // frosted rim at the exact nova radius, then scattered rime crystals inside it (baked once)
    var h = Math.ceil(o.r) + 3, k; o.cv = fxACv(h * 2 + 1, h * 2 + 1, h, h); var g = o.cv.getContext('2d'), n = Math.floor(o.r * 1.1);
    g.fillStyle = o.evo ? '#b8f4ff' : '#5ab8d8';
    for (k = 0; k < n; k++) { if (hash(k, o.sd + 3) < 0.3) continue; var a = o.rot + k * 6.2832 / n, jr = o.r - hash(o.sd, k) * 2.5; g.fillRect(Math.round(h + Math.cos(a) * jr), Math.round(h + Math.sin(a) * jr), 1, 1); }
    var m = o.evo ? 24 : 12;
    for (k = 0; k < m; k++) { var a2 = hash(o.sd + 11, k) * 6.2832, rr = Math.sqrt(hash(k, o.sd + 17)) * o.r * 0.92, gx = Math.round(h + Math.cos(a2) * rr), gy = Math.round(h + Math.sin(a2) * rr);
      g.fillStyle = o.evo ? '#9ae8ff' : '#4a98c0'; if (hash(k, o.sd + 5) > 0.7) { g.fillRect(gx - 1, gy, 3, 1); g.fillRect(gx, gy - 1, 1, 3); } g.fillStyle = '#eafcff'; g.fillRect(gx, gy, 1, 1); }
  }
  adraw(o.cv, x, y);
}
function fxAHitDraw(o, age, x, y) {
  var v = age / o.dur, L = v < 0.35 ? 1 + Math.round(v / 0.35) : Math.round((1 - v) / 0.65 * 2);
  b.globalAlpha = 1 - v * 0.6;
  if (o.k === 'hp') { fxAD(fxAGlintS(L, o.evo ? '#fff0a0' : '#ffc860', '#ffffff'), x, y); return; }
  fxAD(fxAGlintS(L, o.evo ? '#eafcff' : '#9ae8ff', '#ffffff'), x, y);
  var dd = 1 + Math.round(v * 3); fxAD(fxASpr('hfx' + dd, 2 * dd + 1, 2 * dd + 1, dd, dd, function (g) { g.fillStyle = '#b8f4ff'; g.fillRect(0, 0, 1, 1); g.fillRect(2 * dd, 0, 1, 1); g.fillRect(0, 2 * dd, 1, 1); g.fillRect(2 * dd, 2 * dd, 1, 1); }), x, y);
}
var FXA_TAIL = ['#fff6c8', '#ffe080', '#ffc040', '#ff9a30', '#b8501c', '#6a2a10'], FXA_TAILE = ['#ffffff', '#c8f4ff', '#7ad8ff', '#3a90d0', '#245c9a', '#142c58'];
function fxASparks(cx, cy) {
  var n = projs.length; if (!n) return;
  var i, p, s, x, y, ph = Math.floor(FXA.t * 24), V = FXA.sv || (FXA.sv = []); V.length = 0;
  for (i = 0; i < n; i++) { p = projs[i]; x = p.x - cx; y = p.y - cy; if (x < -16 || y < -16 || x > BW + 16 || y > BH + 16) continue; V.push(i); }
  if (!V.length) return;
  b.globalCompositeOperation = 'lighter';
  // streaks behind the sparks (Storm Volley crackles and throws off little forks)
  for (var j = 0; j < V.length; j++) {
    p = projs[V[j]]; x = p.x - cx; y = p.y - cy;
    var sp = Math.hypot(p.vx, p.vy) || 1, ux = p.vx / sp, uy = p.vy / sp, evo = !!p.ev;
    fxAD(fxATailG(fxADir(Math.atan2(p.vy, p.vx)), evo, (ph + p.sd) & 3), x, y);
    if (evo && hash(p.sd, ph) > 0.7) { var bs = 3 + Math.floor(hash(ph, p.sd) * 4), bo = hash(p.sd + 1, ph) > 0.5 ? 1 : -1; b.fillStyle = '#7ad8ff'; b.fillRect(Math.round(x - ux * bs - uy * 2 * bo), Math.round(y - uy * bs + ux * 2 * bo), 1, 1); b.fillRect(Math.round(x - ux * (bs + 1) - uy * 3 * bo), Math.round(y - uy * (bs + 1) + ux * 3 * bo), 1, 1); }
  }
  b.globalCompositeOperation = 'source-over';
  var art = artOn() && ART.applied.fx, PJ = art ? fxa('spark') : null, PE = art ? fxa('spark_storm') : null;
  for (j = 0; j < V.length; j++) {
    i = V[j]; p = projs[i]; var A = p.ev ? PE : PJ;
    if (A) adraw(aframe(A, realT + i * 0.05), p.x - cx, p.y - cy);
    else { b.fillStyle = p.ev ? '#c8f4ff' : '#fff6c8'; b.fillRect(Math.round(p.x - cx) - 1, Math.round(p.y - cy) - 1, 2, 2); }
  }
}
function fxAMuzzleDraw(o, age, x, y) {
  var v = age / o.dur, ux = Math.cos(o.a), uy = Math.sin(o.a), sh = v * 4; b.globalAlpha = 1 - v;
  fxAD(fxAGlintS(v < 0.5 ? 2 : 1, o.evo ? '#a8f0ff' : '#ffe080', '#ffffff'), x, y);
  fxAD(fxARayS(o.evo ? 'mze_' : 'mzb_', fxADir(o.a), 2, 4, function () { return o.evo ? '#c8f4ff' : '#fff0c0'; }, null), x + ux * sh, y + uy * sh);
}
function fxASparkHitDraw(o, age, x, y) {
  var v = age / o.dur, fi = Math.min(5, Math.floor(v * 6)), d8 = (fxADir(o.a) >> 2) & 7, ev = o.evo, last = o.last, vv = (fi + 0.5) / 6;
  b.globalAlpha = 1 - v * 0.7;
  fxAD(fxASpr('shf' + (ev ? 'e' : 'b') + (last ? 'l' : 'n') + fi + '_' + d8 + '_' + (o.sd & 1), 21, 21, 10, 10, function (g) {
    var cols = ev ? ['#ffffff', '#a8f0ff', '#4aa8e0'] : ['#ffffff', '#ffe080', '#ff9a30'], aa = d8 / 8 * 6.2832, k;
    for (k = 0; k < 4; k++) { var a = aa + (hash(o.sd & 1, k + d8 * 4) - 0.5) * 1.8, d0 = 1 + vv * (2 + hash(k + d8, o.sd & 1) * 4) * 1.6; g.fillStyle = cols[k % 3]; g.fillRect(Math.round(10 + Math.cos(a) * d0), Math.round(10 + Math.sin(a) * d0), 1, 1); }
    if (last) { fxAPut(g, fxASmallRing(1.5 + vv * 5, cols[vv < 0.5 ? 1 : 2]), 10, 10); if (vv < 0.5) fxAPut(g, fxAGlintS(2 - Math.round(vv * 2), cols[1], '#ffffff'), 10, 10); }
    else if (vv < 0.4) fxAPut(g, fxAGlintS(1, cols[1], '#ffffff'), 10, 10);
  }), x, y);
}
function fxASparkEndDraw(o, age, x, y) { var v = age / o.dur; b.globalAlpha = 1 - v; b.fillStyle = o.evo ? '#7ad8ff' : '#ffc040'; b.fillRect(Math.round(x - 1), Math.round(y - v * 3), 1, 1); b.fillRect(Math.round(x + 1), Math.round(y - 1 - v * 4), 1, 1); }
function fxAWispHitDraw(o, age, x, y) {
  var v = age / o.dur, c1 = o.evo ? '#e0c8ff' : '#c0f4ff', c2 = o.evo ? '#a070e0' : '#40d8ff', dd = 1 + Math.round(v * 4);
  b.globalAlpha = 1 - v * 0.7;
  fxAD(fxASmallRing(1 + v * 4, c2), x, y);
  fxAD(fxASpr('whx' + dd + c1, 2 * dd + 1, 2 * dd + 1, dd, dd, function (g) { g.fillStyle = c1; g.fillRect(0, 0, 1, 1); g.fillRect(2 * dd, 0, 1, 1); g.fillRect(0, 2 * dd, 1, 1); g.fillRect(2 * dd, 2 * dd, 1, 1); }), x, y);
  if (v < 0.4) fxAD(fxAGlintS(1, c1, '#ffffff'), x, y);
}
function fxABurnDraw(o, age, x, y, cx, cy) {
  var e = o.e, v = age / o.dur; if (e && !e.dead) { x = e.x - cx; y = e.y - cy; }
  var FR = fxAFlames(o.evo), sc = (e ? Math.min(1.1, 0.55 + e.r * 0.06) : 0.8) * (v < 0.2 ? 0.5 + v * 2.5 : 1 - (v - 0.2) * 0.6);
  b.globalAlpha = 1 - v * 0.5;
  adrawS(FR[(Math.floor(age * 14) + o.ph) % 4], x + ((o.ph & 1) ? 2 : -2), y + 1, sc);
}
function fxAAfter(key, rad, a0, lag, tc) { // v19 integration: same pixels as the old full-orbit canvas, cropped to the trail
  var c = FXA.c[key]; if (c) return c;
  var bx = Math.cos(a0) * rad, by = Math.sin(a0) * rad * 0.85, P = [], x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, jj, q;
  for (jj = tc.length; jj >= 1; jj--) { var aa = a0 - jj * lag, tx = Math.round(rad + 3 + Math.cos(aa) * rad - bx), ty = Math.round(rad + 3 + Math.sin(aa) * rad * 0.85 - by); P.push(tx, ty, jj); if (tx - 1 < x0) x0 = tx - 1; if (ty - 1 < y0) y0 = ty - 1; if (tx + 1 > x1) x1 = tx + 1; if (ty + 1 > y1) y1 = ty + 1; }
  c = fxACv(x1 - x0 + 1, y1 - y0 + 1, rad + 3 - x0, rad + 3 - y0); var g = c.getContext('2d');
  for (q = 0; q < P.length; q += 3) { var X = P[q] - x0, Y = P[q + 1] - y0, J = P[q + 2]; g.fillStyle = tc[J - 1]; if (J <= 2) { g.fillRect(X - 1, Y, 3, 1); g.fillRect(X, Y - 1, 1, 3); } else g.fillRect(X, Y, 1, 1); }
  return (FXA.c[key] = c);
}
function fxAWisps(cx, cy) {
  var w = weapons.wisps, l = w.lvl, evo = l > MAXLV, P = w.pos, n = P.length, rad = WSTAT.wisps.rad[l], spd = WSTAT.wisps.spd[l], mo = OPT.motion, k, j, a;
  if (!n) return;
  var ox = player.x - cx, oy = player.y - cy;
  b.globalCompositeOperation = 'lighter';
  // the orbit lane, faint, so the wisps' path reads in a crowd (Spirit Ring lights up around each wisp)
  var ph = mo ? 0 : Math.floor(w.ang * 2) % 3;
  if (!fxLo()) fxAD(fxASpr('lane' + rad + (evo ? 'e' : 'b') + ph, rad * 2 + 3, Math.ceil(rad * 1.7) + 3, rad + 1, Math.ceil(rad * 0.85) + 1, function (g) {
    var nd = evo ? 64 : 30; g.fillStyle = evo ? '#3a2460' : '#1c4e62';
    for (var q = 0; q < nd; q++) { var aa = (q + ph / 3) * 6.2832 / nd; g.fillRect(Math.round(rad + 1 + Math.cos(aa) * rad), Math.round(Math.ceil(rad * 0.85) + 1 + Math.sin(aa) * rad * 0.85), 1, 1); }
  }), ox, oy);
  // afterimages trail each wisp along its orbit
  var lag = Math.min(0.15, spd * 0.03), tc = evo ? ['#e0c8ff', '#c8a0ff', '#a070e0', '#8a5ac8', '#5a3a8a', '#3a2460'] : ['#9ae8ff', '#40c0e8', '#2088a8', '#145468'];
  var lq = Math.round(lag * 100);
  if (!fxLo()) for (k = 0; k < n; k++) {
    a = w.ang + k * 6.2832 / n; var ai = ((Math.round(a / 6.2832 * 64) % 64) + 64) % 64, a0 = ai / 64 * 6.2832;
    var hx = Math.cos(a) * rad, hy = Math.sin(a) * rad * 0.85;
    fxAD(fxAAfter('ai' + rad + (evo ? 'e' : 'b') + lq + '_' + ai, rad, a0, lag, tc), Math.round(ox + hx), Math.round(oy + hy));
  }
  var G = fxAGlow(evo ? 'violet' : 'cyan', 5);
  b.globalAlpha = mo ? 0.8 : 0.7 + 0.3 * Math.sin(realT * 9);
  for (k = 0; k < n; k++) adraw(G, P[k].x - cx, P[k].y - cy);
  b.globalAlpha = 1; b.globalCompositeOperation = 'source-over';
  var WA = artOn() && ART.applied.fx ? fxa(evo ? 'wisp_evo' : 'wisp') : null;
  for (k = 0; k < n; k++) {
    var x2 = Math.round(P[k].x - cx), y2 = Math.round(P[k].y - cy);
    if (WA) { adraw(aframe(WA, realT + k * 0.09), x2, y2); continue; }
    b.fillStyle = evo ? '#a070e0' : '#40d8ff'; b.fillRect(x2 - 1, y2 - 2, 3, 5); b.fillRect(x2 - 2, y2 - 1, 5, 3);
    b.fillStyle = '#ffffff'; b.fillRect(x2 - 1, y2 - 1, 2, 2);
  }
}
function fxATrails(cx, cy) {
  var V = FXA.tv || (FXA.tv = []), i, k, pa, x, y; V.length = 0;
  for (i = 0; i < patches.length; i++) { pa = patches[i]; if (pa.evo === undefined) continue; x = pa.x - cx; y = pa.y - cy; if (x < -pa.r - 10 || y < -pa.r - 18 || x > BW + pa.r + 10 || y > BH + pa.r + 10) continue; V.push(pa); }
  if (!V.length) return;
  var art = artOn() && ART.applied.fx, n = V.length;
  // 1: ground glow fills exactly the burn radius and breathes on every damage tick
  b.globalCompositeOperation = 'lighter';
  for (i = 0; i < n; i++) { pa = V[i]; var age = pa.max - pa.life; b.globalAlpha = Math.min(1, pa.life / 0.6) * Math.min(1, age / 0.12) * (0.5 + (pa.tick > 0.2 ? 0.22 : 0)); fxAWash(pa.evo ? 'phoenix' : 'ember', pa.r, Math.round(pa.x - cx), Math.round(pa.y - cy), 'core'); }
  // 2: the ember bed (Blender sprite, or pixels when the art is off)
  b.globalCompositeOperation = 'source-over';
  for (i = 0; i < n; i++) {
    pa = V[i]; x = Math.round(pa.x - cx); y = Math.round(pa.y - cy); var fade = Math.min(1, pa.life / 0.6); b.globalAlpha = fade;
    var PAN = art ? (pa.evo ? fxa('phoenix_r17') : artNear('ember_r', pa.r, [8, 11, 13])) : null;
    if (PAN) { adraw(aframe(PAN, realT + (pa.seed % 7) * 0.13), x, y); continue; }
    var nn = Math.floor(pa.r * pa.r / 5), tk = Math.floor(realT * 12), cols = pa.evo ? ['#ffe060', '#fff6c8', '#ffb030', '#a0ff90'] : ['#ff7a20', '#ffc040', '#e83040', '#fff0a0'];
    for (k = 0; k < nn; k++) { if (hash(pa.seed + k, tk) > fade) continue; var a = hash(pa.seed, k) * 6.283, rr = Math.sqrt(hash(k, pa.seed + tk)) * pa.r; b.fillStyle = cols[Math.floor(hash(k + tk, pa.seed) * 4)]; b.fillRect(Math.round(x + Math.cos(a) * rr), Math.round(y + Math.sin(a) * rr * 0.7), 1, 1); }
  }
  // 3: flame tongues licking up out of the embers; Phoenix Wake sends golden motes up
  b.globalCompositeOperation = 'lighter';
  var FR0 = fxAFlames(false), FR1 = fxAFlames(true);
  for (i = 0; i < n; i++) {
    pa = V[i]; x = Math.round(pa.x - cx); y = Math.round(pa.y - cy);
    var r = pa.r, fd = Math.min(1, pa.life / 0.6), sc = fd * (0.4 + 0.6 * Math.min(1, (pa.max - pa.life) / 0.12)), FR = pa.evo ? FR1 : FR0, nF = fxLo() ? 1 : 2;
    b.globalAlpha = 0.9 * fd;
    for (k = 0; k < nF; k++) {
      var a2 = hash(pa.seed, k * 3 + 1) * 6.2832, r2 = (0.15 + 0.45 * hash(pa.seed + 7, k * 3 + 2)) * r, fr = FR[(Math.floor(realT * 10 + k * 1.7) + pa.seed) % 4];
      var fx = x + Math.cos(a2) * r2, fy = y + Math.sin(a2) * r2 * 0.8 + 2; if (sc < 0.98) adrawS(fr, fx, fy, sc); else adraw(fr, fx, fy);
    }
    if (pa.evo && !fxLo()) for (k = 0; k < 2; k++) { var q = (realT * 0.9 + hash(pa.seed, k + 40)) % 1; b.globalAlpha = fd * (1 - q); b.fillStyle = q < 0.4 ? '#ffffff' : '#ffd040'; b.fillRect(Math.round(x + (hash(pa.seed, k + 50) - 0.5) * r * 1.4), Math.round(y - 2 - q * 16), 1, 1); }
  }
  // 4: dying embers give off a wisp of smoke
  b.globalCompositeOperation = 'source-over'; b.fillStyle = '#4a3e58';
  for (i = 0; i < n; i++) { pa = V[i]; if (pa.life >= 0.5) continue; var q2 = (0.5 - pa.life) / 0.5; b.globalAlpha = 0.6 * (1 - q2); x = Math.round(pa.x - cx); y = Math.round(pa.y - cy); for (k = 0; k < 2; k++) b.fillRect(Math.round(x - 2 + k * 4 + Math.sin(realT * 3 + k)), Math.round(y - 3 - q2 * 10 - k * 2), 1, 1); }
  b.globalAlpha = 1;
}
// Phoenix Wake heals while you stand in it: a soft green-gold ring at your feet shows it
function fxAHealRing(cx, cy) {
  if (state !== 'play' || weapons.trail.lvl <= MAXLV) return;
  for (var i = 0; i < patches.length; i++) {
    var pa = patches[i]; if (!pa.evo || Math.hypot(player.x - pa.x, player.y + 5 - pa.y) >= pa.r + 3) continue;
    var x = player.x - cx, y = player.y + 6 - cy, pu = 0.6 + 0.4 * Math.sin(realT * 6);
    b.globalAlpha = 0.7 * pu; var st = Math.floor(realT * 1.5 / 0.349 * 4) % 4;
    fxAD(fxASpr('heal' + st, 17, 7, 8, 3, function (g) { g.fillStyle = '#80ff90'; for (var k = 0; k < 18; k++) { var a = k * 0.349 + st * 0.349 / 4; g.fillRect(Math.round(8 + Math.cos(a) * 7), Math.round(3 + Math.sin(a) * 2.5), 1, 1); } }), x, y);
    b.globalAlpha = 1; return;
  }
}
// foes slowed by the nova carry a frost crystal; Absolute Zero rimes them over
function fxAFrozen(cx, cy) {
  if (!weapons.frost || weapons.frost.lvl <= 0) return;
  var fzc, V = FXA.fv || (FXA.fv = []), t = FXA.t, blink = Math.floor(realT * 12) % 2, i, e, x, y, r; V.length = 0;
  for (i = 0, fzc = fxLo() ? 6 : 12; i < enemies.length && V.length < fzc; i++) {
    e = enemies[i]; if (e.dead || !(e.fzA > t)) continue;
    if (e.fzA - t < 0.4 && blink) continue; // blinks out as the slow wears off
    x = e.x - cx; y = e.y - cy; if (x < -10 || y < -10 || x > BW + 10 || y > BH + 10) continue; V.push(e);
  }
  if (!V.length) return;
  b.globalCompositeOperation = 'lighter';
  var G1 = fxAGlintS(1, '#7ad8ff', '#ffffff'), G0 = fxAGlintS(0, '#ffffff', ''), GE = fxAGlintS(1, '#b8f4ff', '#ffffff');
  for (i = 0; i < V.length; i++) {
    e = V[i]; x = Math.round(e.x - cx); y = Math.round(e.y - cy); r = Math.round(e.r * (e.sc || 1)) + 1;
    // Absolute Zero: ice brackets close in on every frozen foe
    // a twinkling frost crystal sits on each slowed foe (Absolute Zero adds ice brackets), one baked sprite
    var gx = Math.round((e.fzO - 0.5) * r * 1.4), gv = e.fzE ? 2 : (Math.floor(realT * 3 + e.fzO * 8) % 3) ? 1 : 0;
    fxAD(fxASpr('fz' + r + '_' + gx + '_' + gv, 2 * r + 4, 2 * r + 8, r + 1, r + 5, function (g) {
      var GG = gv === 2 ? GE : gv ? G1 : G0, w2 = 2 * r, ox2 = 1, oy2 = 5;
      if (gv === 2) { g.fillStyle = '#5ab8d8'; g.fillRect(ox2, oy2, 2, 1); g.fillRect(ox2, oy2, 1, 2); g.fillRect(ox2 + w2 - 1, oy2, 2, 1); g.fillRect(ox2 + w2, oy2, 1, 2); g.fillRect(ox2, oy2 + w2, 2, 1); g.fillRect(ox2, oy2 + w2 - 1, 1, 2); g.fillRect(ox2 + w2 - 1, oy2 + w2, 2, 1); g.fillRect(ox2 + w2, oy2 + w2 - 1, 1, 2); }
      fxAPut(g, GG, r + 1 + gx, 2);
    }), x, y);
  }
  b.globalCompositeOperation = 'source-over';
}
function fxADraw(cx, cy, layer) {
  fxARun();
  var L = FXA.list, i;
  if (layer === 0) fxATrails(cx, cy);
  b.globalCompositeOperation = 'lighter';
  for (i = 0; i < L.length; i++) {
    var o = L[i], age = FXA.t - o.t0 - (o.dl || 0); if (age < 0) continue;
    var x = o.x - cx, y = o.y - cy;
    if (x < -160 || y < -160 || x > BW + 160 || y > BH + 160) continue;
    if (layer === 0) { if (o.k === 'rime') fxARimeDraw(o, age, x, y); continue; }
    switch (o.k) {
      case 'pulse': fxAPulseDraw(o, age, x, y); break;
      case 'frost': fxAFrostDraw(o, age, x, y); break;
      case 'hp': case 'hf': fxAHitDraw(o, age, x, y); break;
      case 'mz': fxAMuzzleDraw(o, age, x, y); break;
      case 'sh': fxASparkHitDraw(o, age, x, y); break;
      case 'sf': fxASparkEndDraw(o, age, x, y); break;
      case 'wh': fxAWispHitDraw(o, age, x, y); break;
      case 'bn': fxABurnDraw(o, age, x, y, cx, cy); break;
    }
  }
  b.globalAlpha = 1;
  if (layer === 0) fxAHealRing(cx, cy); else fxAFrozen(cx, cy);
  b.globalAlpha = 1; b.globalCompositeOperation = 'source-over';
}
// test hook: live effect counts
window.GlowCave.fxA = function () { fxARun(); var o = {}, k; for (k in FXA.cnt) o[k] = FXA.cnt[k]; return { t: +FXA.t.toFixed(3), n: FXA.list.length, cnt: o, sprites: Object.keys(FXA.c).length }; };
/* end v19 fx A */
/* ---- v20: harder zone events, THE SHADOW MAN (run-ender of the Mirror Maw quest), and the unlockable Shadow ---- */
// Event tuning. Hazard damage multipliers apply to every quest hailstorm / hammer / floor hazard; pressure = extra monster rings while a quest runs.
var V20 = { haz: 1.5, slam: 1.35, env: 1.4, eliteHp: 1.6, eliteDmg: 1.45, ring: 1.25, bossHp: 1.15, prGap: 9, prGapBoss: 13, prCap: 230,
  bossQ: { mirror: 1, wyrm: 1, king: 1, elder: 1, titan: 1, maw: 1 } };
var smRoot = 0;
function v20Pressure(Q, dt) {
  if (Q.type === 'shades' && (Q.sm || Q.rit > 0)) return;      // the Shadow Man fight is a duel (plus its own clones)
  if (Q.prT === undefined) Q.prT = 5;
  Q.prT -= dt; if (Q.prT > 0) return;
  var bq = !!V20.bossQ[Q.type]; Q.prT = bq ? V20.prGapBoss : V20.prGap;
  var live = 0; for (var i = 0; i < enemies.length; i++) if (!enemies[i].dead) live++;
  if (live > V20.prCap) return;
  var mons = Object.keys((ZONES[Q.k] && ZONES[Q.k].mons) || {}); if (!mons.length) return;
  var n = Math.min(10, 3 + Math.floor(T / 100)); if (bq) n = Math.ceil(n * 0.6);
  qRingSpawn(Q, mons, n, player.x, player.y, Math.max(BW, BH) * 0.55, false);
}

// ---- Hail Gallery (the snowstorm): longer, denser, harsher; frostbite outside the circle and blizzard gusts that shove you
QT.hail = {
  start: function (Q, Z) { Q.dur = qdur(90); Q.r = 430; Q.hT = 0; Q.pT = 1; Q.wT = 10; Q.cx = Z.cx; Q.cy = Z.cy; Q.gT = 12; Q.gw = 0; Q.gust = 0; Q.gx = 1; Q.gy = 0; },
  env: function (Q, x, y, E) {
    if (Math.hypot(x - Q.cx, y - Q.cy) > Q.r) { E.slow = Math.min(E.slow, 0.72); E.dmg = Math.max(E.dmg, 6); }
    if (Q.gust > 0) { E.px += Q.gx * 44; E.py += Q.gy * 44; }
  },
  update: function (Q, Z, dt) {
    var f = Math.min(1, Q.t / Q.dur); Q.r = 430 - 340 * f;
    var din = Math.hypot(player.x - Q.cx, player.y - Q.cy), inside = din < Q.r, dmg = 8 + T / 45;
    Q.hT -= dt;
    while (Q.hT <= 0) {
      Q.hT += 0.06;
      var hx = player.x + rand(-BW * 0.6, BW * 0.6), hy = player.y + rand(-BH * 0.6, BH * 0.6), dd = Math.hypot(hx - Q.cx, hy - Q.cy);
      if ((dd > Q.r + 6 || Math.random() < 0.08) && walkable(hx, hy)) hailAt(hx, hy, 11, 0.95, dmg);
    }
    Q.pT -= dt;
    if (Q.pT <= 0) { Q.pT = inside ? 2.2 : 0.5; if (!inside || Math.random() < 0.7) hailAt(player.x + (player.vx || 0) * 0.6, player.y + (player.vy || 0) * 0.6, 13, 1.0, dmg); }
    Q.wT -= dt;
    if (Q.wT <= 0) { Q.wT = 11; qRingSpawn(Q, ['icebat', 'icebat', 'snowboar', 'frostslime', 'icemage'], 14, player.x, player.y, Math.max(BW, BH) * 0.55, false); banner = { text: 'Something rides the storm!', life: 2 }; }
    Q.gT -= dt;
    if (Q.gT <= 0 && Q.gw <= 0 && Q.gust <= 0) { var a = Math.random() * 6.283; Q.gx = Math.cos(a); Q.gy = Math.sin(a); Q.gw = 1.3; sfx('warn'); banner = { text: 'BLIZZARD GUST!', life: 1.4 }; }
    if (Q.gw > 0) { Q.gw -= dt; Q.warn = 'A gust is coming: brace against the wind!'; if (Q.gw <= 0) { Q.gust = 2.6; Q.gT = 13; sfx('frost'); shake = Math.max(shake, 3); } }
    if (Q.gust > 0) Q.gust -= dt;
    if (!inside) { qArrows.push({ x: Q.cx, y: Q.cy, c: '#80e0ff' }); Q.warn = 'Frostbite! Get back inside the circle!'; }
    Q.meters = [{ f: f, c: '#9ad8ff', l: 'STORM' }];
    if (Q.t >= Q.dur) qWin(Q);
  },
  glow: function (Q, cx, cy) {
    dotCircle(Q.cx - cx, Q.cy - cy, Q.r, Math.floor(realT * 4) % 2 ? '#9ae8ff' : '#e0f8ff', 5, realT * 0.3);
    dotCircle(Q.cx - cx, Q.cy - cy, Q.r - 4, 'rgba(160,230,255,0.35)', 7, -realT * 0.2);
    var g = Q.gust > 0, n = g ? 44 : 30, wx = g ? Q.gx * 220 : 0, wy = g ? Q.gy * 220 : 260;
    b.fillStyle = 'rgba(220,245,255,0.7)';
    for (var i = 0; i < n; i++) {
      var u = hash(i, 1) * 0.4 + 0.8, sx = ((hash(i, Math.floor(realT * 6)) * BW + (g ? realT * wx * u : 0)) % (BW + 20) + BW + 20) % (BW + 20) - 10,
        sy = ((hash(i + 9, 3) * BH + realT * wy * u) % (BH + 20) + BH + 20) % (BH + 20) - 10;
      if (!g && Math.hypot(sx + cx - Q.cx, sy + cy - Q.cy) < Q.r) continue;
      if (g) b.fillRect(Math.round(sx), Math.round(sy), Math.abs(Q.gx) > 0.5 ? 4 : 1, Math.abs(Q.gx) > 0.5 ? 1 : 4); else b.fillRect(Math.round(sx), Math.round(sy), 1, 4);
    }
    if (Q.gw > 0 && Math.floor(realT * 6) % 2) { // wind warning arrows around you
      var px = player.x - cx, py = player.y - cy;
      for (var k = -1; k <= 1; k++) { var ox = px - Q.gx * 26 + -Q.gy * k * 12, oy = py - Q.gy * 26 + Q.gx * k * 12; for (var s = 0; s < 8; s++) { b.fillStyle = s > 5 ? '#ffffff' : '#9ae8ff'; b.fillRect(Math.round(ox + Q.gx * s * 2), Math.round(oy + Q.gy * s * 2), 2, 2); } }
    }
  },
  hud: function (Q) { return 'Survive the snowstorm: ' + Math.max(0, qsec(Q.dur - Q.t)) + 's' + (Q.gust > 0 ? '  (GUST!)' : ''); }
};

// ---- THE SHADOW MAN
ET.shadowman = { hp: 1, spd: 40, dmg: 24, r: 10, xp: 0, sc: 2.5, eye: '#ff50ff', burst: ['#2a0a48', '#c060ff', '#ffffff'] };
BOSSDEF.shadowman = { name: 'THE SHADOW MAN', bar: '#9030f0', col: '#f0c8ff' };
ENEMY_SPR.shadowman = ENEMY_SPR.shade;
// Damage is a share of your max HP (armor still reduces it). hp: base HP before time / level scaling. enrage: sim seconds before the Eclipse.
var SMV = { hp: 3000, enrage: 180, dash: 0.62, orb: 0.2, erupt: 0.5, linger: 0.06, grasp: 0.4, touch: 0.15, clone: 0.1,
  rot: ['dash', 'orbs', 'erupt', 'dash', 'clones', 'erupt', 'orbs', 'grasp'], rotR: ['dash', 'erupt', 'orbs', 'grasp', 'dash', 'clones', 'erupt', 'orbs'] };
function smHp() { return Math.round(SMV.hp * (1 + T / 600) * (1 + Math.max(0, level - 10) / 20) * BOSSHP); }
function smTint(f, a, col) {
  var o = mk(f.width, f.height), x = o.getContext('2d'); x.drawImage(f, 0, 0);
  x.globalCompositeOperation = 'source-atop'; x.globalAlpha = a; x.fillStyle = col; x.fillRect(0, 0, f.width, f.height);
  o.ax = f.ax; o.ay = f.ay; if (f.f) o.f = f.f; return o;
}
function refreshShadowMan() {
  var P = PLAYERS[curChar] || PLAYER;
  var S = withVariants(P.frames.map(function (f) { return smTint(f, 0.76, '#22093e'); }));
  S.tele = withVariants(P.frames.map(function (f) { return smTint(f, 0.72, '#c040ff'); }));
  ENEMY_SPR.shadowman = S;
}
function smSpot(cx, cy, r0) {
  for (var t = 0; t < 24; t++) { var a = Math.random() * 6.283, r = r0 * (1 - t * 0.03), x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; if (walkable(x, y) && clearAt(x, y) > 10) return { x: x, y: y }; }
  return { x: player.x, y: player.y };
}
function smSpawn(Q) {
  refreshShadowMan();
  var p = Q.rx !== undefined ? { x: Q.rx, y: Q.ry } : smSpot(player.x, player.y, 130);
  var e = qBoss(Q, 'shadowman', p.x, p.y);
  e.hp = e.maxHp = smHp(); e.dmg = Math.round(player.maxHp * SMV.touch);
  e.ph = 'walk'; e.sk = null; e.cd = 1.8; e.ri = 0; e.age = 0; e.ax = player.x; e.ay = player.y; e.still = 0; e.rage = false; e.en = false;
  Q.sm = e; Q.clones = [];
  toasts = []; // clear wave/how clutter so the duel reads as one moment
  addToast('The you that stayed in the dark. Hits to kill — dodge every marked attack.', '#ff90ff', 7);
  shake = Math.max(shake, 9);
  return e;
}
function smDm(e) { return e.en ? 1.4 : 1; }
function smStart(e, k) {
  var Q = e.q, rage = e.rage, i, mh = player.maxHp;
  e.sk = k; e.ph = 'cast'; e.tl = 0;
  if (k === 'dash') { e.ph = 'tele'; e.st = rage ? 0.65 : 0.85; e.st0 = e.st; e.tl = 230; var d = Math.hypot(player.x - e.x, player.y - e.y) || 1; e.ddx = (player.x - e.x) / d; e.ddy = (player.y - e.y) / d; e.nd = e.nd > 0 ? e.nd : (rage ? 3 : 1); sfx('warn'); }
  else if (k === 'orbs') { e.st = e.st0 = 0.85; e.o2 = false; e.ga = Math.atan2(player.y - e.y, player.x - e.x) + rand(-0.9, 0.9); sfx('charge'); }
  else if (k === 'erupt') {
    e.st = e.st0 = rage ? 0.8 : 0.95; e.marks = [];
    var r = rage ? 34 : 30, n = rage ? 4 : 2, pts = [{ x: player.x, y: player.y }, { x: player.x + (player.vx || 0) * 0.8, y: player.y + (player.vy || 0) * 0.8 }];
    for (i = 0; i < n; i++) { var a = Math.random() * 6.283, rr = rand(50, 110); pts.push({ x: player.x + Math.cos(a) * rr, y: player.y + Math.sin(a) * rr }); }
    pts.forEach(function (p) {
      if (!walkable(p.x, p.y)) return;
      e.marks.push({ x: p.x, y: p.y, r: r });
      poolAt(p.x, p.y, r, Math.round(mh * SMV.erupt * smDm(e)), e.st + 0.2, '#d050ff', e.st);
      poolAt(p.x, p.y, r * 0.8, Math.round(mh * SMV.linger * smDm(e)), e.st + 3.2, '#6a20a8', e.st + 0.2);
    });
    sfx('warn');
  }
  else if (k === 'clones') { e.st = e.st0 = 0.75; e.cs = []; var nc = rage ? 3 : 2; for (i = 0; i < nc; i++) e.cs.push(smSpot(player.x, player.y, 120)); sfx('charge'); }
  else if (k === 'grasp') { e.st = e.st0 = 1.0; e.gx = player.x; e.gy = player.y; e.gr = 36; sfx('warn'); }
}
function smEnd(e, cd) { e.sk = null; e.ph = 'walk'; e.tl = 0; e.cd = cd * (e.rage ? 0.6 : 1) * (e.en ? 0.7 : 1); }
function aiShadowMan(e, dt, dx, dy, d) {
  var Q = e.q, mh = player.maxHp, k;
  e.age += dt;
  if (smRoot > 0) smRoot -= dt;
  if (!e.rage && e.hp < e.maxHp * 0.4) {
    e.rage = true; banner = { text: 'THE SHADOW MAN RAGES', life: 2.6, big: true }; sfx('boss'); shake = Math.max(shake, 8);
    burst(e.x, e.y, ['#ff50ff', '#2a0a48', '#ffffff'], 40, 110, true); rings.push({ x: e.x, y: e.y, r: 4, max: 140, life: 0.6, c: '#d050ff' });
    if (!e.sk || e.sk !== 'dash' || e.ph !== 'dash') { e.nd = 0; smStart(e, 'clones'); }
  }
  if (!e.en && e.age > SMV.enrage) { e.en = true; banner = { text: 'ECLIPSE: THE SHADOW MAN GROWS STRONGER', life: 3, big: true }; sfx('boss'); }
  // never lose you: if you run, it steps out of the dark nearby (and waits a beat before acting)
  if (d > 380 && !e.sk) {
    burst(e.x, e.y, ['#2a0a48', '#c060ff'], 20, 70, true);
    var p = smSpot(player.x - dx / d * 150, player.y - dy / d * 150, 30); e.x = p.x; e.y = p.y; e.cd = Math.max(e.cd, 1.0);
    burst(e.x, e.y, ['#2a0a48', '#c060ff', '#ffffff'], 24, 80, true); sfx('dash');
    return;
  }
  // standing still is punished: a grasp lands where you stand
  var mv = Math.hypot(player.x - e.ax, player.y - e.ay); e.ax = player.x; e.ay = player.y;
  if (mv < 12 * dt) e.still += dt; else e.still = Math.max(0, e.still - dt * 2);
  if (!e.sk) {
    bossApproach(e, dt * (e.rage ? 1.3 : 1), dx, dy, d, 48);
    e.cd -= dt;
    if (e.still > 2.2) { e.still = 0; smStart(e, 'grasp'); }
    else if (e.cd <= 0) { var R = e.rage ? SMV.rotR : SMV.rot; smStart(e, R[e.ri++ % R.length]); }
    return;
  }
  e.st -= dt;
  if (e.sk === 'dash') {
    if (e.ph === 'tele') {
      if (e.st > (e.rage || e.nd < (e.rage ? 3 : 1) ? 0.32 : 0.4)) { var dd = Math.hypot(player.x - e.x, player.y - e.y) || 1; e.ddx = (player.x - e.x) / dd; e.ddy = (player.y - e.y) / dd; }
      if (e.st <= 0) { e.ph = 'dash'; e.st = 230 / 400; e.hitD = false; sfx('dash'); }
    } else {
      var ox = e.x, oy = e.y; e.x += e.ddx * 400 * dt; e.y += e.ddy * 400 * dt;
      if (Math.random() < 0.9) parts.push({ x: e.x + rand(-6, 6), y: e.y + rand(-8, 8), vx: 0, vy: 0, life: 0.45, max: 0.45, c: '#7a2ac0', glow: true });
      if (!e.hitD && segD(player.x, player.y, ox, oy, e.x, e.y) < 13) { e.hitD = true; damagePlayer(mh * SMV.dash * smDm(e)); shake = Math.max(shake, 8); }
      if (e.st <= 0 || !walkable(e.x + e.ddx * 6, e.y + e.ddy * 6)) {
        if (e.rage) for (k = 0; k < 8; k++) fireEnemyShot(e, k / 8 * 6.283 + 0.39, 60, mh * SMV.orb * smDm(e), '#d070ff', 4);
        e.nd--; if (e.nd > 0) { smStart(e, 'dash'); e.st = e.st0 = 0.55; } else { e.nd = 0; smEnd(e, 1.4); }
      }
    }
  } else if (e.sk === 'orbs') {
    if (e.st <= 0) {
      var N = 32, gap = 0.42, dmg = mh * SMV.orb * smDm(e);
      for (k = 0; k < N; k++) {
        var a = e.ga + Math.PI / N + k / N * 6.2832, da = Math.atan2(Math.sin(a - e.ga), Math.cos(a - e.ga));
        if (Math.abs(da) < gap) continue;
        fireEnemyShot(e, a, 64, dmg, '#c060ff', 6); fireEnemyShot(e, a + Math.PI / N, 50, dmg, '#e090ff', 6);
      }
      burst(e.x, e.y, ['#ff50ff', '#ffffff'], 16, 60, true); sfx('shoot'); shake = Math.max(shake, 3);
      if (e.rage && !e.o2) { e.o2 = true; e.st = e.st0 = 0.6; e.ga += rand(1.6, 3.2); sfx('charge'); } else smEnd(e, 1.5);
    }
  } else if (e.sk === 'erupt') {
    if (e.st <= 0) {
      e.marks.forEach(function (m) { burst(m.x, m.y, ['#ff50ff', '#2a0a48', '#ffffff'], 14, 80, true); rings.push({ x: m.x, y: m.y, r: 3, max: m.r * 1.4, life: 0.3, c: '#d050ff' }); });
      sfx('boom'); shake = Math.max(shake, 6); e.marks = []; smEnd(e, 1.3);
    }
  } else if (e.sk === 'clones') {
    if (e.st <= 0) {
      e.cs.forEach(function (p) {
        if (Q.clones.length >= 4) return;
        var c = qEnt(Q, 'shade', p.x, p.y); if (!c) return;
        c.hp = c.maxHp = Math.round(e.maxHp * 0.02); c.life = 14; c.dmg = Math.round(mh * SMV.clone); c.shT = rand(1, 2); c.smc = true; c.sc = 1.2;
        burst(p.x, p.y, ['#2a0a48', '#c060ff', '#ffffff'], 18, 70, true); Q.clones.push(c);
      });
      sfx('wave'); smEnd(e, 1.2);
    }
  } else if (e.sk === 'grasp') {
    if (e.st <= 0) {
      if (Math.hypot(player.x - e.gx, player.y - e.gy) < e.gr) { damagePlayer(mh * SMV.grasp * smDm(e)); smRoot = 0.55; addToast('The shadow grasps you!', '#ff90ff', 2); }
      burst(e.gx, e.gy, ['#2a0a48', '#c060ff'], 22, 90, true); rings.push({ x: e.gx, y: e.gy, r: e.gr, max: 6, life: 0.25, c: '#d050ff' }); sfx('boom'); shake = Math.max(shake, 5);
      smEnd(e, 1.2);
    }
  }
}
BOSSAI.shadowman = aiShadowMan;
function smDashLine(x0, y0, ux, uy, len, col, w) {
  var px = -uy, py = ux;
  b.fillStyle = col;
  for (var s = 0; s <= len; s += 4) for (var q = -1; q <= 1; q += 2) b.fillRect(Math.round(x0 + ux * s + px * w * q), Math.round(y0 + uy * s + py * w * q), 2, 2);
  for (var t = -w; t <= w; t += 3) b.fillRect(Math.round(x0 + ux * len + px * t), Math.round(y0 + uy * len + py * t), 2, 2);
}
function smGlow(Q, cx, cy) {
  var e = Q.sm; if (!e || e.dead) return;
  var x = e.x - cx, y = e.y - cy, bl = Math.floor(realT * 10) % 2, k;
  // aura + eyes
  dotCircle(x, y + 2, 14 + Math.sin(realT * 4) * 1.5, e.rage ? 'rgba(255,80,255,0.55)' : 'rgba(150,60,230,0.45)', 5, realT * (e.rage ? 1.6 : 0.8));
  var img = ENEMY_SPR.shadowman.r[0], hy = y - img.height * (e.sc || 1) * 0.22;
  b.fillStyle = '#ff60ff'; b.fillRect(Math.round(x - 3), Math.round(hy), 2, 1); b.fillRect(Math.round(x + 2), Math.round(hy), 2, 1);
  if (e.sk === 'dash' && e.ph === 'tele') { var u = 1 - e.st / (e.st0 || 1); smDashLine(x, y, e.ddx, e.ddy, 230, bl ? '#ff3050' : '#ffd0e0', 7 + u * 2); }
  if (e.sk === 'orbs') {
    var u2 = clamp(e.st / (e.st0 || 1), 0, 1); dotCircle(x, y, 14 + 30 * u2, bl ? '#ff60ff' : '#ffffff', 3, realT * 3);
    for (k = -3; k <= 3; k++) { var ga = e.ga + k * 0.12; b.fillStyle = '#b0ffb0'; b.fillRect(Math.round(x + Math.cos(ga) * 30), Math.round(y + Math.sin(ga) * 30), 2, 2); }
  }
  if (e.sk === 'erupt' && e.marks) e.marks.forEach(function (m) { var u3 = clamp(e.st / (e.st0 || 1), 0, 1); dotCircle(m.x - cx, m.y - cy, m.r, bl ? '#ff50ff' : '#ffffff', 3, 0); dotCircle(m.x - cx, m.y - cy, Math.max(2, m.r * u3), '#d050ff', 4, realT * 2); });
  if (e.sk === 'clones' && e.cs) e.cs.forEach(function (p) { if (bl) pcircle(p.x - cx, p.y - cy, 10, '#d050ff'); });
  if (e.sk === 'grasp') { var u4 = clamp(e.st / (e.st0 || 1), 0, 1); dotCircle(e.gx - cx, e.gy - cy, e.gr, bl ? '#ff3050' : '#ffd0e0', 3, 0); dotCircle(e.gx - cx, e.gy - cy, e.gr * (1 + 0.9 * u4), '#d050ff', 4, -realT * 2); }
  if (smRoot > 0) dotCircle(player.x - cx, player.y - cy, 8, '#d050ff', 3, realT * 6);
}
QT.shades = {
  start: function (Q, Z) { Q.w = 0; Q.wave = []; Q.gap = 1.5; Q.clones = []; Q.sm = null; Q.rit = 0; refreshShadeSprite(); },
  update: function (Q, Z, dt) {
    Q.wave = Q.wave.filter(function (e) { return !e.dead; }); Q.clones = Q.clones.filter(function (e) { return !e.dead; });
    if (Q.sm) {
      var B = Q.sm; if (B.dead) return;
      Q.clones.forEach(function (c) { c.shT -= dt; if (c.shT <= 0) { c.shT = rand(2.2, 3); fireEnemyShot(c, Math.atan2(player.y - c.y, player.x - c.x), 80, c.dmg, '#c080ff', 4); } });
      if (Math.hypot(B.x - player.x, B.y - player.y) > 200) qArrows.push({ x: B.x, y: B.y, c: '#d080ff' });
      if (B.en) Q.warn = 'ECLIPSE: it hits even harder now. Finish it!';
      return;
    }
    if (Q.rit > 0) {
      Q.rit -= dt;
      if (Math.random() < 0.8) { var a = Math.random() * 6.283; parts.push({ x: Q.rx + Math.cos(a) * 50, y: Q.ry + Math.sin(a) * 50, vx: -Math.cos(a) * 50, vy: -Math.sin(a) * 50, life: 1, max: 1, c: '#a040ff', glow: true }); }
      if (Q.rit <= 0) smSpawn(Q);
      return;
    }
    if (!Q.wave.length) {
      Q.gap -= dt;
      if (Q.gap <= 0) {
        if (Q.w < 3) {
          Q.w++; var n = 3 + Q.w * 2; Q.gap = 2.5;
          Q.wave = qRingSpawn(Q, ['shade'], n, player.x, player.y, 150, true);
          Q.wave.forEach(function (e) { e.hp *= 1 + Q.w * 0.35; e.maxHp = e.hp; e.shT = rand(1.5, 3); });
          banner = { text: 'SHADOW WAVE ' + Q.w + ' / 3', life: 2.2, big: true }; sfx('wave');
        } else {
          var p = smSpot(player.x, player.y, 130); Q.rx = p.x; Q.ry = p.y; Q.rit = 2.6;
          banner = { text: 'THE DARK REMEMBERS YOU...', life: 2.6, big: true }; sfx('charge'); shake = Math.max(shake, 4);
        }
      }
    }
    Q.wave.forEach(function (e) {
      e.shT = (e.shT || 2) - dt;
      if (e.shT <= 0) { e.shT = rand(2.4, 3.6); fireEnemyShot(e, Math.atan2(player.y - e.y, player.x - e.x), 85, e.dmg * 0.55, '#c080ff', 4); }
      if (Math.hypot(e.x - player.x, e.y - player.y) > 220) qArrows.push({ x: e.x, y: e.y, c: '#c080ff' });
    });
    if (qArrows.length > 3) qArrows.length = 3;
  },
  draw: function (Q, cx, cy, lights) { // the Shadow Man carries its own violet glow so it reads in the dark
    var e = Q.sm; if (!e || e.dead) return;
    lights.push({ x: e.x, y: e.y - 4, r: e.rage ? 40 : 32, tint: 'void' });
    if (e.sk === 'erupt' && e.marks) e.marks.forEach(function (m) { lights.push({ x: m.x, y: m.y, r: m.r + 6, tint: 'void', small: true }); });
  },
  glow: function (Q, cx, cy) {
    if (Q.rit > 0 && !Q.sm) { var u = Q.rit / 2.6; dotCircle(Q.rx - cx, Q.ry - cy, 8 + 40 * u, Math.floor(realT * 10) % 2 ? '#d050ff' : '#ffffff', 4, realT * 3); }
    smGlow(Q, cx, cy);
  },
  hud: function (Q) { return Q.sm ? 'Defeat THE SHADOW MAN: dodge every marked attack' : Q.rit > 0 ? 'The dark remembers you...' : Q.w ? 'Shadow wave ' + Q.w + ' / 3: ' + Q.wave.length + ' left' : 'Your shadows gather...'; }
};

// ---- the Shadow (unlocked by defeating the Shadow Man; demo mode does not unlock it)
CHARS.push({ id: 'shadow', name: 'Shadow', role: 'Umbral Duelist', weapon: 'crystal', trait: 'Umbral Step: speed +10%, crit +10%, 0.8 s longer immunity after a hit, -20 HP.', tr: { spd: 0.1, crit: 0.1, ivn: 0.8, hp: -20 }, hint: 'Defeat the Shadow Man — the you that stayed behind.' });
ACHV.push({ id: 'shadowman', name: 'Lights Out', desc: 'Defeat the Shadow Man — the you that stayed behind.' });
PLAYERS.shadow = (function () {
  var pal = { k: '#07030c', s: '#2c1a44', e: '#ff50ff', b: '#d0983c', f: '#1a0c2a', l: '#120a1e', H: '#1c0e30', h: '#3a1e5c', C: '#140a24', c: '#2a1446', m: '#ff50ff' };
  var top = ['...kkkkkk...', '..kHHHHHHk..', '.kHHhhhhHHk.', '.kHkkkkkkHk.', '..kssssssk..', '..ksesesesk.'.slice(0, 12), '...kssssk...', '..kCCCCCCk..', '.kCCccccCCk.', '.kCcmmmmcCk.', '.kCCccccCCk.', '..kccccccK..'.replace('K', 'k')];
  var legs = [['...kl..lk...', '...kf..fk...'], ['..kl....lk..', '..kf....fk..'], ['....kllk....', '....kffk....']];
  return withVariants(legs.map(function (lg) { return sprite(top.concat(lg), pal); }));
})();
function v20ShadowArt() { // Blender art for the Shadow: Wick's frames, cast in shadow (no atlas slices of its own)
  var W = PA.wick; if (!W) return;
  function tf(set) { var fr = set.frames.map(function (f) { return smTint(f, 0.82, '#14062a'); }); return withVariants(fr); }
  PA.shadow = PA.shadow || { idle: tf(W.idle), walk: tf(W.walk), hurt: tf(W.hurt), death: tf(W.death), fi: W.fi, fw: W.fw, fd: W.fd, nd: W.nd, por: W.por ? smTint(W.por, 0.82, '#14062a') : null };
  artSet(PLAYERS, 'shadow', PA.shadow.walk);
}
function v20ShadowDown(e) {
  var was = !!unlocks.shadow;
  award('shadowman'); unlockChar('shadow');
  addToast(was ? 'You duel the dark again — and win.' : 'You did not outrun the dark. You taught it your stance. NEW: SHADOW', '#e0a0ff', 8.5);
  banner = { text: 'THE SHADOW MAN FALLS', life: 3.4, big: true };
  for (var g = 0; g < 10; g++) dropShard(e.x + rand(-16, 16), e.y + rand(-16, 16), 8);
}

// ---- test hooks
window.GlowCave.v20 = {
  V20: V20, SMV: SMV,
  sm: function () { var Q = qActive, e = Q && Q.sm; if (!e) return null; return { hp: Math.round(e.hp), max: Math.round(e.maxHp), sk: e.sk, ph: e.ph, st: e.st, rage: e.rage, en: e.en, age: +e.age.toFixed(1), x: e.x, y: e.y, ddx: e.ddx, ddy: e.ddy, marks: e.marks ? e.marks.slice() : [], gx: e.gx, gy: e.gy, gr: e.gr, ga: e.ga, dead: e.dead, clones: Q.clones.length }; },
  smNow: function () { var Q = qActive; if (!Q || Q.type !== 'shades') return false; Q.wave.forEach(function (e) { e.dead = true; }); Q.wave = []; Q.w = 3; Q.gap = 0; Q.rit = 0; var p = smSpot(player.x, player.y, 130); Q.rx = p.x; Q.ry = p.y; smSpawn(Q); return true; },
  smHp: smHp,
  setLevel: function (n) { level = n; },
  setMax: function (n) { player.maxHp = n; player.hp = n; },
  root: function () { return smRoot; },
  isUnlocked: isUnlocked,
  // run the world without rendering. bot: 'dodge' (speed-legal dodge-and-kite), 'still' (stand still) or null. Level-ups are skipped.
  sim: function (sec, bot) {
    var n = Math.round(sec * 60), out = { hits: 0, taken0: stats.taken }, solo = bot === 'solo' || bot === 'still-solo';
    for (var i = 0; i < n; i++) {
      if (state === 'levelup') { setState('play'); pending = 0; }
      if (state !== 'play') break;
      pending = 0;
      if (solo) for (var j = 0; j < enemies.length; j++) { var o = enemies[j]; if (!o.dead && !o.isBoss && !o.smc && !o.q) o.dead = true; }
      if ((bot === 'dodge' || bot === 'solo') && smRoot <= 0) v20Bot(1 / 60 * SIM);
      update(1 / 60);
    }
    out.taken = stats.taken - out.taken0; out.state = state; out.hp = player.hp; return out;
  }
};
function v20Bot(dt) { // test-only: speed-legal "look before you step" dodger. Scores 16 directions 0.25 s ahead.
  var Q = qActive, e = Q && Q.sm && !Q.sm.dead ? Q.sm : null, spd = speedP(), best = null, bs = 1e9, k, i;
  var Zc = Q ? ZONES[Q.k] : null;
  for (i = -1; i < 16; i++) {
    var ux = i < 0 ? 0 : Math.cos(i / 16 * 6.2832), uy = i < 0 ? 0 : Math.sin(i / 16 * 6.2832), L = spd * 0.45 * SIM;
    var cx2 = player.x + ux * L, cy2 = player.y + uy * L, sc = 0;
    if (!walkable(cx2, cy2) || !walkable(player.x + ux * L * 0.5, player.y + uy * L * 0.5)) continue;
    for (k = 0; k < eprojs.length; k++) {
      var p = eprojs[k];
      if (p.pool) { if (p.dmg > 0 && Math.hypot(cx2 - p.x, cy2 - p.y) < p.r + 8) sc += p.dmg; continue; }
      for (var t = 0.1; t <= 0.5; t += 0.2) { var fx = p.x + p.vx * t * SIM, fy = p.y + p.vy * t * SIM, qx = player.x + ux * spd * t * SIM, qy = player.y + uy * spd * t * SIM; if (Math.hypot(qx - fx, qy - fy) < 9) { sc += p.dmg; break; } }
    }
    if (e) {
      var db = Math.hypot(cx2 - e.x, cy2 - e.y);
      if (e.sk === 'dash') { var ax = e.x, ay = e.y; if (segD(cx2, cy2, ax, ay, ax + e.ddx * 240, ay + e.ddy * 240) < 17) sc += 200; }
      if (e.sk === 'grasp' && Math.hypot(cx2 - e.gx, cy2 - e.gy) < e.gr + 10) sc += 200;
      if (db < 24) sc += 40;
      sc += Math.abs(db - 48) * 0.25;
    }
    query(cx2, cy2, 12, function (o) { if (!o.isBoss) sc += 15; });
    if (Zc) { var dz = Math.hypot(cx2 - Zc.cx, cy2 - Zc.cy); if (dz > 380) sc += (dz - 380) * 0.5; }
    if (i < 0) sc += 2;
    if (V20.bd && i >= 0) sc -= 3 * Math.max(0, ux * V20.bd[0] + uy * V20.bd[1]); // keep going the same way (no dithering)
    if (V20.dbg) V20.dbg.push([i, Math.round(sc)]);
    if (sc < bs) { bs = sc; best = [ux, uy]; }
  }
  if (!best || (!best[0] && !best[1])) { player.vx = 0; player.vy = 0; return; }
  var nx = player.x + best[0] * spd * dt, ny = player.y + best[1] * spd * dt;
  if (walkable(nx, ny)) { player.x = nx; player.y = ny; }
  player.vx = best[0] * spd; player.vy = best[1] * spd; V20.bd = best;
}
/* end v20 */
})();
