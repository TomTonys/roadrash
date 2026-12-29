/* 《暴力摩托》静态高保真原型 — 画面绘制 + 场景切换（ui-prototype）
 * 照 UI_BASELINE.md §2/§4/§5 写：天空 5 段色带、两层远景剪影、透视公路、像素骑手（全部 fillRect 拼块）。
 * 无外部资源、无 ES module、无渐变/圆角/柔光；file:// 直开可跑。
 * 原型不含玩法与存档：HUD 数值、道具/车流/对手位置都是占位常量。
 */
(function () {
  'use strict';

  var stage = document.getElementById('stage');
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');

  /* ---------- §2 色板（与 css :root 同一份 hex） ---------- */
  var C = {
    ink0: '#0b0716', ink1: '#17111f', ink2: '#2c2338', paper: '#f5efdf',
    gold: '#ffd23f', red: '#e63946', green: '#38b24a', cyan: '#57d6e6',
    roadA: '#45454f', roadB: '#3a3a43', rumbleA: '#d24a3a', rumbleB: '#f0e7d2', lane: '#f0e7d2',
    grassA: '#2f7a3e', grassB: '#276a35',
    dirtA: '#a4672f', dirtB: '#8a5526',
    nightA: '#141a33', nightB: '#1c2441',
    dark: '#111118', hub: '#6b6b78', skin: '#e0a97a', taillight: '#ff3b3b',
    policeBody: '#f5efdf', policeBlue: '#1b3fa0', policeLight: '#ff2a2a',
    windowYellow: '#ffd23f', windowCyan: '#57d6e6'
  };

  var SKY_RATIOS = [0.22, 0.24, 0.22, 0.18, 0.14];

  /* ---------- §4/§8 主题（只用 coast / canyon；city 预留但原型不截图） ---------- */
  var THEME_COAST = {
    kind: 'hills', sun: true,
    sky: ['#2f6fd0', '#4a90e2', '#7fc0f2', '#c7e6f7', '#ffe9a3'],
    far1: '#6f9ec9', far2: '#3f6c8f',
    groundA: C.grassA, groundB: C.grassB,
    roadA: C.roadA, roadB: C.roadB
  };
  var THEME_CANYON = {
    kind: 'mesa', sun: true,
    sky: ['#2b1e4d', '#6b2f6e', '#c34a5a', '#f0803c', '#ffd166'],
    far1: '#8a3a52', far2: '#4a1f38',
    groundA: C.dirtA, groundB: C.dirtB,
    roadA: C.roadA, roadB: C.roadB
  };

  /* ---------- 常量 ---------- */
  var CAM_H = 2.4;      /* 镜头高（米）：horizon + 2.4*focal/d 推出 playerBox 底边 567 / 597 */
  var SEG_M = 10;       /* 每段 10 m（600 段 = 6.0 km） */
  var FAR_D = 120;      /* §4：最远绘制 120 m */
  var ROAD_HALF = 6;    /* 路面半宽 6 m */

  var view = { W: 0, H: 0, cx: 0, horizon: 0, focal: 0, box: null, mode: 'desktop' };
  var currentScreen = 'title';

  /* ---------- 视口定标（§4 表） ---------- */
  function computeView() {
    var W = view.W, H = view.H;
    var mode = (H <= 480 && W > H) ? 'landscape' : (W <= 860 ? 'portrait' : 'desktop');
    var ratio = mode === 'portrait' ? 0.34 : (mode === 'landscape' ? 0.36 : 0.42);
    var focal = (H / 2) / Math.tan(25 * Math.PI / 180);
    var horizon = Math.round(H * ratio);
    var dims = mode === 'portrait' ? [155, 246] : (mode === 'landscape' ? [63, 99] : [132, 210]);
    var bottom = horizon + CAM_H * focal / 7;
    view.mode = mode;
    view.horizon = horizon;
    view.focal = focal;
    view.cx = Math.round(W / 2);
    view.box = {
      w: dims[0], h: dims[1],
      x: Math.round(W / 2 - dims[0] / 2),
      y: Math.round(bottom - dims[1])
    };
  }

  /* ---------- 投影：d = 距镜头（米），xm = 横向（米，右为正） ---------- */
  function sy(d) { return view.horizon + CAM_H * view.focal / d; }
  function sx(d, xm) { return view.cx + xm * view.focal / d; }

  /* ---------- ① 天空层：5 条等宽色带（无渐变）+ 像素太阳 ---------- */
  function drawSky(th) {
    var W = view.W, hz = view.horizon;
    var tops = [], y = 0, i, h;
    for (i = 0; i < 5; i++) {
      h = (i === 4) ? (hz - y) : Math.round(hz * SKY_RATIOS[i]);
      tops.push({ top: y, h: h });
      y += h;
    }
    for (i = 0; i < 5; i++) {
      ctx.fillStyle = th.sky[i];
      ctx.fillRect(0, tops[i].top, W, tops[i].h);
    }
    /* 太阳画在 sky4 区域：32×32，3 个嵌套矩形搭出阶梯圆 */
    var band = tops[3];
    var s = 32;
    /* 竖屏把太阳往右挪，避开标题副标文字 */
    var sunFrac = view.mode === 'portrait' ? 0.87 : 0.76;
    var sunX = Math.round(W * sunFrac - s / 2);
    var sunY = Math.round(band.top + (band.h - s) / 2);
    ctx.fillStyle = C.gold;
    ctx.fillRect(sunX, sunY + 4, 32, 24);
    ctx.fillRect(sunX + 4, sunY, 24, 32);
    ctx.fillRect(sunX + 8, sunY + 8, 16, 16);
  }

  /* ---------- ② 远景剪影层（2 层视差，底边贴 horizon，不越过 horizon） ---------- */
  function stepMound(cxFrac, wFrac, hFrac, baseH, hz) {
    var W = view.W;
    var x = W * cxFrac, w = W * wFrac, h = baseH * hFrac;
    ctx.fillRect(Math.round(x - w / 2), Math.round(hz - h * 0.40), Math.round(w), Math.round(h * 0.40));
    ctx.fillRect(Math.round(x - w * 0.34), Math.round(hz - h * 0.70), Math.round(w * 0.68), Math.round(h * 0.70));
    ctx.fillRect(Math.round(x - w * 0.17), Math.round(hz - h), Math.round(w * 0.34), Math.round(h));
  }

  function stepMesa(cxFrac, wFrac, hFrac, baseH, hz) {
    var W = view.W;
    var x = W * cxFrac, w = W * wFrac, h = baseH * hFrac;
    var x0 = Math.round(x - w / 2), wI = Math.round(w), hI = Math.round(h);
    ctx.fillRect(x0, hz - Math.round(hI * 0.55), wI, Math.round(hI * 0.55));
    ctx.fillRect(x0 + Math.round(wI * 0.12), hz - Math.round(hI * 0.82), Math.round(wI * 0.76), Math.round(hI * 0.82));
    ctx.fillRect(x0 + Math.round(wI * 0.30), hz - hI, Math.round(wI * 0.40), Math.round(hI * 0.40));
  }

  function drawSilhouettes(th) {
    var hz = view.horizon, W = view.W;
    var h1 = view.mode === 'portrait' ? 44 : (view.mode === 'landscape' ? 30 : 60);
    var h2 = view.mode === 'portrait' ? 26 : (view.mode === 'landscape' ? 18 : 34);
    var i;

    /* 层 1（最远，far1） */
    ctx.fillStyle = th.far1;
    if (th.kind === 'hills') {
      var hills = [[0.06, 0.16, 0.50], [0.20, 0.20, 0.80], [0.34, 0.14, 0.60], [0.46, 0.22, 1.00],
                   [0.62, 0.16, 0.70], [0.76, 0.20, 0.90], [0.90, 0.16, 0.55]];
      for (i = 0; i < hills.length; i++) stepMound(hills[i][0], hills[i][1], hills[i][2], h1, hz);
    } else if (th.kind === 'mesa') {
      var mesas = [[0.05, 0.07, 0.60], [0.14, 0.06, 1.00], [0.24, 0.08, 0.75], [0.35, 0.06, 0.90],
                  [0.45, 0.09, 0.55], [0.57, 0.07, 1.00], [0.67, 0.06, 0.70], [0.78, 0.08, 0.95], [0.90, 0.07, 0.65]];
      for (i = 0; i < mesas.length; i++) stepMesa(mesas[i][0], mesas[i][1], mesas[i][2], h1, hz);
    }

    /* 层 2（近一层，far2） */
    ctx.fillStyle = th.far2;
    if (th.kind === 'hills') {
      var ridges = [[0.02, 0.22, 0.60], [0.18, 0.20, 0.95], [0.36, 0.22, 0.65], [0.54, 0.24, 1.00],
                   [0.72, 0.20, 0.70], [0.90, 0.22, 0.85]];
      for (i = 0; i < ridges.length; i++) stepMound(ridges[i][0], ridges[i][1], ridges[i][2], h2, hz);
    } else if (th.kind === 'mesa') {
      var low = [[0.00, 0.11, 0.70], [0.12, 0.10, 1.00], [0.26, 0.12, 0.60], [0.40, 0.10, 0.85],
                [0.54, 0.12, 1.00], [0.68, 0.10, 0.65], [0.82, 0.12, 0.90], [0.95, 0.10, 0.70]];
      for (i = 0; i < low.length; i++) stepMesa(low[i][0], low[i][1], low[i][2], h2, hz);
    }

    /* coast 的海平线：horizon 上方 3 px 一条 far1 亮边（片状，不用渐变） */
    if (th.kind === 'hills') {
      ctx.fillStyle = th.far1;
      ctx.fillRect(0, hz - 3, W, 3);
    }
  }

  /* ---------- ③ 路面层：地面两色 + 路面两色 + 路肩 + 4 车道虚线 + 路缘线 ---------- */
  function quad(x1, y1, x2, y2, x3, y3, x4, y4) {
    ctx.beginPath();
    ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
    ctx.closePath();
    ctx.fill();
  }

  function drawRoad(th) {
    var W = view.W, H = view.H, hz = view.horizon, cx = view.cx, f = view.focal;
    var i, dNear, dFar, yF, yN, hwF, hwN, rWF, rWN;

    /* 地平线以下先铺地面底色，避免 120 m 以外露空 */
    ctx.fillStyle = th.groundB;
    ctx.fillRect(0, hz, W, H - hz);

    /* 120 m 以外不再逐段画：用灭点三角接上 */
    var yFarEnd = Math.round(sy(FAR_D));
    var halfFar = ROAD_HALF * f / FAR_D;
    ctx.fillStyle = th.roadB;
    quad(cx, hz, cx - halfFar, yFarEnd, cx + halfFar, yFarEnd, cx + halfFar, yFarEnd);

    var N = Math.round(FAR_D / SEG_M); /* 12 段 */
    /* 最近段的下边界：取「投影到屏幕底边下方 40 px」对应的距离，
       保证 x 与 y 来自同一个 d（否则梯形在屏幕底部会被拉宽失真） */
    var dMin = CAM_H * f / (H - hz + 40);
    for (i = N - 1; i >= 0; i--) {
      dNear = Math.max(i * SEG_M, dMin);
      dFar = (i + 1) * SEG_M;
      yF = Math.round(sy(dFar));
      yN = Math.round(sy(dNear));
      if (yN <= yF) continue;

      /* 地面（草/沙）两色按 i%2 交替 */
      ctx.fillStyle = (i % 2 === 0) ? th.groundA : th.groundB;
      ctx.fillRect(0, yF, W, yN - yF);

      hwF = ROAD_HALF * f / dFar;
      hwN = ROAD_HALF * f / dNear;
      rWF = Math.max(2, Math.min(30, hwF * 0.06));
      rWN = Math.max(2, Math.min(30, hwN * 0.06));

      /* 路面 */
      ctx.fillStyle = (i % 2 === 0) ? th.roadA : th.roadB;
      quad(cx - hwF, yF, cx + hwF, yF, cx + hwN, yN, cx - hwN, yN);

      /* 两侧路肩（rumbleA/B 按段交替） */
      ctx.fillStyle = (i % 2 === 0) ? C.rumbleA : C.rumbleB;
      quad(cx - hwF - rWF, yF, cx - hwF, yF, cx - hwN, yN, cx - hwN - rWN, yN);
      quad(cx + hwF, yF, cx + hwF + rWF, yF, cx + hwN + rWN, yN, cx + hwN, yN);

      /* 路缘线 x=±0.96（±5.76 m） */
      ctx.fillStyle = C.lane;
      var eF = Math.max(0.6, 0.05 * f / dFar), eN = Math.max(0.6, 0.05 * f / dNear);
      laneLine(-5.76, dNear, dFar, eN, eF, yN, yF);
      laneLine(5.76, dNear, dFar, eN, eF, yN, yF);

      /* 车道分隔线：x=-0.5/0/+0.5（±3 m），每 4 段画 2 段 */
      if (i % 4 < 2) {
        var lF = Math.max(0.6, 0.055 * f / dFar), lN = Math.max(0.6, 0.055 * f / dNear);
        laneLine(-3, dNear, dFar, lN, lF, yN, yF);
        laneLine(0, dNear, dFar, lN, lF, yN, yF);
        laneLine(3, dNear, dFar, lN, lF, yN, yF);
      }
    }
  }

  function laneLine(xm, dNear, dFar, halfN, halfF, yN, yF) {
    var f = view.focal, cx = view.cx;
    var xF = cx + xm * f / dFar;
    var xN = cx + xm * f / dNear;
    quad(xF - halfF, yF, xF + halfF, yF, xN + halfN, yN, xN - halfN, yN);
  }

  /* ---------- ④ 像素骑手（§5：24×36 网格，fillRect 拼块） ---------- */
  function drawRiderSprite(centerX, bottomY, cell, col, opts) {
    opts = opts || {};
    var x0 = Math.round(centerX - 12 * cell);
    var y0 = Math.round(bottomY - 36 * cell);
    function x(c) { return Math.round(x0 + c * cell); }
    function y(r) { return Math.round(y0 + r * cell); }
    function rect(c0, r0, c1, r1, color) {
      var px = x(c0), py = y(r0), pw = x(c1) - px, ph = y(r1) - py;
      if (pw <= 0 || ph <= 0) return;
      ctx.fillStyle = color;
      ctx.fillRect(px, py, Math.max(1, pw), Math.max(1, ph));
    }

    /* 34–35 地面阴影 */
    rect(6, 34, 18, 36, 'rgba(11,7,22,0.35)');
    /* 21–31 后轮 / 轮毂 / 31–34 接地 */
    rect(9, 21, 15, 32, C.dark);
    rect(11, 24, 13, 31, C.hub);
    rect(8, 31, 16, 34, C.dark);
    /* 20–21 后挡泥板 */
    rect(5, 20, 19, 22, col.fairing);
    /* 6–15 夹克背 */
    rect(6, 6, 18, 16, col.jacket);
    /* 5–6 肩甲 */
    rect(4, 5, 20, 7, C.dark);
    /* 9–10 车把 */
    rect(2, 9, 22, 11, C.dark);
    /* 8–9 手臂（夹克→皮肤手 2 格） */
    rect(3, 8, 6, 10, col.jacket);
    rect(1, 8, 3, 10, C.skin);
    rect(18, 8, 21, 10, col.jacket);
    rect(21, 8, 23, 10, C.skin);
    /* 15–20 车壳/尾罩 */
    rect(7, 15, 17, 21, col.fairing);
    if (col.trim) {
      rect(7, 15, 17, 16, col.trim);
      rect(7, 20, 17, 21, col.trim);
    }
    /* 18–19 尾灯 */
    rect(11, 18, 13, 20, C.taillight);
    /* 3–12 头盔：dark 描边 + 内部 helmet；0–2 头盔顶 */
    rect(8, 3, 16, 13, C.dark);
    rect(9, 4, 15, 12, col.helmet);
    rect(9, 0, 15, 3, col.helmet);
    /* 警灯（警察：行 3–4，左红右蓝 2 格） */
    if (opts.policeLights) {
      rect(8, 3, 10, 5, C.policeLight);
      rect(14, 3, 16, 5, C.policeBlue);
    }
  }

  /* ---------- 车流（§5：24×14 网格 / spriteW=1.8 m） ---------- */
  function drawCarSprite(centerX, bottomY, widthPx, color) {
    var cell = widthPx / 24;
    var rows = 14;
    var x0 = Math.round(centerX - 12 * cell);
    var y0 = Math.round(bottomY - rows * cell);
    function x(c) { return Math.round(x0 + c * cell); }
    function y(r) { return Math.round(y0 + r * cell); }
    function rect(c0, r0, c1, r1, col) {
      var px = x(c0), py = y(r0), pw = x(c1) - px, ph = y(r1) - py;
      if (pw <= 0 || ph <= 0) return;
      ctx.fillStyle = col;
      ctx.fillRect(px, py, Math.max(1, pw), Math.max(1, ph));
    }
    /* 轮胎 11–13 */
    rect(3, 11, 6, 14, C.dark);
    rect(18, 11, 21, 14, C.dark);
    /* 车身 4–11 */
    rect(2, 4, 22, 12, color);
    /* 车顶 0–3（暗 15% → ink2）+ 后窗 10×3 */
    rect(6, 0, 18, 4, C.ink2);
    rect(7, 1, 17, 4, '#1b2a3a');
    /* 尾灯 2×2 ×2 */
    rect(4, 5, 6, 7, '#ff4d4d');
    rect(18, 5, 20, 7, '#ff4d4d');
    /* 保险杠 1 格（paper 暗）+ 排气管 1 格 */
    rect(2, 11, 22, 12, 'rgba(245,239,223,0.45)');
    rect(1, 11, 2, 12, C.dark);
  }

  /* ---------- 路边道具（§5：coast 棕榈 16×40 / canyon 岩柱 16×36） ---------- */
  function drawPalm(centerX, bottomY, height) {
    var u = height / 40;             /* 16×40 网格的 1 格 */
    var w = 16 * u;
    var x0 = Math.round(centerX - w / 2);
    var y0 = Math.round(bottomY - height);
    function rect(c0, r0, c1, r1, col) {
      ctx.fillStyle = col;
      ctx.fillRect(Math.round(x0 + c0 * u), Math.round(y0 + r0 * u),
        Math.max(1, Math.round((c1 - c0) * u)), Math.max(1, Math.round((r1 - r0) * u)));
    }
    /* 树干 3 宽 */
    rect(6, 14, 10, 40, '#6b4a2b');
    /* 5 片叶：6×3 阶梯块 */
    rect(4, 10, 12, 14, '#2a8a4a');
    rect(0, 12, 8, 16, '#2a8a4a');
    rect(8, 12, 16, 16, '#2a8a4a');
    rect(2, 6, 8, 10, '#2a8a4a');
    rect(8, 6, 14, 10, '#2a8a4a');
    /* 树冠顶块 */
    rect(5, 3, 11, 8, '#2a8a4a');
  }

  function drawRock(centerX, bottomY, height) {
    var u = height / 36;             /* 16×36 网格 */
    var w = 16 * u;
    var x0 = Math.round(centerX - w / 2);
    var y0 = Math.round(bottomY - height);
    function rect(c0, r0, c1, r1, col) {
      ctx.fillStyle = col;
      ctx.fillRect(Math.round(x0 + c0 * u), Math.round(y0 + r0 * u),
        Math.max(1, Math.round((c1 - c0) * u)), Math.max(1, Math.round((r1 - r0) * u)));
    }
    /* 主体 #7a3b2e + 侧影 #5a2a22 + 顶部 2 格平 */
    rect(2, 4, 14, 36, '#7a3b2e');
    rect(10, 6, 14, 36, '#5a2a22');
    rect(4, 2, 12, 4, '#7a3b2e');
    rect(2, 16, 6, 36, '#5a2a22');
  }

  /* ---------- 路外障碍（|x|≈1.25 → 7.5 m）：canyon 石块 12×10 ---------- */
  function drawRockLow(centerX, bottomY, height) {
    var u = height / 10;
    var w = 12 * u;
    var x0 = Math.round(centerX - w / 2);
    var y0 = Math.round(bottomY - height);
    function rect(c0, r0, c1, r1, col) {
      ctx.fillStyle = col;
      ctx.fillRect(Math.round(x0 + c0 * u), Math.round(y0 + r0 * u),
        Math.max(1, Math.round((c1 - c0) * u)), Math.max(1, Math.round((r1 - r0) * u)));
    }
    rect(1, 4, 11, 10, '#7a3b2e');
    rect(3, 2, 9, 4, '#7a3b2e');
    rect(8, 6, 11, 10, '#5a2a22');
  }

  /* ---------- 场景物体：道具 / 车流 / 对手 / 警察 / 玩家（按 d 由远及近） ---------- */
  function drawWorldObjects(th, isRace) {
    var f = view.focal;
    var items = [];
    var i;

    /* 路边道具（占位：真实实现由段号 i%9 驱动，原型固定在下列距离） */
    var props = [
      { d: 14, xm: -7.6, kind: 'tall' },
      { d: 22, xm: 7.8, kind: 'low' },
      { d: 30, xm: 7.6, kind: 'tall' },
      { d: 38, xm: -8.2, kind: 'low' },
      { d: 48, xm: 7.4, kind: 'tall' },
      { d: 60, xm: -8.0, kind: 'tall' },
      { d: 74, xm: 7.8, kind: 'tall' }
    ];
    for (i = 0; i < props.length; i++) {
      (function (p) {
        items.push({
          d: p.d,
          fn: function () {
            var cx = sx(p.d, p.xm), by = sy(p.d);
            if (p.kind === 'tall') {
              if (th.kind === 'mesa') drawRock(cx, by, 3.0 * f / p.d);
              else drawPalm(cx, by, 3.4 * f / p.d);
            } else {
              drawRockLow(cx, by, 0.9 * f / p.d);
              /* coast 灌木 / city 护栏在原型里用同一低矮块占位 */
            }
          }
        });
      })(props[i]);
    }

    /* 车流（占位：3 辆 sedan，spriteW = 1.8 m） */
    var cars = [
      { d: 30, xm: 3.3, color: '#c1440e' },
      { d: 44, xm: -1.4, color: '#3f8fb5' },
      { d: 60, xm: 1.6, color: '#d8d8d8' }
    ];
    for (i = 0; i < cars.length; i++) {
      (function (c) {
        items.push({
          d: c.d,
          fn: function () {
            drawCarSprite(sx(c.d, c.xm), sy(c.d), 1.8 * f / c.d, c.color);
          }
        });
      })(cars[i]);
    }

    if (isRace) {
      /* 对手（§2 palette 蓝/绿/紫） */
      var rivals = [
        { d: 14, xm: 1.9, jacket: '#3b7dd8' },
        { d: 19, xm: -1.4, jacket: '#38b24a' },
        { d: 27, xm: 0.7, jacket: '#8e44ad' }
      ];
      var box = view.box;
      for (i = 0; i < rivals.length; i++) {
        (function (r) {
          items.push({
            d: r.d,
            fn: function () {
              var cell = (box.w * 7 / r.d) / 24;
              drawRiderSprite(sx(r.d, r.xm), sy(r.d), cell, {
                jacket: r.jacket, fairing: C.ink2, trim: r.jacket, helmet: C.paper
              });
            }
          });
        })(rivals[i]);
      }

      /* 警察（canyon 赛道 1 名；警灯行 3–4 左红右蓝） */
      items.push({
        d: 12,
        fn: function () {
          var cell = (box.w * 7 / 12) / 24;
          drawRiderSprite(sx(12, -1.7), sy(12), cell, {
            jacket: C.policeBlue, fairing: C.policeBody, trim: C.policeBlue, helmet: C.paper
          }, { policeLights: true });
        }
      });

      /* 玩家：playerBox 内、后轮贴底边（§4/§5） */
      items.push({
        d: 7,
        fn: function () {
          var cell = box.w / 24;
          drawRiderSprite(box.x + box.w / 2, box.y + box.h, cell, {
            jacket: C.red, fairing: C.gold, helmet: C.paper
          });
        }
      });
    }

    items.sort(function (a, b) { return b.d - a.d; });
    for (i = 0; i < items.length; i++) items[i].fn();
  }

  /* ---------- 速度线（§4：speed/maxSpeed>0.8 时左右各 6 条，1–2 px） ---------- */
  function drawSpeedLines() {
    var W = view.W, H = view.H;
    var left = [
      [0.04, 0.52, 70, 2], [0.08, 0.70, 90, 2], [0.14, 0.58, 46, 1],
      [0.19, 0.80, 62, 2], [0.24, 0.66, 80, 1], [0.11, 0.88, 50, 2]
    ];
    var right = [
      [0.96, 0.55, 76, 2], [0.91, 0.73, 86, 2], [0.85, 0.60, 48, 1],
      [0.80, 0.83, 64, 2], [0.75, 0.64, 78, 1], [0.88, 0.90, 52, 2]
    ];
    ctx.fillStyle = 'rgba(245,239,223,0.55)';
    var i, s;
    for (i = 0; i < left.length; i++) {
      s = left[i];
      ctx.fillRect(Math.round(W * s[0]), Math.round(H * s[1]), s[3], Math.round(s[2] * H / 720));
    }
    for (i = 0; i < right.length; i++) {
      s = right[i];
      ctx.fillRect(Math.round(W * s[0]), Math.round(H * s[1]), s[3], Math.round(s[2] * H / 720));
    }
  }

  /* ---------- 总装 ---------- */
  function draw() {
    if (view.W <= 0 || view.H <= 0) return;
    var theme = (currentScreen === 'race') ? THEME_CANYON : THEME_COAST;
    ctx.clearRect(0, 0, view.W, view.H);
    drawSky(theme);
    drawSilhouettes(theme);
    drawRoad(theme);
    drawWorldObjects(theme, currentScreen === 'race');
    if (currentScreen === 'race') drawSpeedLines();
  }

  /* ---------- 尺寸 / 重绘 ---------- */
  function resize() {
    var W = stage.clientWidth || window.innerWidth;
    var H = stage.clientHeight || window.innerHeight;
    var dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    view.W = W;
    view.H = H;
    computeView();
    draw();
  }

  /* ---------- 场景切换（?screen=title|race|shop；原型里 1/2/3 键也能切） ---------- */
  function setScreen(name) {
    if (name !== 'title' && name !== 'race' && name !== 'shop') name = 'title';
    currentScreen = name;
    stage.setAttribute('data-scene', name);
    draw();
  }

  function screenFromUrl() {
    try {
      var p = new URLSearchParams(window.location.search).get('screen');
      return (p === 'race' || p === 'shop') ? p : 'title';
    } catch (e) {
      return 'title';
    }
  }

  /* ---------- 原型自检（仅 ?diag=1）：把布局量测写进 #diag[hidden] 的 textContent ---------- */
  function rectOf(el) {
    if (!el) return null;
    var r = el.getBoundingClientRect();
    return {
      x: Math.round(r.left), y: Math.round(r.top),
      w: Math.round(r.width), h: Math.round(r.height),
      right: Math.round(r.right), bottom: Math.round(r.bottom)
    };
  }

  function writeDiag() {
    var diag = document.getElementById('diag');
    if (!diag) return;
    var q = '';
    try { q = new URLSearchParams(window.location.search).get('diag') || ''; } catch (e) { q = ''; }
    if (q !== '1') { diag.textContent = ''; return; }

    var hud = document.getElementById('hud');
    var items = document.querySelectorAll('#hud .hud-item');
    var hudInfo = [];
    var i;
    for (i = 0; i < items.length; i++) {
      var it = items[i];
      var cs = window.getComputedStyle(it);
      hudInfo.push({
        id: it.id, rect: rectOf(it),
        scrollW: it.scrollWidth, clientW: it.clientWidth,
        overflow: it.scrollWidth > it.clientWidth,
        display: cs.display
      });
    }
    var touch = document.getElementById('touch');
    var btns = document.querySelectorAll('#touch .touch-btn');
    var btnInfo = [];
    for (i = 0; i < btns.length; i++) {
      btnInfo.push({ act: btns[i].getAttribute('data-act'), rect: rectOf(btns[i]) });
    }
    var hpFill = document.getElementById('hud-hp-fill');
    var out = {
      screen: currentScreen,
      viewport: { w: window.innerWidth, h: window.innerHeight },
      mode: view.mode,
      horizon: view.horizon,
      focal: Math.round(view.focal),
      playerBox: view.box,
      hud: { rect: rectOf(hud), height: hud ? Math.round(hud.getBoundingClientRect().height) : 0, items: hudInfo },
      hpFill: hpFill ? rectOf(hpFill) : null,
      touch: { rect: rectOf(touch), display: touch ? window.getComputedStyle(touch).display : '', buttons: btnInfo },
      toast: rectOf(document.getElementById('toast')),
      panel: document.getElementById('garage-panel') ? rectOf(document.getElementById('garage-panel')) : null,
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      docScrollW: document.documentElement.scrollWidth,
      docClientW: document.documentElement.clientWidth
    };
    diag.textContent = JSON.stringify(out);
  }

  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', resize);
  document.addEventListener('keydown', function (e) {
    if (e.key === '1') setScreen('title');
    else if (e.key === '2') setScreen('race');
    else if (e.key === '3') setScreen('shop');
  });

  setScreen(screenFromUrl());
  resize();
  writeDiag();
})();
