/* 暴力摩托 · 工具函数（纯函数；emit 除外） */
(function (root) {
  'use strict';
  var RR = root.RR = root.RR || {};

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function approach(cur, target, delta) {
    if (cur < target) return Math.min(cur + delta, target);
    return Math.max(cur - delta, target);
  }
  function sign(v) { return v > 0 ? 1 : (v < 0 ? -1 : 0); }
  function round(v, n) { var m = Math.pow(10, n || 0); return Math.round(v * m) / m; }
  function pad2(n) { n = Math.floor(Math.abs(n)); return (n < 10 ? '0' : '') + n; }

  /* mulberry32：同 seed 同序列 */
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function emit(state, type, data) {
    state.events.push(Object.assign({ type: type }, data || {}));
  }

  function fmtTime(sec) {
    var t = Math.floor(Math.max(0, +sec || 0) * 10 + 1e-6);
    return pad2(Math.floor(t / 600)) + ':' + pad2(Math.floor((t % 600) / 10)) + '.' + (t % 10);
  }
  function fmtMoney(n) {
    var num = Math.round(+n || 0), sgn = num < 0 ? '-' : '', s = String(Math.abs(num)), out = '';
    while (s.length > 3) { out = ',' + s.slice(-3) + out; s = s.slice(0, -3); }
    return sgn + '$' + s + out;
  }
  function fmtSpeed(n) { return String(Math.round(+n || 0)); }

  RR.Util = {
    clamp: clamp, lerp: lerp, approach: approach, sign: sign, round: round, pad2: pad2,
    rng: rng, emit: emit, fmtTime: fmtTime, fmtMoney: fmtMoney, fmtSpeed: fmtSpeed
  };
})(typeof window !== 'undefined' ? window : globalThis);
