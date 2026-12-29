'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..', '..');

/** 加载若干仓库相对路径的 js 文件，返回沙箱里的 window（含 .RR）；extra.window 可预置（不再用空对象覆盖） */
function load(files, extra) {
  const e = extra || {};
  const win = e.window || {};
  const sandbox = Object.assign({ console, Math, Date, JSON, setTimeout, clearTimeout }, e, { window: win });
  vm.createContext(sandbox);
  for (const rel of files) {
    const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    vm.runInContext(code, sandbox, { filename: rel });
  }
  return win;
}

/** 测试用输入驱动器：与 window.__game 的 hold/press/sim 同义，不需要 DOM */
function driver(RR, state) {
  let held = {}, pressed = {};
  return {
    hold(a, on) { held[a] = !!on; return this; },
    press(a) { pressed[a] = true; return this; },
    sim(sec) {
      const n = Math.round(sec * 60);
      for (let i = 0; i < n; i++) {
        RR.Game.step(1 / 60, { held: Object.assign({}, held), pressed: pressed });
        pressed = {};
      }
      return n;
    }
  };
}

module.exports = { load, ROOT, driver };
