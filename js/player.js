/* 暴力摩托 · 玩家：属性、发车复位、驾驶物理（GAME_DESIGN §5.2；只写 x/z/speed/offroad/offroadTime） */
(function (root) {
  'use strict';
  var RR = root.RR = root.RR || {};

  /* 升级等级夹到 0..3 */
  function lvl(state, key) {
    var u = (state.save && state.save.upgrades) || {}, n = u[key] | 0;
    return n < 0 ? 0 : (n > 3 ? 3 : n);
  }

  /* GAME_DESIGN §5.2：基础值 + 升级加成；每次调用重算，升级改动立即生效 */
  function stats(state) {
    var e = lvl(state, 'engine'), t = lvl(state, 'tires'), a = lvl(state, 'armor'), w = lvl(state, 'weapon');
    return {
      maxSpeed: 220 + 20 * e,
      accel: 40 + 4 * e,
      brake: 90,
      coast: 14,
      steerRate: 1.10 * Math.pow(1.12, t),
      driftScale: Math.pow(0.88, t),
      offRoadCap: 90 + 15 * t,
      maxHp: 100 + 25 * a,
      crashRecover: 3.0 - 0.25 * a,
      meleeMul: 1.00 + 0.25 * w
    };
  }

  /* 发车就位：z=0 为全场最小 → rank=8；hp/maxHp 等初始值（运行期归 Combat） */
  function reset(state) {
    var p = state.player, s = stats(state);
    p.x = 0; p.z = 0; p.speed = 0;
    p.hp = s.maxHp; p.maxHp = s.maxHp; p.state = 'ride';
    p.attack = null; p.cooldown = { punch: 0, kick: 0 };
    p.wobble = 0; p.crash = 0; p.invuln = 0;
    p.offroad = false; p.offroadTime = 0; p.hitCooldown = 0;
    p.rank = 8; p.finished = false; p.finishTime = null;
  }

  function hurt(state, amount, opts) {
    if (RR.Combat && RR.Combat.applyDamage) RR.Combat.applyDamage(state, 'player', amount, opts);
  }

  /* 驾驶物理。读 player.crash/wobble；写 x/z/speed/offroad/offroadTime（不写 hp/state/crash/wobble/attack） */
  function tick(dt, state, input) {
    var U = RR.Util, p = state.player, s = stats(state), track = state.track;
    var held = (input && input.held) || {};
    if (!track || !(dt > 0)) return;
    if (dt > 1 / 30) dt = 1 / 30;
    /* 摔车中：忽略输入，x 归 0（回道路中央，每帧保持），speed=0，offroad=false，z 不变 */
    if (p.crash > 0) { p.speed = 0; p.x = 0; p.offroad = false; return; }

    var v = p.speed, vn = v / s.maxSpeed, steer = (held.left ? -1 : 0) + (held.right ? 1 : 0);
    /* 横向：转向（随速度增益）+ 弯道离心 + 低耐久抖动（确定性，无随机） */
    p.x += steer * s.steerRate * (0.6 + 0.4 * vn) * dt;
    if (RR.Road) p.x -= RR.Road.curveAt(track, p.z) * vn * vn * 0.9 * s.driftScale * dt;
    if (p.wobble > 0) p.x += Math.sin(state.time * 40) * 0.30 * dt;
    p.x = U.clamp(p.x, -1.3, 1.3);

    /* 路外：|x| > 1.0；|x| ≥ 1.2 撞路边障碍 → 立即摔车（伤害/摔车归 Combat） */
    p.offroad = Math.abs(p.x) > 1.0;
    p.offroadTime = p.offroad ? p.offroadTime + dt : 0;
    if (Math.abs(p.x) >= 1.2) {
      hurt(state, 40, { kind: 'obstacle', knockdown: true });
      if (p.crash > 0) { p.speed = 0; p.x = 0; p.offroad = false; return; }
    }
    if (p.offroad) {
      hurt(state, 3 * dt, { kind: 'offroad' });
      if (p.crash > 0) { p.speed = 0; p.x = 0; p.offroad = false; return; }
    }

    /* 纵向：刹车 > 油门 > 滑行；路外额外 −60 且封顶 offRoadCap */
    var a;
    if (held.brake) a = -s.brake;
    else if (held.gas) a = s.accel * (1 - vn * vn);
    else a = -s.coast;
    if (p.offroad) a -= 60;
    var cap = p.offroad ? Math.min(s.offRoadCap, s.maxSpeed) : s.maxSpeed;
    p.speed = U.clamp(v + a * dt, 0, cap);
    p.z = U.clamp(p.z + p.speed / 3.6 * dt, 0, track.lengthM);
  }

  RR.Player = { stats: stats, reset: reset, tick: tick };
})(typeof window !== 'undefined' ? window : globalThis);
