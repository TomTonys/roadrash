/* 暴力摩托 · 音效：WebAudio 纯合成（无音频文件）；顶层不建上下文，异常全部吞掉 */
(function (root) {
  'use strict';
  var RR = root.RR = root.RR || {};
  var ctx = null, master = null, eng = null, sir = null, muted = null;

  function Ctor() { return root.AudioContext || root.webkitAudioContext || null; }
  function readMuted() {
    try { if (RR.Save && RR.Save.getMuted) return !!RR.Save.getMuted(); } catch (e) {}
    try { var ls = root.localStorage; return !!(ls && ls.getItem('roadrash.muted') === '1'); } catch (e2) {}
    return false;
  }
  function writeMuted(m) {
    try { if (RR.Save && RR.Save.setMuted) { RR.Save.setMuted(!!m); return; } } catch (e) {}
    try { var ls = root.localStorage; if (ls) ls.setItem('roadrash.muted', m ? '1' : '0'); } catch (e2) {}
  }
  function isMuted() { if (muted === null) muted = readMuted(); return muted; }
  function live() { return !!(ctx && !isMuted()); }

  /* 幂等：只建上下文与总增益，不发声 */
  function init() {
    if (ctx) return ctx;
    try {
      var C = Ctor();
      if (!C) return null;
      ctx = new C();
      master = ctx.createGain();
      master.gain.value = isMuted() ? 0 : 0.5;
      master.connect(ctx.destination);
    } catch (e) { ctx = null; master = null; }
    return ctx;
  }
  function unlock() {
    if (!init()) return;
    try { if (ctx.state === 'suspended' && ctx.resume) ctx.resume(); } catch (e) {}
  }
  function state() { return { ready: !!ctx, muted: isMuted(), ctxState: ctx && ctx.state ? ctx.state : 'none' }; }
  function setMuted(m) {
    muted = !!m;
    writeMuted(muted);
    try {
      if (master) master.gain.value = muted ? 0 : 0.5;
      if (muted) { if (eng) eng.g.gain.value = 0; if (sir) sir.g.gain.value = 0; }
    } catch (e) {}
  }

  /* 单音：振荡器 + 增益；缺 AudioParam 方法时退化为简单赋值（fake 上下文也能跑） */
  function beep(type, f0, f1, dur, vol, delay) {
    if (!live()) return;
    try {
      var t = ctx.currentTime + (delay || 0), o = ctx.createOscillator(), g = ctx.createGain(), p = o.frequency;
      o.type = type;
      p.value = f0;
      if (f1 && f1 !== f0 && p.setValueAtTime && p.linearRampToValueAtTime) {
        p.setValueAtTime(f0, t); p.linearRampToValueAtTime(f1, t + dur);
      }
      g.gain.value = vol;
      if (g.gain.setValueAtTime && g.gain.linearRampToValueAtTime) {
        g.gain.setValueAtTime(vol, t); g.gain.linearRampToValueAtTime(0.0001, t + dur);
      }
      o.connect(g); g.connect(master || ctx.destination);
      o.start(t); o.stop(t + dur + 0.03);
    } catch (e) {}
  }
  /* [type, f0, f1, dur, vol, delay] */
  var SFX = {
    click: [['square', 600, 600, 0.04, 0.10]],
    countdownTick: [['square', 440, 440, 0.10, 0.16]],
    countdownGo: [['square', 880, 880, 0.30, 0.18]],
    punchSwing: [['sawtooth', 1200, 500, 0.08, 0.12]],
    kickSwing: [['sawtooth', 800, 300, 0.11, 0.13]],
    riderHit: [['square', 240, 90, 0.09, 0.22], ['square', 110, 60, 0.12, 0.14, 0.02]],
    riderDown: [['sawtooth', 220, 60, 0.35, 0.20], ['square', 90, 50, 0.20, 0.12, 0.05]],
    playerHit: [['square', 180, 80, 0.10, 0.18]],
    playerCrash: [['sawtooth', 300, 40, 0.60, 0.24], ['square', 90, 50, 0.40, 0.16, 0.05]],
    playerRecover: [['square', 300, 500, 0.12, 0.10]],
    trafficHit: [['square', 180, 120, 0.25, 0.22], ['square', 240, 160, 0.25, 0.16]],
    policeRam: [['square', 150, 90, 0.22, 0.20]],
    policeSpawn: [['square', 700, 900, 0.20, 0.14], ['square', 900, 700, 0.20, 0.14, 0.20]],
    policeBust: [['sawtooth', 440, 110, 0.50, 0.22]],
    policeDown: [['square', 300, 100, 0.20, 0.20], ['sawtooth', 200, 60, 0.30, 0.16, 0.05]],
    policeEscape: [['square', 900, 600, 0.15, 0.12]],
    raceFinish: [['square', 523, 523, 0.09, 0.16], ['square', 659, 659, 0.09, 0.16, 0.09],
      ['square', 784, 784, 0.09, 0.16, 0.18], ['square', 1046, 1046, 0.12, 0.18, 0.27]],
    upgradeBought: [['square', 880, 880, 0.07, 0.14], ['square', 1320, 1320, 0.08, 0.14, 0.08]]
  };
  function onEvent(ev) {
    if (!ev || !ev.type || isMuted()) return;
    var list = SFX[ev.type];
    if (!list && ev.type === 'raceBusted') list = SFX.policeBust;
    if (!list) return;
    if (!init()) return;
    for (var i = 0; i < list.length; i++) beep(list[i][0], list[i][1], list[i][2], list[i][3], list[i][4], list[i][5]);
  }

  /* 引擎：锯齿 + 低通；active=false 时增益归 0（每帧由 main 调用） */
  function setEngine(o) {
    o = o || {};
    if (!ctx) {
      if (!o.active) return;
      if (!init()) return;
    }
    try {
      if (!eng) {
        var os = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter ? ctx.createBiquadFilter() : null;
        os.type = 'sawtooth'; os.frequency.value = 60; g.gain.value = 0;
        if (f) { f.type = 'lowpass'; f.frequency.value = 700; os.connect(f); f.connect(g); } else { os.connect(g); }
        g.connect(master || ctx.destination); os.start(0);
        eng = { os: os, g: g, f: f };
      }
      var sp = Math.max(0, Math.min(1, +o.speedNorm || 0)), thr = Math.max(0, Math.min(1, +o.throttle || 0));
      var act = !!o.active && !isMuted();
      eng.os.frequency.value = Math.round((55 + 105 * sp) * (o.offroad ? 0.7 : 1));
      eng.g.gain.value = act ? (0.05 + 0.07 * thr + 0.03 * sp) * (o.offroad ? 0.6 : 1) : 0;
    } catch (e) {}
  }
  /* 警笛：方波 700/900 Hz 每 0.4 s 交替 */
  function setSiren(on) {
    if (!ctx) { if (!on) return; if (!init()) return; }
    try {
      if (on && !isMuted()) {
        if (!sir) {
          var os = ctx.createOscillator(), g = ctx.createGain();
          os.type = 'square'; os.frequency.value = 700; g.gain.value = 0.04;
          os.connect(g); g.connect(master || ctx.destination); os.start(0);
          sir = { os: os, g: g };
        }
        sir.g.gain.value = 0.04;
        sir.os.frequency.value = (Math.floor((ctx.currentTime || 0) / 0.4) % 2) ? 900 : 700;
      } else if (sir) { sir.g.gain.value = 0; }
    } catch (e) {}
  }

  RR.Audio = {
    init: init, unlock: unlock, state: state, isMuted: isMuted, setMuted: setMuted,
    onEvent: onEvent, setEngine: setEngine, setSiren: setSiren
  };
})(typeof window !== 'undefined' ? window : globalThis);
