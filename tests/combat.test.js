'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./lib/load');
/* 只依赖 A 包 util/road（B/D/E 未落地也能跑）；state 按 ARCH §5 自建 */
const DEF = { id: 'coast', name: '海岸公路', en: 'Coast', theme: 'coast', lengthSeg: 600, curves: [], hills: [] };
const FILES = ['js/util.js', 'js/road.js', 'js/player.js', 'js/combat.js'];
function setup(up) {
  const RR = load(FILES).RR;
  const st = {
    version: 1, scene: 'race', paused: false, time: 0, seed: 1, track: RR.Road.build(DEF), events: [], traffic: [], rivals: [], police: [],
    save: { version: 1, money: 300, unlocked: ['coast'], upgrades: Object.assign({ engine: 0, tires: 0, armor: 0, weapon: 0 }, up || {}), best: {}, totals: {} },
    race: { status: 'running', outcome: null, countdown: 0, elapsed: 0, rank: 8, finalRank: 0, knockdowns: 0, policeKnockdowns: 0, policeSpawned: 0, heat: 0, crashes: 0, busted: false, finishDelay: 0, result: null, results: [] },
    player: { id: 'player', name: '阿飞', kind: 'player', x: 0, z: 0, speed: 0, hp: 100, maxHp: 100, state: 'ride', attack: null, cooldown: { punch: 0, kick: 0 }, wobble: 0, crash: 0, invuln: 0, offroad: false, offroadTime: 0, hitCooldown: 0, rank: 8, finished: false, finishTime: null }
  };
  RR.Player.reset(st); RR.Combat.reset(st);
  return { RR, st };
}
function mkRival(id, x, z, hp) {
  return { id, name: '铁皮·杰克', kind: 'rival', palette: 'blue', x, z, speed: 0, hp, maxHp: hp, state: 'ride', attack: null, wobble: 0, down: 0, invuln: 0,
    cooldown: { attack: 0, contact: 999 }, ai: { cruise: 165, lane: x, targetX: x, aggression: 0.5 }, rank: 1, finished: false, finishTime: null };
}
/* 固定步长 1/60，顺序同 Race.tick（Player.tick → Combat.tick）；返回本段累计事件 */
function sim(RR, st, sec, held, press) {
  const n = Math.round(sec * 60), h = held || {}, seen = [];
  for (let i = 0; i < n; i++) {
    st.time += 1 / 60;
    const inp = { held: h, pressed: (i === 0 && press) ? press : {} };
    RR.Player.tick(1 / 60, st, inp); RR.Combat.tick(1 / 60, st, inp);
    for (const e of st.events) seen.push(e); st.events.length = 0;
  }
  return seen;
}
const has = (ev, type, f) => ev.some((e) => e.type === type && (!f || f(e)));

test('AC-05 属性表：基础 / 满级 / engine L1（GAME_DESIGN §5.2）', () => {
  const { RR, st } = setup(), s0 = RR.Player.stats(st), s3 = RR.Player.stats(setup({ engine: 3, tires: 3, armor: 3, weapon: 3 }).st), s1 = RR.Player.stats(setup({ engine: 1 }).st);
  assert.deepEqual([s0.maxSpeed, s0.accel, s0.brake, s0.coast, s0.offRoadCap, s0.maxHp, s0.crashRecover, s0.meleeMul], [220, 40, 90, 14, 90, 100, 3, 1]);
  assert.ok(Math.abs(s0.steerRate - 1.1) < 1e-9 && s0.driftScale === 1); assert.deepEqual([st.player.z, st.player.rank, st.player.hp], [0, 8, 100], '发车格 z=0/rank=8/hp=100');
  assert.deepEqual([s3.maxSpeed, s3.accel, s3.maxHp, s3.crashRecover, s3.offRoadCap, s3.meleeMul], [280, 52, 175, 2.25, 135, 1.75]);
  assert.ok(Math.abs(s3.steerRate - 1.546) < 0.002 && Math.abs(s3.driftScale - 0.68) < 0.01); assert.deepEqual([s1.maxSpeed, s1.accel], [240, 44]);
});

test('AC-05 驾驶物理：加速渐近 / 刹车 / 转向 / 路外限速掉血 / 障碍摔车', () => {
  const { RR, st } = setup(), p = st.player;
  sim(RR, st, 4, { gas: true }); assert.ok(p.speed > 110 && p.z > 0, '4s speed=' + p.speed + ' z=' + p.z);
  sim(RR, st, 6, { gas: true }); assert.ok(p.speed >= 205 && p.speed <= 220, '10s speed=' + p.speed);
  sim(RR, st, 6, { gas: true }); assert.ok(p.speed >= 217, '16s speed=' + p.speed);
  const vb = p.speed; sim(RR, st, 1, { brake: true }); assert.ok(vb - p.speed >= 80, 'brake drop=' + (vb - p.speed));
  const x0 = p.x; sim(RR, st, 0.5, { left: true }); assert.ok(p.x < x0 - 0.1, 'left x=' + p.x);
  p.x = 1.05; const hp0 = p.hp; sim(RR, st, 2, { gas: true }); assert.ok(p.speed <= 90 && p.hp < hp0, 'offroad speed=' + p.speed + ' hp=' + p.hp);
  p.x = 1.3; sim(RR, st, 1 / 60); assert.equal(p.state, 'crash');
});

test('AC-10 出招窗口与招式差异：windup 结算、左右拳侧向、踢 26、冷却 0.45、meleeMul 31.5', () => {
  const { RR, st } = setup(); st.rivals.push(mkRival('r1', 0, 2.0, 60));
  sim(RR, st, 0.1, {}, { punchL: true });
  assert.ok(st.player.attack && st.player.attack.resolved === false && st.player.state === 'attack', '前摇内未结算'); assert.equal(st.rivals[0].hp, 60);
  const ev = sim(RR, st, 0.05);
  assert.equal(st.player.attack.resolved, true); assert.equal(st.rivals[0].hp, 42, '拳 18');
  assert.ok(has(ev, 'riderHit', (e) => e.id === 'r1' && e.amount === 18 && e.down === false && e.kind === 'melee' && e.source === 'melee'));
  sim(RR, st, 0.3); assert.equal(st.player.attack, null, '前摇+有效窗+0.12 后收招'); assert.equal(st.player.state, 'ride');
  const B = setup(); B.st.rivals.push(mkRival('r1', 0.2, 2.0, 60));
  const evL = sim(B.RR, B.st, 0.2, {}, { punchL: true });
  assert.equal(B.st.rivals[0].hp, 60, '目标在右侧：左拳不命中'); assert.ok(has(evL, 'punchMiss'));
  sim(B.RR, B.st, 0.3);
  const evR = sim(B.RR, B.st, 0.2, {}, { punchR: true });
  assert.equal(B.st.rivals[0].hp, 42, '右拳命中'); assert.ok(has(evR, 'punchSwing', (e) => e.side === 1));
  const K = setup(); K.st.rivals.push(mkRival('r1', 0, 2.0, 60)); const evK = sim(K.RR, K.st, 0.25, {}, { kick: true });
  assert.equal(K.st.rivals[0].hp, 34, '踢 26'); assert.ok(has(evK, 'kickSwing'));
  const C = setup(); C.st.rivals.push(mkRival('r1', 0, 2.0, 60)); sim(C.RR, C.st, 0.2, {}, { punchL: true });
  const ev2 = sim(C.RR, C.st, 0.2, {}, { punchL: true });
  assert.equal(C.st.rivals[0].hp, 42, '0.45s 冷却内不生效'); assert.ok(!has(ev2, 'riderHit'));
  const W = setup({ weapon: 3 }); W.st.rivals.push(mkRival('r1', 0, 2.0, 60)); sim(W.RR, W.st, 0.2, {}, { punchL: true });
  assert.ok(Math.abs(W.st.rivals[0].hp - 28.5) < 0.01, '满级拳 31.5 → hp=' + W.st.rivals[0].hp);
});

test('AC-11 击倒与复活：down 4s、计数/heat/riderDown、down 期免伤、4s 后复活', () => {
  const { RR, st } = setup(); const r = mkRival('r1', 0, 2.0, 20); st.rivals.push(r);
  const ev = sim(RR, st, 0.25, {}, { kick: true });
  assert.equal(r.hp, 0, 'hp 不为负'); assert.equal(r.state, 'down'); assert.ok(Math.abs(r.down - 4.0) < 0.1, 'down=' + r.down);
  assert.deepEqual([r.speed, r.attack, st.race.knockdowns, st.race.heat], [0, null, 1, 1]); assert.ok(has(ev, 'riderHit', (e) => e.down === true));
  const rd = ev.find((e) => e.type === 'riderDown'); assert.deepEqual([rd.id, rd.name, rd.bonus], ['r1', '铁皮·杰克', 120]);
  const ev2 = sim(RR, st, 0.3, {}, { punchL: true }); assert.equal(r.hp, 0, 'down 期间不可再被攻击'); assert.ok(!has(ev2, 'riderHit'));
  let n = 0; while (r.down > 0 && n < 400) { sim(RR, st, 1 / 60); n++; }
  assert.ok(n < 400, 'down 需在 400 步内归零'); assert.deepEqual([r.state, r.hp], ['ride', r.maxHp * 0.5]);
  assert.ok(r.speed >= 39 && r.speed <= 42, 'down 归零那一步 speed=' + r.speed); assert.ok(r.invuln > 0, 'invuln=' + r.invuln);
});

test('AC-12 被还手：0.18-0.26s 窗口造成 6+4×aggression=9、速度 ×0.92，crash/down 不发起', () => {
  const { RR, st } = setup(); st.player.speed = 20;
  const r = mkRival('r1', 0, 2.0, 60); r.ai.aggression = 0.75; st.rivals.push(r);
  assert.equal(RR.Combat.startRivalAttack(st, r), true, '起始');
  assert.deepEqual([r.state, r.attack.t, r.attack.resolved], ['attack', 0, false]);
  assert.equal(RR.Combat.startRivalAttack(st, r), false, '攻击中不可重复发起');
  sim(RR, st, 0.16); assert.equal(st.player.hp, 100, '窗口前不掉血');
  const v1 = st.player.speed, ev = sim(RR, st, 1 / 60);
  assert.ok(Math.abs(st.player.hp - 91) < 1e-9, 'hp=' + st.player.hp);
  assert.ok(Math.abs(st.player.speed - (v1 - 14 / 60) * 0.92) < 1e-9, 'speed=' + st.player.speed);
  assert.ok(has(ev, 'playerHit', (e) => e.source === 'rivalHit' && e.kind === 'rivalHit' && Math.abs(e.amount - 9) < 1e-9));
  sim(RR, st, 0.3); assert.deepEqual([r.attack, r.state], [null, 'ride'], 't>0.45 收招');
  st.player.crash = 1; assert.equal(RR.Combat.startRivalAttack(st, r), false, '玩家摔车不出手'); assert.equal(r.attack, null);
  st.player.crash = 0; r.state = 'down'; assert.equal(RR.Combat.startRivalAttack(st, r), false, 'down 对手不出手');
});

test('AC-13 摔车与复位：crash=crashRecover、hp=maxHp×0.6、speed 60、invuln 1.5、armor L3=2.25', () => {
  const { RR, st } = setup();
  st.player.hp = 5; const r = mkRival('r1', 0, 2.0, 60); r.ai.aggression = 0.75; st.rivals.push(r);
  RR.Combat.startRivalAttack(st, r);
  const ev = sim(RR, st, 0.19);
  assert.deepEqual([st.player.crash, st.player.speed, st.player.state, st.player.hp, st.race.crashes, st.player.x], [3.0, 0, 'crash', 60, 1, 0]);
  assert.ok(has(ev, 'playerCrash', (e) => e.kind === 'rivalHit' && e.source === 'rivalHit'));
  assert.equal(RR.Combat.applyDamage(st, 'player', 10, { kind: 'traffic' }).applied, false, 'crash 期间不扣血'); assert.equal(st.player.hp, 60);
  sim(RR, st, 3.0);
  assert.deepEqual([st.player.crash, st.player.state, st.player.speed, st.player.invuln, st.player.hp, st.player.x], [0, 'ride', 60, 1.5, 60, 0], 'x=0 复位在道路中央');
  assert.equal(RR.Combat.applyDamage(st, 'player', 10, { kind: 'traffic' }).applied, false, 'invuln 期间不扣血');
  const O = setup({ armor: 3 }); O.st.player.x = 1.3; sim(O.RR, O.st, 1 / 60);
  assert.equal(O.st.player.state, 'crash'); assert.equal(O.st.race.crashes, 1); assert.ok(Math.abs(O.st.player.crash - 2.25) < 0.02, 'armor L3=' + O.st.player.crash);
  assert.deepEqual([O.st.player.x, O.st.player.offroad], [0, false], '摔车期间 x 归 0、offroad=false（GAME_DESIGN:110）');
  sim(O.RR, O.st, 2.25); assert.equal(O.st.player.state, 'ride'); assert.equal(O.st.player.x, 0, '复位 x===0'); assert.ok(Math.abs(O.st.player.speed - 60) < 1.5, 'speed=' + O.st.player.speed);
  const L = setup(); L.st.player.hp = 31; L.RR.Combat.applyDamage(L.st, 'player', 5, { kind: 'traffic' });
  assert.deepEqual([L.st.player.hp, L.st.player.wobble], [26, 0.8], 'hp < maxHp×0.3 → wobble=0.8');
  const F = setup(); F.st.player.x = 1.05; const evF = sim(F.RR, F.st, 1);
  assert.ok(Math.abs(F.st.player.hp - 97) < 0.01, '路外 3/s：hp=' + F.st.player.hp); assert.ok(!has(evF, 'playerHit'), 'offroad 不发 playerHit');
});

test('AC-15 警察：命中/击倒计数与 policeDown{bonus:400}、down 归零后留给 World 移除', () => {
  const { RR, st } = setup();
  const c = { id: 'p1', kind: 'police', name: '巡警', x: 0, z: 2.0, speed: 0, hp: 80, maxHp: 80, state: 'chase', wobble: 0, down: 0, invuln: 0, ramCooldown: 0, bustT: 0, escapeT: 0 };
  st.police.push(c);
  const ev = sim(RR, st, 0.2, {}, { punchL: true });
  assert.deepEqual([c.hp, c.state], [62, 'wobble']); assert.ok(has(ev, 'riderHit', (e) => e.id === 'p1'));
  sim(RR, st, 0.3); c.hp = 10; c.x = 0;
  const ev2 = sim(RR, st, 0.2, {}, { punchL: true });
  assert.deepEqual([c.hp, c.state, c.speed], [0, 'down', 0]); assert.ok(Math.abs(c.down - 4.0) < 0.1, 'down=' + c.down);
  assert.deepEqual([st.race.policeKnockdowns, st.race.knockdowns, st.race.heat], [1, 0, 1]);
  const pd = ev2.find((e) => e.type === 'policeDown'); assert.deepEqual([pd.id, pd.bonus], ['p1', 400]);
  assert.equal(RR.Combat.startRivalAttack(st, c), false);
  sim(RR, st, 4.2); assert.deepEqual([c.down, c.state], [0, 'down'], '由 World 从 state.police 移除（ARCH §5）');
});
