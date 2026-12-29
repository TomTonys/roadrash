/* 暴力摩托 · Canvas 绘制（只读 state；仅写 state.camera 的 z/x/y） */
(function (root) {
  'use strict';
  var RR = root.RR = root.RR || {};
  var TH = {
    coast: { sky: ['#2f6fd0', '#4a90e2', '#7fc0f2', '#c7e6f7', '#ffe9a3'], far1: '#6f9ec9', far2: '#3f6c8f', gA: '#2f7a3e', gB: '#276a35', prop: 'palm' },
    canyon: { sky: ['#2b1e4d', '#6b2f6e', '#c34a5a', '#f0803c', '#ffd166'], far1: '#8a3a52', far2: '#4a1f38', gA: '#a4672f', gB: '#8a5526', prop: 'rock' },
    city: { sky: ['#070a1e', '#101736', '#1b2a5c', '#27306b', '#3a2f6e'], far1: '#1a2244', far2: '#0d1230', gA: '#141a33', gB: '#1c2441', prop: 'lamp' }
  };
  var SKY_H = [0.22, 0.24, 0.22, 0.18, 0.14], ROAD_A = '#45454f', ROAD_B = '#3a3a43', RUM_A = '#d24a3a', RUM_B = '#f0e7d2', LANE = '#f0e7d2';
  var PAPER = '#f5efdf', GOLD = '#ffd23f', RED = '#e63946', DARK = '#111118', SKIN = '#e0a97a', INK2 = '#2c2338';
  var PAL = { blue: '#3b7dd8', green: '#38b24a', purple: '#8e44ad', orange: '#f28c28', teal: '#2fa8a0', pink: '#e05a9b', red: '#d23b3b' };
  var canvas = null, ctx0 = null;
  function rect(c, col, x, y, w, h) { c.fillStyle = col; c.fillRect(x, y, w, h); }
  function trap(c, x0, x1, y1, x2, x3, y2, col) {
    c.fillStyle = col; c.beginPath();
    c.moveTo(x0, y1); c.lineTo(x1, y1); c.lineTo(x3, y2); c.lineTo(x2, y2); c.closePath(); c.fill();
  }
  function rgba(hex, a) { var n = parseInt(hex.slice(1), 16); return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; }
  function init(canvasEl, ctx) { canvas = canvasEl; ctx0 = ctx; }
  /* 视口/镜头定标（ARCH §7.1）：focal、horizon、behind、follow */
  function resize(state, w, h, dpr, isTouch) {
    var portrait = h > w, touch = !!isTouch;
    state.view = { w: w, h: h, dpr: dpr || 1, portrait: portrait, touch: touch };
    state.camera = {
      w: w, h: h, focal: (h / 2) / Math.tan(RR.Road.C.VFOV_DEG / 2 * Math.PI / 180), horizon: Math.round(h * (portrait ? 0.34 : (touch ? 0.36 : 0.42))),
      behind: (!portrait && touch) ? 8 : 7, follow: portrait ? 0.90 : 0.75, z: 0, x: 0, y: RR.Road.C.CAM_HEIGHT, jitter: 0, shake: 0
    };
    if (canvas) { canvas.width = Math.round(w * (dpr || 1)); canvas.height = Math.round(h * (dpr || 1)); canvas.style.width = w + 'px'; canvas.style.height = h + 'px'; }
    if (ctx0) ctx0.imageSmoothingEnabled = false;
    syncCam(state);
  }
  /* camera.z/x/y（每帧；race 跟随玩家，其他场景自动前进） */
  function syncCam(state) {
    var cam = state.camera, C = RR.Road.C, track = state.track, racing = state.scene === 'race' && state.player;
    cam.z = racing ? state.player.z - cam.behind : (state.time * 30) % Math.max(1, (track ? track.lengthM : 6000) - 200);
    cam.x = racing ? state.player.x * (track ? track.halfWidth : C.HALF_WIDTH) * cam.follow : 0;
    cam.y = (track ? RR.Road.elevAt(track, cam.z) : 0) + C.CAM_HEIGHT;
  }
  /* 玩家精灵包围盒（ARCH §7.3；定标 1280x720 → x574 y357 w132 h210） */
  function playerBox(state) {
    var cam = state.camera, track = state.track, pl = state.player, s = cam.focal / cam.behind;
    var cx = cam.w / 2 + s * (pl.x * (track ? track.halfWidth : RR.Road.C.HALF_WIDTH) - cam.x);
    var gy = cam.horizon + s * (cam.y - (track ? RR.Road.elevAt(track, pl.z) : 0));
    var w = Math.round(s * 1.2), h = Math.round(s * 1.9); return { x: Math.round(cx - w / 2), y: Math.round(gy - h), w: w, h: h };
  }
  function drawSky(c, state, th) {
    var cam = state.camera, y = 0, i, bh, sx, sy;
    for (i = 0; i < 5; i++) { bh = Math.round(i === 4 ? cam.horizon - y : cam.horizon * SKY_H[i]); rect(c, th.sky[i], 0, y, cam.w, bh); y += bh; }
    if (th.prop === 'lamp') {
      for (i = 0; i < 3; i++) rect(c, GOLD, Math.round(cam.w * (0.15 + i * 0.3)), Math.round(cam.horizon * (0.15 + i * 0.1)), 2, 2);
      rect(c, PAPER, Math.round(cam.w * 0.8), Math.round(cam.horizon * 0.18), 18, 18);
    } else { sx = Math.round(cam.w * 0.78); sy = Math.round(cam.horizon * 0.30); rect(c, GOLD, sx, sy, 32, 32); rect(c, GOLD, sx - 6, sy + 6, 44, 20); rect(c, GOLD, sx + 6, sy - 6, 20, 44); }
  }
  /* 2 层远景剪影（底边贴 horizon；视差 = 镜头横向偏移 ×0.25 / ×0.5） */
  function drawFar(c, state, th) {
    var cam = state.camera, portrait = cam.h > cam.w, step = Math.max(24, Math.round(cam.w / 28)), i, row, hgt, col, stp, shf, x, k, hh;
    var h1 = portrait ? 44 : (state.view.touch ? 30 : 60), h2 = portrait ? 26 : (state.view.touch ? 18 : 34);
    for (row = 0; row < 2; row++) {
      hgt = row ? h2 : h1; col = row ? th.far2 : th.far1; stp = row ? Math.round(step * 0.6) : step; shf = -cam.x * (row ? 8 : 4);
      for (i = -3; i < 44; i++) {
        x = Math.round(i * stp + shf); k = ((i * (row ? 7 : 5) + (row ? 1 : 3)) % 7 + 7) % 7; hh = Math.round(hgt * (0.45 + 0.55 * k / 6));
        rect(c, col, x, cam.horizon - hh, stp, hh);
        if (th.prop === 'lamp') { rect(c, GOLD, x + 2, cam.horizon - hh + 2, 2, 2); rect(c, '#57d6e6', x + 6, cam.horizon - hh + 5, 2, 2); }
      }
    }
  }
  /* 路面：从 segmentAt(camera.z) 起 DRAW_DISTANCE 段；累积偏移 xOff += dx; dx += curve */
  function drawRoad(c, state, th) {
    var cam = state.camera, track = state.track, base = RR.Road.segmentAt(track, cam.z), xOff = 0, dx = 0, k, list = [], si, seg, e0, e1;
    rect(c, th.gA, 0, cam.horizon, cam.w, cam.h - cam.horizon + 1); /* 地面底色：horizon→屏底，路面段盖在其上 */
    for (k = 0; k < RR.Road.C.DRAW_DISTANCE && base + k < track.lengthSeg; k++) {
      si = base + k; seg = track.segments[si];
      e0 = edge(cam, Math.max(0.5, si * track.segLen - cam.z), seg.y, xOff); xOff += dx; dx += seg.curve;
      e1 = edge(cam, Math.max(0.5, (si + 1) * track.segLen - cam.z), track.segments[si + 1].y, xOff);
      if (e0 && e1 && e1.y >= 0) list.push({ si: si, e0: e0, e1: e1, k: k }); /* 整段在屏上方的（陡下坡起点）跳过 */
    }
    for (k = list.length - 1; k >= 0; k--) {
      var q = list[k], a = q.e0, b = q.e1, fog = fogAt(q.k), odd = q.si & 1, rc = odd ? RUM_B : RUM_A, yy = b.y, hh = a.y - b.y + 1.5;
      rect(c, odd ? th.gB : th.gA, 0, yy, cam.w, hh);
      trap(c, a.x0 - a.s * 6, a.x0 + a.s * 6, a.y, b.x0 - b.s * 6, b.x0 + b.s * 6, b.y, odd ? ROAD_B : ROAD_A);
      trap(c, a.x0 - a.s * 6.7, a.x0 - a.s * 6, a.y, b.x0 - b.s * 6.7, b.x0 - b.s * 6, b.y, rc);
      trap(c, a.x0 + a.s * 6, a.x0 + a.s * 6.7, a.y, b.x0 + b.s * 6, b.x0 + b.s * 6.7, b.y, rc);
      if ((q.si % 4) < 2) for (var t = -1; t <= 1; t++) {
        var l0 = a.x0 + a.s * t * 3, l1 = b.x0 + b.s * t * 3;
        trap(c, l0 - a.s * 0.1, l0 + a.s * 0.1, a.y, l1 - b.s * 0.1, l1 + b.s * 0.1, b.y, LANE);
      }
      if (fog) rect(c, rgba(th.sky[4], fog), 0, yy, cam.w, hh);
    }
  }
  /* 近/远端屏幕坐标：x0 为路面中心投影，s 为缩放；雾 4 档阶梯混色（35% 封顶） */
  function edge(cam, d, y, xOff) {
    var s = cam.focal / d; if (!(d >= 0.5)) return null;
    return { s: s, y: cam.horizon + s * (cam.y - y), x0: cam.w / 2 + s * (xOff - cam.x) };
  }
  function fogAt(k) { return k < RR.Road.FOG_SEG ? 0 : 0.35 * Math.min(4, Math.floor((k - RR.Road.FOG_SEG) / 10) + 1) / 4; }
  /* 路边道具（按段号确定性布置）与路外障碍（每 6 段） */
  function drawProps(c, state, th) {
    var cam = state.camera, track = state.track, base = RR.Road.segmentAt(track, cam.z), k, si, pt, s, side, x, y, oc;
    for (k = RR.Road.C.DRAW_DISTANCE - 1; k >= 0; k--) {
      si = base + k; if (si >= track.lengthSeg || si * track.segLen - cam.z < 5) continue;
      pt = RR.Road.project(cam, { z: si * track.segLen, x: 0, y: RR.Road.elevAt(track, si * track.segLen) });
      if (!pt) continue;
      s = pt.scale; side = (si % 2) ? 1 : -1; x = pt.x + side * s * 8.4; y = pt.y;
      oc = th.prop === 'lamp' ? '#7a7f8a' : (th.prop === 'rock' ? '#5a2a22' : '#1f6b3a');
      if (si % 6 === 0) rect(c, oc, pt.x + side * s * 7.2 - s * 0.4, y - s * 1.1, s * 0.8, s * 1.1);
      if (si % 9) continue;
      if (th.prop === 'palm') { rect(c, '#6b4a2b', x - s * 0.18, y - s * 3.2, s * 0.36, s * 3.2); rect(c, '#2a8a4a', x - s * 1.2, y - s * 3.9, s * 2.4, s * 0.8); rect(c, '#2a8a4a', x - s * 0.8, y - s * 3.2, s * 1.6, s * 0.5); }
      else if (th.prop === 'rock') { rect(c, '#7a3b2e', x - s * 0.7, y - s * 3.2, s * 1.4, s * 3.2); rect(c, '#5a2a22', x + s * 0.2, y - s * 3.2, s * 0.5, s * 3.2); rect(c, '#7a3b2e', x - s * 0.5, y - s * 3.5, s * 1.0, s * 0.3); }
      else { rect(c, '#2c2338', x - s * 0.12, y - s * 4.0, s * 0.24, s * 4.0); rect(c, GOLD, x - s * 0.5, y - s * 4.3, s * 1.0, s * 0.4); if (si % 27 === 0) rect(c, '#57d6e6', x - s * 0.6, y - s * 3.2, s * 1.2, s * 0.8); }
    }
  }
  /* 车流：spriteWidth = spriteW × scale（24 列网格），底边贴投影点 */
  function drawTraffic(c, state) {
    var cam = state.camera, track = state.track, list = state.traffic.slice().sort(function (a, b) { return b.z - a.z; }), i, t, pt, cell, h;
    for (i = 0; i < list.length; i++) {
      t = list[i]; pt = RR.Road.project(cam, { z: t.z, x: t.x * track.halfWidth, y: RR.Road.elevAt(track, t.z) });
      if (!pt) continue;
      cell = (t.spriteW || 1.8) * pt.scale / 24; h = cell * (t.kind === 'truck' ? 26 : (t.kind === 'van' ? 18 : 14));
      vehicle(c, t.kind, pt.x - cell * 12, pt.y - h, cell, h, t.color || '#d8d8d8', t.dir < 0);
    }
  }
  function vehicle(c, kind, x, y, cell, h, col, onc) {
    var lamp = onc ? '#ffe9a3' : '#ff4d4d';
    if (kind === 'truck') {
      rect(c, INK2, x + cell, y, cell * 22, cell * 15); rect(c, PAPER, x + cell * 5, y + cell * 2, cell * 2, cell * 12);
      rect(c, PAPER, x + cell * 17, y + cell * 2, cell * 2, cell * 12); rect(c, '#e0a526', x + cell * 2, y + cell * 15, cell * 20, cell * 9);
    } else {
      rect(c, col, x + cell * 2, y + h - cell * 10, cell * 20, cell * 7); rect(c, INK2, x + cell * 6, y, cell * 12, cell * 4);
      rect(c, '#1b2a3a', x + cell * 7, y + cell * 4, cell * 10, cell * (kind === 'van' ? 6 : 3));
    }
    rect(c, lamp, x + cell * 4, y + h - cell * 7, cell * 3, cell * 2); rect(c, lamp, x + cell * 17, y + h - cell * 7, cell * 3, cell * 2);
    rect(c, DARK, x + cell * 2, y + h - cell * 3, cell * 4, cell * 3); rect(c, DARK, x + cell * 18, y + h - cell * 3, cell * 4, cell * 3);
  }
  /* 骑手精灵（24×36 网格；玩家/对手/警察共用；down/crash 旋转 90°） */
  function drawRider(c, box, col, crashed, state) {
    var cell = box.w / 24, top = box.y + box.h - 36 * cell;
    if (crashed) { c.save(); c.translate(box.x + box.w / 2, box.y + box.h / 2); c.rotate(Math.PI / 2); c.translate(-box.w / 2, -box.h / 2 + box.h * 0.1); riderBody(c, col, cell, 0, top, state); c.restore(); return; }
    riderBody(c, col, cell, box.x, top, state);
    rect(c, 'rgba(11,7,22,0.35)', box.x + 6 * cell, box.y + box.h - 2 * cell, 12 * cell, 2 * cell);
  }
  function riderBody(c, col, cell, x, top, state) {
    function g(r0, r1, c0, c1, color) { rect(c, color, x + c0 * cell, top + r0 * cell, (c1 - c0) * cell, (r1 - r0) * cell); }
    g(0, 3, 9, 15, col.helmet); g(3, 13, 8, 16, DARK); g(3, 12, 9, 15, col.helmet); g(5, 7, 4, 20, DARK);
    g(6, 16, 6, 18, col.jacket); g(8, 10, 1, 6, col.jacket); g(8, 10, 18, 23, col.jacket);
    g(8, 10, 2, 5, SKIN); g(8, 10, 19, 22, SKIN); g(9, 11, 2, 22, DARK);
    g(15, 21, 7, 17, col.fairing); g(18, 20, 11, 13, '#ff3b3b'); g(20, 22, 5, 19, col.fairing);
    g(21, 32, 9, 15, DARK); g(22, 31, 11, 13, '#6b6b78'); g(31, 35, 8, 16, DARK);
    if (col.light) { var on = Math.floor((state ? state.time : 0) * 8) % 2; g(3, 5, 5, 7, on ? '#ff2a2a' : '#1b3fa0'); g(3, 5, 17, 19, on ? '#1b3fa0' : '#ff2a2a'); }
  }
  function stars(c, x, y) { rect(c, GOLD, x - 6, y - 2, 4, 4); rect(c, GOLD, x + 2, y - 2, 4, 4); rect(c, GOLD, x - 2, y - 6, 4, 4); rect(c, GOLD, x - 2, y + 2, 4, 4); rect(c, GOLD, x - 2, y - 2, 4, 4); }
  function drawRiders(c, state) {
    var cam = state.camera, track = state.track, i, e, pt, w, h, box, sw;
    var list = state.rivals.concat(state.police).sort(function (a, b) { return b.z - a.z; });
    for (i = 0; i < list.length; i++) {
      e = list[i]; pt = RR.Road.project(cam, { z: e.z, x: e.x * track.halfWidth, y: RR.Road.elevAt(track, e.z) });
      if (!pt) continue;
      w = Math.round(pt.scale * 1.2); h = Math.round(pt.scale * 1.9); box = { x: pt.x - w / 2, y: pt.y - h, w: w, h: h };
      sw = e.kind === 'police' ? { jacket: '#1b3fa0', fairing: PAPER, helmet: PAPER, light: true } : { jacket: PAL[e.palette] || PAL.blue, fairing: INK2, helmet: PAPER };
      drawRider(c, box, sw, e.state === 'down' || e.state === 'crash' || e.down > 0, state);
      if (e.wobble > 0) stars(c, box.x + box.w / 2, box.y + box.h * 0.22);
    }
  }
  function drawPlayer(c, state) {
    var box = playerBox(state), pl = state.player, cell = box.w / 24, i, side, ax, ay;
    if (pl.offroad) for (i = 0; i < 3; i++) rect(c, '#8a8578', box.x - 12 - i * 16, box.y + box.h - 8, 12, 10);
    drawRider(c, box, { jacket: RED, fairing: GOLD, helmet: PAPER }, pl.crash > 0, state);
    if (!pl.attack || pl.crash > 0) return;
    side = pl.attack.kind === 'punchLeft' ? -1 : (pl.attack.kind === 'punchRight' ? 1 : 0);
    ax = box.x + box.w / 2 + side * cell * 22; ay = box.y + box.h * 0.32;
    rect(c, GOLD, ax - cell * 3, ay - cell * 1, cell * 6, cell * 2);
    rect(c, GOLD, ax - cell * 6, ay - cell * 2, cell * 3, cell * 1.2); rect(c, GOLD, ax + cell * 3, ay - cell * 2, cell * 3, cell * 1.2);
  }
  /* 速度线（speed/maxSpeed > 0.8） */
  function drawSpeed(c, state) {
    if (state.scene !== 'race' || !state.player) return;
    var mx = (RR.Player && RR.Player.stats) ? (RR.Player.stats(state).maxSpeed || 220) : 220;
    if (state.player.speed / mx <= 0.8) return;
    var w = state.camera.w, h = state.camera.h, t = state.time, i, y, len;
    for (i = 0; i < 6; i++) {
      y = (t * 900 + i * 130) % h; len = 40 + ((i * 37) % 50);
      rect(c, 'rgba(245,239,223,0.55)', 10 + i * 6, y, 2, len); rect(c, 'rgba(245,239,223,0.55)', w - 12 - i * 6, (h - y + i * 71) % h, 2, len);
    }
  }
  function draw(ctx, state) {
    var c = ctx || ctx0;
    if (!c || !state || !state.track) return;
    var dpr = state.view.dpr || 1, th;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.imageSmoothingEnabled = false;
    syncCam(state); th = TH[state.track.theme] || TH.coast;
    drawSky(c, state, th); drawFar(c, state, th); drawRoad(c, state, th);
    if (state.scene === 'race') { drawProps(c, state, th); drawTraffic(c, state); drawRiders(c, state); drawPlayer(c, state); }
    drawSpeed(c, state);
  }
  RR.Render = { init: init, resize: resize, draw: draw, playerBox: playerBox };
})(typeof window !== 'undefined' ? window : globalThis);
