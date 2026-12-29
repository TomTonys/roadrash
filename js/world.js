/* 暴力摩托 · 世界 AI：对手 / 车流 / 警察 / 碰撞 / 名次
 * 边界：不直接写 hp（伤害只经 RR.Combat.applyDamage）；不写 rival/police 的 state/attack/wobble/down/invuln；
 *       不写 race 除 rank/busted/policeSpawned；不写 player 的 z（x/speed 仅在碰撞后果里按 GAME_DESIGN §5.3/§5.6 乘系数/推开）。 */
(function (root) {
  'use strict';
  var RR = root.RR = root.RR || {};

  var NAMES = ['铁皮·杰克', '红发薇拉', '黑胡子', '哑巴老K', '独眼龙', '铁娘子', '小旋风', '老烟枪', '灰狼', '铁锤', '夜莺', '秃鹫'];
  var PALETTES = ['blue', 'green', 'purple', 'orange', 'teal', 'pink', 'red'];
  var LANES = [-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6];
  var TYPES = [
    { kind: 'car', halfLen: 2.2, halfW: 0.13, spriteW: 1.8 },
    { kind: 'van', halfLen: 2.6, halfW: 0.13, spriteW: 2.2 },
    { kind: 'truck', halfLen: 3.8, halfW: 0.15, spriteW: 2.6 }
  ];
  var COLORS = ['#d8d8d8', '#c94f4f', '#4f7fc9', '#e0b84f', '#5bbf7a', '#b06fc9'];
  var LANE_MAX = 0.75;
  var rngs = new WeakMap(); /* state → rnd：每场独立、可复现的随机序列（不塞进 state） */

  function shuffle(a, rnd) {
    var i, j, t;
    for (i = a.length - 1; i > 0; i--) { j = Math.floor(rnd() * (i + 1)); t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function pickType(rnd) { var u = rnd(); return TYPES[u < 0.55 ? 0 : (u < 0.82 ? 1 : 2)]; }
  function laneX(rnd, oncoming) {
    var b = rnd() < 0.5 ? 0.25 : 0.75;
    if (oncoming) b = -b;
    return b + (rnd() * 0.08 - 0.04);
  }
  function speedIn(range, rnd) { return range[0] + rnd() * (range[1] - range[0]); }

  function makeCar(id, def, dir, z, rnd) {
    var oncoming = dir < 0, t = pickType(rnd);
    var range = oncoming ? def.traffic.speedOncoming : def.traffic.speedSame;
    return {
      id: id, kind: t.kind, dir: dir, x: laneX(rnd, oncoming), z: z,
      speed: speedIn(range, rnd), halfLen: t.halfLen, halfW: t.halfW, spriteW: t.spriteW,
      color: COLORS[Math.floor(rnd() * COLORS.length)]
    };
  }

  /* 发车：7 名对手（z=(i+1)×2.2，x 交替 ±0.45）+ 车流 + 清空警察；玩家 z=0 为全场最小 → 8 名 */
  function startRace(state) {
    var U = RR.Util, def = state.track.def, track = state.track;
    var rnd = U.rng(state.seed >>> 0);
    rngs.set(state, rnd);
    var rc = def.rivals, names = shuffle(NAMES.slice(), rnd), rivals = [], i;
    for (i = 0; i < rc.count; i++) {
      var cruise = U.lerp(rc.speed[0], rc.speed[1], i / 6) * (0.97 + 0.06 * rnd());
      var tx = LANES[Math.floor(rnd() * LANES.length)];
      var hp = rc.hpBase + rc.hpStep * i;
      rivals.push({
        id: 'r' + (i + 1), name: names[i], kind: 'rival', palette: PALETTES[i % PALETTES.length],
        x: (i % 2 === 0) ? -0.45 : 0.45, z: (i + 1) * 2.2, speed: 0, hp: hp, maxHp: hp,
        state: 'ride', attack: null, wobble: 0, down: 0, invuln: 0,
        cooldown: { attack: 1.2, contact: 0 },
        ai: { cruise: cruise, lane: tx, targetX: tx, aggression: U.lerp(rc.aggression[0], rc.aggression[1], i / 6) },
        rank: 0, finished: false, finishTime: null
      });
    }
    state.rivals = rivals;
    var tr = def.traffic, same = tr.same | 0, onc = tr.oncoming | 0, list = [], k, n = 0;
    for (k = 0; k < same; k++) {
      list.push(makeCar('c' + (++n), def, 1, same > 1 ? U.lerp(120, track.lengthM - 20, k / (same - 1)) : 120, rnd));
    }
    for (k = 0; k < onc; k++) list.push(makeCar('c' + (++n), def, -1, 150 + rnd() * 150, rnd));
    state.traffic = list;
    state.police = [];
    state.race.rank = 8;
    state.race.policeSpawned = 0;
    rankRiders(state);
  }

  /* 名次：已冲线者按 finishTime 升序在前，未冲线按 z 降序；玩家名次写 state.race.rank */
  function rankRiders(state) {
    var arr = [{ e: state.player, i: 0 }], i;
    for (i = 0; i < state.rivals.length; i++) arr.push({ e: state.rivals[i], i: i + 1 });
    arr.sort(function (a, b) {
      if (a.e.finished !== b.e.finished) return a.e.finished ? -1 : 1;
      if (a.e.finished) { if (a.e.finishTime !== b.e.finishTime) return a.e.finishTime - b.e.finishTime; }
      else if (a.e.z !== b.e.z) return b.e.z - a.e.z;
      return a.i - b.i;
    });
    for (i = 0; i < arr.length; i++) arr[i].e.rank = i + 1;
    state.race.rank = state.player.rank;
  }

  function riderById(state, id) {
    var i;
    for (i = 0; i < state.rivals.length; i++) if (state.rivals[i].id === id) return state.rivals[i];
    for (i = 0; i < state.police.length; i++) if (state.police[i].id === id) return state.police[i];
    return null;
  }

  /* 前方 35 m 内、同横向带内最近的一辆车 */
  function carAhead(r, traffic) {
    var best = null, bd = 36, i;
    for (i = 0; i < traffic.length; i++) {
      var c = traffic[i], d = c.z - r.z;
      if (d > 0 && d < bd && Math.abs(c.x - r.x) < 0.22) { best = c; bd = d; }
    }
    return best;
  }

  function rivalsAI(dt, state) {
    var U = RR.Util, pl = state.player, list = state.rivals, i;
    for (i = 0; i < list.length; i++) {
      var r = list[i], ai = r.ai;
      r.cooldown.attack = Math.max(0, r.cooldown.attack - dt);
      r.cooldown.contact = Math.max(0, r.cooldown.contact - dt);
      if (r.state === 'down') continue; /* z 冻结；speed/state 由 Combat 维护 */
      if (r.finished) { r.z += r.speed / 3.6 * dt; continue; } /* 冲线后保持当前速度直行 */
      var band = 1 + U.clamp((pl.z - r.z) / 100, -1, 1) * 0.06;
      var target = ai.cruise * band;
      if (r.wobble > 0) target *= 0.75;
      r.speed = U.approach(r.speed, target, (target > r.speed ? 34 : 50) * dt);
      r.z += r.speed / 3.6 * dt;
      var car = carAhead(r, state.traffic);
      if (car) ai.targetX = U.clamp(car.x >= 0 ? car.x - 0.4 : car.x + 0.4, -LANE_MAX, LANE_MAX);
      var tgtX = r.state === 'attack' ? pl.x : ai.targetX;
      r.x = U.approach(r.x, tgtX, (r.state === 'attack' ? 1.4 : 1.0) * dt);
      if (r.z >= state.track.lengthM) { r.finished = true; r.finishTime = state.race.elapsed; continue; }
      /* 还手：World 只判定并发起（唯一入口 startRivalAttack），state/attack 由 Combat 写 */
      if (r.cooldown.attack <= 0 && ai.aggression >= 0.3 && pl.crash <= 0 &&
          Math.abs(pl.z - r.z) <= 3.0 && Math.abs(pl.x - r.x) <= 0.34) {
        if (RR.Combat.startRivalAttack(state, r)) r.cooldown.attack = 1.6 - 0.6 * ai.aggression;
      }
    }
  }

  function trafficTick(dt, state, rnd) {
    var U = RR.Util, pl = state.player, tr = state.track.def.traffic, list = state.traffic, i;
    for (i = 0; i < list.length; i++) {
      var c = list[i], oncoming = c.dir < 0, t;
      if (c.z < pl.z - 40) { /* 回收：同向到玩家前方 150–250 m，对向 140–200 m */
        t = pickType(rnd);
        c.kind = t.kind; c.halfLen = t.halfLen; c.halfW = t.halfW; c.spriteW = t.spriteW;
        c.x = laneX(rnd, oncoming);
        c.speed = speedIn(oncoming ? tr.speedOncoming : tr.speedSame, rnd);
        c.color = COLORS[Math.floor(rnd() * COLORS.length)];
        c.z = pl.z + (oncoming ? 140 + rnd() * 60 : 150 + rnd() * 100);
      }
      c.z += c.dir * c.speed / 3.6 * dt;
    }
  }

  function policeTick(dt, state) {
    var U = RR.Util, pl = state.player, def = state.track.def, race = state.race;
    var pd = def.police || { max: 0, heat: 99, speed: 0 }, i;
    /* 生成门槛：policeSpawned < max && heat ≥ heat + policeSpawned（不要求"当前无在场警骑"） */
    while (race.policeSpawned < pd.max && race.heat >= pd.heat + race.policeSpawned) {
      var id = 'p' + (race.policeSpawned + 1);
      state.police.push({
        id: id, kind: 'police', name: '巡警', x: pl.x, z: pl.z - 70, speed: 0, hp: 80, maxHp: 80,
        state: 'chase', wobble: 0, down: 0, invuln: 0, ramCooldown: 0, bustT: 0, escapeT: 0
      });
      race.policeSpawned++;
      U.emit(state, 'policeSpawn', { id: id });
    }
    for (i = state.police.length - 1; i >= 0; i--) {
      var cop = state.police[i];
      cop.ramCooldown = Math.max(0, cop.ramCooldown - dt);
      if (cop.state === 'down') {
        if (!(cop.down > 0)) state.police.splice(i, 1); /* down 计时结束 → 移除（timer 归 Combat） */
        continue;
      }
      var gap = pl.z - cop.z;
      if (cop.state === 'chase' && gap > 0 && gap < 60) { /* 在玩家后方 60 m 内才追；追上/落后则保持 */
        cop.speed = U.approach(cop.speed, Math.min(pd.speed, pl.speed + 15), 45 * dt);
        cop.z += cop.speed / 3.6 * dt;
      } else cop.speed = U.approach(cop.speed, 0, 45 * dt);
      cop.x = U.approach(cop.x, pl.x, 1.6 * dt);
      if (cop.state === 'chase' && Math.abs(cop.z - pl.z) <= 3.0 && Math.abs(cop.x - pl.x) <= 0.20 && cop.ramCooldown <= 0) {
        RR.Combat.applyDamage(state, 'player', 10, { kind: 'police', from: cop.id });
        pl.speed *= 0.85;
        cop.ramCooldown = 1.5;
        U.emit(state, 'policeRam', {});
      }
      if (pl.crash > 0) cop.bustT = 0;
      else if (cop.state === 'chase' && Math.abs(cop.z - pl.z) <= 6.0 && Math.abs(cop.x - pl.x) <= 0.18) cop.bustT += dt;
      else cop.bustT = Math.max(0, cop.bustT - 2 * dt);
      if (!race.busted && cop.bustT >= 2.0) { race.busted = true; U.emit(state, 'policeBust', {}); }
      if (cop.z < pl.z - 45) cop.escapeT += dt; else cop.escapeT = 0;
      if (cop.escapeT >= 3.0) { state.police.splice(i, 1); U.emit(state, 'policeEscape', { id: cop.id }); }
    }
  }

  function playerRivals(state) {
    var U = RR.Util, pl = state.player, list = state.rivals, i;
    for (i = 0; i < list.length; i++) {
      var r = list[i];
      if (r.state === 'down' || r.finished || r.cooldown.contact > 0) continue;
      if (Math.abs(r.z - pl.z) > 1.6 || Math.abs(r.x - pl.x) > 0.17) continue;
      r.speed *= 0.90; pl.speed *= 0.90;
      var dir = U.sign(r.x - pl.x) || 1;
      r.x += 0.08 * dir;
      pl.x = U.clamp(pl.x - 0.08 * dir, -1.3, 1.3);
      r.cooldown.contact = 0.6;
      RR.Combat.applyDamage(state, 'player', 4, { kind: 'contact', from: r.id });
    }
  }

  function playerTraffic(state) {
    var U = RR.Util, pl = state.player, list = state.traffic, i;
    if (pl.hitCooldown > 0) return;
    for (i = 0; i < list.length; i++) {
      var c = list[i];
      if (Math.abs(c.z - pl.z) > c.halfLen + 1.2 || Math.abs(c.x - pl.x) > c.halfW + 0.09) continue;
      if (c.dir < 0) {
        RR.Combat.applyDamage(state, 'player', 45, { kind: 'traffic', from: c.id, knockdown: true });
        U.emit(state, 'trafficHit', { kind: 'oncoming' });
      } else {
        RR.Combat.applyDamage(state, 'player', 20, { kind: 'traffic', from: c.id });
        pl.speed *= 0.45;
        pl.x = U.clamp(pl.x + 0.08 * (U.sign(pl.x - c.x) || 1), -1.3, 1.3);
        U.emit(state, 'trafficHit', { kind: 'same' });
      }
      pl.hitCooldown = 0.5;
      return;
    }
  }

  function tick(dt, state) {
    var rnd = rngs.get(state);
    if (!rnd) { rnd = RR.Util.rng(state.seed >>> 0); rngs.set(state, rnd); }
    state.player.hitCooldown = Math.max(0, (state.player.hitCooldown || 0) - dt);
    rivalsAI(dt, state);
    trafficTick(dt, state, rnd);
    policeTick(dt, state);
    playerRivals(state);
    playerTraffic(state);
    rankRiders(state);
  }

  RR.World = { startRace: startRace, tick: tick, rankRiders: rankRiders, riderById: riderById };
})(typeof window !== 'undefined' ? window : globalThis);
