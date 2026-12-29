/* 暴力摩托 · 赛道数据 / 商店 / 比赛流程与结算 */
(function (root) {
  'use strict';
  var RR = root.RR = root.RR || {};

  /* 三条赛道（GAME_DESIGN §6）：600/800/1000 段 = 6/8/10 km */
  var TRACKS = [
    { id: 'coast', name: '海岸公路', en: 'COAST HIGHWAY', theme: 'coast', lengthSeg: 600, stars: 1, starsText: '★☆☆',
      prize: [1200, 700, 400, 200, 100, 50, 25, 0],
      rivals: { count: 7, speed: [150, 180], hpBase: 60, hpStep: 6, aggression: [0.35, 0.75] },
      traffic: { same: 6, oncoming: 0, speedSame: [55, 80], speedOncoming: [0, 0] },
      police: { max: 0, heat: 99, speed: 0 }, unlockText: '默认解锁',
      curves: [[80, 40, 3], [180, 50, -4], [300, 35, 2], [400, 55, -3], [500, 45, 3]],
      hills: [[60, 40, 1.5], [200, 60, -2.0], [360, 50, 1.2], [480, 60, -1.2]] },
    { id: 'canyon', name: '红石峡谷', en: 'RED ROCK CANYON', theme: 'canyon', lengthSeg: 800, stars: 2, starsText: '★★☆',
      prize: [2200, 1300, 800, 400, 200, 100, 50, 0],
      rivals: { count: 7, speed: [165, 200], hpBase: 60, hpStep: 6, aggression: [0.35, 0.75] },
      traffic: { same: 8, oncoming: 2, speedSame: [60, 85], speedOncoming: [70, 95] },
      police: { max: 1, heat: 1, speed: 225 }, unlockText: '在「海岸公路」进入前三名',
      curves: [[70, 35, -4], [160, 45, 5], [270, 40, -3], [380, 50, 4], [500, 40, -5], [620, 55, 3], [710, 40, -2]],
      hills: [[50, 30, 2.0], [150, 50, -1.5], [260, 60, 2.5], [420, 50, -2.0], [560, 70, 1.8], [700, 50, -1.5]] },
    { id: 'city', name: '霓虹夜港', en: 'NEON HARBOR', theme: 'city', lengthSeg: 1000, stars: 3, starsText: '★★★',
      prize: [3600, 2200, 1400, 800, 400, 200, 100, 0],
      rivals: { count: 7, speed: [180, 215], hpBase: 60, hpStep: 6, aggression: [0.35, 0.75] },
      traffic: { same: 10, oncoming: 4, speedSame: [65, 90], speedOncoming: [80, 105] },
      police: { max: 2, heat: 1, speed: 235 }, unlockText: '在「红石峡谷」进入前三名',
      curves: [[60, 30, 4], [140, 45, -5], [250, 35, 3], [350, 50, -4], [470, 40, 5], [600, 45, -3], [720, 40, 4], [860, 50, -5], [950, 30, 2]],
      hills: [[40, 30, 1.0], [180, 50, -1.5], [320, 40, 1.2], [480, 60, -2.0], [640, 50, 1.5], [800, 60, -1.2], [920, 40, 1.0]] }
  ];
  var TRACK_MAP = {}, IDS = [], i;
  for (i = 0; i < TRACKS.length; i++) { TRACK_MAP[TRACKS[i].id] = TRACKS[i]; IDS.push(TRACKS[i].id); }
  function trackGet(id) { return TRACK_MAP[id] || null; }

  /* 商店（GAME_DESIGN §7）：4 件 × 3 级，总价 14000 */
  var SHOP = [
    { key: 'engine', name: '引擎', icon: '引', color: 'gold', costs: [600, 1200, 2000], effect: '极速 +20 km/h · 加速 +4 km/h/s' },
    { key: 'tires', name: '轮胎', icon: '胎', color: 'cyan', costs: [500, 1000, 1700], effect: '转向 +12% · 弯道离心 −12% · 路外限速 +15 km/h' },
    { key: 'armor', name: '装甲', icon: '甲', color: 'green', costs: [500, 1000, 1700], effect: '耐久 +25 · 摔车复位 −0.25 s' },
    { key: 'weapon', name: '拳套', icon: '拳', color: 'red', costs: [600, 1200, 2000], effect: '近战伤害 +25%' }
  ];
  var SHOP_MAP = {}, MAX_LV = 3;
  for (i = 0; i < SHOP.length; i++) SHOP_MAP[SHOP[i].key] = SHOP[i];
  function moneyOf(save) { var m = Math.floor(Number(save && save.money) || 0); return m < 0 ? 0 : m; }
  function levelOf(save, key) {
    var v = Math.floor(Number(save && save.upgrades ? save.upgrades[key] : 0) || 0);
    return v < 0 ? 0 : (v > MAX_LV ? MAX_LV : v);
  }
  function price(key, level) {
    var it = SHOP_MAP[key];
    if (!it) return null;
    var lv = Math.floor(Number(level) || 0);
    return lv >= 0 && lv < MAX_LV ? it.costs[lv] : (lv < 0 ? it.costs[0] : null);
  }
  function next(state, key) {
    var it = SHOP_MAP[key];
    if (!it) return { level: 0, max: MAX_LV, cost: null, canBuy: false, reason: 'unknown' };
    var lv = levelOf(state.save, key), cost = price(key, lv), canBuy = lv < MAX_LV && moneyOf(state.save) >= cost;
    return { level: lv, max: MAX_LV, cost: cost, canBuy: canBuy, reason: canBuy ? null : (lv >= MAX_LV ? 'max' : 'poor') };
  }
  /* 只改 save（扣款 + 升级等级），经 RR.Save.store 落盘；发 upgradeBought */
  function buy(state, key) {
    var it = SHOP_MAP[key], save = state.save;
    if (!it || !save) return { ok: false, reason: 'unknown' };
    var lv = levelOf(save, key);
    if (lv >= MAX_LV) return { ok: false, reason: 'max' };
    var cost = it.costs[lv];
    if (moneyOf(save) < cost) return { ok: false, reason: 'poor' };
    save.money = moneyOf(save) - cost;
    save.upgrades = save.upgrades || {};
    save.upgrades[key] = lv + 1;
    RR.Save.store(save);
    RR.Util.emit(state, 'upgradeBought', { key: key, level: lv + 1 });
    return { ok: true, cost: cost, level: lv + 1 };
  }
  function describe(key, level) {
    var it = SHOP_MAP[key];
    if (!it) return '';
    return Math.floor(Number(level) || 0) > MAX_LV ? '已满级' : it.effect;
  }

  /* ---------- 比赛流程（state 写入：race.* / track / trackId / seed / scene / player.finished） ---------- */
  function loadTrack(state, trackId) {
    var def = trackGet(trackId) || trackGet('coast');
    state.track = RR.Road.build(def);
    state.trackId = def.id;
    return state.track;
  }
  function newRace() {
    return { status: 'countdown', outcome: null, countdown: 3.0, elapsed: 0, rank: 8, finalRank: 0,
      knockdowns: 0, policeKnockdowns: 0, policeSpawned: 0, heat: 0, crashes: 0,
      busted: false, finishDelay: 0, result: null, results: [] };
  }
  function start(state, trackId, force) {
    var def = trackGet(trackId || state.trackId);
    if (!def) return false;
    if (!force && !RR.Save.isUnlocked(state.save, def.id)) return false;
    loadTrack(state, def.id);
    state.seed = (state.seed * 1664525 + 1013904223) >>> 0;
    state.race = newRace();
    RR.Player.reset(state);
    RR.Combat.reset(state);
    RR.World.startRace(state);
    state.scene = 'race';
    state.paused = false;
    RR.Util.emit(state, 'countdownTick', { n: 3 });
    return true;
  }
  function tick(dt, state, input) {
    var race = state.race, prev;
    if (race.status === 'countdown') {
      prev = race.countdown;
      race.countdown = Math.max(0, prev - dt);
      if (prev > 2 && race.countdown <= 2) RR.Util.emit(state, 'countdownTick', { n: 2 });
      if (prev > 1 && race.countdown <= 1) RR.Util.emit(state, 'countdownTick', { n: 1 });
      if (race.countdown <= 0) {
        race.countdown = 0; race.status = 'running'; race.elapsed = 0;
        RR.Util.emit(state, 'countdownGo', {});
      }
      return;
    }
    if (race.status === 'finished') {
      race.finishDelay += dt;
      if (race.finishDelay >= 1.2) state.scene = 'result';
      return;
    }
    if (race.status !== 'running') return;
    race.elapsed += dt;
    RR.Player.tick(dt, state, input);
    RR.Combat.tick(dt, state, input);
    RR.World.tick(dt, state);
    RR.World.rankRiders(state);
    if (state.track && state.player.z >= state.track.lengthM) {
      state.player.finished = true;
      state.player.finishTime = race.elapsed;
      finish(state, 'finished');
    } else if (race.busted) {
      finish(state, 'busted');
    }
  }
  /* 8 条成绩：已冲线按 finishTime 升序在前，其余按 z 降序；玩家插入 finalRank 位 */
  function buildResults(state, finalRank) {
    var rs = state.rivals || [], rows = [], i, r;
    for (i = 0; i < rs.length; i++) {
      r = rs[i];
      rows.push({ id: r.id, name: r.name || ('对手' + (i + 1)), time: r.finishTime == null ? null : r.finishTime,
        player: false, _f: !!r.finished, _t: Number(r.finishTime) || 0, _z: Number(r.z) || 0 });
    }
    rows.sort(function (a, b) {
      if (a._f !== b._f) return a._f ? -1 : 1;
      if (a._f) { return (a._t - b._t) || (a.id < b.id ? -1 : 1); }
      return b._z - a._z;
    });
    rows.splice(Math.max(0, Math.min(rows.length, finalRank - 1)), 0, {
      id: 'player', name: state.player.name || '阿飞', player: true,
      time: state.player.finishTime != null ? state.player.finishTime : state.race.elapsed
    });
    for (i = 0; i < rows.length; i++) { rows[i].rank = i + 1; delete rows[i]._f; delete rows[i]._t; delete rows[i]._z; }
    return rows;
  }
  /* 幂等：已结算则直接返回 false（不重复发钱/落盘） */
  function finish(state, outcome) {
    var race = state.race, i, fin = 0, rank = 8;
    if (race.status === 'finished') return false;
    var def = trackGet(state.trackId) || (state.track && state.track.def) || trackGet('coast');
    var out = outcome === 'busted' ? 'busted' : 'finished';
    if (out === 'finished') {
      for (i = 0; i < state.rivals.length; i++) if (state.rivals[i].finished) fin++;
      rank = Math.max(1, Math.min(8, fin + 1));
    }
    var prize = out === 'finished' ? (def.prize[rank - 1] | 0) : 0;
    var kd = Math.max(0, Number(race.knockdowns) | 0) * 120;
    var pkb = Math.max(0, Number(race.policeKnockdowns) | 0) * 400;
    var fine = out === 'busted' ? 300 : 0;
    var total = prize + kd + pkb - fine;
    var before = moneyOf(state.save);
    race.status = 'finished'; race.outcome = out; race.finalRank = rank;
    race.result = { trackId: state.trackId, rank: rank, time: race.elapsed, prize: prize,
      knockdownBonus: kd, policeBonus: pkb, fine: fine, total: total, outcome: out,
      moneyBefore: before, moneyAfter: before };
    RR.Save.applyResult(state, race.result);
    race.result.moneyAfter = state.save.money;
    race.results = buildResults(state, rank);
    race.finishDelay = 0;
    if (out === 'busted') RR.Util.emit(state, 'raceBusted', {});
    else RR.Util.emit(state, 'raceFinish', { rank: rank });
    return true;
  }

  RR.Tracks = { list: TRACKS, ids: IDS, get: trackGet };
  RR.Shop = { catalog: SHOP, price: price, next: next, buy: buy, describe: describe };
  RR.Race = { loadTrack: loadTrack, start: start, tick: tick, finish: finish };
})(typeof window !== 'undefined' ? window : globalThis);
