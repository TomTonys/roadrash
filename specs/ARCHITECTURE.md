# 《暴力摩托》ARCHITECTURE.md — 架构与接口契约（唯一事实源）

- 配套：`GAME_DESIGN.md`（数值/规则）、`ACCEPTANCE.md`（AC）、`FILE_LIST.md`（owner/写范围）、`UI_BASELINE.md`（视觉/布局）。
- 所有路径相对 `/workspace/roadrash/`。本文所有模块名、文件名、state 字段名、事件名是跨文档的唯一口径。

## 1. 硬约束与技术约定

1. **纯静态、无构建、无依赖**：HTML + CSS + 原生 JS；**没有** `import`/`export`/`type="module"`、`fetch`/`XMLHttpRequest`、外链脚本/样式/字体/图片/音频、npm 包、打包产物。`file://` 双击 `index.html` 与 `python3.13 -m http.server 8000` 两种方式都必须能玩。
2. **每个 JS 文件一个 IIFE，零顶层副作用**（不访问 `document`/`localStorage`/`AudioContext`/`requestAnimationFrame`/`addEventListener`），只做常量与函数定义并挂到全局 `RR`；因此 `node:vm` 能直接加载任意模块（除 `main.js` 的自动启动需 `document`）。
3. **全局命名空间**：`root.RR`（单例）。文件模板固定为：

```js
/* 暴力摩托 · <职责> */
(function (root) {
  'use strict';
  var RR = root.RR = root.RR || {};
  // ... 定义 RR.Xxx，内部用 var/function 与 RR.Util
})(typeof window !== 'undefined' ? window : globalThis);
```
   模块只在调用期访问其他模块（`RR.Xxx` 在运行时已存在）；**不得**在 IIFE 顶层调用其他模块的函数（常量除外）。模块内不得再放第二个 `window`/`RR` 全局。
4. 不写 `console.log`（调试只在 `window.__game`/`#diag`）；`try/catch` 包裹 `localStorage` 与 WebAudio。
5. 不修改 `specs/` 之外任何非本包文件；不写别人 owner 的文件。

## 2. 文件清单与脚本加载顺序（E 的 index.html 必须照此写死）

| 序 | 文件 | 模块 | owner 包 | 说明 |
|---|---|---|---|---|
| 1 | `js/util.js` | `RR.Util` | A | clamp/lerp/approach/rng/emit/格式化 |
| 2 | `js/road.js` | `RR.Road` | A | 赛道几何 build、投影 project、curveAt/elevAt、常量 |
| 3 | `js/save.js` | `RR.Save` | D | 存档/静音 key、容错、结算落盘 |
| 4 | `js/input.js` | `RR.Input` | E | keymap、动作缓冲、keydown/pointer 绑定 |
| 5 | `js/audio.js` | `RR.Audio` | E | WebAudio 合成、事件→音效、引擎/警笛循环 |
| 6 | `js/player.js` | `RR.Player` | C | 驾驶物理、升级后属性 stats |
| 7 | `js/world.js` | `RR.World` | B | 对手/车流/警察 AI、碰撞、名次 |
| 8 | `js/combat.js` | `RR.Combat` | C | 攻击、伤害、击倒/摔车、计时器 |
| 9 | `js/race.js` | `RR.Tracks` / `RR.Shop` / `RR.Race` | D | 赛道数据、商店、比赛流程与结算 |
| 10 | `js/render.js` | `RR.Render` | A | Canvas 绘制（景观/骑手/特效） |
| 11 | `js/ui.js` | `RR.UI` | E | HUD/菜单/结算/暂停 DOM、键盘菜单、`#diag` 数据 |
| 12 | `js/main.js` | `RR.Game` | A | 启动、固定步长循环、动作分发、`window.__game` |

`index.html` 结构（E 实现，A 消费其 DOM 契约）：`<head>` 里 `<link rel="stylesheet" href="css/style.css">`；`<body>` 结尾依次上面 12 个 `<script src>`（无 `defer`/`async`/`type`），`main.js` 必须最后。E 必须提供以下 DOM 节点（id 不可改）：

```
#stage[data-scene]            根容器，含 canvas 与所有覆盖层
  canvas#game                 游戏画布
  #hud                        比赛中 HUD（7 个单元，id：#hud-pos #hud-time #hud-hp #hud-money #hud-siren #hud-heat #hud-speed；#hud-hp 内含 #hud-hp-fill #hud-hp-num）
  #countdown                  倒计时大数字
  #touch                      触控按钮区容器（竖屏 top:640、横屏 top:312，见 UI_BASELINE §7），内含 8 个 .touch-btn[data-act] 按钮：left right gas brake punchL punchR kick pause（pause 48×48 在 #touch 内右上）；**不设** #btn-pause / [data-action="race:pause-btn"]，暂停按钮只走 data-act="pause"
  #toast                      事件提示容器
  #scene-title #scene-select #scene-garage #scene-result #scene-pause   五个覆盖层（scene 名对应）
  #track-cards #shop-rows #result-body  由 ui.js 动态填充
  #diag[hidden]               main 每 0.25 s 写入诊断 JSON（见 §11）
```
按钮统一用 `[data-action]` + 可选 `data-arg`（值见 §3.11）；UI 用事件委托监听 `#stage` 的 `click`，不逐个绑定。

## 3. 模块契约（输入/输出、谁调用）

> 约定：`state` 是唯一可变数据；`input` 是 `RR.Input.snapshot()` 的返回值 `{held, pressed}`（§3.4）。所有函数同步、无 Promise。

### 3.1 `RR.Util`（js/util.js）
- `clamp(v, lo, hi)`、`lerp(a, b, t)`、`approach(cur, target, delta)`、`sign(v)`、`round(v, n)`、`pad2(n)`。
- `rng(seed)` → 返回 `mulberry32` 伪随机函数（同 seed 同序列，确定性）。
- `emit(state, type, data)` → `state.events.push(Object.assign({type:type}, data||{}))`。
- `fmtTime(sec)` → `"m:ss.t"`（如 `01:23.4`）；`fmtMoney(n)` → `"$1,200"`（千分位）；`fmtSpeed(n)` → 取整字符串。
- 纯函数、不读 state（emit 除外）。

### 3.2 `RR.Road`（js/road.js）
常量（导出在 `RR.Road.C`）：`SEG_LEN=10`、`HALF_WIDTH=6`、`CAM_HEIGHT=2.4`、`VFOV_DEG=50`、`DRAW_DISTANCE=120`；**无重力常量**（投影用绝对海拔 `segment.y`，不做自由落体物理）。

- `RR.Road.build(def)` → `track`：`{id,name,en,theme,lengthSeg,segLen,halfWidth,lengthM,def,segments}`；
  - `segments.length = lengthSeg + 2`；每段 `{i, curve, y}`：`curve` 由 `def.curves` 的 `[at,len,c]` 区间赋值（区间内为 `c`，否则 0；同段多区间后写覆盖），`c ∈ [-6,6]`；`y` = 累计海拔（米，初值 0，`def.hills` 的 `[at,len,meters]` 在区间内线性增加 `meters/len`，区间后保持累计值）。
  - `lengthM = lengthSeg × SEG_LEN`。**不得使用随机数**（完全由 def 决定）。
- `RR.Road.segmentAt(track, zM)` → 段下标（夹取到 `[0, lengthSeg-1]`）。
- `RR.Road.curveAt(track, zM)` → `segment.curve / 6`（-1..1）。
- `RR.Road.elevAt(track, zM)` → 该处海拔（米，`segment.y`）。
- `RR.Road.project(cam, p)` → `{x, y, scale}` 或 `null`；纯函数，约定见 §7。
- 驾驶物理**不**在此文件（见 `RR.Player`）；这里只有几何/投影。

### 3.3 `RR.Save`（js/save.js）
- `RR.Save.KEY='roadrash.save'`、`RR.Save.MUTE_KEY='roadrash.muted'`。
- `defaults()` → 全新 save 对象（§9）；`load(storage?)` → 校验/合并后的 save：**JSON 解析失败或 `version !== 1` → 整包回退 `defaults()`（不逐字段合并）**；`version === 1` 时缺字段/越界字段 → 逐字段补默认并夹取；永不抛错。`store(save, storage?)` → bool；`reset(storage?)` → 删除 key 并返回 `defaults()`。
- `getMuted(storage?)`→bool，`setMuted(bool, storage?)`。
- `isUnlocked(save, trackId)`→bool（规则见 GAME_DESIGN §6）。
- `computeUnlocked(save)` → 重新计算 `['coast', ...]`。
- `applyResult(state, res)`：按 GAME_DESIGN §7 结账——`save.money = max(0, money + res.total)`；**仅 `res.outcome==='finished'`** 时更新 `best[trackId]`（更小名次才覆盖）；`totals` 累加；`unlocked = computeUnlocked(save)`；`store(save)`。返回 `state.save`。
- `storage` 缺省取 `typeof localStorage !== 'undefined' ? localStorage : null`；为 null 时全部方法在内存兜底对象上工作，不抛错。

### 3.4 `RR.Input`（js/input.js）
- `KEYMAP`：`{ code → [action,...] }`（GAME_DESIGN §3 全部键；`ArrowUp`→`['up','gas']`、`ArrowDown`→`['down','brake']`、`Escape`→`['back']`、`Enter`/`Space`→`['confirm']`、`KeyP`→`['pause']`、`KeyM`→`['mute']`）。
- `mapKey(code)` → `string[]`：`KEYMAP[code] || []` 的**副本**（不得返回内部数组引用）；未知键返回 `[]`。`bind` 的 keydown 必须经它取 action 列表（AC-20）。
- `create()` → 缓冲 `{held:{}, pressed:{}}`。
- `empty()` → 新的空快照 `{held:{}, pressed:{}}`（node 测试/无输入时用）。
- `press(buf, action)` / `release(buf, action)`。
- `snapshot(buf)` → `{held:{...布尔}, pressed:{...布尔}}`（拷贝，并清空 `pressed`）。
- `bind(doc, buf)` → 绑定 `keydown`/`keyup`（挂在 `doc` 上）、`blur`（挂在 `doc.defaultView || doc` 上）与每个 `[data-act]` 元素的 `pointerdown`/`pointerup`/`pointercancel`/`pointerleave`（按 `doc.querySelectorAll('[data-act]')` 逐个绑定）；返回 `unbind()`（移除全部监听）。`keydown` 用 `e.code` 经 `mapKey` 取 action，`e.repeat` 不重复置 pressed；对已处理键 `preventDefault()`。`pointerdown` 置 pressed+held 并 `preventDefault`；`pointerup/pointercancel/pointerleave` 释放。失焦（blur）释放全部 held（`pressed` 保持不动，由下一次 `snapshot` 取走）。
- `stage(buf)`（可选测试用，非必须）。
- 触摸按住时手指移出按钮即释放（pointerleave）。

### 3.5 `RR.Audio`（js/audio.js）
- `init()`（幂等，仅创建上下文对象，不启动声音）、`unlock()`（手势后 `resume()`）、`state()` → `{ready, muted, ctxState}`。
- `isMuted()` / `setMuted(bool)`：切换增益与引擎/警笛，写 `RR.Save.setMuted`。
- `onEvent(ev)`：事件→音效映射（GAME_DESIGN §10）：`countdownTick/countdownGo/punchSwing/kickSwing/riderHit/riderDown/playerHit/playerCrash/trafficHit/policeSpawn/policeBust/policeDown/policeEscape/raceFinish/upgradeBought`（未知事件忽略）。
- `setEngine({active, speedNorm, throttle, offroad})`：每帧由 main 调用（即使 active=false 也要安全）；使用锯齿振荡器 + 低通；`active=false` 时增益归 0。
- `setSiren(on)`：警骑在场时开关警笛循环。
- 无 AudioContext 时全部空转；异常被 `try/catch` 吞掉。

### 3.6 `RR.Player`（js/player.js）
- `stats(state)` → `{maxSpeed, accel, brake, coast, steerRate, driftScale, offRoadCap, maxHp, crashRecover, meleeMul}`，公式见 GAME_DESIGN §5.2（读 `state.save.upgrades`；每次调用重算，允许缓存但升级改动必须生效）。
- `reset(state)` → 玩家就位：`x=0,z=0,speed=0,hp=maxHp,maxHp=stats.maxHp,state='ride',attack=null,cooldown={punch:0,kick:0},wobble=0,crash=0,invuln=0,offroad=false,offroadTime=0,hitCooldown=0,rank=8,finished=false,finishTime=null`。**玩家 z=0 是全场最小**（7 名对手在 2.2..15.4），因此初始 `rank=8` 与 z 降序名次一致。
- `tick(dt, state, input)`：驾驶物理（GAME_DESIGN §5.2）。读 `player.crash/wobble/offroad` 与 `input.held`；写 `player.x/z/speed/offroad/offroadTime`。**不写** `hp/state/crash/wobble/attack`（归 Combat）。**`crash>0` 分支**：`x=0`（回道路中央，每帧保持）、`speed=0`、`offroad=false`、`z` 不变，直接 return（摔车期间 `x` 归 0 由本模块负责，Combat 不写 `x`）。写 `x` 前夹取 `[-1.3,1.3]`；`|x|≥1.2` 调 `RR.Combat.applyDamage(state,'player',40,{kind:'obstacle',knockdown:true})`；路外掉血 `applyDamage(...,3*dt,{kind:'offroad'})`；`z` 上限夹到 `track.lengthM`。

### 3.7 `RR.World`（js/world.js）
- `startRace(state)`：清空/生成 `state.rivals`（7，发车格 `z=(i+1)×2.2`、`x` 交替 ±0.45）、`state.traffic`（按 def.traffic 数量，含 `spriteW`）、`state.police=[]`；用 `RR.Util.rng(state.seed)` 播种；写 `state.race.rank=8`、`state.race.policeSpawned=0`；把每个骑手的 `rank` 置好（玩家 z=0 最小 → 8 名）。
- `tick(dt, state)`：对手 AI（GAME_DESIGN §5.7）→ 车流生成/回收 → 警察生成/移动/撞击/抓捕/摆脱（§5.8）→ 碰撞（玩家 vs 骑手/车流/警察）→ `rankRiders(state)`。**碰撞伤害只调 `RR.Combat.applyDamage`**，不直接改 hp。满足 §5.7 攻击条件时 World 调 `RR.Combat.startRivalAttack(state, r)` 发起攻击（`r.state/attack` 的唯一写入者是 Combat）；攻击的推进/结束与 wobble/down/复活状态也归 Combat 维护（见 §3.8）。警察生成时 World 写 `r.state='chase'`、`policeSpawned++`。
- `rankRiders(state)`：按"已冲线者按 finishTime 升序在前，未冲线按 z 降序"排序，写每个实体 `rank` 与 `state.race.rank`（玩家名次；1..8）。
- `riderById(state, id)` → 实体或 null（在 rivals + police 里找）。
- 写 `state.rivals[]`、`state.traffic[]`、`state.police[]` 的移动/AI 字段（`rivals` 的 `x/z/speed/ai/cooldown/rank/finished/finishTime`；`police` 的 `x/z/speed/ramCooldown/bustT/escapeT` 与创建/移除；**不写** `rival.state/attack`，见 §3.8）、`state.player.hitCooldown`（交通碰撞冷却）、`state.race.busted`、`state.race.rank`、`state.race.policeSpawned`；读 `player.z/x/speed`、`state.track`。
- **碰撞后果例外（§5 写入者表的唯一例外，不新增 `RR.Player.*` 接口）**：World 在玩家碰撞里直接写 `player.speed` —— 同向车 `×0.45`、骑手接触 `×0.90`、警骑撞击 `×0.85`；并写 `player.x` —— 接触/同向车的 `±0.08` 推开（`clamp(-1.3,1.3)`）。**不写** `player.z`、不直接改 `player.hp`（伤害一律 `applyDamage`）。清单见 GAME_DESIGN §5.3 / §5.6 / §5.8。
- 冲线：`rival.z ≥ track.lengthM` 时只写 `rival.finished=true`、`rival.finishTime=race.elapsed`（**不写 `rival.state`**；`'finished'` 由 Combat 派生，见 §3.8/§6.1）。

### 3.8 `RR.Combat`（js/combat.js）
- 常量 `ATTACKS`：`punchLeft/punchRight = {group:'punch', cooldown:0.45, windup:0.12, active:0.16, reach:3.2, lat:0.30, side:-1/+1, damage:18}`；`kick = {group:'kick', cooldown:0.90, windup:0.16, active:0.19, reach:2.8, lat:0.34, side:0, damage:26}`。
- `reset(state)`：`player.hp=stats.maxHp`（用于 Race.start 之外的复位；Race.start 走 `RR.Player.reset` + 这里设置 hp）。
- `tryAttack(state, kind)` → bool（冷却中/摔车/非 running 返回 false；成功则设 `player.attack={kind,t:0,resolved:false}`、`player.cooldown[group]=cooldown`、发 `punchSwing{side}` / `kickSwing`）。
- `startRivalAttack(state, rival)` → bool：**对手攻击的唯一发起入口**（World 判定 GAME_DESIGN §5.7 的 `|Δz|≤3.0 && |Δx|≤0.34 && aggression≥0.3 && cooldown.attack≤0` 后调用）；置 `rival.attack={t:0,resolved:false}`、`rival.state='attack'`；已在攻击中 / `down` / `finished` / 玩家 `crash>0` 时返回 false 且不改任何字段。
- `tick(dt, state, input)`：
  1. 玩家输入：`input.pressed.punchL/punchR/kick` → `tryAttack`。
  2. 计时：`player.cooldown.punch/kick -= dt`（下限 0）；`player.wobble/invuln/crash` 递减（**crash 归零时**：恢复可操作并置 `player.state='ride'`、`speed=60`、`invuln=1.5`、发 `playerRecover`；`x` 已在 crash 期间由 `RR.Player.tick` 归 0，**Combat 不写 `x`**）；`rival/police` 的 `wobble/down/invuln` 递减；rival `down` 归零 → 复活（`state='ride'`、`hp=maxHp*0.5`、`invuln=1.5`、`speed=40`、`attack=null`；此 `speed=40` 是复活瞬间值，之后由 World 的 AI 按 34 km/h/s 加速）。rival `finished` 为真时 `state` 置 `'finished'`（**仅派生展示态**，判定用 `finished/finishTime`，见 §6.1）。
  3. 推进所有 `attack`：`t += dt`；玩家攻击 `t≥windup && !resolved` 时结算一次（取目标 → `applyDamage` 得 `{down}` → 发 `riderHit` 由 applyDamage 负责；无目标发 `punchMiss`/`kickMiss`）；`t > windup+active+0.12` → 玩家 `attack=null`。对手攻击：`t∈[0.18,0.26]` 且未结算且仍在范围 → `applyDamage(player, 6+4*aggression, {kind:'rivalHit', from:id})`；`t>0.45` → `attack=null`、`r.state='ride'`（`wobble>0` 时 `'wobble'`）。
  4. 维护 `player.state`（`crash>0`→`'crash'`；`wobble>0`→`'wobble'`；`attack`→`'attack'`；否则 `'ride'`）。
- `applyDamage(state, targetId, amount, opts)` → `{applied, hp, down}`；`opts={kind, from, knockdown}`；规则见 GAME_DESIGN §5.3/§5.5（`kind:'offroad'` 只扣血、不发事件；`kind:'traffic'/'obstacle'/'contact'/'police'/'rivalHit'/'melee'` 触发事件；`from:'player'` 才计击倒/heat/奖金）。
- **本模块是 `player.hp/state/attack/cooldown/wobble/crash/invuln`、所有实体 `hp/state/wobble/down/invuln/attack` 的唯一写入者**（`RR.Player.reset` 初始化的字段除外）。

### 3.9 `RR.Tracks` / `RR.Shop` / `RR.Race`（js/race.js）
- `RR.Tracks.list`：3 个 def（GAME_DESIGN §6 的所有字段，含 `curves/hills/prize/traffic/rivals/police/unlockText`）；`RR.Tracks.get(id)`；`RR.Tracks.ids`。
- `RR.Shop.catalog`：4 项（`key,name,costs:[3],effect`）；`price(key, level)` → 下一级价格或 null（满级）；`next(state, key)` → `{level, max, cost, canBuy, reason}`；`buy(state, key)` → `{ok, reason?, cost?, level?}`（成功时 `RR.Save.store` + 发 `upgradeBought{key, level}`）；`describe(key, level)` → 效果中文文本（用于界面）。
- `RR.Race.loadTrack(state, trackId)`：`state.track = RR.Road.build(def)`、`state.trackId=id`（供标题背景/重开用）。
- `RR.Race.start(state, trackId, force)` → bool：`force || RR.Save.isUnlocked(save,id)` 才开；`loadTrack`；`state.seed = (state.seed * 1664525 + 1013904223) >>> 0`（每场不同、确定）；重置 `state.race`（§5 的 race 结构，`status:'countdown'`, `countdown:3.0`）；`RR.Player.reset(state)`；`RR.Combat.reset(state)`；`RR.World.startRace(state)`；`state.scene='race'`、`state.paused=false`；发 `countdownTick{n:3}`；返回 true。
- `RR.Race.tick(dt, state, input)`：**race 场景唯一每帧入口**，顺序固定：
  ```
  countdown 分支：倒计时递减/发 tick；到 0 → status='running'、elapsed=0、发 countdownGo、return
  status==='finished'：finishDelay += dt；≥1.2 → state.scene='result'；return
  race.elapsed += dt
  RR.Player.tick(dt, state, input)
  RR.Combat.tick(dt, state, input)
  RR.World.tick(dt, state)
  RR.World.rankRiders(state)
  if (player.z >= track.lengthM) → player.finished=true; player.finishTime=elapsed; RR.Race.finish(state,'finished')
  else if (race.busted) → RR.Race.finish(state,'busted')
  ```
- `RR.Race.finish(state, outcome)`：幂等；置 `status='finished'`, `outcome`, `finalRank`（`finished` = 1 + 已冲线对手数，夹到 1..8；`busted` = 8）；按 GAME_DESIGN §7 算 `prize/knockdownBonus/policeBonus/fine/total`；调 `RR.Save.applyResult`；写 `state.race.result = {trackId, rank, time, prize, knockdownBonus, policeBonus, fine, total, outcome, moneyBefore, moneyAfter}`；生成 `state.race.results`（8 条 `{id,name,rank,time,player}`）；`finishDelay=0`；发 `raceFinish{rank}` 或 `raceBusted`。
- 写 `state.race.*` 全部字段、`state.track/trackId/seed`、`state.scene`（→`result`）；读其他模块结果。

### 3.10 `RR.Render`（js/render.js）
- `init(canvas, ctx)`（保存 ctx；不设尺寸）；`resize(state, w, h, dpr, isTouch)`：写 `state.view={w,h,dpr,portrait,touch}`、`state.camera={w,h,focal,horizon,behind,follow,z,x,y,jitter:0,shake:0}`（§7 公式；`camera.w/h` 是 `RR.Road.project(cam,p)` 的入参，必须写）；设置 `canvas.width=round(w*dpr)`、`canvas.height=round(h*dpr)`、`canvas.style.width/height`；`ctx.imageSmoothingEnabled=false`。
- `draw(ctx, state)`：按 `state.scene` 分支：`race` → 画景观 + 所有实体；其他 → 画背景（用 `state.track` 自动前进的镜头，无骑手）。**只读 state**。
- `playerBox(state)` → `{x,y,w,h}`（玩家精灵在 CSS 像素下的包围盒，公式 §7.3；用于 `#diag` 与触控避让校验）。
- 颜色/分层/像素画法必须按 `UI_BASELINE.md`（主题色板 `theme`: `coast|canyon|city`）。
- 写 `state.camera.z/x/y`（每帧）；不写其他 state 字段。

### 3.11 `RR.UI`（js/ui.js）
- `init(doc)`：缓存节点引用、事件委托（`#stage` 的 `click` → 取 `[data-action]` → `RR.Game.act(state, action, arg)`；先 `RR.Audio.onEvent({type:'click'})`）。UI 持有 `state` 引用（`init` 时由 main 传入：`RR.UI.init(doc, state)`）。
- `isReady()` → bool：`init` 之后为 true；node 沙箱里为 false。main 只在 `isReady()` 时调 `handleKeys`（避免 node 测试触 DOM）。
- `update(state)`：每帧；同步 scene/paused（与缓存比较，变化时切 `#stage[data-scene]`、显隐覆盖层、**重建**对应动态内容：赛道卡/商店行/结算面板）；race 时刷新 HUD 文本与条宽（值没变不写 DOM）；倒计时数字；toast 倒计时；热值点、警笛闪烁。
- `onEvent(ev, state)`：`riderDown`/`policeDown`/`raceFinish`/`raceBusted`/`policeSpawn`/`policeEscape` → toast 文案（2 s）。
- `update`/`onEvent`/`handleKeys` 在 `isReady()===false` 时立即 return（node 沙箱无 DOM 也安全；此时 `onEvent` 不写 state）。
- `handleKeys(state, input)`：仅当 `scene !== 'race'` 或 `paused` 时由 main 调用；用 `pressed.up/down/left/right` 在当前面板的可聚焦 `[data-action]` 间移动 `.is-focus`；`pressed.confirm` 触发当前焦点（`RR.Game.act`）；`pressed.back` 触发当前面板主返回动作（title 无；select→`select:back`；garage→`garage:back`；result→`result:select`；pause→`pause:resume`）。
- `measure()` → `{overflowX:bool, hud:{x,y,w,h}|null, controls:{x,y,w,h}|null}`：`hud` 取 `#hud` 的 `getBoundingClientRect()`（无则 null）；**`controls` 取所有可见 `.touch-btn`（`getClientRects().length > 0`）的 rect 并集**（`x=min(x)`、`y=min(y)`、`w=max(x+w)−x`、`h=max(y+h)−y`），无可见按钮 → null（**不**用 `#touch` 容器的 rect；竖屏并集上沿 y 应为 640、横屏 312）；`overflowX = document.documentElement.scrollWidth > window.innerWidth + 1`；无 DOM 时返回 `{overflowX:false,hud:null,controls:null}`。
- 写 `state.ui.{toast,toastT,shownScene,shownPaused,focus}`；**不写**其他 state 字段。DOM 契约见 §2。

### 3.12 `RR.Game`（js/main.js）
- `createState()`：全新 state（§5 结构，`save = RR.Save.load()`，`track = RR.Road.build(RR.Tracks.get('coast'))`、`trackId='coast'`，`scene='title'`）。纯函数（不碰 DOM）。
- `act(state, action, arg)`：动作分发（下表），未知 action 忽略；返回 bool。
- `step(dt, input)`：见 §4；`input` 可注入（测试/`__game.sim`）。
- `boot()`：仅浏览器；见 §4。
- `diag(state)` / `snapshot(state)`：见 §11。
- 动作表：

| action | 行为（改变 scene/save 等） |
|---|---|
| `title:start` | `scene='select'`；`ui.returnTo` 不变 |
| `title:garage` | `scene='garage'`；`ui.returnTo='title'` |
| `reset:save` | `state.save = RR.Save.reset()`；`scene='title'` |
| `mute:toggle` | `var m = !RR.Audio.isMuted(); RR.Audio.setMuted(m); state.save` 不变（静音独立 key） |
| `select:start` arg=trackId | 若 `RR.Save.isUnlocked(state.save, id)` → `RR.Race.start(state,id,false)`；否则忽略 |
| `select:garage` | `scene='garage'`；`ui.returnTo='select'` |
| `select:back` | `scene='title'` |
| `garage:buy` arg=key | `RR.Shop.buy(state, key)`（失败也返回，无副作用） |
| `garage:back` | `scene = state.ui.returnTo || 'title'`；`ui.returnTo=null` |
| `result:again` | `RR.Race.start(state, state.trackId, true)` |
| `result:garage` | `scene='garage'`；`ui.returnTo='result'` |
| `result:select` | `scene='select'` |
| `pause:toggle` | 仅 scene==='race'：`state.paused = !state.paused` |
| `pause:resume` | `state.paused = false` |
| `pause:restart` | `state.paused=false`；`RR.Race.start(state, state.trackId, true)` |
| `pause:quit` | `state.paused=false`；`scene='select'` |

> 暂停按钮（键盘 `KeyP` 与触控第 8 键 `data-act="pause"`）**不经过 `act`**：`RR.Input` 把两者都映射成 `pause` action，由 `RR.Game.step` 在 race 分支里 `pressed.pause` 直接切 `state.paused`（§4）。没有 `#btn-pause`，也没有 `race:pause-btn` 这个 action。

## 4. 每帧循环（固定步长）与调用序

常量：`FIXED_DT = 1/60`；`MAX_FRAME = 0.25`（掉帧截断）。

`RR.Game.step(dt, inputOverride)`（每步一次；`dt = FIXED_DT`；node 测试传 `inputOverride`）：
```
input = inputOverride || (输入缓冲存在 ? merge(inputBuf.snapshot(), inject) : RR.Input.empty())
if (dt > 1/30) dt = 1/30
state.time += dt
if (state.scene === 'race') {
  if (state.paused) {
    if (RR.UI.isReady()) RR.UI.handleKeys(state, input)   // confirm/back → 继续
    if (input.pressed.pause) state.paused = false
  } else if (input.pressed.pause || input.pressed.back) {
    state.paused = true                     // 进暂停；本步不推进
  } else {
    RR.Race.tick(dt, state, input)
  }
} else {
  if (RR.UI.isReady()) RR.UI.handleKeys(state, input)     // 菜单键盘（node 测试跳过）
}
if (input.pressed.mute) act(state, 'mute:toggle')
flush(): for (ev of state.events) { if (RR.Audio) RR.Audio.onEvent(ev); if (RR.UI) RR.UI.onEvent(ev, state) } ; state.events.length = 0
```
`RR.Game.frame(now)`（rAF）：
```
frame(now) {
  requestAnimationFrame(frame)
  var dtReal = min((now - last)/1000, MAX_FRAME); last = now; acc += dtReal
  while (acc >= FIXED_DT) { step(FIXED_DT); acc -= FIXED_DT }
  RR.Render.draw(ctx, state)
  RR.UI.update(state)
  RR.Audio.setEngine({active: scene==='race' && !paused, speedNorm: player.speed/stats.maxSpeed, throttle: held.gas?1:0, offroad: player.offroad})
  RR.Audio.setSiren(state.police.some(p => p.state === 'chase'))
  diagT += dtReal; if (diagT >= 0.25) { diagT = 0; writeDiag() }
}
```
`boot()`：
1. 取 `#game`、ctx、`#stage`；`RR.Render.init(canvas, ctx)`；`RR.Input.bind(document, inputBuf)`；`RR.Audio.init()`（并读取静音）。
2. `state = createState()`；`RR.UI.init(document, state)`；`RR.Render.resize(state, innerWidth, innerHeight, min(devicePixelRatio,2), isTouchScreen())`。
3. 监听 `resize`（重算 resize）、`visibilitychange`/`blur`（scene==='race' && !paused → paused=true）、首次 `pointerdown`/`keydown`（`RR.Audio.unlock()`）。
4. `window.__game = {...}`（§11）；`requestAnimationFrame(frame)`；最后必须把 index.html 的 scene 初始态同步到 `ui.update`。
- 绘制与逻辑解耦：`step` 不接触 canvas；`draw` 不改 state（除 `state.camera`）。

## 5. 核心 state 结构（唯一口径）

```js
state = {
  version: 1,
  build: '0.1.0',
  scene: 'title',                 // 'title'|'select'|'race'|'result'|'garage'
  paused: false,
  time: 0,
  seed: 20260101,                 // 每场 Race.start 用 LCG 推进
  view: { w: 1280, h: 720, dpr: 1, portrait: false, touch: false },
  camera: { w: 1280, h: 720, z: 0, x: 0, y: 2.4, focal: 772, horizon: 302, behind: 7, follow: 0.75, jitter: 0, shake: 0 },
  save: { /* §9 */ },
  trackId: 'coast',
  track: null,                    // RR.Road.build 结果
  race: {
    status: 'idle',               // 'idle'|'countdown'|'running'|'finished'
    outcome: null,                // null|'finished'|'busted'
    countdown: 3.0,
    elapsed: 0,                   // 秒
    rank: 8,                      // 当前名次 1..8
    finalRank: 0,
    knockdowns: 0,                // 玩家击倒对手数
    policeKnockdowns: 0,
    policeSpawned: 0,             // 本场已生成警骑数（0..def.police.max），警察生成门槛用
    heat: 0,
    crashes: 0,
    busted: false,
    finishDelay: 0,
    result: null,                 // 结算对象（见 §3.9）
    results: []                   // 8 条 [{id,name,rank,time,player}]
  },
  player: {
    id: 'player', name: '阿飞', kind: 'player',
    x: 0, z: 0, speed: 0,
    hp: 100, maxHp: 100,
    state: 'ride',                // 'ride'|'attack'|'wobble'|'crash'
    attack: null,                 // {kind, t, resolved}
    cooldown: { punch: 0, kick: 0 },
    wobble: 0, crash: 0, invuln: 0,
    offroad: false, offroadTime: 0,
    hitCooldown: 0,
    rank: 8, finished: false, finishTime: null
  },
  rivals: [],                     // 7 名对手，结构见 §6.1
  traffic: [],                    // 车流，结构见 §6.2
  police: [],                     // 0..2 名警骑，结构见 §6.3
  events: [],                     // 本步事件队列（main 结算后清空）
  ui: { toast: null, toastT: 0, shownScene: null, shownPaused: null, focus: 0, returnTo: null }
}
```
**字段写入者**（防止并发改同一字段；其他模块只读）：
- `scene`：Game（act / createState 初始 'title'）、Race（start→'race'、finished→'result'）。`paused`：Game。`time`：Game。`view`：Game/Render.resize。`camera`（含 `w/h`）：Render。`seed`：Race。`trackId/track`：Race（初始化由 Game.createState 填 coast）。`save`：Save（+Shop/Game.reset:save 通过 Save）。
- `race.status/outcome/countdown/elapsed/finalRank/result/results/finishDelay`：Race。`race.rank`：World。`race.knockdowns/policeKnockdowns/heat/crashes`：Combat。`race.busted`：World。`race.policeSpawned`：World（建 race 对象时由 Race 初始化为 0，之后只有 World 递增）。
- `player.x/z/speed/offroad/offroadTime/rank`：Player（rank 由 World.rankRiders 写）。**例外（碰撞后果，见 §3.7）**：World 写 `player.speed`（×0.45 同向车 / ×0.90 接触 / ×0.85 警骑撞击）与 `player.x`（±0.08 推开，clamp ±1.3）；`player.z` 始终只归 Player。`player.hp/maxHp/state/attack/cooldown/wobble/crash/invuln`：Combat（初始化在 Player.reset/Combat.reset）。`player.hitCooldown`：World。`player.finished/finishTime`：Race。
- `rivals[]`：World 创建（初始 `x/z/speed/hp/maxHp/state:'ride'/attack:null/ai/cooldown/rank/finished/finishTime`）与 AI 字段（`x/z/speed/ai/cooldown/rank/finished/finishTime`）；**Combat 是 `hp/state/wobble/down/invuln/attack` 的唯一运行期写入者**（攻击发起走 `RR.Combat.startRivalAttack`，World 不写 `rival.state/attack`）。**`rival.finished/finishTime` 是冲线的唯一判定字段（World 写）**；`rival.state='finished'` 只是 Combat 依据 `r.finished` 派生的展示态，World 不写、判定/排序/测试不用它。`traffic[]`：World。`police[]`：World 创建（`state:'chase'`）/移动/移除；Combat 写 `hp/state/wobble/down/invuln`。
- `events[]`：所有模块 emit；Game 清空。`ui`：UI（returnTo 由 Game 写）。

## 6. 实体结构

### 6.1 对手 rival（`state.rivals[i]`）
```js
{ id:'r1', name:'铁皮·杰克', kind:'rival', palette:'blue',
  x: -0.45, z: 2.2, speed: 0, hp: 60, maxHp: 60,   // 发车格：rivals[i].z = (i+1)×2.2，玩家 z=0
  state: 'ride',                 // 'ride'|'attack'|'wobble'|'down'|'finished'（'finished' 仅由 Combat 依 r.finished 派生，判定/排序用 finished/finishTime）
  attack: null,                  // {t, resolved}
  wobble: 0, down: 0, invuln: 0,
  cooldown: { attack: 1.2, contact: 0 },
  ai: { cruise: 165, lane: 0.45, targetX: 0.45, aggression: 0.5 },
  rank: 1, finished: false, finishTime: null }
```
### 6.2 车流 traffic（`state.traffic[i]`）
```js
{ id:'c1', kind:'car',           // 'car'|'van'|'truck'
  dir: 1,                        // 1 同向；-1 对向
  x: 0.25, z: 120, speed: 65,
  halfLen: 2.2, halfW: 0.13,     // 米 / 路面比例
  spriteW: 1.8,                  // 精灵宽（米）：car 1.8 / van 2.2 / truck 2.6；绘制时 spriteWidth = spriteW × scale，见 UI_BASELINE §5
  color: '#d8d8d8' }
```
### 6.3 警骑 police（`state.police[i]`）
```js
{ id:'p1', kind:'police', name:'巡警', x: 0, z: 0, speed: 0, hp: 80, maxHp: 80,
  state: 'chase',                // 'chase'|'wobble'|'down'
  wobble: 0, down: 0, invuln: 0, ramCooldown: 0, bustT: 0, escapeT: 0 }
```
### 6.4 赛道 track（`state.track`）
`{ id, name, en, theme, lengthSeg, segLen, halfWidth, lengthM, def, segments:[{i,curve,y}] }`。
`def` 即 `RR.Tracks.get(id)`（GAME_DESIGN §6 字段：`prize[8]`、`traffic`、`rivals`、`police`、`curves`、`hills`、`stars`、`unlockText` 等）。

## 7. 伪 3D 投影与镜头（`RR.Road` / `RR.Render`）

参照经典 pseudo-3D 公路投影做法（Jake Gordon《How to build a racing game》思路：分段路面 + 累积 `x` 偏移做弯道 + 透视缩放；本规范自行给出定值），**不复制任何代码/素材**。

### 7.1 镜头与视口
```
focal   = (h / 2) / tan(25°)                 // VFOV = 50°，≈ h × 1.0724
horizon = round(h × horizonRatio)            // horizonRatio: 桌面 0.42；竖屏 0.34；横屏触控 0.36
behind  = 7 (桌面/竖屏) ; 8 (横屏触控)        // 镜头在玩家身后 N 米
follow  = 0.75 (桌面/横屏触控) ; 0.90 (竖屏)   // 镜头横向跟随比例，留 (1−follow) 让骑手在屏幕上可感知地左右移动
camera.z = player.z − behind                 // 标题/菜单背景：camera.z = (state.time × 30) % (lengthM − 200)
camera.x = player.x × halfWidth × follow     // 米；因此骑手相对屏幕中心偏移 = s × player.x × halfWidth × (1−follow)
camera.y = elevate(camera.z) + CAM_HEIGHT    // 绝对高度（米），CAM_HEIGHT=2.4
```
- 数值定标（用于验收）：1280×720 → `focal=772, horizon=302, behind=7, follow=0.75`；390×844 竖屏 → `focal=905, horizon=287, behind=7, follow=0.90`；844×390 横屏触控 → `focal=418, horizon=140, behind=8, follow=0.75`。骑手最大屏幕偏移（`|x|=1`）：桌面 ±165 px、竖屏 ±78 px、横屏触控 ±78 px；`|x|=1.3` 时均仍在视口内（桌面 ±215、竖屏 ±101）。

### 7.2 投影与路面绘制
```
RR.Road.project(cam, p)      // cam:{z,x,y,w,h,horizon,focal}; p:{z,x,y}（z/x/y 均为米，y 绝对高度）
  d = p.z − cam.z; if (d < 0.5) return null
  s = cam.focal / d
  return { x: cam.w/2 + s × (p.x − cam.x), y: cam.horizon + s × (cam.y − p.y), scale: s }
```
- 路面由 `track.segments` 从 `segmentAt(camera.z)` 起向远绘制 `DRAW_DISTANCE=120` 段；每段画 2 条路缘（x=±6 米，路面比例 ±1）与 3 条车道分隔线（x=−3/0/+3 米，比例 −0.5/0/+0.5）并填充路面，远近用 `i%2` 交替的深浅色（`road-a/road-b`）；弯道用标准"累积偏移"：`xOff` 从 0 起，每段 `xOff += dx; dx += segment.curve`（即按 `curve` 值把该段整体横移，越远偏移越大）；再用 `camera.x` 做镜头跟随；坡度用 `elevAt` 的绝对高度（`p.y`）。`FOG`：距镜头 > 80 段时向天际线色混 35%（4 档阶梯混色，禁线性渐变）。
- 必须画：天空色带（5 条水平色带，禁 Canvas 渐变）、2 层远景剪影（视差随 `xOff` 平移）、地面/草地、路面 + 路肩（`rumble` 红白交替）、车道虚线（每 4 段画 2 段）、路边道具（按主题，按段 `i` 确定性布置：`coast` 棕榈、`canyon` 岩柱、`city` 霓虹路灯/招牌）、车流、骑手、玩家、打斗特效（挥拳弧线 1 帧、命中星点）、速度线（`speed/maxSpeed > 0.8` 时屏幕两侧横向短线）。
- 精灵一律用 `fillRect` 拼像素块（`ctx.imageSmoothingEnabled=false`），尺寸与像素网格见 `UI_BASELINE.md §5`；**禁止**外部图片、`<img>`、`drawImage` 外部资源、DataURL 图片。
- 骑手投影位置：`sx,sy` 由 `RR.Road.project` 得到（z=实体 z，y=该处路面高度），缩放 `scale = focal / (z − camera.z)`；玩家用 `playerBox` 的矩形作为画框。

### 7.3 `RR.Render.playerBox(state)`（玩家精灵包围盒，CSS 像素）
```
d = camera.behind; s = focal / d
cx = w/2 + s × (player.x×halfWidth − camera.x)
groundY = horizon + s × (camera.y − elevAt(player.z))
w = s × 1.2 ; h = s × 1.9
return { x: round(cx − w/2), y: round(groundY − h), w: round(w), h: round(h) }
```
- 定标（下列 `x` 为 `player.x=0` 时的值；实际随 `player.x` 横向移动，见 §7.1 follow）：1280×720 → `w=132,h=210`，`x=574, bottom≈567`；390×844 → `w=155,h=246`，`x=118, bottom≈597`；844×390 横屏触控 → `w=63,h=99`，`bottom≈265`（与 `UI_BASELINE.md §4` 表一致）。触控区必须从 `playerBox.y+playerBox.h` 之下开始（见 UI_BASELINE §7 与 AC-22）。

## 8. 事件表（`state.events[]`；`RR.Util.emit` 产生；main 每步结算后清空）

| type | payload | 发出者 | 用途 |
|---|---|---|---|
| `countdownTick` | `{n}` | Race | 音效滴答 |
| `countdownGo` | `{}` | Race | 出发音效 |
| `punchSwing` | `{side}` | Combat | 挥拳音效 |
| `kickSwing` | `{}` | Combat | 踢音效 |
| `punchMiss` / `kickMiss` | `{}` | Combat | 可选静音 |
| `playerHit` | `{amount, kind, source?}` | Combat | 受击音效（`offroad` 不发） |
| `riderHit` | `{id, amount, down, kind, source?}` | Combat | 命中音效 |
| `riderDown` | `{id, name, bonus}` | Combat | 击倒音效 + toast `+$120` |
| `policeSpawn` | `{id}` | World | 警笛 + toast |
| `policeRam` | `{}` | World | 撞击音效 |
| `policeDown` | `{id, bonus}` | Combat | 音效 + toast `+$400` |
| `policeBust` | `{}` | World | 被捕音效 |
| `policeEscape` | `{id}` | World | 警笛关 + toast |
| `trafficHit` | `{kind:'same'\|'oncoming'}` | World | 撞车音效 |
| `playerCrash` | `{kind, source?}` | Combat | 摔车音效 |
| `playerRecover` | `{}` | Combat | 复位音效（可选） |
| `raceFinish` | `{rank}` | Race | 冲线音效 |
| `raceBusted` | `{}` | Race | 被捕音效 |
| `upgradeBought` | `{key, level}` | Shop | 金币音效 + 界面刷新 |

> `{type:'click'}` 不进 `state.events`：`RR.UI` 在按钮点击时直接调 `RR.Audio.onEvent({type:'click'})`（静音时无效果）。

> **payload 命名口径**：规范字段是 **`kind`**（值 = GAME_DESIGN §5.3 的"来源 kind"：`rivalHit` / `contact` / `traffic` / `police` / `obstacle` / `melee` / `offroad`，其中 `offroad` 不发 `playerHit`）；`source` 是**同值兼容别名**（可缺省），实现可两个都发，测试与阅读一律判 `kind`。`riderHit.kind` 为命中源（玩家近战 = `melee`）；`playerCrash.kind` 为触发摔车的来源。

## 9. localStorage 存档 schema（键前缀 `roadrash.`）

`roadrash.save`（JSON，单键）：
```json
{
  "version": 1,
  "money": 300,
  "unlocked": ["coast"],
  "upgrades": { "engine": 0, "tires": 0, "armor": 0, "weapon": 0 },
  "best": { "coast": 0, "canyon": 0, "city": 0 },
  "totals": { "races": 0, "wins": 0, "knockdowns": 0, "crashes": 0, "earnings": 0 }
}
```
- `best[track]` = 最佳名次（0=未完成；1 最好）；`unlocked` 由 `RR.Save.computeUnlocked(save)` 派生：`['coast']` + (`best.coast∈[1,3]` → `'canyon'`) + (`best.canyon∈[1,3]` → `'city'`)。
- 校验/合并（`load`）：**JSON 解析失败或 `version !== 1` → 整包返回 `defaults()`**（不做逐字段合并，也不夹取 —— AC-18 用 `version:99` 断言"回退默认"）；`version === 1` 时缺字段取默认、`money` 取 `max(0, floor(Number))`、`upgrades[k]` 夹到 `0..3`、`best[k]` 夹到 `0..8`、未知 key 丢弃。**宽容不抛错**。
- `roadrash.muted`：`'1'`/`'0'`（与存档分开，随时可读）。
- 触发写盘：`Save.applyResult`、`Shop.buy`、`Save.setMuted`、`Game.act('reset:save')`。`localStorage` 抛异常 → 忽略并继续（内存态）。

## 10. Node 测试加载约定（**所有测试文件必须照此**）

非 module 的 IIFE 文件用 `node:vm` 在隔离沙箱里加载；沙箱的 `window` 是一个普通对象，IIFE 取 `root = window`，因此 `window.RR` 即所有模块。

`tests/lib/load.js`（owner A，**其他测试只 require 它，不得改**）：
```js
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..', '..');

/** 加载若干仓库相对路径的 js 文件，返回沙箱里的 window（含 .RR）
 *  extra.window 可预置（如 { AudioContext: FakeCtx }）：loader 不再用空对象覆盖它 */
function load(files, extra) {
  const e = extra || {};
  const win = e.window || {};
  const sandbox = Object.assign(
    { console, Math, Date, JSON, setTimeout, clearTimeout },
    e,
    { window: win }
  );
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
```
- 用法（每个测试文件独立加载自己需要的文件，**不**共享可变的 `RR` 实例）：
  ```js
  const { load, driver } = require('./lib/load');
  const ALL = ['js/util.js','js/road.js','js/save.js','js/input.js','js/audio.js',
               'js/player.js','js/world.js','js/combat.js','js/race.js',
               'js/render.js','js/ui.js','js/main.js'];
  const win = load(ALL);
  const RR = win.RR;
  const state = RR.Game.createState();      // 纯状态工厂，不需要 DOM
  RR.Race.start(state, 'coast', true);      // force=true 跳过解锁
  const d = driver(RR, state);              // hold/press/sim，与 __game 同义
  d.sim(3.05);                              // 过倒计时
  d.hold('gas', true).sim(4);               // 纯逻辑步进，不绘制
  ```
- 规则：`main.js` 只在 `typeof document !== 'undefined'` 时自动 `boot()`（沙箱里没有 `document`，所以只定义函数）；`render/ui/audio/input` 在沙箱下加载时零副作用。测试需要假 `localStorage` 时用 `RR.Save.load(fake)` / `RR.Save.store(save, fake)` 显式传；需要假 DOM 时给 `load(files, { document: fakeDoc })`；需要假 `AudioContext` 时给 `load(files, { window: { AudioContext: FakeCtx } })`（`audio.js` 只读 `root.AudioContext || root.webkitAudioContext`，root 即 window；**不要**只挂在 sandbox 全局）。
  - `fakeDoc` 契约（供 `input.js` 的 `bind`）：`{ addEventListener(type, fn), querySelectorAll(sel) → FakeBtn[], defaultView: { addEventListener(type, fn) } }`；`FakeBtn` 契约：`{ dataset:{act}, addEventListener(type, fn) }`。`bind` 把 `blur` 挂在 `doc.defaultView || doc` 上，因此假 doc 提供 `defaultView`（或直接让 `doc` 收 `blur`）即可被 AC-20 的 blur 用例触发。
- `node --test`（在 `/workspace/roadrash` 下执行；Node 24 自动发现 `tests/*.test.js`；**不用 `node --test tests/`**——Node 24 会报 `MODULE_NOT_FOUND`）必须能跑；单文件用 `node --test tests/<name>.test.js`。测试文件：`tests/engine.test.js`（A）、`tests/world.test.js`（B）、`tests/combat.test.js`（C）、`tests/race.test.js`（D）、`tests/input.test.js`（E）、`tests/lib/load.js`（A）。每个测试文件自包含、确定性（固定 seed、固定 dt）、不写文件、不起浏览器。
- 断言用 `node:assert/strict`；每个 AC 相关行为至少有 1 条断言；测试名写 `AC-xx` 便于追溯。

## 11. 测试钩子

### 11.1 `window.__game`（main.js 在 `boot()` 末尾挂载）
```js
window.__game = {
  version: '0.1.0',
  getState(): snapshot,            // §11.2 的深拷贝
  start(trackId): bool,            // 强制开赛（忽略解锁）→ RR.Race.start(state, id, true)
  act(action, arg): bool,          // RR.Game.act
  press(action): void,             // 下一步注入 pressed[action]=true
  hold(action, on): void,          // 注入 held[action]=on（持续生效）
  clearInput(): void,              // 清空注入
  sim(seconds): number,            // 以 1/60 固定步长推进 round(seconds*60) 步（不绘制、不 rAF），返回步数
  step(dt?): void,                 // 单步（默认 1/60）
  debug(patch): void,              // 白名单直改：player.{x,z,speed,hp}、race.{elapsed,heat,countdown,status,busted}、save.money
  resetSave(): void,               // 清存档 + 重置 state.save + 回 title
  diag(): object,                  // §11.3
  snapshot(): object
};
```
- 注入输入与真实输入叠加：`step(dt, merge(inputBuf.snapshot(), inject))`；`inject.held` 持续，`inject.pressed` 只作用于下一 `step` 后清空。`sim` 使用同一路径。
- `__game` 存在即代表 boot 完成；`getState()` 任何时刻可读（不抛错）。

### 11.2 `snapshot()` 字段（verifier 使用）
```js
{ scene, paused, trackId,
  race: { status, outcome, countdown, elapsed, rank, finalRank, knockdowns, policeKnockdowns, policeSpawned, heat, crashes, busted, result },
  player: { x, z, speed, hp, maxHp, state, offroad, rank, finished, crash, wobble },
  rivals: [{ id, name, x, z, speed, hp, maxHp, state, rank, finished }],   // 7 条
  police: [{ id, x, z, speed, hp, state }],
  traffic: state.traffic.length,
  money: state.save.money, upgrades: {...}, unlocked: [...], best: {...}, totals: {...},
  audio: RR.Audio.state(), view: {...} }
```

### 11.3 `#diag` 诊断 JSON（`--dump-dom` 可读；每 0.25 s 写一次）
`#diag` 的 `textContent = JSON.stringify(RR.Game.diag(state))`：
```js
{ ok: true, scene, paused, view: {w,h,portrait,touch}, trackId,
  race: { status, rank, elapsed, knockdowns, policeKnockdowns, policeSpawned, heat, crashes, busted, outcome },
  player: { x, z, speed, hp, state },
  rivals: [{ id, rank, z, hp, state }],
  police: [{ id, x, z, speed, state }],
  traffic: N,
  money, upgrades: {...}, unlocked: [...], best: {...},
  audio: { ready, muted },
  overflowX: bool,
  rects: { hud: {x,y,w,h}|null, controls: {x,y,w,h}|null, player: {x,y,w,h}|null } }
```
`rects`：`hud`/`controls` 取 `RR.UI.measure()`（`controls` 是可见 `.touch-btn` 的并集，不是 `#touch` 容器），`player` 取 `RR.Render.playerBox(state)`（仅 race 场景，否则 null）。

## 12. 防御性约定

- 模块间调用一律 `if (RR.Xxx && RR.Xxx.fn)` 或依赖固定加载顺序；对可选模块（Audio/UI）允许缺省（node 测试里不加载时也不炸）。
- 任何面向外部（DOM、存储、AudioContext）的调用包 `try/catch`；失败不打断模拟。
- 数值夹取：`x∈[-1.3,1.3]`、`z∈[0,lengthM]`、`speed∈[0,maxSpeed]`、`hp∈[0,maxHp]`、`race.rank∈[1,8]`、`upgrades∈[0,3]`、`money≥0`。
- `dt` 上限 1/30（`step` 内 `dt = Math.min(dt, 1/30)`）；`sim` 固定 1/60。
- 无网络请求；无 `eval`；不读 URL 参数（除测试需要外）。
- `index.html` 无内联脚本（只有 `<script src>` 12 个），便于 `node --check` 与审查；HUD 文案全部走 `textContent`（不用 `innerHTML` 拼接动态值）。

## 13. 依赖方向（实现时不得反向调用导致环）

```
main ─┬─> Race ─┬─> Player ─> Road ─> Util
      │        ├─> Combat ─> Player.stats
      │        ├─> World ─> Combat
      │        ├─> Save ─> Util
      │        └─> Tracks/Shop（同文件）
      ├─> Player / Combat / World（经 Race）
      ├─> Render ─> Road
      ├─> UI ─> Game(act) / Save / Shop / Tracks / Audio
      ├─> Audio ─> Save
      ├─> Input
      └─> Save
```
（`UI → Game.act` 与 `Player ↔ Combat` 是运行期回调；同包内/加载顺序已保证可用。）
