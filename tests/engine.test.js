'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { load, ROOT, driver } = require('./lib/load');
/* ARCH §2 加载顺序（index.html 由 E 写死）；full=其他包就绪时 AC-05/AC-28 全栈用例才生效 */
const ORDER = ['js/util.js', 'js/road.js', 'js/save.js', 'js/input.js', 'js/audio.js', 'js/player.js', 'js/world.js', 'js/combat.js', 'js/race.js', 'js/render.js', 'js/ui.js', 'js/main.js'];
const A = ['js/util.js', 'js/road.js', 'js/render.js', 'js/main.js'], full = ORDER.every((f) => fs.existsSync(path.join(ROOT, f)));
const DEFER = 'deferred to task-12 integration：其他包（B/C/D/E）未实现';
function stubs() { /* 其他包未就绪时用 extra.window.RR 预置最小桩（main 只在调用期取 RR.*，故可注入） */
  const save = () => ({ version: 1, money: 300, unlocked: ['coast'], upgrades: { engine: 0, tires: 0, armor: 0, weapon: 0 }, best: { coast: 0, canyon: 0, city: 0 }, totals: { races: 0, wins: 0, knockdowns: 0, crashes: 0, earnings: 0 } });
  const T = (id) => ({ id: id || 'coast', theme: 'coast', lengthSeg: 600, curves: [[80, 40, 3], [180, 50, -4]], hills: [[60, 40, 1.5], [200, 60, -2.0]] });
  return { Save: { load: save, reset: save, store: () => true, isUnlocked: (s, id) => id === 'coast' }, Tracks: { get: T }, Shop: { buy: () => ({ ok: false, reason: 'poor' }) },
    Audio: { isMuted: () => false, setMuted: () => {}, state: () => ({ ready: false, muted: false }), init: () => {}, setEngine: () => {}, setSiren: () => {}, onEvent: () => {} },
    Input: { create: () => ({}), bind: () => () => {}, empty: () => ({ held: {}, pressed: {} }), snapshot: () => ({ held: {}, pressed: {} }) },
    Race: { start: (st) => { st.scene = 'race'; st.race.status = 'countdown'; return true; }, tick: (dt, st) => { st.race.elapsed += dt; } }, Player: { stats: () => ({ maxSpeed: 220 }) },
    UI: { isReady: () => false, init: () => {}, handleKeys: () => {}, update: () => {}, onEvent: () => {}, measure: () => ({ overflowX: false, hud: null, controls: null }) } };
}
const win = load(A, { window: { RR: stubs() } }), RR = win.RR;
test('AC-03 loader/命名空间/Util：load() 保留 extra.window、模块挂 RR、无 document 不 boot；工具函数与确定性', () => {
  assert.ok(RR.Util && RR.Road && RR.Render && RR.Game, 'RR.Util/Road/Render/Game 就绪');
  const w2 = load(['js/util.js'], { window: { RR: { marker: 1 } } }); assert.equal(w2.RR.marker, 1); assert.equal(typeof w2.RR.Util.clamp, 'function');
  assert.equal(win.__game, undefined); assert.equal(typeof RR.Game.createState, 'function'); const U = RR.Util;
  assert.equal(U.clamp(5, 0, 3), 3); assert.equal(U.clamp(-1, 0, 3), 0); assert.equal(U.lerp(10, 20, 0.25), 12.5); assert.equal(U.approach(0, 10, 3), 3); assert.equal(U.approach(9, 10, 3), 10);
  assert.equal(U.sign(-2), -1); assert.equal(U.sign(0), 0); assert.equal(U.round(1.2345, 2), 1.23); assert.equal(U.pad2(7), '07'); assert.equal(U.pad2(12), '12');
  assert.equal(U.fmtTime(83.4), '01:23.4'); assert.equal(U.fmtTime(0), '00:00.0'); assert.equal(U.fmtMoney(1200), '$1,200'); assert.equal(U.fmtMoney(0), '$0'); assert.equal(U.fmtSpeed(183.6), '184');
  const r1 = U.rng(7), r2 = U.rng(7); for (let i = 0; i < 4; i++) assert.equal(r1(), r2());
  const st = { events: [] }; U.emit(st, 'x', { n: 1 }); assert.equal(st.events[0].type, 'x'); assert.equal(st.events[0].n, 1);
});
test('AC-03 Road：常量/几何 build/segmentAt/curveAt/elevAt/project 定标与确定性', () => {
  const R = RR.Road, tr = RR.Game.createState().track;
  assert.deepEqual([R.C.SEG_LEN, R.C.HALF_WIDTH, R.C.CAM_HEIGHT, R.C.VFOV_DEG, R.C.DRAW_DISTANCE], [10, 6, 2.4, 50, 120]);
  assert.equal(tr.segments.length, 602); assert.equal(tr.lengthM, 6000); assert.equal(tr.segLen, 10); assert.equal(tr.halfWidth, 6); assert.equal(tr.segments[80].curve, 3); assert.equal(tr.segments[79].curve, 0); assert.equal(tr.segments[120].curve, 0);
  assert.ok(Math.abs(tr.segments[99].y - tr.segments[60].y - 1.4625) < 0.01); assert.equal(tr.segments[100].y, tr.segments[99].y);
  assert.deepEqual(R.build(RR.Tracks.get('coast')).segments[99], tr.segments[99], 'build 确定性（同 def 同结果）');
  assert.equal(R.segmentAt(tr, -50), 0); assert.equal(R.segmentAt(tr, 0), 0); assert.equal(R.segmentAt(tr, 5999), 599); assert.equal(R.segmentAt(tr, 1e9), 599);
  assert.equal(R.curveAt(tr, 800), 0.5); assert.equal(R.curveAt(tr, 790), 0); assert.equal(R.elevAt(tr, 900), tr.segments[90].y);
  const cam = { z: 0, x: 0, y: 2.4, w: 1280, h: 720, horizon: 302, focal: 772 }, p = R.project(cam, { z: 7, x: 0, y: 0 });
  assert.ok(Math.abs(p.x - 640) < 1e-6 && Math.abs(p.y - (302 + 772 / 7 * 2.4)) < 1e-6 && Math.abs(p.scale - 772 / 7) < 1e-9);
  assert.equal(R.project(cam, { z: 0.4, x: 0, y: 0 }), null); assert.equal(R.project(cam, { z: 0, x: 0, y: 0 }), null);
});
test('AC-22/25 Render：resize 定标（focal/horizon/behind/follow）与 playerBox 三视口', () => {
  const st = RR.Game.createState(), R = RR.Render, cases = [[1280, 720, false, 772, 302, 7, 0.75, [574, 357, 132, 210]], [390, 844, true, 905, 287, 7, 0.90, [118, 351, 155, 246]], [844, 390, true, 418, 140, 8, 0.75, [391, 166, 63, 99]]];
  for (const [w, h, touch, focal, horizon, behind, follow, box] of cases) {
    R.resize(st, w, h, 2, touch);
    assert.equal(st.camera.horizon, horizon, w + 'x' + h + ' horizon'); assert.ok(Math.abs(st.camera.focal - focal) < 1, 'focal ' + st.camera.focal);
    assert.equal(st.camera.behind, behind); assert.ok(Math.abs(st.camera.follow - follow) < 1e-9); assert.deepEqual([st.view.w, st.view.h, st.view.dpr, st.view.portrait, st.view.touch], [w, h, 2, h > w, touch]);
    const b = R.playerBox(st); assert.deepEqual([b.x, b.y, b.w, b.h], box, w + 'x' + h + ' playerBox');
  }
});
test('AC-03/23 Game：act 动作表、step 暂停与事件清空、同 seed/同输入可复现（AC-28 A 包范围）', () => {
  const st = RR.Game.createState(), d = driver(RR, st);
  assert.equal(st.scene, 'title'); assert.equal(st.race.status, 'idle'); assert.equal(st.player.z, 0);
  assert.equal(RR.Game.act(st, 'title:start'), true); assert.equal(st.scene, 'select'); assert.equal(RR.Game.act(st, 'select:back'), true); assert.equal(st.scene, 'title'); assert.equal(RR.Game.act(st, 'nope:x'), false);
  assert.equal(d.sim(0.05), 3); assert.ok(Math.abs(st.time - 0.05) < 1e-9, 'time=' + st.time); assert.equal(RR.Game.act(st, 'select:start', 'coast'), true); assert.equal(st.scene, 'race');
  d.hold('gas', true).sim(0.1); assert.ok(st.race.elapsed > 0.09, 'Race.tick 被调用: ' + st.race.elapsed);
  d.press('pause').sim(1 / 60); assert.equal(st.paused, true);
  const e0 = st.race.elapsed; d.sim(0.5); assert.equal(st.race.elapsed, e0, '暂停时 race 不推进'); RR.Game.act(st, 'pause:resume'); st.events.push({ type: 'x' }); d.sim(1 / 60); assert.equal(st.events.length, 0, '事件每步清空');
  function run() { const s = RR.Game.createState(), g = driver(RR, s); RR.Game.act(s, 'select:start', 'coast'); g.hold('gas', true).sim(2); g.hold('left', true).sim(1); return [s.time, s.race.elapsed, s.player.z, s.player.speed, s.camera.z, RR.Util.rng(s.seed)()]; }
  assert.deepEqual(run(), run(), '同 seed/同输入两次运行逐字段一致');
});
test('AC-05/AC-28 全栈：驾驶物理数值、暂停、三赛道 sim(120) 不抛错且可复现（其他包就绪后生效）', { skip: full ? false : DEFER }, () => {
  const R = load(ORDER).RR, st = R.Game.createState(), d = driver(R, st);
  assert.ok(R.Util && R.Road && R.Tracks && R.Player && R.Combat && R.World && R.Race, '全 12 模块就绪');
  R.Race.start(st, 'coast', true); assert.equal(st.player.z, 0, '起点 z===0'); st.rivals = []; st.traffic = []; st.police = []; /* AC-05 隔离前置（ACCEPTANCE:42） */ d.sim(3.05); assert.equal(st.race.status, 'running', '过倒计时进入 running');
  d.hold('gas', true).sim(4); assert.ok(st.player.speed > 110, '4s speed=' + st.player.speed); assert.ok(st.player.z > 0, 'z 增加');
  d.sim(6); assert.ok(st.player.speed >= 205 && st.player.speed <= 220, '10s speed=' + st.player.speed);
  d.sim(6); assert.ok(st.player.speed >= 217, '16s speed=' + st.player.speed);
  const v0 = st.player.speed; d.hold('gas', false).hold('brake', true).sim(1); assert.ok(v0 - st.player.speed >= 80, 'brake drop=' + (v0 - st.player.speed));
  d.hold('brake', false); const x0 = st.player.x; d.hold('left', true).sim(0.5); assert.ok(st.player.x < x0, 'left x=' + st.player.x);
  st.player.x = 1.05; st.player.hp = 100; d.hold('left', false).sim(2); assert.ok(st.player.speed <= 90 && st.player.hp < 100, '路外限速/掉血'); st.player.x = 1.3; d.sim(1 / 60); assert.equal(st.player.state, 'crash', 'x=1.3 撞障碍摔车');
  function once(id) { const s = R.Game.createState(), g = driver(R, s); R.Race.start(s, id, true); g.hold('gas', true).sim(120); return s; }
  for (const id of ['coast', 'canyon', 'city']) { const s = once(id); assert.ok(s.player.z >= 0 && s.race.rank >= 1 && s.race.rank <= 8, id + ' sim(120) 无异常'); }
  const a = once('coast'), b = once('coast'); assert.equal(a.player.z, b.player.z); assert.equal(a.player.speed, b.player.speed); assert.equal(a.race.rank, b.race.rank, 'coast sim(120) 可复现');
});
