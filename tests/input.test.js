'use strict';
/* 包 E 输入/触控/音效测试（AC-19 / AC-20 / AC-21）；只 require tests/lib/load.js，不写文件、不起浏览器 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./lib/load');
const FILES = ['js/util.js', 'js/input.js', 'js/audio.js'];
const ACTS = ['left', 'right', 'gas', 'brake', 'punchL', 'punchR', 'kick', 'pause'];
function fakeBtn(act) {
  const h = {};
  return { dataset: { act }, addEventListener(t, fn) { (h[t] = h[t] || []).push(fn); },
    fire(t, ev) { (h[t] || []).forEach((fn) => fn(ev || { preventDefault() {} })); } };
}
function fakeDoc() {
  const h = {}, btns = ACTS.map(fakeBtn);
  const fire = (p) => (t, ev) => (h[p + t] || []).forEach((fn) => fn(ev || { preventDefault() {} }));
  return { btns, addEventListener(t, fn) { (h[t] = h[t] || []).push(fn); }, fire: fire(''), querySelectorAll() { return btns; },
    defaultView: { addEventListener(t, fn) { (h['w:' + t] = h['w:' + t] || []).push(fn); }, fire: fire('w:') } };
}
function fakeLS() { const m = {}; return { m, getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; }
function fakeCtx(c) {
  const node = (x) => Object.assign({ connect() {}, disconnect() {} }, x);
  return { currentTime: 0, state: 'running', sampleRate: 44100, destination: {}, resume() {},
    createOscillator() { c.osc++; return node({ type: 'square', frequency: { value: 0 }, start() {}, stop() {} }); },
    createGain() { c.gain++; return node({ gain: { value: 1 } }); }, createBufferSource() { c.buf++; return node({ buffer: null, loop: false, start() {}, stop() {} }); },
    createBiquadFilter() { c.flt++; return node({ type: 'lowpass', frequency: { value: 0 } }); } };
}
test('AC-20 mapKey：键盘映射与返回副本', () => {
  const R = load(['js/util.js', 'js/input.js']).RR, M = R.Input.mapKey, A = (x) => Array.from(x).sort();
  const T = { ArrowUp: ['up', 'gas'], ArrowDown: ['down', 'brake'], ArrowLeft: ['left'], ArrowRight: ['right'], KeyW: ['up', 'gas'],
    KeyS: ['down', 'brake'], KeyA: ['left'], KeyD: ['right'], KeyJ: ['punchL'], KeyK: ['punchR'], KeyL: ['kick'],
    KeyP: ['pause'], Escape: ['back'], Enter: ['confirm'], Space: ['confirm'], KeyM: ['mute'] };
  Object.keys(T).forEach((c) => assert.deepEqual(A(M(c)), A(T[c]), c));
  assert.deepEqual(Array.from(M('KeyZ')), [], '未知键返回 []');
  M('KeyJ').push('kick'); assert.deepEqual(Array.from(M('KeyJ')), ['punchL'], '返回副本');
  assert.equal(R.Input.KEYMAP.KeyJ.length, 1);
});
test('AC-20 press/release/snapshot：pressed 取走一次，held 保持', () => {
  const R = load(['js/util.js', 'js/input.js']).RR, b = R.Input.create();
  R.Input.press(b, 'punchL'); const s1 = R.Input.snapshot(b), s2 = R.Input.snapshot(b);
  assert.equal(s1.held.punchL, true); assert.equal(s1.pressed.punchL, true);
  assert.ok(!s2.pressed.punchL); assert.equal(s2.held.punchL, true);
  R.Input.release(b, 'punchL'); assert.ok(!R.Input.snapshot(b).held.punchL);
  assert.ok(!R.Input.snapshot(R.Input.empty()).held.gas);
});
test('AC-20 bind：keydown/keyup/repeat/blur/unbind', () => {
  const R = load(['js/util.js', 'js/input.js']).RR, d = fakeDoc(), buf = R.Input.create();
  const off = R.Input.bind(d, buf);
  d.fire('keydown', { code: 'KeyJ', repeat: false, preventDefault() {} });
  let s = R.Input.snapshot(buf);
  assert.equal(s.held.punchL, true); assert.equal(s.pressed.punchL, true);
  d.fire('keydown', { code: 'KeyJ', repeat: true, preventDefault() {} });
  assert.ok(!R.Input.snapshot(buf).pressed.punchL, 'repeat 不重复置 pressed');
  d.fire('keyup', { code: 'KeyJ' }); assert.ok(!R.Input.snapshot(buf).held.punchL, 'keyup 释放 held');
  d.fire('keydown', { code: 'ArrowUp', repeat: false, preventDefault() {} });
  assert.equal(R.Input.snapshot(buf).held.gas, true);
  d.defaultView.fire('blur');
  for (const k of ['gas', 'up', 'punchL']) assert.ok(!R.Input.snapshot(buf).held[k], 'blur 释放 ' + k);
  off(); d.fire('keydown', { code: 'KeyK', repeat: false, preventDefault() {} });
  assert.ok(!R.Input.snapshot(buf).pressed.punchR, 'unbind 后不再响应');
});
test('AC-21 触控 8 键：pointerdown/up/cancel/leave 与 pause', () => {
  const R = load(['js/util.js', 'js/input.js']).RR, d = fakeDoc(), buf = R.Input.create(), btn = (a) => d.btns.find((b) => b.dataset.act === a);
  R.Input.bind(d, buf);
  assert.deepEqual(Array.from(d.btns).map((b) => b.dataset.act), ACTS);
  btn('gas').fire('pointerdown', { preventDefault() {} });
  let s = R.Input.snapshot(buf);
  assert.equal(s.held.gas, true); assert.equal(s.pressed.gas, true);
  btn('gas').fire('pointerup'); assert.ok(!R.Input.snapshot(buf).held.gas);
  ['pointercancel', 'pointerleave'].forEach((t) => {
    btn('left').fire('pointerdown', { preventDefault() {} });
    assert.equal(R.Input.snapshot(buf).held.left, true);
    btn('left').fire(t);
    assert.ok(!R.Input.snapshot(buf).held.left, t + ' 释放 held');
  });
  btn('pause').fire('pointerdown', { preventDefault() {} });
  s = R.Input.snapshot(buf);
  assert.equal(s.held.pause, true); assert.equal(s.pressed.pause, true, 'pause 走 input，不经 act');
  btn('pause').fire('pointerleave'); assert.ok(!R.Input.snapshot(buf).held.pause);
});
test('AC-19 audio：事件合成振荡器、静音持久化、无 AudioContext 不抛错', () => {
  const c = { osc: 0, gain: 0, buf: 0, flt: 0 }, ls = fakeLS(), Ctx = function () { return fakeCtx(c); };
  const A = load(FILES, { window: { AudioContext: Ctx, localStorage: ls } }).RR.Audio;
  A.init(); A.unlock(); assert.equal(A.state().ready, true);
  ['countdownTick', 'countdownGo', 'punchSwing', 'kickSwing', 'riderHit', 'riderDown', 'playerCrash',
    'trafficHit', 'policeSpawn', 'policeBust', 'upgradeBought', 'raceFinish'].forEach((t) => {
    const before = c.osc;
    A.onEvent({ type: t });
    assert.ok(c.osc > before, t + ' 应创建振荡器');
  });
  A.setEngine({ active: true, speedNorm: 0.8, throttle: 1 }); A.setEngine({ active: false });
  A.setSiren(true); A.setSiren(false); A.setMuted(true);
  assert.equal(ls.m['roadrash.muted'], '1');
  const before = c.osc; A.onEvent({ type: 'riderHit' });
  assert.equal(c.osc, before, '静音后 onEvent 不发声');
  const A2 = load(FILES, { window: { AudioContext: Ctx, localStorage: ls } }).RR.Audio;
  assert.equal(A2.isMuted(), true, '刷新后仍静音');
  const A3 = load(FILES).RR.Audio; A3.init(); A3.unlock(); A3.onEvent({ type: 'riderHit' });
  A3.setEngine({ active: true, speedNorm: 0.5, throttle: 1 }); A3.setSiren(true); A3.setSiren(false); A3.setMuted(true);
  assert.equal(A3.state().ready, false, '无 AudioContext 时全部空转');
});
