/* 暴力摩托 · 存档/静音 key、容错、结算落盘（不碰 DOM） */
(function (root) {
  'use strict';
  var RR = root.RR = root.RR || {};
  var KEY = 'roadrash.save', MUTE_KEY = 'roadrash.muted';
  var memory = {};
  var UPG = ['engine', 'tires', 'armor', 'weapon'];
  var BESTS = ['coast', 'canyon', 'city'];
  var TOTALS = ['races', 'wins', 'knockdowns', 'crashes', 'earnings'];

  function defaults() {
    return { version: 1, money: 300, unlocked: ['coast'],
      upgrades: { engine: 0, tires: 0, armor: 0, weapon: 0 },
      best: { coast: 0, canyon: 0, city: 0 },
      totals: { races: 0, wins: 0, knockdowns: 0, crashes: 0, earnings: 0 } };
  }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  /* storage 缺省取 localStorage；取不到（node/隐私模式）→ null → 内存兜底 */
  function pick(storage) {
    if (storage !== undefined) return storage;
    try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; }
  }
  function read(storage, key) {
    var st = pick(storage);
    if (!st) return has(memory, key) ? memory[key] : null;
    try { return st.getItem(key); } catch (e) { return null; }
  }
  function write(storage, key, val) {
    var st = pick(storage);
    if (!st) { memory[key] = val; return true; }
    try { st.setItem(key, val); return true; } catch (e) { return false; }
  }
  /* 数值清洗：非数字取默认，向下取整并夹取 */
  function num(v, def, lo, hi) {
    var n = (v === undefined || v === null || v === '') ? NaN : Number(v);
    if (!isFinite(n)) n = def;
    n = Math.floor(n);
    if (lo !== undefined && n < lo) n = lo;
    if (hi !== undefined && n > hi) n = hi;
    return n;
  }
  function inTop3(v) { var n = Number(v); return isFinite(n) && n >= 1 && n <= 3; }
  function computeUnlocked(save) {
    var best = (save && save.best) || {}, out = ['coast'];
    if (inTop3(best.coast)) out.push('canyon');
    if (inTop3(best.canyon)) out.push('city');
    return out;
  }
  function isUnlocked(save, trackId) {
    if (!trackId) return false;
    return computeUnlocked(save).indexOf(trackId) >= 0;
  }
  function load(storage) {
    var out = defaults(), raw = read(storage, KEY), data, i;
    if (typeof raw !== 'string' || raw === '') return out;
    try { data = JSON.parse(raw); } catch (e) { return out; }
    if (!data || typeof data !== 'object' || data.version !== 1) return out; /* 版本不符 → 整包默认 */
    var up = (data.upgrades && typeof data.upgrades === 'object') ? data.upgrades : {};
    var be = (data.best && typeof data.best === 'object') ? data.best : {};
    var to = (data.totals && typeof data.totals === 'object') ? data.totals : {};
    out.money = num(data.money, 300, 0);
    for (i = 0; i < UPG.length; i++) out.upgrades[UPG[i]] = num(up[UPG[i]], 0, 0, 3);
    for (i = 0; i < BESTS.length; i++) out.best[BESTS[i]] = num(be[BESTS[i]], 0, 0, 8);
    for (i = 0; i < TOTALS.length; i++) out.totals[TOTALS[i]] = num(to[TOTALS[i]], 0, 0);
    out.unlocked = computeUnlocked(out);
    return out;
  }
  function store(save, storage) {
    try { return write(storage, KEY, JSON.stringify(save)); } catch (e) { return false; }
  }
  function reset(storage) {
    var st = pick(storage);
    if (!st) delete memory[KEY];
    else { try { st.removeItem(KEY); } catch (e) {} }
    return defaults();
  }
  function getMuted(storage) { return read(storage, MUTE_KEY) === '1'; }
  function setMuted(muted, storage) { return write(storage, MUTE_KEY, muted ? '1' : '0'); }
  /* 结算：money 夹到 >=0；仅 finished 更新 best（更小名次才覆盖）；totals 累加；落盘 */
  function applyResult(state, res) {
    var save = state.save, r = res || {}, total = Number(r.total) || 0, i;
    save.money = Math.max(0, (Number(save.money) || 0) + total);
    if (r.outcome === 'finished' && r.trackId && save.best && has(save.best, r.trackId)) {
      var rank = Math.floor(Number(r.rank) || 0), cur = save.best[r.trackId] || 0;
      if (rank >= 1 && rank <= 8 && (cur === 0 || rank < cur)) save.best[r.trackId] = rank;
    }
    var race = state.race || {}, t = save.totals = save.totals || {};
    t.races = (t.races || 0) + 1;
    if (r.outcome === 'finished' && (r.rank | 0) === 1) t.wins = (t.wins || 0) + 1;
    for (i = 0; i < TOTALS.length; i++) t[TOTALS[i]] = Math.max(0, Math.floor(Number(t[TOTALS[i]]) || 0));
    t.knockdowns += Math.max(0, Number(race.knockdowns) | 0);
    t.crashes += Math.max(0, Number(race.crashes) | 0);
    t.earnings += Math.max(0, total);
    save.unlocked = computeUnlocked(save);
    store(save);
    return save;
  }

  RR.Save = { KEY: KEY, MUTE_KEY: MUTE_KEY, defaults: defaults, load: load, store: store, reset: reset,
    getMuted: getMuted, setMuted: setMuted, isUnlocked: isUnlocked, computeUnlocked: computeUnlocked,
    applyResult: applyResult };
})(typeof window !== 'undefined' ? window : globalThis);
