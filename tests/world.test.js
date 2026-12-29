'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./lib/load');
const POOL = ['铁皮·杰克', '红发薇拉', '黑胡子', '哑巴老K', '独眼龙', '铁娘子', '小旋风', '老烟枪', '灰狼', '铁锤', '夜莺', '秃鹫'];

/* RR.Combat 桩（combat.js 归 C；只实现 World 契约用到的 2 个入口并记录调用） */
function stubCombat(calls) {
  return {
    applyDamage(state, id, amount, opts) {
      calls.push({ fn: 'applyDamage', id, amount, opts: opts || {} });
      const e = id === 'player' ? state.player : (state.rivals.concat(state.police).find((x) => x.id === id) || null);
      if (!e) return { applied: false, hp: 0, down: false };
      if (id === 'player' && (state.player.crash > 0 || state.player.invuln > 0)) return { applied: false, hp: e.hp, down: false };
      e.hp = Math.max(0, e.hp - amount);
      if (id === 'player' && opts && opts.knockdown) { state.player.crash = 3.0; state.player.speed = 0; }
      return { applied: true, hp: e.hp, down: e.hp <= 0 };
    },
    startRivalAttack(state, r) {
      calls.push({ fn: 'startRivalAttack', id: r.id });
      if (r.attack || r.state === 'down' || r.finished || state.player.crash > 0) return false;
      r.attack = { t: 0, resolved: false }; r.state = 'attack'; return true;
    }
  };
}
const RIV = (lo, hi) => ({ count: 7, speed: [lo, hi], hpBase: 60, hpStep: 6, aggression: [0.35, 0.75] });
const TRF = (same, on, s1, s2) => ({ same, oncoming: on, speedSame: s1, speedOncoming: s2 });
const DEF = (id, len, traffic, police, rivals) => ({ id, theme: 'coast', lengthSeg: len, curves: [[80, 40, 3]], hills: [[60, 40, 1.5]], rivals, traffic, police });
const DEFS = {
  coast: DEF('coast', 600, TRF(6, 0, [55, 80], [0, 0]), { max: 0, heat: 99, speed: 0 }, RIV(150, 180)),
  canyon: DEF('canyon', 800, TRF(8, 2, [60, 85], [70, 95]), { max: 1, heat: 1, speed: 225 }, RIV(165, 200)),
  city: DEF('city', 1000, TRF(10, 4, [65, 90], [80, 105]), { max: 2, heat: 1, speed: 235 }, RIV(180, 215))
};
function world(id) {
  const calls = [];
  const RR = load(['js/util.js', 'js/road.js', 'js/world.js'], { window: { RR: { Combat: stubCombat(calls) } } }).RR;
  const P = { id: 'player', name: '阿飞', kind: 'player', x: 0, z: 0, speed: 0, hp: 100, maxHp: 100, state: 'ride', attack: null, cooldown: { punch: 0, kick: 0 }, wobble: 0, crash: 0, invuln: 0, offroad: false, offroadTime: 0, hitCooldown: 0, rank: 8, finished: false, finishTime: null };
  const state = { seed: 20260101, track: RR.Road.build(DEFS[id]), events: [], race: { status: 'running', elapsed: 0, rank: 8, policeSpawned: 0, heat: 0, busted: false }, player: P, rivals: [], traffic: [], police: [] };
  RR.World.startRace(state);
  return { W: RR.World, state, calls };
}
const step = (w, sec) => { for (let i = 0, n = Math.round(sec * 60); i < n; i++) w.W.tick(1 / 60, w.state); return w.state; };
const ev = (st, type) => st.events.filter((e) => e.type === type);
const far = (st) => st.rivals.forEach((r) => { r.z = 1000; });
const ids = (list) => JSON.parse(JSON.stringify(list)); // 跨 vm realm 比较用
test('AC-06 发车：7 名对手（名池/配色/hp 60+6i/发车格 z=(i+1)×2.2, x 交替 ±0.45）+ 玩家第 8', () => {
  const st = world('coast').state, a = world('coast').state;
  assert.equal(st.rivals.length, 7); assert.equal(new Set(st.rivals.map((r) => r.name)).size, 7); assert.equal(new Set(st.rivals.map((r) => r.palette)).size, 7);
  st.rivals.forEach((r, i) => {
    assert.ok(POOL.includes(r.name)); assert.equal(r.hp, 60 + 6 * i); assert.equal(r.maxHp, 60 + 6 * i);
    assert.equal(r.z, (i + 1) * 2.2); assert.equal(r.x, i % 2 === 0 ? -0.45 : 0.45); assert.equal(r.rank, 7 - i);
  });
  assert.equal(st.player.z, 0); assert.equal(st.race.rank, 8); assert.equal(st.player.rank, 8);
  assert.equal(st.race.policeSpawned, 0); assert.equal(st.police.length, 0);
  assert.deepEqual(ids(st.rivals.map((r) => [r.name, r.ai.cruise, r.ai.targetX])), ids(a.rivals.map((r) => [r.name, r.ai.cruise, r.ai.targetX])), '同 seed 可复现');
});
test('AC-07 名次：未冲线按 z 降序，冲线者按 finishTime 升序在前，rank 恰为 1..8', () => {
  const w = world('coast'), st = w.state, perm = () => [st.player.rank, ...st.rivals.map((r) => r.rank)].sort().join('');
  step(w, 0.1); assert.equal(st.race.rank, 8);
  st.player.z = 5000; step(w, 0.1); assert.equal(st.race.rank, 1); assert.equal(perm(), '12345678');
  st.player.z = 0; step(w, 0.1); assert.equal(st.race.rank, 8);
  st.player.z = 5000; st.rivals[0].z = 5001; st.rivals[1].z = 5002; st.rivals[2].z = 5003; step(w, 0.1);
  assert.equal(st.race.rank, 4);
  st.player.finished = true; st.player.finishTime = 50; st.rivals[0].z = 9000; st.rivals[0].finished = true; st.rivals[0].finishTime = 40;
  w.W.rankRiders(st); assert.equal(st.rivals[0].rank, 1); assert.equal(st.player.rank, 2);
  assert.equal(w.W.riderById(st, 'r1'), st.rivals[0]); assert.equal(w.W.riderById(st, 'player'), null);
  st.police.push({ id: 'p9' }); assert.equal(w.W.riderById(st, 'p9'), st.police[0]);
});
test('AC-12 World 侧：接触 −4/0.6s（速度各 ×0.90）；还手只在范围+aggression≥0.3 时经 startRivalAttack 发起', () => {
  let w = world('coast'), st = w.state, r = st.rivals[0]; far(st);
  r.z = st.player.z; r.x = st.player.x; r.cooldown.attack = 999; r.cooldown.contact = 0; st.player.speed = 100; step(w, 2);
  const hits = w.calls.filter((c) => c.fn === 'applyDamage' && c.id === 'player');
  assert.ok(hits.length >= 1 && hits.length <= 4, 'contact 次数=' + hits.length);
  assert.ok(hits.every((h) => h.amount === 4 && h.opts.kind === 'contact' && h.opts.from === 'r1'));
  assert.equal(st.player.hp, 100 - 4 * hits.length); assert.equal(st.player.hp % 4, 0);
  assert.ok(Math.abs(st.player.speed - 100 * Math.pow(0.9, hits.length)) < 1e-6, '玩家速度=' + st.player.speed);
  w = world('coast'); st = w.state; far(st);
  r = st.rivals.reduce((a, b) => (b.ai.aggression > a.ai.aggression ? b : a)); assert.equal(r.ai.aggression, 0.75);
  r.z = st.player.z; r.x = st.player.x; r.cooldown.attack = 0; r.cooldown.contact = 999; step(w, 0.05);
  assert.ok(w.calls.some((c) => c.fn === 'startRivalAttack' && c.id === r.id), '范围+高攻击性 → 发起');
  assert.ok(r.cooldown.attack > 1.1 && r.cooldown.attack <= 1.15, '冷却=' + r.cooldown.attack);
  w = world('coast'); st = w.state; far(st); st.rivals.forEach((x) => { x.cooldown.attack = 0; x.ai.aggression = 0.75; }); step(w, 0.5);
  assert.equal(w.calls.filter((c) => c.fn === 'startRivalAttack').length, 0, '不在范围不发起');
  w = world('coast'); st = w.state; far(st); r = st.rivals[0]; r.z = 0; r.x = 0; r.cooldown.attack = 0; r.cooldown.contact = 999; r.ai.aggression = 0.25; step(w, 0.2);
  assert.equal(w.calls.filter((c) => c.fn === 'startRivalAttack').length, 0, 'aggression<0.3 不发起');
});
test('AC-14 车流：数量 6/10/14；同向 −20 & ×0.45 & 冷却；对向 crash；不撞不动血', () => {
  for (const [id, n, onc] of [['coast', 6, 0], ['canyon', 10, 2], ['city', 14, 4]]) {
    const st = world(id).state;
    assert.equal(st.traffic.length, n, id); assert.equal(st.traffic.filter((c) => c.dir === -1).length, onc, id);
    st.traffic.forEach((c) => assert.ok(c.id && c.spriteW > 0 && c.halfLen > 0 && c.halfW > 0 && c.color));
  }
  let w = world('coast'), st = w.state, c; far(st);
  c = st.traffic[0]; c.z = st.player.z; c.x = st.player.x; c.dir = 1; c.speed = st.player.speed = 100; st.player.hitCooldown = 0; step(w, 0.02);
  assert.equal(st.player.hp, 80); assert.ok(Math.abs(st.player.speed - 45) < 1, 'speed=' + st.player.speed);
  assert.equal(ev(st, 'trafficHit')[0].kind, 'same'); assert.ok(st.player.hitCooldown > 0); step(w, 0.4); assert.equal(st.player.hp, 80, '0.4 s 内不二次结算');
  w = world('canyon'); st = w.state; far(st); c = st.traffic.filter((x) => x.dir === -1)[0]; c.z = st.player.z; c.x = st.player.x; c.speed = 70; step(w, 0.02);
  assert.ok(st.player.crash > 0); assert.equal(ev(st, 'trafficHit')[0].kind, 'oncoming');
  w = world('coast'); st = w.state; far(st); c = st.traffic[0]; c.z = st.player.z + 60; c.x = st.player.x + 0.5; step(w, 2);
  assert.equal(ev(st, 'trafficHit').length, 0); assert.equal(st.player.hp, 100);
});
test('AC-15 警察：门槛 policeSpawned<max && heat≥heat+policeSpawned（无在场警骑也出）；撞 10/抓捕/摔车清 bustT/击倒移除/摆脱', () => {
  let w = world('coast'), st = w.state; st.race.heat = 5; step(w, 30);
  assert.equal(st.police.length, 0); assert.equal(st.race.policeSpawned, 0); assert.equal(ev(st, 'policeSpawn').length, 0);
  w = world('canyon'); st = w.state; st.race.heat = 1; step(w, 0.5);
  assert.equal(st.police.length, 1); assert.equal(st.race.policeSpawned, 1); assert.equal(ev(st, 'policeSpawn')[0].id, 'p1');
  assert.equal(st.police[0].state, 'chase'); assert.equal(st.police[0].hp, 80);
  w = world('city'); st = w.state; st.race.heat = 1; step(w, 0.5);
  assert.equal(st.police.length, 1); assert.equal(st.race.policeSpawned, 1); st.race.heat = 2; step(w, 0.5);
  assert.equal(st.police.length, 2); assert.equal(st.race.policeSpawned, 2); assert.equal(ids(st.police.map((p) => p.id)).join(), 'p1,p2');
  w = world('canyon'); st = w.state; st.race.heat = 1; step(w, 0.5); let cop = st.police[0]; cop.z = st.player.z - 2; cop.x = st.player.x; step(w, 2.5);
  assert.equal(st.race.busted, true); assert.equal(ev(st, 'policeBust').length, 1);
  assert.ok(w.calls.some((c) => c.fn === 'applyDamage' && c.amount === 10 && c.opts.kind === 'police'), 'ram −10'); assert.ok(ev(st, 'policeRam').length >= 1);
  w = world('canyon'); st = w.state; st.race.heat = 1; step(w, 0.5); cop = st.police[0]; cop.z = st.player.z - 2; cop.x = st.player.x; st.player.crash = 1; step(w, 2.5);
  assert.equal(st.race.busted, false); assert.equal(cop.bustT, 0, 'crash>0 时 bustT 清零');
  w = world('canyon'); st = w.state; st.race.heat = 1; step(w, 0.5); cop = st.police[0]; cop.state = 'down'; cop.down = 2; step(w, 0.05);
  assert.equal(st.police.length, 1, 'down 计时未到不移除'); cop.down = 0; step(w, 1 / 60); assert.equal(st.police.length, 0, 'down 结束移除');
  w = world('canyon'); st = w.state; st.race.heat = 1; step(w, 0.5); cop = st.police[0]; cop.z = st.player.z - 60; cop.escapeT = 0; step(w, 3.2);
  assert.equal(st.police.length, 0); assert.equal(ev(st, 'policeEscape')[0].id, 'p1');
});
