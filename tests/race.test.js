'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), { load, driver } = require('./lib/load');
/* 只加载 A+D 包；Player/Combat/World 用桩（B/C 未就绪也能跑）。J() 把 vm 沙箱对象转成本域值再深比较 */
const FILES = ['js/util.js', 'js/road.js', 'js/save.js', 'js/race.js', 'js/main.js'];
const EMPTY = { held: {}, pressed: {} }, GAS = { held: { gas: true }, pressed: {} }, TRACKS = ['coast', 'canyon', 'city'];
const J = (v) => JSON.parse(JSON.stringify(v)), DJ = (a, b, m) => assert.deepEqual(J(a), J(b), m);
function stubs() {
  const tickP = (dt, s, i) => { if (i && i.held && i.held.gas) s.player.z += 30 * dt; };
  const resetP = (s) => { Object.assign(s.player, { x: 0, z: 0, speed: 0, hp: 100, maxHp: 100, state: 'ride', attack: null, cooldown: { punch: 0, kick: 0 }, wobble: 0, crash: 0, invuln: 0, offroad: false, offroadTime: 0, hitCooldown: 0, rank: 8, finished: false, finishTime: null }); };
  const startRace = (s) => {
    s.rivals = []; for (let i = 0; i < 7; i++) s.rivals.push({ id: 'r' + (i + 1), name: '对手' + (i + 1), x: i % 2 ? -0.45 : 0.45, z: (i + 1) * 2.2, speed: 0, hp: 60 + i * 6, maxHp: 60 + i * 6, state: 'ride', attack: null, rank: 8 - i, finished: false, finishTime: null });
    s.traffic = []; s.police = []; s.race.rank = 8; s.race.policeSpawned = 0;
  };
  return { Player: { stats: () => ({ maxSpeed: 220 }), reset: resetP, tick: tickP }, Combat: { reset: (s) => { s.player.hp = s.player.maxHp = 100; }, tick: () => {} }, World: { startRace: startRace, tick: () => {}, rankRiders: () => {} } };
}
const boot = (opts) => { const o = opts || {}, win = o.window || {}; win.RR = stubs(); return load(FILES, Object.assign({}, o, { window: win })).RR; };
const memStorage = () => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } }; };
const passCountdown = (RR, st) => { for (let i = 0; i < 185; i++) RR.Race.tick(1 / 60, st, EMPTY); };
test('AC-04 三条赛道数据与解锁', () => {
  const RR = boot(), T = RR.Tracks, U = RR.Save;
  assert.equal(T.list.length, 3); DJ(T.ids, TRACKS); DJ(T.list.map((d) => d.id), TRACKS);
  DJ(T.list.map((d) => d.lengthSeg), [600, 800, 1000]); DJ(T.list.map((d) => d.prize.length), [8, 8, 8]);
  for (const d of T.list) {
    assert.ok(d.name && d.en && d.theme && d.unlockText && d.stars >= 1 && d.stars <= 3 && d.curves.length >= 4 && d.hills.length >= 4, d.id + ' 基础字段');
    assert.equal(d.rivals.count, 7); assert.equal(d.rivals.hpBase, 60); assert.equal(d.rivals.hpStep, 6);
    assert.ok(Array.isArray(d.rivals.speed) && d.rivals.speed.length === 2 && Array.isArray(d.rivals.aggression) && Array.isArray(d.traffic.speedSame) && Array.isArray(d.traffic.speedOncoming), d.id + ' 数组字段');
    assert.ok(typeof d.traffic.same === 'number' && typeof d.traffic.oncoming === 'number' && typeof d.police.max === 'number' && typeof d.police.heat === 'number' && typeof d.police.speed === 'number', d.id + ' 数值字段');
    assert.equal(T.get(d.id), d);
  }
  DJ(T.get('coast').traffic, { same: 6, oncoming: 0, speedSame: [55, 80], speedOncoming: [0, 0] }); assert.equal(T.get('nope'), null);
  DJ(T.get('canyon').traffic.speedOncoming, [70, 95]); DJ(T.get('city').traffic.speedOncoming, [80, 105]);
  DJ(T.get('coast').police, { max: 0, heat: 99, speed: 0 }); DJ(T.get('coast').prize, [1200, 700, 400, 200, 100, 50, 25, 0]);
  assert.equal(U.isUnlocked({ best: { coast: 0 } }, 'coast'), true); assert.equal(U.isUnlocked({ best: { coast: 0 } }, 'canyon'), false); assert.equal(U.isUnlocked({ best: { coast: 3 } }, 'canyon'), true);
  assert.equal(U.isUnlocked({ best: { coast: 4 } }, 'canyon'), false); assert.equal(U.isUnlocked({ best: { canyon: 2 } }, 'city'), true); assert.equal(U.isUnlocked({ best: { canyon: 3 } }, 'canyon'), false);
  DJ(U.computeUnlocked({ best: { coast: 1, canyon: 3 } }), ['coast', 'canyon', 'city']);
  const st = RR.Game.createState();
  assert.equal(RR.Race.start(st, 'coast', true), true); assert.equal(st.track.lengthM, 6000); assert.equal(st.trackId, 'coast'); assert.equal(RR.Race.start(st, 'canyon', false), false, '未解锁不可开');
  st.save.best.coast = 1; st.save.unlocked = U.computeUnlocked(st.save); assert.equal(RR.Race.start(st, 'canyon', false), true);
  assert.equal(st.track.lengthM, 8000); assert.equal(st.trackId, 'canyon');
  st.save.best.canyon = 2; st.save.unlocked = U.computeUnlocked(st.save); assert.equal(RR.Race.start(st, 'city', false), true); assert.equal(st.track.lengthM, 10000);
  assert.equal(RR.Race.start(st, 'nope', true), false, '未知赛道');
});
test('AC-08 冲线结算（第 1 名）与结果场景', () => {
  const RR = boot(), st = RR.Game.createState();
  assert.equal(RR.Race.start(st, 'coast', true), true);
  assert.equal(st.scene, 'race'); assert.equal(st.race.status, 'countdown'); assert.equal(st.race.countdown, 3); assert.ok(st.events.some((e) => e.type === 'countdownTick' && e.n === 3), '开场 countdownTick{n:3}');
  passCountdown(RR, st); assert.equal(st.race.status, 'running');
  st.player.z = 5995; for (let i = 0; i < 60 && st.race.status === 'running'; i++) RR.Race.tick(1 / 60, st, GAS);
  assert.equal(st.race.status, 'finished'); assert.equal(st.race.outcome, 'finished'); assert.equal(st.race.finalRank, 1);
  const r = st.race.result;
  assert.equal(r.trackId, 'coast'); assert.equal(r.rank, 1); assert.equal(r.time, st.player.finishTime); assert.equal(r.prize, 1200); assert.equal(r.knockdownBonus, 0); assert.equal(r.policeBonus, 0);
  assert.equal(r.fine, 0); assert.equal(r.total, 1200); assert.equal(r.moneyBefore, 300); assert.equal(r.moneyAfter, 1500);
  assert.equal(r.total, r.prize + r.knockdownBonus + r.policeBonus - r.fine, 'total = prize + bonuses - fine');
  assert.equal(st.save.money, 1500); assert.equal(st.save.best.coast, 1); assert.ok(st.save.unlocked.indexOf('canyon') >= 0); assert.equal(st.player.finished, true);
  assert.equal(st.race.results.length, 8); assert.equal(st.race.results[0].player, true); assert.equal(st.race.results[0].rank, 1); assert.ok(st.events.some((e) => e.type === 'raceFinish' && e.rank === 1), 'raceFinish{rank}');
  for (let i = 0; i < 80; i++) RR.Race.tick(1 / 60, st, EMPTY);
  assert.ok(st.race.finishDelay >= 1.2); assert.equal(st.scene, 'result'); assert.equal(RR.Race.finish(st, 'finished'), false, 'finish 幂等'); assert.equal(st.save.money, 1500, '不重复结账');
});
test('AC-09 名次奖金表（3 赛道 × 8 名次 + 被捕）', () => {
  for (const id of TRACKS) {
    const RR = boot(), def = RR.Tracks.get(id);
    for (let n = 0; n < 8; n++) {
      const st = RR.Game.createState(); assert.equal(RR.Race.start(st, id, true), true); passCountdown(RR, st);
      for (let i = 0; i < 7; i++) { const rv = st.rivals[i]; rv.finished = i < n; rv.finishTime = i < n ? 90 + i : null; rv.z = 100 - i; }
      st.player.z = st.track.lengthM - 2; for (let i = 0; i < 30 && st.race.status === 'running'; i++) RR.Race.tick(1 / 60, st, GAS);
      assert.equal(st.race.status, 'finished', id + ' N=' + n); assert.equal(st.race.outcome, 'finished'); assert.equal(st.race.finalRank, n + 1, id + ' rank N=' + n);
      assert.equal(st.race.result.prize, def.prize[n], id + ' prize N=' + n); assert.equal(st.race.result.fine, 0);
      assert.equal(st.race.results.length, 8); assert.equal(st.race.results[n].player, true, id + ' 成绩插入位置');
    }
    const st = RR.Game.createState(); RR.Race.start(st, id, true); passCountdown(RR, st);
    st.race.busted = true; RR.Race.tick(1 / 60, st, EMPTY);
    assert.equal(st.race.status, 'finished'); assert.equal(st.race.outcome, 'busted'); assert.equal(st.race.finalRank, 8); assert.equal(st.race.result.prize, 0);
    assert.equal(st.race.result.fine, 300); assert.equal(st.race.result.total, -300); assert.ok(st.events.some((e) => e.type === 'raceBusted'));
  }
});
test('AC-15 警察赛道数据与击倒/被捕结算（D 范围；生成与抓捕由 World/Combat 负责）', () => {
  const RR = boot(), T = RR.Tracks;
  DJ([T.get('coast').police.max, T.get('canyon').police.max, T.get('canyon').police.speed, T.get('city').police.max, T.get('city').police.speed], [0, 1, 225, 2, 235]);
  const st = RR.Game.createState(); RR.Race.start(st, 'city', true); passCountdown(RR, st);
  st.race.knockdowns = 2; st.race.policeKnockdowns = 2; st.player.z = st.track.lengthM - 2;
  for (let i = 0; i < 30 && st.race.status === 'running'; i++) RR.Race.tick(1 / 60, st, GAS);
  const r = st.race.result;
  assert.equal(r.prize, 3600); assert.equal(r.knockdownBonus, 240); assert.equal(r.policeBonus, 800); assert.equal(r.total, 3600 + 240 + 800); assert.equal(st.save.money, 300 + 4640);
  const st2 = RR.Game.createState(); RR.Race.start(st2, 'canyon', true); passCountdown(RR, st2);
  st2.race.busted = true; st2.race.knockdowns = 1; st2.race.policeKnockdowns = 0; RR.Race.tick(1 / 60, st2, EMPTY);
  assert.equal(st2.race.outcome, 'busted'); assert.equal(st2.race.result.prize, 0); assert.equal(st2.race.result.fine, 300); assert.equal(st2.race.result.total, 120 - 300);
  const st3 = RR.Game.createState(); RR.Race.start(st3, 'coast', true); passCountdown(RR, st3);
  st3.race.busted = true; st3.player.z = 5999.8; RR.Race.tick(1 / 60, st3, GAS);
  assert.equal(st3.race.outcome, 'finished', '冲线优先于被捕');
});
test('AC-16 商店升级（价格/购买/落盘/事件）', () => {
  const store = memStorage(), RR = boot({ localStorage: store }), S = RR.Shop, st = RR.Game.createState();
  assert.equal(S.catalog.length, 4); DJ(S.catalog.map((c) => c.key), ['engine', 'tires', 'armor', 'weapon']);
  DJ(S.catalog.map((c) => c.costs), [[600, 1200, 2000], [500, 1000, 1700], [500, 1000, 1700], [600, 1200, 2000]]);
  assert.equal(S.catalog.reduce((a, c) => a + c.costs.reduce((x, y) => x + y, 0), 0), 14000, '满级总花费 14000');
  assert.equal(S.price('engine', 0), 600); assert.equal(S.price('engine', 2), 2000); assert.equal(S.price('engine', 3), null); assert.equal(S.price('nope', 0), null);
  st.save.money = 300; DJ(S.next(st, 'engine'), { level: 0, max: 3, cost: 600, canBuy: false, reason: 'poor' }); DJ(S.buy(st, 'engine'), { ok: false, reason: 'poor' });
  assert.equal(st.save.money, 300); assert.equal(st.save.upgrades.engine, 0); assert.equal(store.getItem('roadrash.save'), null, '失败不落盘');
  st.save.money = 600; DJ(S.buy(st, 'engine'), { ok: true, cost: 600, level: 1 });
  assert.equal(st.save.money, 0); assert.equal(st.save.upgrades.engine, 1); assert.ok(st.events.some((e) => e.type === 'upgradeBought' && e.key === 'engine' && e.level === 1), 'upgradeBought{key,level}');
  assert.equal(JSON.parse(store.getItem('roadrash.save')).upgrades.engine, 1, '立即落盘'); DJ(S.next(st, 'engine'), { level: 1, max: 3, cost: 1200, canBuy: false, reason: 'poor' });
  st.save.money = 99999; assert.equal(S.buy(st, 'engine').ok, true); assert.equal(S.buy(st, 'engine').ok, true);
  DJ(S.buy(st, 'engine'), { ok: false, reason: 'max' }); assert.equal(st.save.upgrades.engine, 3, '等级停在 3');
  assert.equal(S.next(st, 'engine').reason, 'max'); assert.equal(S.next(st, 'engine').cost, null); assert.equal(S.next(st, 'engine').canBuy, false);
  assert.ok(S.describe('engine', 1).indexOf('极速 +20 km/h') >= 0); assert.equal(S.describe('nope', 1), ''); assert.equal(S.buy(st, 'nope').ok, false);
  const bad = { getItem: () => null, setItem() { throw new Error('quota'); } }, R2 = boot({ localStorage: bad }), st2 = R2.Game.createState();
  st2.save.money = 600; DJ(R2.Shop.buy(st2, 'engine'), { ok: true, cost: 600, level: 1 }, '写盘抛错不阻断购买');
});
test('AC-17 存档持久化（applyResult 落盘 / 读回 / 静音 key / reset）', () => {
  const store = memStorage(), RR = boot({ localStorage: store }), S = RR.Save, d = S.load(), st = RR.Game.createState();
  assert.equal(d.money, 300); DJ(d.unlocked, ['coast']); DJ(d.upgrades, { engine: 0, tires: 0, armor: 0, weapon: 0 }); DJ(d.best, { coast: 0, canyon: 0, city: 0 });
  st.race.knockdowns = 2; st.race.crashes = 1;
  const res = { trackId: 'coast', rank: 1, time: 100, prize: 1200, knockdownBonus: 240, policeBonus: 0, fine: 0, total: 1440, outcome: 'finished' };
  assert.equal(S.applyResult(st, res), st.save, '返回 state.save');
  assert.equal(st.save.money, 1740); assert.equal(st.save.best.coast, 1); assert.ok(st.save.unlocked.indexOf('canyon') >= 0); DJ(st.save.totals, { races: 1, wins: 1, knockdowns: 2, crashes: 1, earnings: 1440 });
  const raw = JSON.parse(store.getItem('roadrash.save'));
  DJ(Object.keys(raw).sort(), ['best', 'money', 'totals', 'unlocked', 'upgrades', 'version']); assert.equal(raw.version, 1); assert.equal(raw.money, 1740);
  DJ(S.load(store), st.save, 'fake storage 读回一致'); DJ(S.load(), st.save, '缺省 localStorage（注入的 fake）读回一致');
  S.applyResult(st, { trackId: 'coast', rank: 5, total: 0, outcome: 'finished' }); assert.equal(st.save.best.coast, 1, '更差名次不覆盖 best');
  S.applyResult(st, { trackId: 'canyon', rank: 1, total: 0, outcome: 'busted' }); assert.equal(st.save.best.canyon, 0, '被捕不更新 best');
  S.setMuted(true); assert.equal(store.getItem('roadrash.muted'), '1'); assert.equal(S.getMuted(), true); S.setMuted(false); assert.equal(store.getItem('roadrash.muted'), '0'); assert.equal(S.getMuted(), false);
  DJ(S.reset(store), S.defaults()); assert.equal(store.getItem('roadrash.save'), null);
});
test('AC-18 存档容错（version!==1 整包回退 / 字段夹取 / 不抛错）', () => {
  const RR = boot(), S = RR.Save, D = S.defaults(), f = (s) => ({ getItem: () => s, setItem() {}, removeItem() {} });
  DJ(S.load(f('not json')), D, '坏 JSON → 默认'); DJ(S.load(f('{}')), D, '{} → 默认'); DJ(S.load(f('{"version":99,"money":-5,"upgrades":{"engine":9},"best":{"coast":99}}')), D, 'version!==1 整包默认（money 仍 300）');
  const ok = S.load(f('{"version":1,"money":-5,"upgrades":{"engine":9,"zzz":2},"best":{"coast":99,"nope":1}}'));
  assert.equal(ok.money, 0); assert.equal(ok.upgrades.engine, 3); assert.equal('zzz' in ok.upgrades, false); assert.equal(ok.best.coast, 8); assert.equal('nope' in ok.best, false); DJ(ok.unlocked, ['coast']);
  const u = S.load(f('{"version":1,"money":250,"unlocked":["coast","city"],"upgrades":{"tires":2},"best":{"coast":2,"canyon":0,"city":0},"totals":{"races":3}}'));
  DJ(u.unlocked, ['coast', 'canyon'], 'unlocked 由 best 派生'); assert.equal(u.upgrades.engine, 0); assert.equal(u.upgrades.tires, 2); assert.equal(u.totals.races, 3); assert.equal(u.totals.wins, 0);
  assert.doesNotThrow(() => S.load(null)); DJ(S.load(null), D, '无 localStorage 不抛错');
  const boom = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); }, removeItem() { throw new Error('x'); } };
  DJ(S.load(boom), D); assert.equal(S.store(D, boom), false); assert.equal(S.setMuted(true, boom), false); assert.equal(S.getMuted(boom), false); assert.doesNotThrow(() => S.reset(boom));
});
test('AC-23 场景流程与暂停（Race.start/tick/finish 接入 Game）', () => {
  const RR = boot(), st = RR.Game.createState(), d = driver(RR, st), G = RR.Game;
  assert.equal(G.act(st, 'title:start'), true); assert.equal(st.scene, 'select'); assert.equal(G.act(st, 'select:start', 'canyon'), false); assert.equal(st.scene, 'select', '未解锁无效果');
  assert.equal(G.act(st, 'select:start', 'coast'), true); assert.equal(st.scene, 'race'); assert.equal(st.race.status, 'countdown');
  const rz = st.rivals.map((r) => r.z);
  d.sim(1); assert.equal(st.race.status, 'countdown'); assert.equal(st.player.z, 0, '倒计时玩家不动'); DJ(st.rivals.map((r) => r.z), rz, '倒计时对手不动');
  d.sim(2.1); assert.equal(st.race.status, 'running', '过倒计时 running'); d.hold('gas', true).sim(1); assert.ok(st.player.z > 10, '开赛后前进 z=' + st.player.z);
  assert.equal(G.act(st, 'pause:toggle'), true); assert.equal(st.paused, true);
  const e0 = st.race.elapsed, z0 = st.player.z; d.sim(5); assert.equal(st.race.elapsed, e0, '暂停时钟冻结'); assert.equal(st.player.z, z0, '暂停不动');
  assert.equal(G.act(st, 'pause:resume'), true); d.sim(0.2); assert.ok(st.race.elapsed > e0 && st.player.z > z0, '继续后恢复');
  st.player.z = 5995; d.sim(0.5); assert.equal(st.race.status, 'finished'); assert.equal(st.race.outcome, 'finished'); d.sim(1.3); assert.equal(st.scene, 'result', 'finishDelay 后进 result');
  assert.equal(G.act(st, 'result:garage'), true); assert.equal(st.scene, 'garage'); assert.equal(G.act(st, 'garage:back'), true); assert.equal(st.scene, 'result');
  assert.equal(G.act(st, 'result:again'), true); assert.equal(st.scene, 'race'); assert.equal(st.race.status, 'countdown'); assert.equal(st.race.elapsed, 0, '重开 elapsed 归零');
  assert.ok(st.events.some((e) => e.type === 'countdownTick' && e.n === 3), '重开重新倒计时'); assert.equal(G.act(st, 'pause:quit'), true); assert.equal(st.scene, 'select');
});
