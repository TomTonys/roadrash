/* 暴力摩托 · 战斗：出招/命中/伤害/击倒/摔车计时（GAME_DESIGN §5.3-§5.5；ARCH §3.8） */
(function (root) {
  'use strict';
  var RR = root.RR = root.RR || {};

  /* 招式表（GAME_DESIGN §5.4） */
  var ATTACKS = {
    punchLeft:  { group: 'punch', cooldown: 0.45, windup: 0.12, active: 0.16, reach: 3.2, lat: 0.30, side: -1, damage: 18 },
    punchRight: { group: 'punch', cooldown: 0.45, windup: 0.12, active: 0.16, reach: 3.2, lat: 0.30, side: 1, damage: 18 },
    kick:       { group: 'kick',  cooldown: 0.90, windup: 0.16, active: 0.19, reach: 2.8, lat: 0.34, side: 0, damage: 26 }
  };
  var R_WIN0 = 0.18, R_WIN1 = 0.26, R_END = 0.45, R_REACH = 3.0, R_LAT = 0.34;
  var RIVAL_DOWN = 4.0, EPS = 1e-9;

  function emit(state, type, data) { RR.Util.emit(state, type, data); }
  function dec(v, dt) { v = v - dt; return v > 0 ? v : 0; }
  function stats(state) { return RR.Player.stats(state); }
  function allEnts(state) { return (state.rivals || []).concat(state.police || []); }

  function findById(state, id) {
    var list = allEnts(state), i;
    for (i = 0; i < list.length; i++) if (list[i] && list[i].id === id) return list[i];
    return null;
  }

  /* 复位（Race.start 之外用）：hp 回到当前 maxHp */
  function reset(state) {
    var p = state.player, hp = stats(state).maxHp;
    p.maxHp = hp; p.hp = hp;
  }

  /* 玩家出招：冷却中 / 摔车 / 非 running 返回 false（§5.4、§3.8） */
  function tryAttack(state, kind) {
    var a = ATTACKS[kind], p = state.player, race = state.race;
    if (!a || !p || !race || race.status !== 'running') return false;
    if (p.crash > 0 || p.cooldown[a.group] > 0) return false;
    p.attack = { kind: kind, t: 0, resolved: false };
    p.cooldown[a.group] = a.cooldown;
    if (a.group === 'punch') emit(state, 'punchSwing', { side: a.side });
    else emit(state, 'kickSwing', {});
    return true;
  }

  /* 对手攻击的唯一发起入口（World 判定 §5.7 条件后调用）；失败时不改任何字段 */
  function startRivalAttack(state, rival) {
    var r = rival, p = state.player;
    if (!r || !p) return false;
    if (r.attack || r.state === 'down' || r.state === 'finished' || r.finished) return false;
    if (p.crash > 0) return false;
    r.attack = { t: 0, resolved: false };
    r.state = 'attack';
    return true;
  }

  /* 命中目标：未 down/finished、有 hp、满足距离/横向/侧向者中取 |Δz| 最小 */
  function pickTarget(state, a) {
    var p = state.player, list = allEnts(state), best = null, bestDz = Infinity, i, e, dz, dx;
    for (i = 0; i < list.length; i++) {
      e = list[i];
      if (!e || e.state === 'down' || e.state === 'finished' || e.down > 0 || e.finished || !(e.hp > 0)) continue;
      dz = Math.abs(e.z - p.z); dx = e.x - p.x;
      if (dz > a.reach || Math.abs(dx) > a.lat) continue;
      if (a.side < 0 && dx > 0) continue;   /* 左拳：目标在左侧或同 x */
      if (a.side > 0 && dx < 0) continue;   /* 右拳：目标在右侧或同 x */
      if (dz < bestDz) { bestDz = dz; best = e; }
    }
    return best;
  }

  /* 玩家受伤（§5.3）：摔车/无敌期不吃伤害；hp≤0 或 knockdown → 摔车并把 hp 复位为 maxHp×0.6 */
  function hurtPlayer(state, amt, kind, o) {
    var p = state.player, race = state.race;
    if (p.crash > 0 || p.invuln > 0) return { applied: false, hp: p.hp, down: false };
    p.hp = Math.max(0, p.hp - amt);
    if (kind !== 'offroad') emit(state, 'playerHit', { amount: amt, source: kind, kind: kind });
    if (p.hp <= 0 || o.knockdown) {
      p.crash = stats(state).crashRecover; p.speed = 0; p.state = 'crash'; p.attack = null; p.wobble = 0;
      p.hp = Math.round(p.maxHp * 0.6);
      race.crashes = (race.crashes || 0) + 1;
      emit(state, 'playerCrash', { kind: kind, source: kind });
      return { applied: true, hp: p.hp, down: true };
    }
    if (p.hp < p.maxHp * 0.3) p.wobble = 0.8;
    return { applied: true, hp: p.hp, down: false };
  }

  /* 对手/警察受伤（§5.4 命中效果、§5.5 击倒）：down 中/invuln 不扣血 */
  function hurtEntity(state, e, amt, kind, o) {
    var p = state.player, race = state.race, isCop = e.kind === 'police', sgn;
    if (e.state === 'down' || e.down > 0 || e.state === 'finished' || e.finished || e.invuln > 0) {
      return { applied: false, hp: e.hp, down: false };
    }
    e.hp = Math.max(0, e.hp - amt);
    if (kind === 'melee') {
      e.wobble = 0.8;
      e.speed = (e.speed || 0) * 0.75;
      sgn = RR.Util.sign(e.x - p.x); if (sgn === 0) sgn = 1;
      e.x = RR.Util.clamp(e.x + 0.08 * sgn, -1.3, 1.3);
    }
    var down = e.hp <= 0;
    emit(state, 'riderHit', { id: e.id, amount: amt, down: down, kind: kind, source: kind });
    if (!down) return { applied: true, hp: e.hp, down: false };
    e.state = 'down'; e.down = RIVAL_DOWN; e.speed = 0; e.attack = null; e.wobble = 0;
    if (o.from === 'player') {
      race.heat = (race.heat || 0) + 1;
      if (isCop) {
        race.policeKnockdowns = (race.policeKnockdowns || 0) + 1;
        emit(state, 'policeDown', { id: e.id, bonus: 400 });
      } else {
        race.knockdowns = (race.knockdowns || 0) + 1;
        emit(state, 'riderDown', { id: e.id, name: e.name, bonus: 120 });
      }
    }
    return { applied: true, hp: e.hp, down: true };
  }

  /* 伤害总入口：返回 {applied, hp, down}；opts={kind, from, knockdown} */
  function applyDamage(state, targetId, amount, opts) {
    var o = opts || {}, kind = o.kind || 'melee', p = state.player, amt = +amount, e;
    if (!p) return { applied: false, hp: 0, down: false };
    e = (targetId === 'player' || targetId === p.id) ? p : findById(state, targetId);
    if (!e) return { applied: false, hp: 0, down: false };
    if (!(amt > 0)) return { applied: false, hp: e.hp, down: false };
    return e === p ? hurtPlayer(state, amt, kind, o) : hurtEntity(state, e, amt, kind, o);
  }

  /* 对手计时：wobble/invuln 递减；down 归零 → 复活（ride、hp=maxHp×0.5、invuln=1.5、speed=40） */
  function tickRivalTimer(dt, r) {
    if (!r) return;
    r.wobble = dec(r.wobble, dt); r.invuln = dec(r.invuln, dt);
    if (r.down > 0) {
      r.down -= dt;
      if (r.down <= EPS) {
        r.down = 0; r.state = 'ride'; r.hp = r.maxHp * 0.5; r.invuln = 1.5; r.speed = 40; r.attack = null;
      }
    }
    if (r.state === 'finished' || r.finished) { r.state = 'finished'; return; }
    if (r.state === 'down') return;
    r.state = r.attack ? 'attack' : (r.wobble > 0 ? 'wobble' : 'ride');
  }

  /* 警察计时：down 归零后保持 state='down'，由 World 从 state.police 移除（ARCH §5 写入者表） */
  function tickPoliceTimer(dt, c) {
    if (!c) return;
    c.wobble = dec(c.wobble, dt); c.invuln = dec(c.invuln, dt);
    if (c.down > 0) { c.down -= dt; if (c.down <= EPS) c.down = 0; }
    if (c.state === 'down') return;
    c.state = c.wobble > 0 ? 'wobble' : 'chase';
  }

  /* 对手攻击推进：t∈[0.18,0.26] 且未结算且仍在范围 → 打玩家 6+4×aggression（速度 ×0.92）；t>0.45 收招 */
  function tickRivalAttack(dt, state, r) {
    if (!r || !r.attack) return;
    var p = state.player, at = r.attack, res, agg;
    at.t += dt;
    if (!at.resolved && at.t >= R_WIN0 && at.t <= R_WIN1) {
      if (Math.abs(p.z - r.z) <= R_REACH && Math.abs(p.x - r.x) <= R_LAT) {
        at.resolved = true;
        agg = (r.ai && +r.ai.aggression) || 0.5;
        res = applyDamage(state, 'player', 6 + 4 * agg, { kind: 'rivalHit', from: r.id });
        if (res.applied) p.speed *= 0.92;
      }
    }
    if (at.t > R_END) { r.attack = null; r.state = r.finished ? 'finished' : (r.wobble > 0 ? 'wobble' : 'ride'); }
  }

  /* 每帧：① 玩家输入 ② 计时 ③ 推进攻击 ④ 维护 player.state（§3.8 固定顺序） */
  function tick(dt, state, input) {
    if (!(dt > 0)) return;
    if (dt > 1 / 30) dt = 1 / 30;
    var p = state.player, pressed = (input && input.pressed) || {}, i, r, a, at, target;

    if (pressed.punchL) tryAttack(state, 'punchLeft');
    if (pressed.punchR) tryAttack(state, 'punchRight');
    if (pressed.kick) tryAttack(state, 'kick');

    p.cooldown.punch = dec(p.cooldown.punch, dt); p.cooldown.kick = dec(p.cooldown.kick, dt);
    p.wobble = dec(p.wobble, dt); p.invuln = dec(p.invuln, dt);
    if (p.crash > 0) {
      p.crash -= dt;
      if (p.crash <= EPS) {   /* 复位：可操作、speed=60、invuln=1.5 */
        p.crash = 0; p.state = 'ride'; p.speed = 60; p.invuln = 1.5;
        emit(state, 'playerRecover', {});
      }
    }
    for (i = 0; i < state.rivals.length; i++) tickRivalTimer(dt, state.rivals[i]);
    for (i = 0; i < state.police.length; i++) tickPoliceTimer(dt, state.police[i]);

    /* 玩家攻击：前摇满 → 结算一次（命中 applyDamage / 打空 miss）；超出前摇+有效窗+0.12 → 收招 */
    if (p.attack) {
      a = ATTACKS[p.attack.kind]; at = p.attack; at.t += dt;
      if (!at.resolved && at.t >= a.windup) {
        at.resolved = true;
        target = pickTarget(state, a);
        if (target) applyDamage(state, target.id, a.damage * stats(state).meleeMul, { kind: 'melee', from: 'player' });
        else emit(state, a.group === 'punch' ? 'punchMiss' : 'kickMiss', {});
      }
      if (at.t > a.windup + a.active + 0.12) p.attack = null;
    }
    for (i = 0; i < state.rivals.length; i++) tickRivalAttack(dt, state, state.rivals[i]);

    /* 玩家状态（crash > wobble > attack > ride） */
    if (p.crash > 0) p.state = 'crash';
    else if (p.wobble > 0) p.state = 'wobble';
    else if (p.attack) p.state = 'attack';
    else p.state = 'ride';
  }

  RR.Combat = {
    ATTACKS: ATTACKS, reset: reset, tryAttack: tryAttack, startRivalAttack: startRivalAttack,
    applyDamage: applyDamage, tick: tick
  };
})(typeof window !== 'undefined' ? window : globalThis);
