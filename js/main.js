/* 暴力摩托 · 启动、固定步长循环、动作分发、测试钩子（__game / #diag） */
(function (root) {
  'use strict';
  var RR = root.RR = root.RR || {};
  var FIXED_DT = 1 / 60, MAX_FRAME = 0.25;
  var canvasEl = null, ctx = null, state = null, inputBuf = null, diagEl = null;
  var last = 0, acc = 0, diagT = 0, heldNow = {}, inject = { held: {}, pressed: {} };

  /* 全新 state（ARCH §5）；纯函数（不碰 DOM） */
  function createState() {
    state = { // 同时绑定为本模块当前 state：ARCH §10 的 driver 只把 dt/input 传给 step
      version: 1, build: '0.1.0', scene: 'title', paused: false, time: 0, seed: 20260101, view: { w: 1280, h: 720, dpr: 1, portrait: false, touch: false }, trackId: 'coast',
      camera: { w: 1280, h: 720, z: 0, x: 0, y: 2.4, focal: 772, horizon: 302, behind: 7, follow: 0.75, jitter: 0, shake: 0 }, ui: { toast: null, toastT: 0, shownScene: null, shownPaused: null, focus: 0, returnTo: null },
      save: RR.Save.load(), track: RR.Road.build(RR.Tracks.get('coast')), rivals: [], traffic: [], police: [], events: [],
      race: { status: 'idle', outcome: null, countdown: 3, elapsed: 0, rank: 8, finalRank: 0, knockdowns: 0, policeKnockdowns: 0, policeSpawned: 0, heat: 0, crashes: 0, busted: false, finishDelay: 0, result: null, results: [] },
      player: { id: 'player', name: '阿飞', kind: 'player', x: 0, z: 0, speed: 0, hp: 100, maxHp: 100, state: 'ride', attack: null, cooldown: { punch: 0, kick: 0 }, wobble: 0, crash: 0, invuln: 0, offroad: false, offroadTime: 0, hitCooldown: 0, rank: 8, finished: false, finishTime: null }
    };
    return state; }
  function act(st, action, arg) {
    switch (action) {
      case 'title:start': st.scene = 'select'; return true; case 'select:back': st.scene = 'title'; return true; case 'result:select': st.scene = 'select'; return true;
      case 'title:garage': st.scene = 'garage'; st.ui.returnTo = 'title'; return true; case 'select:garage': st.scene = 'garage'; st.ui.returnTo = 'select'; return true;
      case 'result:garage': st.scene = 'garage'; st.ui.returnTo = 'result'; return true; case 'garage:back': st.scene = st.ui.returnTo || 'title'; st.ui.returnTo = null; return true;
      case 'reset:save': st.save = RR.Save.reset(); st.scene = 'title'; return true; case 'mute:toggle': if (RR.Audio) RR.Audio.setMuted(!RR.Audio.isMuted()); return true;
      case 'select:start': return (arg && RR.Save.isUnlocked(st.save, arg)) ? RR.Race.start(st, arg, false) : false;
      case 'garage:buy': if (arg && RR.Shop) RR.Shop.buy(st, arg); return true; case 'result:again': return RR.Race.start(st, st.trackId, true);
      case 'pause:toggle': if (st.scene === 'race') st.paused = !st.paused; return true; case 'pause:resume': st.paused = false; return true;
      case 'pause:restart': st.paused = false; return RR.Race.start(st, st.trackId, true); case 'pause:quit': st.paused = false; st.scene = 'select'; return true;
      default: return false; }
  }
  function mergeInput(a, b) {
    var held = Object.assign({}, a.held), pressed = Object.assign({}, a.pressed), k;
    for (k in b.held) held[k] = b.held[k]; for (k in b.pressed) if (b.pressed[k]) pressed[k] = true;
    return { held: held, pressed: pressed };
  }
  function step(dt, inputOverride) {
    if (!state) return;
    var input = inputOverride, uiReady = !!(RR.UI && RR.UI.isReady && RR.UI.isReady()), i, ev; // input=null → 真实输入+inject
    if (!input) { input = mergeInput((inputBuf && RR.Input) ? RR.Input.snapshot(inputBuf) : { held: {}, pressed: {} }, inject); inject.pressed = {}; }
    heldNow = input.held || {}; if (dt > 1 / 30) dt = 1 / 30; state.time += dt;
    if (state.scene === 'race') {
      if (state.paused) { if (uiReady) RR.UI.handleKeys(state, input); if (input.pressed.pause) state.paused = false; }
      else if (input.pressed.pause || input.pressed.back) state.paused = true;
      else RR.Race.tick(dt, state, input);
    } else if (uiReady) RR.UI.handleKeys(state, input);
    if (input.pressed.mute) act(state, 'mute:toggle');
    for (i = 0; i < state.events.length; i++) {
      ev = state.events[i]; if (RR.Audio && RR.Audio.onEvent) RR.Audio.onEvent(ev); if (RR.UI && RR.UI.onEvent) RR.UI.onEvent(ev, state);
    }
    state.events.length = 0;
  }
  function frame(now) {
    if (!state) return;
    if (root.requestAnimationFrame) root.requestAnimationFrame(frame);
    var dtReal = Math.min((now - last) / 1000, MAX_FRAME) || 0, st; last = now; acc += dtReal; /* dt 必须先算后写 last（原写法 last=now 在 acc+= 前，dt 恒 0） */
    while (acc >= FIXED_DT) { step(FIXED_DT); acc -= FIXED_DT; }
    if (ctx && RR.Render) RR.Render.draw(ctx, state); if (RR.UI && RR.UI.update) RR.UI.update(state);
    if (RR.Audio && RR.Audio.setEngine) {
      st = (RR.Player && RR.Player.stats) ? RR.Player.stats(state) : { maxSpeed: 220 };
      RR.Audio.setEngine({ active: state.scene === 'race' && !state.paused, speedNorm: state.player.speed / (st.maxSpeed || 220), throttle: heldNow.gas ? 1 : 0, offroad: !!state.player.offroad });
      RR.Audio.setSiren(state.police.some(function (p) { return p.state === 'chase'; }));
    }
    diagT += dtReal; if (diagT >= 0.25) { diagT = 0; if (!diagEl) diagEl = document.getElementById('diag'); if (diagEl) diagEl.textContent = JSON.stringify(diag(state)); }
  }
  function diag(st) {
    var ui = (RR.UI && RR.UI.measure) ? RR.UI.measure() : { overflowX: false, hud: null, controls: null }, a = (RR.Audio && RR.Audio.state) ? RR.Audio.state() : { ready: false, muted: false };
    return {
      ok: true, scene: st.scene, paused: st.paused, trackId: st.trackId, view: { w: st.view.w, h: st.view.h, portrait: st.view.portrait, touch: st.view.touch },
      race: { status: st.race.status, rank: st.race.rank, elapsed: st.race.elapsed, knockdowns: st.race.knockdowns, policeKnockdowns: st.race.policeKnockdowns, policeSpawned: st.race.policeSpawned, heat: st.race.heat, crashes: st.race.crashes, busted: st.race.busted, outcome: st.race.outcome },
      player: { x: st.player.x, z: st.player.z, speed: st.player.speed, hp: st.player.hp, state: st.player.state },
      rivals: st.rivals.map(function (r) { return { id: r.id, rank: r.rank, z: r.z, hp: r.hp, state: r.state }; }), police: st.police.map(function (p) { return { id: p.id, x: p.x, z: p.z, speed: p.speed, state: p.state }; }),
      traffic: st.traffic.length, money: st.save.money, upgrades: st.save.upgrades, unlocked: st.save.unlocked, best: st.save.best, audio: { ready: !!a.ready, muted: !!a.muted }, overflowX: ui.overflowX,
      rects: { hud: ui.hud, controls: ui.controls, player: st.scene === 'race' && RR.Render ? RR.Render.playerBox(st) : null }
    };
  }
  function snapshot(st) {
    return { scene: st.scene, paused: st.paused, trackId: st.trackId, race: { status: st.race.status, outcome: st.race.outcome, countdown: st.race.countdown, elapsed: st.race.elapsed, rank: st.race.rank, finalRank: st.race.finalRank, knockdowns: st.race.knockdowns, policeKnockdowns: st.race.policeKnockdowns, policeSpawned: st.race.policeSpawned, heat: st.race.heat, crashes: st.race.crashes, busted: st.race.busted, result: st.race.result ? Object.assign({}, st.race.result) : null },
      player: { x: st.player.x, z: st.player.z, speed: st.player.speed, hp: st.player.hp, maxHp: st.player.maxHp, state: st.player.state, offroad: st.player.offroad, rank: st.player.rank, finished: st.player.finished, crash: st.player.crash, wobble: st.player.wobble },
      rivals: st.rivals.map(function (r) { return { id: r.id, name: r.name, x: r.x, z: r.z, speed: r.speed, hp: r.hp, maxHp: r.maxHp, state: r.state, rank: r.rank, finished: r.finished }; }),
      police: st.police.map(function (p) { return { id: p.id, x: p.x, z: p.z, speed: p.speed, hp: p.hp, state: p.state }; }), audio: (RR.Audio && RR.Audio.state) ? RR.Audio.state() : { ready: false, muted: false }, view: Object.assign({}, st.view),
      traffic: st.traffic.length, money: st.save.money, upgrades: Object.assign({}, st.save.upgrades), unlocked: st.save.unlocked.slice(), best: Object.assign({}, st.save.best), totals: Object.assign({}, st.save.totals)
    };
  }
  function isTouch() {
    if (root.matchMedia && root.matchMedia('(pointer: coarse)').matches) return true;
    return (root.innerWidth || 0) <= 860 || (root.navigator && root.navigator.maxTouchPoints > 0) || ('ontouchstart' in root); }
  function debugPatch(p) {
    var pl = p.player || {}, ra = p.race || {}, sv = p.save || {}, k;
    for (k in pl) if (['x', 'z', 'speed', 'hp'].indexOf(k) >= 0) state.player[k] = pl[k]; for (k in ra) if (['elapsed', 'heat', 'countdown', 'status', 'busted'].indexOf(k) >= 0) state.race[k] = ra[k];
    if (sv.money !== undefined) state.save.money = sv.money;
  }
  function boot() {
    if (typeof document === 'undefined' || state) return;
    canvasEl = document.getElementById('game'); if (!canvasEl) return;
    ctx = canvasEl.getContext('2d'); diagEl = document.getElementById('diag');
    if (RR.Render) RR.Render.init(canvasEl, ctx); if (RR.Input) { inputBuf = RR.Input.create(); RR.Input.bind(document, inputBuf); }
    if (RR.Audio && RR.Audio.init) RR.Audio.init();
    createState(); if (RR.UI && RR.UI.init) RR.UI.init(document, state);
    var onResize = function () { RR.Render.resize(state, root.innerWidth, root.innerHeight, Math.min(root.devicePixelRatio || 1, 2), isTouch()); };
    var autoPause = function () { if (state.scene === 'race' && !state.paused) state.paused = true; };
    var unlock = function () { if (RR.Audio && RR.Audio.unlock) RR.Audio.unlock(); };
    onResize(); root.addEventListener('resize', onResize); root.addEventListener('blur', autoPause);
    root.addEventListener('pointerdown', unlock); root.addEventListener('keydown', unlock);
    document.addEventListener('visibilitychange', function () { if (document.hidden) autoPause(); });
    root.__game = {
      version: '0.1.0', getState: function () { return snapshot(state); }, start: function (id) { return RR.Race.start(state, id || state.trackId, true); }, act: function (action, arg) { return act(state, action, arg); },
      press: function (action) { inject.pressed[action] = true; }, hold: function (action, on) { inject.held[action] = !!on; }, clearInput: function () { inject.held = {}; inject.pressed = {}; },
      sim: function (seconds) { var n = Math.round((+seconds || 0) * 60), i; for (i = 0; i < n; i++) step(FIXED_DT); return n; }, step: function (dt) { step(dt || FIXED_DT); }, debug: function (patch) { debugPatch(patch || {}); },
      resetSave: function () { act(state, 'reset:save'); }, diag: function () { return diag(state); }, snapshot: function () { return snapshot(state); }
    };
    if (root.requestAnimationFrame) root.requestAnimationFrame(frame); if (RR.UI && RR.UI.update) RR.UI.update(state);
  }
  RR.Game = { FIXED_DT: FIXED_DT, MAX_FRAME: MAX_FRAME, createState: createState, act: act, step: step, frame: frame, boot: boot, diag: diag, snapshot: snapshot };
  if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot(); }
})(typeof window !== 'undefined' ? window : globalThis);
