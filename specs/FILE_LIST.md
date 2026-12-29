# 《暴力摩托》FILE_LIST.md — 文件归属、写范围与验收

- 唯一口径：`ARCHITECTURE.md §2`（加载顺序）、`§3`（模块契约）、`§5`（state 字段写入者）、`ACCEPTANCE.md`（AC）。
- **每个实现文件恰有一个 owner；写范围逐文件，互不重叠。** 仅列出的 owner 可写该路径；其他角色只读。
- owner 包：**A** 引擎渲染（T7）· **B** 世界AI（T8）· **C** 战斗与玩家状态（T9）· **D** 赛程经济存档（T10）· **E** 界面音效输入装配（T11）。

## 1. 逐文件清单（共 20 个：14 实现 + 6 测试支撑）

| # | 路径 | owner | 依赖（运行期读取） | 行数目标/上限 | 验收要点（AC） | 禁止触碰 |
|---|---|---|---|---|---|---|
| 1 | `js/util.js` | A | — | 50 / 60 | AC-03、AC-05（格式化/确定性） | 不得依赖 DOM/其他模块 |
| 2 | `js/road.js` | A | RR.Util | 90 / 115 | AC-03、AC-05、AC-25（投影定标） | 不得写 state 业务字段 |
| 3 | `js/render.js` | A | RR.Util, RR.Road | 150 / 195 | AC-25、AC-22（playerBox）、AC-01、AC-14（spriteW） | 不得写 state（除 camera）；不得用外部图片/渐变 |
| 4 | `js/main.js` | A | 全部 | 90 / 115 | AC-03、AC-23、AC-28、AC-22（#diag） | 不得改他人模块内部；不得加第 13 个 script |
| 5 | `tests/lib/load.js` | A | node:fs/path/vm | 30 / 40 | AC-03、AC-19/20/21（loader 的 `extra.window` 与假 doc 契约） | 其他包不得改；接口固定 `load(files, extra)`、`driver(RR, state)`、`ROOT` |
| 6 | `tests/engine.test.js` | A | 上述 + `tests/lib/load.js` | 45 / 75 | AC-03、AC-05、AC-28 | 不写文件、不起浏览器 |
| 7 | `js/world.js` | B | RR.Util, RR.Combat, RR.Road | 240 / 360 | AC-06/07/12/14/15 | 不得直接改 hp（只经 Combat.applyDamage）；不得写 race 除 rank/busted；**`player.speed`/`player.x` 仅限 §5 的碰撞后果例外**（ARCHITECTURE §3.7）；不写 `player.z`、不写 `rival.state` |
| 8 | `tests/world.test.js` | B | 全部 + `tests/lib/load.js` | 60 / 120 | AC-06/07/12/14/15 | 不写文件、不起浏览器 |
| 9 | `js/player.js` | C | RR.Util, RR.Road, RR.Combat | 80 / 140 | AC-05（物理）、AC-13（复位后速度） | 不得写 hp/state/crash/wobble/attack |
| 10 | `js/combat.js` | C | RR.Util, RR.Player.stats | 150 / 240 | AC-10/11/12/13/15 | 不得写 x/z/speed/offroad；不得直接改 race.result |
| 11 | `tests/combat.test.js` | C | 全部 + `tests/lib/load.js` | 80 / 140 | AC-10/11/12/13 | 不写文件、不起浏览器 |
| 12 | `js/race.js` | D | RR.Util, RR.Road, RR.Save, RR.Player, RR.Combat, RR.World | 220 / 330 | AC-04/08/09/15/16/23 | 不得写 hp/x/z/speed；Shop 只改 save（经 Save.store） |
| 13 | `js/save.js` | D | RR.Util | 80 / 130 | AC-16/17/18 | 不得碰 DOM/场景 |
| 14 | `tests/race.test.js` | D | 全部 + `tests/lib/load.js` | 80 / 150 | AC-04/08/09/15/16/17/18/23 | 不写文件、不起浏览器 |
| 15 | `index.html` | E | 无（装配） | 100 / 120 | AC-01/03/20/21/22 | 不得放内联脚本/远程资源；`<script>` 顺序固定；`#touch` 内 8 个 `data-act` 含 `pause`，不得有 `#btn-pause` |
| 16 | `css/style.css` | E | 无 | 240 / 300 | AC-22/24/25（视觉） | 不得引入渐变/毛玻璃/圆角/外链字体图片；HUD 逐项绝对定位（§6） |
| 17 | `js/audio.js` | E | RR.Util, RR.Save | 130 / 180 | AC-19 | 不得 `<audio>`/音频文件；不得在顶层建 AudioContext；只读 `root.AudioContext` |
| 18 | `js/input.js` | E | RR.Util | 90 / 120 | AC-20/21 | 不得在顶层访问 document；`mapKey` 必须导出 |
| 19 | `js/ui.js` | E | RR.Util, RR.Game.act, RR.Save, RR.Shop, RR.Tracks, RR.Audio, RR.Render.playerBox | 200 / 280 | AC-22/23/24/25 | 不得写玩法 state；不得改 `#diag` 内容；`measure().controls` 取可见 `.touch-btn` 并集 |
| 20 | `tests/input.test.js` | E | RR.Input + fake doc + `tests/lib/load.js` | 50 / 100 | AC-19/20/21 | 不写文件、不起浏览器；fake AudioContext 挂 `window` |

**包内文件数**：A 6（util, road, render, main, load.js, engine.test.js）· B 2 · C 3 · D 3 · E 6（index.html, style.css, audio.js, input.js, ui.js, input.test.js）。**每包 ≤6**。

**包行数预算（Lead 2026-12-29 决策，三轮复核沿用）**：A 6 文件合计 **≤600**（已按 Lead 要求收紧：目标 455 / 上限 600）、B 2 文件 ≤480、C 3 文件 ≤520、D 3 文件 ≤610、E 6 文件 ≤1100；**目标合计 2,255（≤ Lead 接受的 2,450）**，上限合计 3,310 仅作防膨胀天花板，不是交付目标。

**不属实现预算的文件**（另有 owner，不在本表）：`specs/**`（architect）、`prototype/**`（T5 coder，静态原型，仅参考）、`README.md` / `CHANGELOG.md`（doc-writer，T17）。

## 2. 写范围（逐文件，登记到任务板 `write_scopes`）

| owner | 写范围（相对 `/workspace`） |
|---|---|
| A | `roadrash/js/util.js`、`roadrash/js/road.js`、`roadrash/js/render.js`、`roadrash/js/main.js`、`roadrash/tests/lib/load.js`、`roadrash/tests/engine.test.js` |
| B | `roadrash/js/world.js`、`roadrash/tests/world.test.js` |
| C | `roadrash/js/player.js`、`roadrash/js/combat.js`、`roadrash/tests/combat.test.js` |
| D | `roadrash/js/race.js`、`roadrash/js/save.js`、`roadrash/tests/race.test.js` |
| E | `roadrash/index.html`、`roadrash/css/style.css`、`roadrash/js/audio.js`、`roadrash/js/input.js`、`roadrash/js/ui.js`、`roadrash/tests/input.test.js` |

- 交集检查：20 个路径两两不相交（每文件出现在且仅出现在一个 owner 的列表里）。任何新增文件必须先由 architect 追加到本表（见 §4 变更流程），coder 不得自创新文件。
- **写范围条数（Lead 已拍板，2026-12-29）**：按**逐文件 20 条**登记（单任务 ≤6 条，远低于 10 条/任务上限），**不做子目录重构**。逐文件登记是最终口径，不再设"待 Lead 确认"占位；若将来必须把包拆到独立子目录，属破坏性改动，须先由 architect 改 `ARCHITECTURE §2` 与本表、再派工，coder 不得自行改路径。

## 3. 包级交付与依赖

| 包 | 任务 | 先决 | 交付物 | 完成判定 |
|---|---|---|---|---|
| A | T7 | specs 冻结（T3/T4）+ 原型签认（T6） | 上表 6 个文件；`tests/lib/load.js` 是其余包的测试前置 | `node --check` 全过；`node --test tests/engine.test.js` 通过；浏览器 `file://` 冒烟 `#diag.ok===true`、无 `Uncaught` |
| B | T8 | T7（A 的 util/road/main 与 loader） | 2 个文件 | `node --test tests/world.test.js` 通过（AC-06/07/12/14/15 的 B 部分） |
| C | T9 | T7 | 3 个文件 | `node --test tests/combat.test.js` 通过（AC-10/11/12/13） |
| D | T10 | T7 | 3 个文件 | `node --test tests/race.test.js` 通过（AC-04/08/09/15/16/17/18/23） |
| E | T11 | T7 | 6 个文件 | `node --test tests/input.test.js` 通过；1280×720 与 390×844 浏览器冒烟：`#diag` 存在、无 `Uncaught`、无 404、截图有 HUD/按钮/菜单；脚本加载顺序与 `ARCHITECTURE §2` 一致 |

- B/C/D/E 共用 A 的 `tests/lib/load.js`（只 require，不修改）；都按 `ARCHITECTURE §10` 的 `load(files, extra)` 用法。
- 加载顺序的执行者只有 E（`index.html`）；E 写完后任何包都不得插入/调换 `<script>`。
- 运行时拼接只经 `state` 与 `RR.*` 函数（无全局散变量）；跨包只读依赖表见 §1 的"依赖"列，反向调用需 Lead 批准。

## 4. 共享接口与变更流程

**唯一归属（其他包只读，不得就地改）**
| 共享物 | 唯一归属 | 定义处 |
|---|---|---|
| `RR.Util` 全部函数语义 | A | `js/util.js` |
| `RR.Road.build/project/curveAt/elevAt` 与投影定标 | A | `js/road.js` + `ARCHITECTURE §7` |
| `RR.Render.playerBox` 与绘制契约 | A | `js/render.js` |
| `state` 字段与写入者表 | 见 `ARCHITECTURE §5`（各字段 owner） | `ARCHITECTURE §5` |
| 事件名与 payload | 见 `ARCHITECTURE §8`（发出者） | `ARCHITECTURE §8` |
| 物理/伤害/奖金/价格数值 | 各模块按 `GAME_DESIGN` 实现；数值唯一口径在 `GAME_DESIGN` | `GAME_DESIGN.md` |
| `localStorage` schema 与键名 | D | `ARCHITECTURE §9` + `js/save.js` |
| DOM id / `data-act` / `data-action` / 类名 | E | `index.html` + `UI_BASELINE §9` |
| `window.__game` 与 `#diag` JSON 字段 | A | `js/main.js` + `ARCHITECTURE §11` |
| 测试加载器 | A | `tests/lib/load.js` |
| AC 编号与判定方法 | architect | `ACCEPTANCE.md` |

**变更流程（发现规范缺口时）**：coder **不自行改 `specs/`、不自行扩字段/事件/DOM id、不扩散范围**。步骤：① 在任务板 evidence 记"缺口：现象 + 涉及 file:line + 最小改法 + 影响任务"；② 通知 Lead；③ Lead 让 architect 修订 `specs/` 并记 change log；④ Lead 通知受影响任务的 owner；⑤ owner 按修订实现。纯实现细节（同包内部函数名、临时变量、注释）不需走流程。

**跨包小改动例外**（避免阻塞）：若某包需**新增只读辅助函数**（不改变 state/事件/DOM/静态资源），可在自己文件内新增，不改对方文件；若需**改对方文件**——一律不走例外，交 Lead。

## 5. 规模预算与风险（Lead 已拍板）

- **总行数**：按 §1 目标列求和 **2,255**（实现 1,445 + 测试 810）；**Lead 2026-12-29 已明确"总 2,450 可接受"**，故 2,255 在预算内，**不裁剪任何功能**（先前列出的 6 项裁剪建议作废，不再作为备选）。包上限见 §1 的"包行数预算"（A ≤600 为 Lead 本轮收紧后的值）。
- **文件数**：14 实现 + 6 测试 = 20；`README.md`/`CHANGELOG.md`（doc-writer）、`specs/`（5 份，architect）、`prototype/`（task-5 产出）另计，**"≤20 文件"按"实现+测试"口径执行**（Lead 已确认）。
- **写范围**：逐文件 20 条已由 Lead 确认（见 §2）。
- 风险：① 6 个包并行时 `state` 字段写冲突——已用写入者表约束（本轮补：`rival.state/attack` 唯一写入者是 Combat，`camera.w/h` 归 Render，`race.policeSpawned` 归 World）；② 浏览器 headless 的 `localStorage` 在 `file://` 下可能被限——已要求 Save 容错并在 AC-17 注明；③ 视觉一致性依赖 UI 基线被 ui-reviewer 冻结，冻结前 coder 不得动手；④ 节点测试不能跑渲染/DOM——`render.js` 只做 `node --check` + 浏览器冒烟，视觉靠 AC-25/AC-29；⑤ 本轮 UI 基线把 `#touch` 定为按钮区盒子并要求 HUD 逐项绝对定位，E 必须照 §6/§7 的坐标写死，不得改回 flex/inset:0。

## Changelog（轮 1 · 2026-12-29 · task-18 / architect-fix）

对账依据：task-3（reviewer，B1-B7 + 观察项）与 task-4（ui-reviewer，B1-B4 + 观察项）。行号为**本次修订后**的文件当前行号。

### A. 规范类 blocker（task-3 B1-B7）

| ID | 修法 | 修改位置（file:line） | 受影响任务 / AC |
|---|---|---|---|
| B1 | 玩家发车格 z 改为全场最小 0；对手改 `(i+1)×2.2`（2.2..15.4）；玩家 z 最小 ⟺ 初始名次 8，三处一致 | `GAME_DESIGN.md:104`（初速/起算点）、`GAME_DESIGN.md:176-177`（§5.7 发车格与初始名次）、`ARCHITECTURE.md:109`（Player.reset z=0）、`ARCHITECTURE.md:113`（startRace 发车格）、`ARCHITECTURE.md:276`（§5 player.z）、`ARCHITECTURE.md:305`（§6.1 rival.z=2.2）、`ACCEPTANCE.md:41`（AC-05 起点）、`ACCEPTANCE.md:43`（AC-06）、`ACCEPTANCE.md:45`（AC-07） | T7/T8；AC-05/06/07、AC-28 |
| B2 | 删掉「无在场警骑」条件；生成门槛改为 `policeSpawned < max && heat ≥ heat + policeSpawned`；`state.race` 增 `policeSpawned`；进 snapshot 与 #diag；World 为唯一写入者 | `GAME_DESIGN.md:199`、`ARCHITECTURE.md:266`（§5 race 字段）、`ARCHITECTURE.md:295`（写入者表）、`ARCHITECTURE.md:113-114`（startRace/World.tick）、`ARCHITECTURE.md:509`（snapshot）、`ARCHITECTURE.md:522`（#diag）、`ACCEPTANCE.md:71`（AC-15）、`ACCEPTANCE.md:43`（AC-06 断言 policeSpawned=0） | T8/T10；AC-15、AC-06 |
| B3 | AC-02 的 grep 范围改为 `index.html css js tests`（不含 `specs/`/`prototype/`，消除自命中）；去掉 PCRE 前瞻，拆成「ES module/外链一条 + `url(` 一条」两条 `-E` 命令；TODO/FIXME 也去掉 `specs` | `ACCEPTANCE.md:23-29`（AC-02 全部 5 条） | 全包；AC-02、AC-27 |
| B4 | 存档语义二选一并写死：`version !== 1` → **整包回退 `defaults()`**（不逐字段合并）；AC-18 拆成两条输入：`version:99` 断言回退默认、`version:1` 断言夹取；`{}` 因 version 缺失也断言回退 | `ARCHITECTURE.md:81`（§3.3）、`ARCHITECTURE.md:410`（§9）、`ACCEPTANCE.md:79-85`（AC-18 五条） | T10；AC-17/18 |
| B5 | §3.4 补 `RR.Input.mapKey(code) → string[]`（`KEYMAP[code] \|\| []` 的副本，未知键 `[]`），并规定 `bind` 的 keydown 经它取 action | `ARCHITECTURE.md:90`；`ACCEPTANCE.md:91`（AC-20 断言 mapKey/副本） | T11；AC-20 |
| B6 | `measure()` 的 `controls` 改为**可见 `.touch-btn` 的 rect 并集**（不用 `#touch` 容器，避免 inset:0 时 y=0）；AC-22 改用 `.y` 并断言竖屏 640 / 横屏 312 | `ARCHITECTURE.md:166`（§3.11 measure）、`ARCHITECTURE.md:532`（§11.3 注）、`ACCEPTANCE.md:97`（AC-22）、`ACCEPTANCE.md:93`（AC-21 增 `rects.controls.y===640`） | T11/T7；AC-21/22 |
| B7 | 暂停按钮统一为 `#touch` 第 8 键 `data-act="pause"`（48×48，`#touch` 内右上）；删 `#btn-pause` 与 `race:pause-btn`（§3.12 动作表删行 + 加说明：暂停走 `pressed.pause`，不经 `act`） | `ARCHITECTURE.md:48`（DOM 契约）、`ARCHITECTURE.md:191-196`（§3.12）、`GAME_DESIGN.md:268`（§8 触控区）、`UI_BASELINE.md:206`（§7 明确「不存在」）、`UI_BASELINE.md:218`（竖屏 pause 行）、`UI_BASELINE.md:223`（横屏 pause）、`UI_BASELINE.md:289`（§10 映射）、`ACCEPTANCE.md:93`（AC-21）、`ACCEPTANCE.md:101`（AC-24） | T11；AC-21/22/23/24 |

### B. UI 基线 blocker（task-4 B1-B4）

| ID | 修法 | 修改位置（file:line） | 受影响任务 / AC |
|---|---|---|---|
| B1 | `#touch` 重定义为**按钮区盒子**（竖屏 `top:640`、横屏 `top:312`，非 `inset:0`）；8 键全在 `#touch` 内带 `data-act`；暂停 48×48 放 `#touch` 内右上（竖屏 (336,640)、横屏 (708,312)）；删 `#btn-pause` 引用；HUD 行 1 的暂停单元删除 | `UI_BASELINE.md:200-223`（§7 全节，含两张按钮表）、`UI_BASELINE.md:253-272`（§9 组件表）、`UI_BASELINE.md:289`（§10 暂停映射）、`UI_BASELINE.md:317-318`（§13 A2/A3） | T11；AC-21/22/24/25 |
| B2 | §3 字号表按 §6/§8 实际值回填（新增 44/36 结算大标题、26 卡名、20 行名、24 名次值、28 速度值、18 值、11/10 标签单位与耐久数字、16/14 按钮）并标注出处；§12.9 改为「层级以 §3/§6 为准、不得新增其它档」 | `UI_BASELINE.md:84-101`（§3 字号表）、`UI_BASELINE.md:310`（§12.9） | T11；AC-24/25 |
| B3 | 车流精灵宽只留 `spriteWidth = spriteW × scale`，给出 `spriteW`：car 1.8 / van 2.2 / truck 2.6（米）；注明视觉宽 > 碰撞 `halfW`（1.56/1.56/1.8 m）为预期；`spriteW` 进实体字段 | `UI_BASELINE.md:161`（§5 车流）、`ARCHITECTURE.md:319`（§6.2 traffic 字段）、`GAME_DESIGN.md:164`（§5.6 车型）、`ACCEPTANCE.md:39`（AC-04 间接） | T7/T8；AC-14、AC-25 |
| B4 | §6 增 `#hud-heat` 独立单元（桌面 x=880 w=70；竖屏 (226,46,40×32)）、警笛右移到竖屏 (270,46,110×32)；§9 组件表加 7 个 id 行；竖屏耐久改 72×12 + 数字 10px 并写算式 20+6+72+6+44=148≤150；HUD 改为逐项绝对定位（去掉 flex gap 口径冲突） | `UI_BASELINE.md:169-198`（§6 全节：样式 + 桌面表 + 竖屏表 + 算式）、`UI_BASELINE.md:260-262`（§9）、`UI_BASELINE.md:280`（§10 映射）、`GAME_DESIGN.md:264`（§8 HUD 7 单元与警笛/通缉位置）、`ACCEPTANCE.md:101`（AC-24 7 单元） | T11；AC-22/24/25 |

### C. 观察项（两轮评审，一并清掉）

| 观察项 | 修法 | 位置 |
|---|---|---|
| rival `state/attack` 双写入者 | 新增 `RR.Combat.startRivalAttack(state, rival)` 作为唯一发起入口；World 只判定条件并调用它，不写 `rival.state/attack`；§5 写入者表与 §3.7 同步 | `ARCHITECTURE.md:123`、`ARCHITECTURE.md:114`、`ARCHITECTURE.md:117`、`ARCHITECTURE.md:297`、`GAME_DESIGN.md:186` |
| camera 无 `w/h`（project 需要） | `camera` 增 `w/h`：`resize()` 写入、§5 结构与写入者表更新 | `ARCHITECTURE.md:153`、`ARCHITECTURE.md:253`、`ARCHITECTURE.md:294` |
| HUD flex gap 与坐标差 12–14px | 去掉 flex，7 个单元逐个 `position:absolute`，**表内坐标即 left/top/width/height**（桌面 16/116/254/504/644/880/1104，竖屏两行按 §6） | `UI_BASELINE.md:171-196`、`UI_BASELINE.md:310` |
| AC-05 node 里用 `debug()` | AC-05/07/08/13 全部改成直接写 `state.*`；`输入约定` 明确「node 侧一律直接改 state，不调 `__game.debug`」 | `ACCEPTANCE.md:17`、`ACCEPTANCE.md:41/45/47/62` |
| AC-19 fake AudioContext 注入与 loader 冲突 | loader 代码改为 `const win = e.window \|\| {}`（`extra.window` 不再被覆盖）；`audio.js` 只读 `root.AudioContext`；AC-19 写死注入方式与 FakeCtx 节点契约 | `ARCHITECTURE.md:427-443`（§10 loader）、`ARCHITECTURE.md:478-479`（§10 规则与 fakeDoc 契约）、`ACCEPTANCE.md:89` |
| AC-12 对手还手污染 hp | 拆两个子测并互相隔离：还手测设 `cooldown.contact=999`、接触测设 `cooldown.attack=999` | `ACCEPTANCE.md:57-61` |
| AC-14/AC-07 前置条件 | AC-07 写明 `sim(3.05)` 进 running、不按油门、起跑 rank=8；AC-14 写明先把 rivals 挪到 z=1000 隔离、`hitCooldown=0`、同向车 `speed=player.speed`、判定步长 `sim(0.02)` | `ACCEPTANCE.md:45`、`ACCEPTANCE.md:64-69` |
| bind 的 blur 与假 doc | `bind` 明确 `keydown/keyup` 挂 `doc`、`blur` 挂 `doc.defaultView \|\| doc`、pointer 事件逐个挂 `[data-act]`；§10 给出 `fakeDoc`/`FakeBtn` 契约；AC-20 相应改写 | `ARCHITECTURE.md:95`、`ARCHITECTURE.md:479`、`ACCEPTANCE.md:91` |
| `coast` 的 `speedOncoming` 口径 | 赛道 1 统一写 `[0,0]`（不参与随机）；AC-04 增断言 | `GAME_DESIGN.md:216`、`ACCEPTANCE.md:39` |
| `ARCHITECTURE:68` 的 `GRAVITY?` 占位 | 删除占位，改为「无重力常量（用绝对海拔投影）」 | `ARCHITECTURE.md:68` |
| GAME_DESIGN 里的 `UI_BASELINE §6` 编号引用（应为 §7） | 两处改正：触控显示条件、触控按钮区布局 | `GAME_DESIGN.md:50`、`GAME_DESIGN.md:268` |
| 警笛「顶部中央」与坐标不一致 | 改为按 `#hud-siren` 坐标描述（桌面 x=644 宽 226；竖屏 (270,46) 110×32）并写明条件显隐 | `GAME_DESIGN.md:264` |
| 被捕显示 `8/8` 未写 | UI 基线结算面板补「被捕结算」整条（`被捕！`、`8/8`、`$0`、`$300`、合计为负）；AC-24 增被捕断言 | `UI_BASELINE.md:247`、`ACCEPTANCE.md:101` |
| 触控 `64×64` vs `56×56` 措辞 | 统一为 64×64（仅暂停 48×48）；横屏不再用 56×56 | `UI_BASELINE.md:208-223` |
| 母版无落盘参考截图 | §1 注明冻结时 `prototype/shots/` 尚未产出（task-5 回填路径），以本文数值为唯一对照、不因此阻塞 | `UI_BASELINE.md:15` |
| AC-02 还会扫到 `specs` 自身 `TODO` 字样 | 见 B3：TODO/FIXME 范围同改为 `index.html css js tests` | `ACCEPTANCE.md:29` |
| AC-14 的 `player.z+60` 场景不可达（玩家动、车也动） | 改为车放 `player.z+60`、`x=player.x+0.5`、玩家不按油门 `sim(2)`，断言无 `trafficHit` | `ACCEPTANCE.md:68` |

### D. Lead 决策落盘（不再是待拍板项）

| 事项 | 落盘内容 | 位置 |
|---|---|---|
| 写范围逐文件 20 条 | 确认按 20 条登记、不做子目录重构，删除「需 Lead 拍板」占位与备选方案 | `FILE_LIST.md:49` |
| 总行数 2,450 可接受 | 明确不作裁剪、6 项裁剪建议作废；目标合计写到 2,255 | `FILE_LIST.md:88` |
| A 包上限按 600 收紧 | A 6 文件目标 455 / 上限 600（逐文件行数上限同步下调）；E 上限压到 1,100 以对齐 task-11 | `FILE_LIST.md:11-16`、`FILE_LIST.md:25-30`、`FILE_LIST.md:34` |

### E. 本轮未改动但已核对一致的数值

极速 220→280、加速 40→52、刹车 90、转向 1.10/s、耐久 100→175、拳 18/踢 26、对手 hp 60→96、头奖 1200/2200/3600、升级 4×3 共 14,000、警察 225/235 km/h、被捕第 8 名 0 奖金罚 300、镜头 focal 772/905/418、horizon 302/287/140、playerBox 底 567/597/265 —— 与 `GAME_DESIGN.md`、`ARCHITECTURE.md §7`、`UI_BASELINE.md §4`、`ACCEPTANCE.md` 四处一致。

## Changelog（轮 2 · 2026-12-29 · task-21 / architect-r3）

对账依据：task-21 的 10 条实现期缺口 + 2 条顺手确认。行号为**本次修订后**的当前行号。AC 编号仍为 AC-01..AC-30（无增删、无重排）。裁决一律取最小改动：能只改规范措辞就不改接口，能归 Player 写权就不给别的模块开写权。

| # | 缺口 → 裁决 | 修改位置（file:line） | 受影响 owner |
|---|---|---|---|
| 1 | AC-05 全栈被对手/车流削速（10 s 实测 ~140）→ 加**隔离前置**：`RR.Race.start` 后立即 `state.rivals=[]; state.traffic=[]; state.police=[]`（或移到 1 km 外），再跑纯物理 | `ACCEPTANCE.md:42` | **A**（`tests/engine.test.js:65` 起在 `Race.start` 后清空三数组；不改 `js/`） |
| 2 | 摔车复位二选一 → 定 **`x=0` 回道路中央、`z` 不变、`speed=60`**（不改 AC 阈值）；`crash>0` 期间 `x` 归 0 归 `RR.Player.tick`（x 的 owner），Combat 不写 x | `GAME_DESIGN.md:110`、`GAME_DESIGN.md:131-132`、`GAME_DESIGN.md:136`、`ARCHITECTURE.md:110`、`ARCHITECTURE.md:128`、`ACCEPTANCE.md:63` | **C**（`js/player.js:51` 的 crash 分支补 `p.x=0; p.offroad=false;`；`tests/combat.test.js` AC-13 增 `x===0`） |
| 3 | AC-11 `sim(4.2)` 后 speed 47–57 ≠ 40 → 断言点改为**`down` 归零那一步** `speed∈[39,42]`；4.2 s 后的值由 World 的 34 km/h/s 加速解释，全栈用例不得再断言它 | `ACCEPTANCE.md:56`、`GAME_DESIGN.md:159`、`ARCHITECTURE.md:128` | **C**（`tests/combat.test.js:85`：纯 Combat 用例原断言仍成立，可保留；若改全栈用例必须改成当步断言）；B 无需改 |
| 4 | 事件字段 `kind` vs `source` → 统一 **`kind` 为规范字段、`source` 为同值可选别名**；`playerHit`/`riderHit`/`playerCrash` 三处 payload 写死 | `ACCEPTANCE.md:18`、`ARCHITECTURE.md:381-382`、`ARCHITECTURE.md:390`、`ARCHITECTURE.md:398` | **C**（`js/combat.js:80` 的 `playerCrash` 补 `kind: kind`；另外两处已双发）；**E** 的 `audio.js` 只读 `ev.type`，无需改 |
| 5 | World 写 `player.x/speed` 与 §5 写权冲突 → 在 §5 给 **World 碰撞后果例外**（`player.speed`×0.45/×0.90/×0.85、`player.x`±0.08 推开 clamp ±1.3），§3.7 列清单；**不新增** `RR.Player.*` 接口 | `ARCHITECTURE.md:118`、`ARCHITECTURE.md:298`、`FILE_LIST.md:17` | **B**（`js/world.js` 已如此实现，仅核对，不改代码）；C 无 |
| 6 | rival 撞车流 `wobble=0.6` 无写权入口 → **删**该行为：只避让转向，不 wobble、不扣血（World 不写 `rival.wobble`） | `GAME_DESIGN.md:172`、`GAME_DESIGN.md:191` | **B**（`js/world.js` 未写 `r.wobble`，无需改；仅核对） |
| 7 | rival 冲线语义 → **World 只写 `finished/finishTime`，不写 `state`**；`rival.state='finished'` 是 Combat 依 `r.finished` 派生的展示态，判定/排序/测试一律用 `finished`（保留 `'finished'` 取值，避免改 C 的 `combat.js:137/164` 与渲染语义） | `GAME_DESIGN.md:190`、`ARCHITECTURE.md:119`、`ARCHITECTURE.md:299`、`ARCHITECTURE.md:308` | **B**（已合）；**C**（派生逻辑保留，不得把它当判定依据） |
| 8 | 警骑阈值写死 → 追：**`0<gap<60`**（否则目标速度 0）；脱：**`gap>45` 连续 3.0 s**，`gap≤45` 时清零；AC-15 的 `z=player.z−60` 与之一致（恰在追赶区外、脱离区内，`sim(3.2)` 必移除） | `GAME_DESIGN.md:202`、`GAME_DESIGN.md:206`、`ACCEPTANCE.md:72` | **B**（`js/world.js:169/184` 已如此实现，无需改） |
| 9 | 「撞警察车 12」与「被撞 10」两套数 → 只留 **被警察撞 10/×0.85**，删 12/×0.90 行；写「唯一口径」否定"玩家主动撞警察" | `GAME_DESIGN.md:124`、`GAME_DESIGN.md:136` | **B/C**（实现与 AC-15 本就只有 10，无需改） |
| 10 | `node --test tests/` 在 Node 24 报 `MODULE_NOT_FOUND` → 统一改 **`node --test`**（自动发现 `tests/*.test.js`），单文件仍用 `node --test tests/<name>.test.js` | `ACCEPTANCE.md:5`、`ARCHITECTURE.md:484` | **A / 全包**（文档与验收命令口径；测试文件路径不变） |
| 顺 1 | 结算「名次 N/8」明细行 → 写进 §8 字段表（固定顺序：名次 N/8 → 完赛时间 → 名次奖金 → 击倒奖金 → 警察击倒奖金 → 罚款 → 合计 → 余额）；AC-24 同步 | `GAME_DESIGN.md:269`、`ACCEPTANCE.md:102` | **E**（`js/ui.js:245` 已实现，不改）；**D**（AC-24 证据引用） |
| 顺 2 | `.is-focus` 是否基线要求 → **样式是**（§8/§9/§13 已有）；**默认焦点不是**：select/garage/result 首项默认带 `.is-focus` 属允许实现，不作 ui-gate 判定项 | `UI_BASELINE.md:299` | **E / ui-reviewer**（无需改实现） |

**本轮不变量**：AC 仍是 AC-01..AC-30；总行数预算 2,450 不变；20 个实现/测试文件与逐文件 owner 不变（无新增/删除文件）；`specs/` 之外未改任何文件。
