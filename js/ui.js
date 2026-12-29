/* 暴力摩托 · 界面层：HUD / 菜单 / 结算 / 暂停 DOM 与键盘菜单（只读 state，只写 state.ui） */
(function (root) {
  'use strict';
  var RR = root.RR = root.RR || {};
  var OV = ['scene-title', 'scene-select', 'scene-garage', 'scene-result', 'scene-pause'];
  var IDS = ['stage', 'hud', 'hud-pos', 'hud-time', 'hud-hp', 'hud-money', 'hud-siren', 'hud-heat', 'hud-speed', 'hud-hp-fill',
    'hud-hp-num', 'countdown', 'toast', 'title-money', 'select-money', 'garage-money', 'track-cards', 'shop-rows',
    'result-body', 'reset-confirm', 'mute-btn', 'btn-start'].concat(OV);
  var doc = null, stage = null, cur = null, ready = false, selTrack = 'coast', el = {}, shown = {};
  var lastTime = 0, goT = 0, lastStatus = '', resetUntil = 0, shownToast = '', shownMuted = null;
  var ICON = { engine: '引', tires: '胎', armor: '甲', weapon: '拳' };
  function id(x) { return doc && doc.getElementById ? doc.getElementById(x) : null; }
  function q(e, s) { return e && e.querySelector ? e.querySelector(s) : null; }
  function mk(tag, k, text) { var e = doc.createElement(tag); if (k) e.className = k; if (text != null) e.textContent = text; return e; }
  function clear(e) { while (e && e.firstChild) e.removeChild(e.firstChild); }
  function money(n) { return RR.Util && RR.Util.fmtMoney ? RR.Util.fmtMoney(n) : '$' + Math.round(+n || 0); }
  function ftime(s) { return RR.Util && RR.Util.fmtTime ? RR.Util.fmtTime(s) : String(s); }
  function txt(e, k, v) { if (e && shown[k] !== v) { shown[k] = v; e.textContent = v; } }
  function hid(e, k, on) { if (e && shown[k] !== !!on) { shown[k] = !!on; e.hidden = !!on; } }
  function cls(e, k, n, on) { if (e && shown[k] !== !!on) { shown[k] = !!on; if (e.classList) e.classList.toggle(n, !!on); } }
  function unlocked(st, tid) {
    if (RR.Save && RR.Save.isUnlocked) { try { return !!RR.Save.isUnlocked(st.save || {}, tid); } catch (e) { return tid === 'coast'; } }
    return tid === 'coast'; }
  function firstUnlocked(st) {
    var ids = (RR.Tracks && RR.Tracks.ids) || ['coast'], i;
    if (selTrack && unlocked(st, selTrack)) return selTrack;
    for (i = 0; i < ids.length; i++) if (unlocked(st, ids[i])) return ids[i];
    return ids[0] || 'coast'; }
  function stars(n) { n = Math.max(0, Math.min(3, n | 0)); return '★★★'.slice(0, n) + '☆☆☆'.slice(0, 3 - n); }
  /* 初始化：缓存节点 + #stage 上做 click 事件委托（按钮统一 [data-action]） */
  function init(d, st) {
    if (ready || !d) return;
    doc = d; cur = st || null;
    try {
      for (var i = 0; i < IDS.length; i++) el[IDS[i]] = id(IDS[i]);
      stage = el['stage']; if (!stage || !stage.addEventListener) return;
      el.fill = el['hud-hp-fill']; el.num = el['hud-hp-num']; el.count = el['countdown']; el.toast = el['toast'];
      el.siren = el['hud-siren']; el.heat = el['hud-heat']; el.cards = el['track-cards']; el.rows = el['shop-rows'];
      el.result = el['result-body']; el.resetConfirm = el['reset-confirm']; el.muteBtn = el['mute-btn']; el.startBtn = el['btn-start'];
      el.titleMoney = el['title-money']; el.selectMoney = el['select-money']; el.garageMoney = el['garage-money'];
      el.pos = q(el['hud-pos'], '.hud-value'); el.time = q(el['hud-time'], '.hud-value'); el.money = q(el['hud-money'], '.hud-value');
      el.speed = q(el['hud-speed'], '.hud-value'); el.dots = q(el['hud-heat'], '.heat-dots');
      stage.addEventListener('click', onClick); ready = true;
    } catch (e) { ready = false; }
  }
  function isReady() { return ready; }
  function click() { if (RR.Audio && RR.Audio.onEvent) RR.Audio.onEvent({ type: 'click' }); }
  function onClick(e) {
    var t = e && e.target, j = 0;
    while (t && t !== stage && !(t.dataset && t.dataset.action) && j++ < 12) t = t.parentNode;
    if (!t || !t.dataset || !t.dataset.action || t.disabled || t.dataset.locked) return;
    if (e.preventDefault) e.preventDefault();
    run(t.dataset.action, t.dataset.arg); }
  function run(action, arg) {
    if (action === 'select:pick') { pick(arg); return; }
    if (action === 'reset:save') { askReset(); return; }
    click(); if (cur && RR.Game && RR.Game.act) RR.Game.act(cur, action, arg);
    if (action === 'garage:buy' && cur && cur.scene === 'garage') buildGarage(cur); }
  /* 重置存档：原位二次确认（5 s 内有效），不弹 confirm() */
  function askReset() {
    if (!cur) return;
    if (resetUntil && cur.time < resetUntil) {
      resetUntil = 0; hid(el.resetConfirm, 'resetConfirm', true); click();
      if (RR.Game && RR.Game.act) RR.Game.act(cur, 'reset:save');
      return; }
    resetUntil = cur.time + 5; hid(el.resetConfirm, 'resetConfirm', false); }
  /* 每帧：场景同步 / HUD / 倒计时 / toast */
  function update(state) {
    if (!ready || !state) return;
    cur = state; var dt = state.time - lastTime; if (!(dt > 0) || dt > 0.5) dt = 0; lastTime = state.time;
    syncScene(state); syncToast(state, dt); syncCountdown(state, dt);
    if (state.scene === 'race') syncHud(state);
    syncMoney(state);
    if (resetUntil && state.time > resetUntil) { resetUntil = 0; hid(el.resetConfirm, 'resetConfirm', true); }
  }
  function syncScene(state) {
    var sc = state.scene, i, k, paused = sc === 'race' && !!state.paused, changed = state.ui.shownScene !== sc;
    if (changed) {
      state.ui.shownScene = sc; state.ui.focus = 0;
      if (stage && stage.setAttribute) stage.setAttribute('data-scene', sc); }
    for (i = 0; i < OV.length; i++) { k = OV[i]; hid(el[k], k, k !== 'scene-' + sc); }
    hid(el['scene-pause'], 'pause', !paused); state.ui.shownPaused = paused;
    if (!changed) return;
    if (sc === 'select') { selTrack = firstUnlocked(state); buildCards(state); }
    else if (sc === 'garage') buildGarage(state);
    else if (sc === 'result') buildResult(state);
    else if (sc === 'title') { resetUntil = 0; hid(el.resetConfirm, 'resetConfirm', true); }
    applyFocus(state); }
  function syncMoney(state) {
    var v = '金币 ' + money(state.save ? state.save.money : 0), mu = !!(RR.Audio && RR.Audio.isMuted && RR.Audio.isMuted());
    txt(el.titleMoney, 'mT', v); txt(el.selectMoney, 'mS', v); txt(el.garageMoney, 'mG', v);
    if (mu !== shownMuted) { shownMuted = mu; if (el.muteBtn) el.muteBtn.textContent = '静音：' + (mu ? '开' : '关'); }
  }
  function syncHud(state) {
    var race = state.race || {}, pl = state.player || {}, i, ratio, pct, siren = false, heat;
    txt(el.pos, 'pos', (race.rank | 0) + '/8');
    txt(el.time, 'time', ftime(race.elapsed || 0));
    txt(el.money, 'money', money(state.save ? state.save.money : 0));
    ratio = pl.maxHp > 0 ? (pl.hp || 0) / pl.maxHp : 0;
    pct = Math.round(Math.max(0, Math.min(1, ratio)) * 1000) / 10;
    if (el.fill && shown.fill !== pct) { shown.fill = pct; el.fill.style.width = pct + '%'; }
    cls(el.fill, 'low', 'is-low', ratio <= 0.3);
    txt(el.num, 'hpnum', Math.round(pl.hp || 0) + '/' + Math.round(pl.maxHp || 0));
    txt(el.speed, 'speed', RR.Util && RR.Util.fmtSpeed ? RR.Util.fmtSpeed(pl.speed || 0) : String(Math.round(pl.speed || 0)));
    if (state.police) for (i = 0; i < state.police.length; i++) if (state.police[i].state === 'chase') siren = true;
    hid(el.siren, 'siren', !siren);
    heat = Math.max(0, Math.min(5, race.heat | 0)); hid(el.heat, 'heat', heat <= 0);
    if (shown.heatN !== heat) {
      shown.heatN = heat;
      if (el.dots) { clear(el.dots); for (i = 0; i < heat; i++) el.dots.appendChild(mk('span', 'heat-dot')); }
    }
  }
  function syncCountdown(state, dt) {
    var race = state.race || {}, s = race.status || '', v = '', go = false;
    if (s === 'countdown') v = String(Math.max(1, Math.min(3, Math.ceil(race.countdown || 0))));
    else if (s === 'running') { if (lastStatus !== 'running') goT = 0.7; if (goT > 0) { v = 'GO!'; go = true; } }
    if (goT > 0) goT = Math.max(0, goT - dt);
    lastStatus = s;
    hid(el.count, 'cd', v === ''); txt(el.count, 'cdT', v); cls(el.count, 'cdGo', 'is-go', go);
  }
  function syncToast(state, dt) {
    var u = state.ui || {}, s = u.toast || '';
    if (u.toastT > 0) { u.toastT -= dt; if (u.toastT <= 0) { u.toastT = 0; u.toast = null; s = ''; } }
    hid(el.toast, 'toastVis', state.scene !== 'race');
    if (shownToast !== s) { shownToast = s; if (el.toast) { clear(el.toast); if (s) el.toast.appendChild(mk('div', 'toast', s)); } }
  }
  var TOAST = { policeSpawn: '警笛！警骑追捕中', policeEscape: '甩掉警骑', raceBusted: '被捕！' };
  function onEvent(ev, state) {
    if (!ready || !ev || !state) return;
    var t = TOAST[ev.type] || '';
    if (ev.type === 'riderDown') t = '击倒 ' + (ev.name || '对手') + ' +' + money(ev.bonus === undefined ? 120 : ev.bonus);
    else if (ev.type === 'policeDown') t = '击倒警骑 +' + money(ev.bonus === undefined ? 400 : ev.bonus);
    else if (ev.type === 'raceFinish') t = '冲线！第 ' + (ev.rank || (state.race && state.race.rank) || 1) + ' 名';
    if (!t) return;
    state.ui.toast = t; state.ui.toastT = 2.0; }
  /* 键盘菜单：up/down/left/right 移焦点，confirm 触发，back 走面板返回 */
  function focusables(state) {
    var sc = state.scene, scope, list, out = [], i, e;
    if (sc === 'race' && !state.paused) return out;
    scope = el[sc === 'race' ? 'scene-pause' : 'scene-' + sc];
    if (!scope || !scope.querySelectorAll) return out;
    list = scope.querySelectorAll('[data-action]');
    for (i = 0; i < list.length; i++) {
      e = list[i];
      if (e.disabled || e.hidden || (e.dataset && e.dataset.locked)) continue;
      out.push(e);
    }
    return out;
  }
  function applyFocus(state) {
    var list = focusables(state), f = state.ui.focus | 0, i, old = doc.querySelectorAll ? doc.querySelectorAll('.is-focus') : [];
    if (f < 0 || f >= list.length) { f = 0; state.ui.focus = 0; }
    for (i = 0; i < old.length; i++) if (old[i].classList) old[i].classList.remove('is-focus');
    for (i = 0; i < list.length; i++) if (list[i].classList) list[i].classList.toggle('is-focus', i === f);
  }
  function handleKeys(state, input) {
    if (!ready || !state || !input || !input.pressed) return;
    var p = input.pressed, list = focusables(state), n = list.length, f = state.ui.focus | 0, d = 0, back;
    if (n > 0) {
      if (p.down || p.right) d += 1;
      if (p.up || p.left) d -= 1;
      if (d) { f = ((f + d) % n + n) % n; state.ui.focus = f; applyFocus(state); }
      if (p.confirm && list[f]) run(list[f].dataset.action, list[f].dataset.arg);
    }
    if (p.back) {
      back = state.scene === 'select' ? 'select:back' : state.scene === 'garage' ? 'garage:back'
        : state.scene === 'result' ? 'result:select' : (state.scene === 'race' && state.paused) ? 'pause:resume' : '';
      if (back) { click(); if (RR.Game && RR.Game.act) RR.Game.act(state, back); }
    }
  }
  /* 动态内容：赛道卡 / 升级行 / 结算明细 */
  function pick(tid) { if (cur && tid && unlocked(cur, tid)) { selTrack = tid; syncCards(); } }
  function syncCards() {
    var cards = (el.cards && el.cards.children) || [], i;
    for (i = 0; i < cards.length; i++) if (cards[i].classList) { cards[i].classList.toggle('is-selected', !!cards[i].dataset && cards[i].dataset.arg === selTrack); }
    if (el.startBtn && el.startBtn.dataset) el.startBtn.dataset.arg = selTrack;
  }
  function buildCards(state) {
    var box = el.cards, list = (RR.Tracks && RR.Tracks.list) || [], sv = state.save || {}, i, d, c, best, lk, locked, line;
    clear(box);
    if (!box) return;
    for (i = 0; i < list.length; i++) {
      d = list[i]; best = (sv.best && sv.best[d.id]) || 0; locked = !unlocked(state, d.id);
      c = mk('div', 'card' + (locked ? ' is-locked' : '') + (d.id === selTrack ? ' is-selected' : ''));
      c.dataset.action = 'select:pick'; c.dataset.arg = d.id;
      if (locked) c.dataset.locked = '1';
      line = mk('div', 'card-line');
      line.appendChild(mk('div', 'card-name', d.name || d.id));
      line.appendChild(mk('div', 'card-stars', stars(d.stars)));
      c.appendChild(line);
      c.appendChild(mk('div', 'card-en', d.en || ''));
      c.appendChild(mk('div', 'card-len', ((d.lengthSeg || 0) / 100).toFixed(1) + ' km'));
      c.appendChild(mk('div', 'card-prize', '头奖 ' + money(d.prize ? d.prize[0] : 0)));
      c.appendChild(mk('div', 'card-best', best ? '最佳：第 ' + best + ' 名' : '最佳：未完成'));
      if (locked) {
        lk = mk('div', 'card-lock'); lk.appendChild(mk('div', 'lock-tag', '锁定'));
        lk.appendChild(mk('div', 'lock-txt', d.unlockText || '')); c.appendChild(lk);
      }
      box.appendChild(c);
    }
    syncCards();
  }
  function buildGarage(state) {
    var box = el.rows, cat = (RR.Shop && RR.Shop.catalog) || [], i, j, it, nx, row, main, line, pips, eff, buy, has;
    clear(box);
    if (!box) return;
    has = !!(RR.Shop && RR.Shop.describe);
    for (i = 0; i < cat.length; i++) {
      it = cat[i];
      nx = (RR.Shop && RR.Shop.next) ? RR.Shop.next(state, it.key) : null;
      if (!nx) nx = { level: 0, max: 3, cost: it.costs ? it.costs[0] : 0, canBuy: false };
      row = mk('div', 'row row--' + it.key);
      row.appendChild(mk('div', 'row-icon', ICON[it.key] || '?'));
      main = mk('div', 'row-main'); line = mk('div', 'row-line');
      line.appendChild(mk('span', 'row-name', it.name || it.key));
      pips = mk('span', 'pips');
      for (j = 0; j < (nx.max || 3); j++) pips.appendChild(mk('span', 'pip' + (j < nx.level ? ' is-on' : '')));
      line.appendChild(pips); main.appendChild(line);
      eff = nx.level >= nx.max ? '已满级：' + (has ? RR.Shop.describe(it.key, nx.level) : (it.effect || ''))
        : '下一级：' + (has ? RR.Shop.describe(it.key, nx.level + 1) : (it.effect || ''));
      main.appendChild(mk('div', 'row-effect', eff));
      row.appendChild(main);
      buy = mk('button', 'btn row-buy'); buy.type = 'button';
      buy.dataset.action = 'garage:buy'; buy.dataset.arg = it.key;
      if (nx.level >= nx.max) { buy.textContent = 'MAX'; buy.disabled = true; }
      else if (!nx.canBuy) { buy.textContent = '金币不足'; buy.disabled = true; }
      else buy.textContent = '升级 ' + money(nx.cost || 0);
      row.appendChild(buy); box.appendChild(row);
    }
  }
  function addRow(box, k, v, bad) {
    var r = mk('div', 'result-row');
    r.appendChild(mk('span', 'rk', k)); r.appendChild(mk('span', 'rv' + (bad ? ' is-bad' : ''), v));
    box.appendChild(r);
  }
  function buildResult(state) {
    var box = el.result, r = state.race && state.race.result, race = state.race || {}, busted, trk, nm, km, tot;
    clear(box);
    if (!box || !r) return;
    busted = r.outcome === 'busted' || !!race.busted;
    trk = (RR.Tracks && RR.Tracks.get) ? RR.Tracks.get(r.trackId) : null;
    nm = (state.track && state.track.name) || (trk && trk.name) || '赛道';
    km = state.track && state.track.lengthM ? (state.track.lengthM / 1000).toFixed(1) : (trk ? ((trk.lengthSeg || 0) / 100).toFixed(1) : '0.0');
    box.appendChild(mk('div', 'result-title' + (busted ? ' is-bad' : ''), busted ? '被捕！' : '第 ' + (r.rank || 1) + ' 名'));
    box.appendChild(mk('div', 'result-sub', nm + ' · ' + km + ' km'));
    addRow(box, '名次', (busted ? 8 : (r.rank || 1)) + '/8');
    addRow(box, '完赛时间', ftime(r.time || 0));
    addRow(box, '名次奖金', money(r.prize || 0));
    addRow(box, '击倒奖金', (race.knockdowns | 0) + ' × $120 = ' + money(r.knockdownBonus || 0));
    addRow(box, '警察击倒奖金', (race.policeKnockdowns | 0) + ' × $400 = ' + money(r.policeBonus || 0));
    if (busted) addRow(box, '罚款', money(r.fine || 0), true);
    tot = r.total || 0;
    box.appendChild(mk('div', 'result-total result-total--sum', '合计 ' + (tot < 0 ? '−' + money(-tot) : '+' + money(tot))));
    box.appendChild(mk('div', 'result-total', '余额 ' + money(r.moneyAfter !== undefined ? r.moneyAfter : 0)));
  }
  /* 布局量测（#diag）：hud 取 #hud；controls 取所有可见 .touch-btn 的矩形并集 */
  function rct(r) { return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; }
  function measure() {
    var out = { overflowX: false, hud: null, controls: null };
    try {
      if (!doc || !doc.documentElement) return out;
      out.overflowX = doc.documentElement.scrollWidth > (root.innerWidth || 0) + 1;
      var hud = el['hud'], hr;
      if (hud && hud.getBoundingClientRect) { hr = rct(hud.getBoundingClientRect()); out.hud = (hr.w || hr.h) ? hr : null; }
      var btns = doc.querySelectorAll ? doc.querySelectorAll('.touch-btn') : [], i, b, r, u = null;
      for (i = 0; i < btns.length; i++) {
        b = btns[i];
        if (!b.getClientRects || b.getClientRects().length === 0) continue;
        r = rct(b.getBoundingClientRect());
        if (!u) { u = r; continue; }
        var x2 = Math.max(u.x + u.w, r.x + r.w), y2 = Math.max(u.y + u.h, r.y + r.h);
        u.x = Math.min(u.x, r.x); u.y = Math.min(u.y, r.y); u.w = x2 - u.x; u.h = y2 - u.y;
      }
      out.controls = u;
    } catch (e) { out = { overflowX: false, hud: null, controls: null }; }
    return out;
  }
  RR.UI = { init: init, isReady: isReady, update: update, onEvent: onEvent, handleKeys: handleKeys, measure: measure };
})(typeof window !== 'undefined' ? window : globalThis);
