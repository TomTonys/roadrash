/* 暴力摩托 · 输入：keymap、动作缓冲、keydown/pointer 绑定（顶层不访问 document） */
(function (root) {
  'use strict';
  var RR = root.RR = root.RR || {};
  var KEYMAP = {
    ArrowLeft: ['left'], KeyA: ['left'],
    ArrowRight: ['right'], KeyD: ['right'],
    ArrowUp: ['up', 'gas'], KeyW: ['up', 'gas'],
    ArrowDown: ['down', 'brake'], KeyS: ['down', 'brake'],
    KeyJ: ['punchL'], KeyK: ['punchR'], KeyL: ['kick'],
    KeyP: ['pause'], Escape: ['back'], Enter: ['confirm'], Space: ['confirm'], KeyM: ['mute']
  };

  /* code → action 列表的副本（未知键返回 []） */
  function mapKey(code) {
    var a = KEYMAP[code];
    return a ? a.slice() : [];
  }
  function create() { return { held: {}, pressed: {} }; }
  function empty() { return { held: {}, pressed: {} }; }
  function press(buf, action) { buf.held[action] = true; buf.pressed[action] = true; }
  function release(buf, action) { buf.held[action] = false; }
  function snapshot(buf) {
    var held = {}, pressed = {}, k;
    for (k in buf.held) held[k] = !!buf.held[k];
    for (k in buf.pressed) if (buf.pressed[k]) pressed[k] = true;
    buf.pressed = {};
    return { held: held, pressed: pressed };
  }

  /* 绑定：doc 上 keydown/keyup、defaultView 上 blur、每个 [data-act] 的 pointer 事件 */
  function bind(doc, buf) {
    var off = [], btns, i, live = true;
    if (!doc || typeof doc.addEventListener !== 'function') return function () {};
    function on(target, type, fn) {
      if (target && typeof target.addEventListener === 'function') { target.addEventListener(type, fn); off.push([target, type, fn]); }
    }
    function keydown(e) {
      if (!live || !e || !e.code) return;
      var acts = mapKey(e.code), j;
      if (!acts.length) return;
      if (e.preventDefault) e.preventDefault();
      for (j = 0; j < acts.length; j++) { if (!e.repeat) buf.pressed[acts[j]] = true; buf.held[acts[j]] = true; }
    }
    function keyup(e) {
      if (!live || !e || !e.code) return;
      var acts = mapKey(e.code), j;
      for (j = 0; j < acts.length; j++) buf.held[acts[j]] = false;
    }
    function blur() { if (!live) return; var k; for (k in buf.held) buf.held[k] = false; }
    function btn(b) {
      var act = b && b.dataset ? b.dataset.act : null, j;
      if (!act) return;
      function down(e) {
        if (!live) return;
        buf.held[act] = true; buf.pressed[act] = true;
        if (b.classList) b.classList.add('is-down');
        if (e && e.preventDefault) e.preventDefault();
      }
      function up() { if (!live) return; buf.held[act] = false; if (b.classList) b.classList.remove('is-down'); }
      on(b, 'pointerdown', down); on(b, 'pointerup', up);
      on(b, 'pointercancel', up); on(b, 'pointerleave', up);
    }
    on(doc, 'keydown', keydown); on(doc, 'keyup', keyup);
    on(doc.defaultView || doc, 'blur', blur);
    btns = (doc.querySelectorAll ? doc.querySelectorAll('[data-act]') : []) || [];
    for (i = 0; i < btns.length; i++) btn(btns[i]);
    return function unbind() {
      live = false;
      for (var j = 0; j < off.length; j++) {
        var t = off[j];
        if (t[0] && typeof t[0].removeEventListener === 'function') t[0].removeEventListener(t[1], t[2]);
      }
      off.length = 0;
    };
  }

  RR.Input = { KEYMAP: KEYMAP, mapKey: mapKey, create: create, empty: empty, press: press, release: release, snapshot: snapshot, bind: bind };
})(typeof window !== 'undefined' ? window : globalThis);
