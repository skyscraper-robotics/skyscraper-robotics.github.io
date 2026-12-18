/* Skyscraper project site: floor-indicator nav, reveal-on-scroll, demo video,
   state-machine stepper, and the hero tower animation (a small isometric
   renderer that replays the robot's build and push demolition). */
(function () {
  'use strict';
  document.documentElement.classList.add('js');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var pad2 = function (n) { return String(n).padStart(2, '0'); };

  /* ───────────── Floor indicator rail ───────────── */
  function initRail() {
    var floors = [].slice.call(document.querySelectorAll('[data-floor]'));
    if (!floors.length) return;
    var rail = document.createElement('nav');
    rail.className = 'rail';
    rail.setAttribute('aria-label', 'Sections');
    var readout = document.createElement('div');
    readout.className = 'rail-readout';
    var ol = document.createElement('ol');
    floors.forEach(function (f, i) {
      var li = document.createElement('li');
      if (i % 2) li.classList.add('odd');
      var a = document.createElement('a');
      a.href = '#' + f.id;
      a.setAttribute('aria-label', 'Floor ' + (i + 1) + ': ' + f.dataset.floor);
      a.innerHTML = '<span class="blk"></span><span class="lbl">' + pad2(i + 1) + ' · ' + f.dataset.floor + '</span>';
      li.appendChild(a);
      ol.appendChild(li);
    });
    rail.appendChild(readout);
    rail.appendChild(ol);
    document.body.appendChild(rail);
    var items = [].slice.call(ol.children);
    var ticking = false;
    function update() {
      ticking = false;
      var line = window.innerHeight * 0.4, cur = -1;
      floors.forEach(function (f, i) { if (f.getBoundingClientRect().top <= line) cur = i; });
      items.forEach(function (li, i) {
        li.classList.toggle('built', i <= cur);
        li.classList.toggle('current', i === cur);
      });
      readout.innerHTML = cur < 0 ? '<b>G</b>LOBBY' : '<b>' + pad2(cur + 1) + '</b>/ ' + pad2(floors.length);
      var under = document.elementFromPoint(6, window.innerHeight / 2);
      rail.classList.toggle('on-dark', !!(under && under.closest('.hero, .subhero, .floor.dark, .floor.night, .foot')));
    }
    function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    update();
  }

  /* ───────────── Reveal on scroll ───────────── */
  function initReveal() {
    var els = document.querySelectorAll('.rv');
    if (reduce || !('IntersectionObserver' in window)) {
      els.forEach(function (e) { e.classList.add('in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    els.forEach(function (e) { io.observe(e); });
  }

  /* ───────────── Demo video (YouTube id in data-youtube) ───────────── */
  function initVideo() {
    var v = document.getElementById('demo-video');
    if (!v) return;
    var btns = Array.prototype.slice.call(document.querySelectorAll('.chapters button[data-t]'));
    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        v.currentTime = parseFloat(b.getAttribute('data-t')) || 0;
        var p = v.play();
        if (p && p.catch) p.catch(function () {});
      });
    });
    v.addEventListener('timeupdate', function () {
      var cur = null;
      btns.forEach(function (b) { if (v.currentTime + 0.05 >= parseFloat(b.getAttribute('data-t'))) cur = b; });
      btns.forEach(function (b) { b.classList.toggle('on', b === cur && !v.paused); });
    });
    v.addEventListener('pause', function () { btns.forEach(function (b) { b.classList.remove('on'); }); });
  }


  /* ───────────── State machine stepper (stack page) ───────────── */
  function initStepper() {
    document.querySelectorAll('[data-stepper]').forEach(function (root) {
      var tabs = [].slice.call(root.querySelectorAll('[role="tab"]'));
      var panels = tabs.map(function (t) { return document.getElementById(t.getAttribute('aria-controls')); });
      function select(i, focus) {
        tabs.forEach(function (t, j) {
          var on = i === j;
          t.setAttribute('aria-selected', on ? 'true' : 'false');
          t.tabIndex = on ? 0 : -1;
          panels[j].hidden = !on;
        });
        if (focus) tabs[i].focus();
      }
      tabs.forEach(function (t, i) {
        t.addEventListener('click', function () { select(i); });
        t.addEventListener('keydown', function (e) {
          if (e.key === 'ArrowRight') { e.preventDefault(); select((i + 1) % tabs.length, true); }
          if (e.key === 'ArrowLeft') { e.preventDefault(); select((i - 1 + tabs.length) % tabs.length, true); }
        });
      });
      select(0);
    });
  }

  /* ───────────── Hero tower ───────────── */
  function initTower() {
    var svg = document.getElementById('tower-svg');
    if (!svg) return;
    var NS = 'http://www.w3.org/2000/svg';
    var hudState = document.getElementById('hud-state');
    var hudCount = document.getElementById('hud-count');
    var hudLayer = document.getElementById('hud-layer');
    var btn = document.getElementById('tower-btn');

    // Real geometry (mm), from skyscraper_common/config.py
    var BL = 75, BW = 25, BH = 14, OFF = (BW + 25) / 2, N = 16;
    var TRAVEL = 150;              // carried block center during lateral moves (clears 8 layers)
    var OPEN = 32.5;               // gripper opening
    var FLOOR = 185;               // half size of the drawn table patch
    var C30 = Math.cos(Math.PI / 6);
    var VIEW = [1, 1, 1];          // direction toward the viewer for this projection
    var LIGHT = norm([0.15, 0.55, 0.82]);
    var PAL = {
      red: ['#5a1915', '#d6705f'],
      green: ['#29563c', '#8cd5a7'],
      grip: ['#1c1e24', '#7a7e89'],
      rod: ['#22242b', '#5d616c']
    };

    function norm(v) { var l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; }
    function proj(x, y, z) { return [(x - y) * C30, (x + y) * 0.5 - z]; }
    function lerp(a, b, t) { return a + (b - a) * t; }
    function hex(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
    function mix(a, b, t) {
      var A = hex(a), B = hex(b);
      return 'rgb(' + Math.round(lerp(A[0], B[0], t)) + ',' + Math.round(lerp(A[1], B[1], t)) + ',' + Math.round(lerp(A[2], B[2], t)) + ')';
    }
    function el(name, attrs, parent) {
      var e = document.createElementNS(NS, name);
      for (var k in attrs) e.setAttribute(k, attrs[k]);
      if (parent) parent.appendChild(e);
      return e;
    }
    function pts(list) { return list.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' '); }
    function wrapHalfPi(a) { while (a >= Math.PI / 2) a -= Math.PI; while (a < -Math.PI / 2) a += Math.PI; return a; }
    function nearYaw(cur, target) { return cur + wrapHalfPi(target - cur); } // shorter of the two grasps 180° apart

    // Seeded RNG so the scatter looks the same on every visit
    var seed = 106206;
    function rnd() {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    }

    /* scene layers */
    var gFloor = el('g', {}, svg);
    var gScene = el('g', {}, svg);

    // table grid
    var step = FLOOR * 2 / 8;
    for (var i = 0; i <= 8; i++) {
      var c = -FLOOR + i * step;
      var a = proj(c, -FLOOR, 0), b = proj(c, FLOOR, 0);
      el('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: '#262830', 'stroke-width': 1 }, gFloor);
      a = proj(-FLOOR, c, 0); b = proj(FLOOR, c, 0);
      el('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: '#262830', 'stroke-width': 1 }, gFloor);
    }
    // purple tape cross marking the tower base
    [[1, 1], [1, -1]].forEach(function (d) {
      var L = 118, w = 5, ux = d[0] / Math.SQRT2, uy = d[1] / Math.SQRT2, nx = -uy * w, ny = ux * w;
      el('polygon', {
        points: pts([proj(-ux * L + nx, -uy * L + ny, 0), proj(ux * L + nx, uy * L + ny, 0), proj(ux * L - nx, uy * L - ny, 0), proj(-ux * L - nx, -uy * L - ny, 0)]),
        fill: '#7b4fc4'
      }, gFloor);
    });
    // tower_frame axes
    (function () {
      var o = [-150, 150, 0], len = 42;
      var O = proj(o[0], o[1], o[2]);
      [[[len, 0, 0], '#d0574a'], [[0, len, 0], '#6fbf8b'], [[0, 0, len], '#6f9fd6']].forEach(function (ax) {
        var P = proj(o[0] + ax[0][0], o[1] + ax[0][1], o[2] + ax[0][2]);
        el('line', { x1: O[0], y1: O[1], x2: P[0], y2: P[1], stroke: ax[1], 'stroke-width': 1.6 }, gFloor);
        el('circle', { cx: P[0], cy: P[1], r: 2.2, fill: ax[1] }, gFloor);
      });
      var t = el('text', { x: O[0] - 26, y: O[1] + 20, fill: '#7d808b', 'font-family': 'IBM Plex Mono, monospace', 'font-size': 12 }, gFloor);
      t.textContent = 'tower_frame';
    })();

    /* boxes */
    var CORNER_FACES = [[1, 3, 7, 5], [0, 4, 6, 2], [2, 6, 7, 3], [0, 1, 5, 4], [4, 5, 7, 6], [0, 2, 3, 1]];
    var FACE_N = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    function makeBox(L, W, H, pal) {
      var g = el('g', {}, gScene);
      var polys = [0, 1, 2].map(function () {
        return el('polygon', { stroke: '#101116', 'stroke-width': 0.8, 'stroke-opacity': 0.65, 'stroke-linejoin': 'round' }, g);
      });
      return { L: L, W: W, H: H, pal: pal, g: g, polys: polys, x: 0, y: 0, z: 0, yaw: 0, tilt: 0, key: 0, hidden: false };
    }
    function drawBox(b) {
      if (b.hidden) { b.g.style.display = 'none'; return; }
      b.g.style.display = '';
      var cy = Math.cos(b.yaw), sy = Math.sin(b.yaw), ct = Math.cos(b.tilt), st = Math.sin(b.tilt);
      function rot(v) { // R = Rz(yaw) · Rx(tilt)
        var y1 = v[1] * ct - v[2] * st, z1 = v[1] * st + v[2] * ct;
        return [v[0] * cy - y1 * sy, v[0] * sy + y1 * cy, z1];
      }
      var C = [], zmin = Infinity;
      for (var i = 0; i < 8; i++) {
        var w = rot([(i & 1 ? 0.5 : -0.5) * b.L, (i & 2 ? 0.5 : -0.5) * b.W, (i & 4 ? 0.5 : -0.5) * b.H]);
        var p = [b.x + w[0], b.y + w[1], b.z + w[2]];
        zmin = Math.min(zmin, p[2]);
        C.push(p);
      }
      b.zmin = zmin;
      var used = 0;
      for (var f = 0; f < 6 && used < 3; f++) {
        var n = rot(FACE_N[f]);
        if (n[0] * VIEW[0] + n[1] * VIEW[1] + n[2] * VIEW[2] <= 1e-6) continue;
        var lit = Math.max(0, Math.min(1, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]));
        var poly = b.polys[used++];
        poly.setAttribute('points', pts(CORNER_FACES[f].map(function (k) { return proj(C[k][0], C[k][1], C[k][2]); })));
        poly.setAttribute('fill', mix(b.pal[0], b.pal[1], 0.12 + 0.88 * lit));
        poly.style.display = '';
      }
      for (; used < 3; used++) b.polys[used].style.display = 'none';
    }

    // the 16 blocks: layer colors alternate red / green, as in LAYER_COLORS
    var blocks = [];
    for (var s = 0; s < N; s++) {
      var color = ((s >> 1) % 2) ? 'green' : 'red';
      var bl = makeBox(BL, BW, BH, PAL[color]);
      bl.color = color;
      bl.z = BH / 2;
      blocks.push(bl);
    }
    function slotPose(s) {
      var L = s >> 1, k = s & 1, z = BH * L + BH / 2;
      // slot 0 sits on the -y side of even layers and the +x side of odd layers
      return (L % 2 === 0) ? { x: 0, y: k ? OFF : -OFF, z: z, yaw: 0 } : { x: k ? -OFF : OFF, y: 0, z: z, yaw: Math.PI / 2 };
    }

    // scatter: non-overlapping, outside the tower exclusion zone
    function overlap(a, b, m) {
      var axes = [a.yaw, a.yaw + Math.PI / 2, b.yaw, b.yaw + Math.PI / 2];
      for (var i = 0; i < 4; i++) {
        var ux = Math.cos(axes[i]), uy = Math.sin(axes[i]);
        var r = function (q) { return (BL / 2 + m) * Math.abs(Math.cos(q.yaw - axes[i])) + (BW / 2 + m) * Math.abs(Math.sin(q.yaw - axes[i])); };
        if (Math.abs((a.x - b.x) * ux + (a.y - b.y) * uy) >= r(a) + r(b)) return false;
      }
      return true;
    }
    // Overlap as drawn: in this projection a box's top face looks like its footprint
    // moved by (-BH, -BH), so two flat blocks look apart only if their footprints,
    // swept along that shift, stay apart.
    function visOverlap(a, b, m) {
      for (var d = -1; d <= 1.001; d += 0.25) {
        if (overlap(a, { x: b.x + d * BH, y: b.y + d * BH, yaw: b.yaw }, m)) return true;
      }
      return false;
    }
    // Loose blocks lie flat on the table, outside the tower's 12 cm exclusion radius
    // (TOWER_EXCLUSION_RADIUS), clear of the axes label, inside the frame, and apart as
    // drawn, so no block ever looks stacked on another: the robot only picks flat blocks.
    var EXCL = 120, LAB = 95, EDGE = 255, ROOM = 175, GAP = 3;
    function keepIn(b) {
      var r = Math.hypot(b.x, b.y);
      if (r < EXCL) { if (r < 1) { b.x = EXCL * 0.7; b.y = -EXCL * 0.7; } else { b.x *= EXCL / r; b.y *= EXCL / r; } }
      var lx = b.x + 125, ly = b.y - 160, lr = Math.hypot(lx, ly); // centre of the axes label text
      if (lr < LAB) { var lk = LAB / (lr || 1); b.x = -125 + lx * lk; b.y = 160 + ly * lk; }
      var sd = b.x - b.y;
      if (Math.abs(sd) > EDGE) { var sh = (sd - Math.sign(sd) * EDGE) / 2; b.x -= sh; b.y += sh; }
      if (b.x + b.y > EDGE) { var e = (b.x + b.y - EDGE) / 2; b.x -= e; b.y -= e; }
      b.x = Math.max(-ROOM, Math.min(ROOM, b.x));
      b.y = Math.max(-ROOM, Math.min(ROOM, b.y));
    }
    // push overlapping loose blocks apart; blocks still on the tape (layer 0) stay put
    function spread() {
      var loose = blocks.filter(function (b) { return b.layer !== 0; });
      for (var it = 0; it < 2000; it++) {
        var hit = false;
        for (var i = 0; i < N; i++) for (var j = i + 1; j < N; j++) {
          var a = blocks[i], b = blocks[j], aFix = a.layer === 0, bFix = b.layer === 0;
          if ((aFix && bFix) || !visOverlap(a, b, GAP)) continue;
          hit = true;
          var dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, st = 2;
          dx /= d; dy /= d;
          if (!aFix) { a.x -= dx * st * (bFix ? 2 : 1); a.y -= dy * st * (bFix ? 2 : 1); }
          if (!bFix) { b.x += dx * st * (aFix ? 2 : 1); b.y += dy * st * (aFix ? 2 : 1); }
        }
        if (!hit) return true;
        loose.forEach(keepIn);
        if (it % 300 === 299) { // still stuck: turn the stuck blocks
          loose.forEach(function (b) {
            if (blocks.some(function (o) { return o !== b && visOverlap(o, b, GAP); })) b.yaw = (rnd() - 0.5) * Math.PI;
          });
        }
      }
      if (window.console) console.warn('spread: blocks still overlap');
      return false;
    }
    function scatter() {
      blocks.forEach(function (b) {
        b.x = (rnd() * 2 - 1) * ROOM; b.y = (rnd() * 2 - 1) * ROOM; b.yaw = (rnd() - 0.5) * Math.PI;
        b.z = BH / 2; b.tilt = 0; b.placed = false; b.layer = -1;
        keepIn(b);
      });
      spread();
    }

    // gripper: two fingers, palm, wrist rod
    var FT = 6, FH = 30;
    var grip = {
      x: 60, y: -150, z: 200, yaw: 0, open: OPEN + 4, carry: null,
      fa: makeBox(14, FT, FH, PAL.grip), fb: makeBox(14, FT, FH, PAL.grip),
      palm: makeBox(22, 60, 12, PAL.grip), rod: makeBox(16, 16, 420, PAL.rod)
    };
    function placeGripper() {
      var G = grip, ux = -Math.sin(G.yaw), uy = Math.cos(G.yaw), d = G.open / 2 + FT / 2;
      if (G.carry) { G.carry.x = G.x; G.carry.y = G.y; G.carry.z = G.z; G.carry.yaw = G.yaw; G.carry.tilt = 0; }
      [[G.fa, 1], [G.fb, -1]].forEach(function (f) {
        var b = f[0];
        b.x = G.x + ux * d * f[1]; b.y = G.y + uy * d * f[1]; b.z = G.z + FH / 2; b.yaw = G.yaw;
      });
      G.palm.W = G.open + 2 * FT + 10;
      G.palm.x = G.x; G.palm.y = G.y; G.palm.z = G.z + FH + 6; G.palm.yaw = G.yaw;
      G.rod.x = G.x; G.rod.y = G.y; G.rod.z = G.z + FH + 12 + 210; G.rod.yaw = G.yaw;
    }

    function render() {
      placeGripper();
      blocks.forEach(drawBox);
      [grip.fa, grip.fb, grip.palm, grip.rod].forEach(drawBox);
      blocks.forEach(function (b) { b.key = b.x + b.y + 5 * b.zmin; });
      // gripper parts sort around what they hold (or around the fingertip point)
      var base = grip.carry ? grip.carry.key : grip.x + grip.y + 5 * (grip.z - BH / 2);
      var faFar = (grip.fa.x + grip.fa.y) < (grip.fb.x + grip.fb.y);
      grip.fa.key = base + (faFar ? -0.3 : 0.3);
      grip.fb.key = base + (faFar ? 0.3 : -0.3);
      grip.palm.key = base + 0.4;
      grip.rod.key = base + 0.5;
      var all = blocks.concat([grip.fa, grip.fb, grip.palm, grip.rod]);
      all.sort(function (a, b) { return a.key - b.key; });
      all.forEach(function (b) { gScene.appendChild(b.g); });
    }

    /* timing */
    var instant = reduce, SPEED = 0.62;
    var ease = function (t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; };
    var linear = function (t) { return t; };
    function tween(ms, fn, e) {
      e = e || ease;
      return new Promise(function (res) {
        if (instant) { fn(1); render(); return res(); }
        var t0 = performance.now();
        function f(now) {
          var t = instant ? 1 : Math.min(1, (now - t0) / (ms * SPEED));
          fn(e(t)); render();
          if (t < 1) requestAnimationFrame(f); else res();
        }
        requestAnimationFrame(f);
      });
    }
    function moveG(to, ms, e) {
      var from = {};
      for (var k in to) from[k] = grip[k];
      return tween(ms, function (t) { for (var k in to) grip[k] = lerp(from[k], to[k], t); }, e);
    }
    function wait(ms) { return tween(ms, function () {}); }

    /* HUD */
    var placedCount = 0;
    function hud(state, note) {
      hudState.innerHTML = state + (note ? ' <em>· ' + note + '</em>' : '');
    }
    function counts() {
      hudCount.textContent = 'block ' + placedCount + '/16';
      hudLayer.textContent = 'layer ' + Math.ceil(placedCount / 2) + '/8';
    }
    function setBtn(label, enabled, action) {
      btn.textContent = label;
      btn.disabled = !enabled;
      btn.onclick = action;
    }

    /* build: pick each slot's color, closest first, the way the orchestrator does */
    async function build() {
      setBtn('Skip ahead', true, function () { instant = true; });
      placedCount = 0;
      var occupied = {};
      // blocks still sitting in their slot (e.g. layer 1 after a push) count as placed
      for (var s = 0; s < N; s++) {
        var p = slotPose(s);
        var hit = blocks.find(function (b) {
          return !b.placed && b.color === (((s >> 1) % 2) ? 'green' : 'red') && Math.hypot(b.x - p.x, b.y - p.y) < 3 && Math.abs(b.z - p.z) < 2 &&
            Math.abs(wrapHalfPi(b.yaw - p.yaw)) < 0.05;
        });
        if (hit && (s < 2 || occupied[s - 2])) { hit.placed = true; occupied[s] = true; placedCount++; } else break;
      }
      counts();
      for (s = 0; s < N; s++) {
        if (occupied[s]) continue;
        var want = ((s >> 1) % 2) ? 'green' : 'red';
        var b = blocks.filter(function (q) { return !q.placed && q.color === want; })
          .sort(function (q1, q2) { return Math.hypot(q1.x - grip.x, q1.y - grip.y) - Math.hypot(q2.x - grip.x, q2.y - grip.y); })[0];
        if (!b) break;
        hud('TRAVEL', 'RRTConnect above the tower');
        await moveG({ x: b.x, y: b.y, z: TRAVEL, yaw: nearYaw(grip.yaw, b.yaw), open: OPEN + 4 }, 520);
        hud('CLOSE-UP', 'camera over the block, re-measure');
        await wait(140);
        hud('PICK', 'straight down to half block height');
        await moveG({ z: b.z }, 260);
        await moveG({ open: BW }, 90);
        grip.carry = b; b.tilt = 0;
        await moveG({ z: TRAVEL }, 240);
        var p2 = slotPose(s);
        hud('RELOCATE', 'find placed blocks, solve center + yaw');
        await moveG({ x: p2.x, y: p2.y, yaw: nearYaw(grip.yaw, p2.yaw) }, 520);
        hud('PLACE', 'straight down, release 4 mm up');
        await moveG({ z: p2.z + 50 }, 180);
        await moveG({ z: p2.z + 0.5 }, 420, linear);
        grip.carry = null; b.placed = true; b.x = p2.x; b.y = p2.y; b.z = p2.z; b.yaw = p2.yaw; b.tilt = 0;
        await moveG({ open: OPEN + 4 }, 80);
        placedCount++; counts();
        hud('VERIFY', 'height map of the top layer');
        await moveG({ z: Math.max(TRAVEL, p2.z + 60) }, 200);
      }
      hud('BUILD_DONE', placedCount + ' blocks, ' + Math.ceil(placedCount / 2) + ' layers');
      await moveG({ x: 60, y: -150, z: 200, yaw: 0 }, 520);
      instant = reduce;
      render();
      setBtn('Knock it down', true, demolish);
    }

    /* demolition: closed gripper sweeps through layer 2 at 10% speed */
    async function demolish() {
      setBtn('Pushing…', false, null);
      hud('DEMOLISH', 'close gripper, go 16 cm before the tower');
      await moveG({ open: 4 }, 120);
      await moveG({ x: -160, y: 0, z: TRAVEL, yaw: Math.PI / 2 }, 600);
      hud('DEMOLISH', 'descend to the middle of layer 2');
      await moveG({ z: 21 }, 380);
      hud('PUSH', 'sweep 30 cm at 10% speed');
      await runPush();
      // every loose block ends flat on the table, apart from the others and clear of
      // the tower: the robot only picks blocks lying flat (TOWER_EXCLUSION_RADIUS 12 cm)
      var from = blocks.map(function (b) { return [b.x, b.y, b.z, b.tilt, b.yaw]; });
      blocks.forEach(function (b) { if (b.layer !== 0) { b.z = BH / 2; b.tilt = 0; keepIn(b); } });
      spread();
      var to = blocks.map(function (b) { return [b.x, b.y, b.z, b.tilt, b.yaw]; });
      await tween(420, function (t) {
        blocks.forEach(function (b, i) {
          b.x = lerp(from[i][0], to[i][0], t); b.y = lerp(from[i][1], to[i][1], t);
          b.z = lerp(from[i][2], to[i][2], t); b.tilt = lerp(from[i][3], to[i][3], t);
          b.yaw = lerp(from[i][4], to[i][4], t);
        });
      });
      hud('LIFT', 'look again');
      await moveG({ z: TRAVEL }, 300);
      var inside = blocks.filter(function (b) { return Math.hypot(b.x, b.y) <= 300; }).length;
      hud('DEMOLISH_DONE', inside + '/16 blocks within 30 cm');
      // the bottom layer stays on the tape: the push goes through layer 2
      placedCount = blocks.filter(function (b) { return b.layer === 0; }).length;
      counts();
      blocks.forEach(function (b) { b.placed = false; });
      await moveG({ x: 60, y: -150, z: 200, yaw: 0, open: OPEN + 4 }, 520);
      setBtn('Build it again', true, build);
    }

    function runPush() {
      var GRAV = 2600, PUSH_V = 125, X0 = -160, X1 = 140, FRONT = 9;
      var dyn = [], kin = [], toppled = false;
      blocks.forEach(function (b) {
        b.vx = b.vy = b.vz = b.wt = b.wy = 0; b.delay = 0; b.rest = false;
        var L = Math.round((b.z - BH / 2) / BH);
        b.layer = L;
        if (L === 1) kin.push(b);
      });
      kin.sort(function (a, b) { return b.x - a.x; }); // leading block first
      function support(b) { // layer 0 never moves: it is below the fingers
        return (Math.abs(b.x) < BL / 2 && Math.abs(b.y) < BL / 2) ? BH : 0;
      }
      function halfZ(b) { return Math.abs(Math.cos(b.tilt)) * BH / 2 + Math.abs(Math.sin(b.tilt)) * BW / 2; }
      function step(dt) {
        grip.x = Math.min(X1, grip.x + PUSH_V * dt);
        var front = grip.x + FRONT;
        // layer 2 blocks ride the fingers until they leave layer 1's support
        for (var i = kin.length - 1; i >= 0; i--) {
          var b = kin[i], ahead = i === kin.length - 1 ? front : kin[i + 1].x + BW / 2;
          if (ahead > b.x - BW / 2) b.x = ahead + BW / 2;
          if (b.x > BL / 2 + 6) {
            b.vx = PUSH_V + 30; b.wt = 2.2; dyn.push(b); kin.splice(i, 1);
          }
        }
        if (!toppled && front > -BL / 2 + 14) {
          toppled = true;
          blocks.forEach(function (b) {
            if (b.layer < 2) return;
            b.delay = (b.layer - 2) * 0.03 + rnd() * 0.05;
            b.vx = 120 + 30 * b.layer + rnd() * 120;
            b.vy = (b.y > 0 ? 1 : b.y < 0 ? -1 : (rnd() < 0.5 ? -1 : 1)) * (40 + rnd() * 110) + b.x * 1.5;
            b.vz = 30 + rnd() * 70;
            b.wt = (rnd() < 0.5 ? -1 : 1) * (3 + rnd() * 4);
            b.wy = (rnd() - 0.5) * 3;
            dyn.push(b);
          });
        }
        var moving = false;
        dyn.forEach(function (b) {
          if (b.rest) return;
          if (b.delay > 0) { b.delay -= dt; moving = true; return; }
          b.vz -= GRAV * dt;
          b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
          b.tilt += b.wt * dt; b.yaw += b.wy * dt;
          // the sweeping fingers keep shoving anything low in their path
          if (b.z < 40 && Math.abs(b.y - grip.y) < 40 && front > b.x - 12 && grip.x < X1) { b.x = front + 12; b.vx = Math.max(b.vx, PUSH_V); }
          var floor = support(b), h = halfZ(b);
          if (b.z - h <= floor) {
            b.z = floor + h;
            b.vz = b.vz < -260 ? -b.vz * 0.22 : 0;
            b.vx *= 0.86; b.vy *= 0.86; b.wy *= 0.8; b.wt *= 0.6;
            var target = Math.round(b.tilt / Math.PI) * Math.PI;
            b.tilt += (target - b.tilt) * Math.min(1, dt * 12);
            if (Math.hypot(b.vx, b.vy) < 6 && Math.abs(b.vz) < 1 && Math.abs(b.tilt - target) < 0.01) {
              b.tilt = 0; b.z = floor + BH / 2; b.rest = true;
            }
          }
          if (Math.abs(b.x) > FLOOR - 20) { b.x = Math.sign(b.x) * (FLOOR - 20); b.vx *= -0.2; }
          if (Math.abs(b.y) > FLOOR - 20) { b.y = Math.sign(b.y) * (FLOOR - 20); b.vy *= -0.2; }
          if (b.x + b.y > 260) { var ex = (b.x + b.y - 260) / 2; b.x -= ex; b.y -= ex; b.vx *= -0.2; b.vy *= -0.2; }
          moving = true;
        });
        return moving || kin.length > 0 || grip.x < X1 || !toppled;
      }
      return new Promise(function (res) {
        if (instant) {
          for (var k = 0; k < 120 * 12 && step(1 / 120); k++) {}
          render(); return res();
        }
        var last = performance.now(), t0 = last;
        function f(now) {
          var dt = Math.min(0.033, (now - last) / 1000); last = now;
          var more = step(dt / 2) | step(dt / 2);
          if (now - t0 > 9000) { // safety: never animate forever
            blocks.forEach(function (b) { b.rest = true; b.tilt = 0; b.z = support(b) + BH / 2; });
            kin.length = 0; more = false;
          }
          render();
          if (more) requestAnimationFrame(f); else res();
        }
        requestAnimationFrame(f);
      });
    }

    scatter();
    render();
    counts();
    hud('OBSERVE', 'far look from the observe pose');
    setBtn('Start build', true, function () { go(); });

    var started = false;
    function go() { if (!started) { started = true; build(); } }
    if (reduce) { go(); return; }
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (en) {
        if (en[0].isIntersecting) { setTimeout(go, 700); io.disconnect(); }
      }, { threshold: 0.4 });
      io.observe(svg);
    } else { setTimeout(go, 700); }
  }

  function boot() { initRail(); initReveal(); initVideo(); initStepper(); initTower(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
