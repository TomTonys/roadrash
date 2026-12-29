# 《暴力摩托》ACCEPTANCE.md — 验收条件（AC-01 … AC-30）

- 每条 AC 都能被独立 verifier 客观判定：给出**判定方法**（命令 / 测试钩子字段 / 截图与 DOM 证据）与**通过条件**。
- 证据一律落任务板 `evidence`：原始命令 + 输出摘要 + 文件/行号或截图路径；不支持"我看过了"。
- 逻辑类 AC 的**主证据**是 `node --test`（在 `/workspace/roadrash` 下执行；Node 24 自动发现 `tests/*.test.js`；**不要写 `node --test tests/`**——该写法在 Node 24 报 `MODULE_NOT_FOUND`）（确定性、不依赖浏览器）；浏览器类 AC 的证据是 chromium headless 截图 + `--dump-dom` 的 `#diag` JSON（`ARCHITECTURE §11.3`）。二者都要求时"且"。
- 端口：静态服务用 **8000**（`python3.13 -m http.server 8000 --directory /workspace/roadrash`）；**禁止**占用 3079/3080/8787。任何起浏览器的验证结束必须 `pkill -f 'chromium.*--headless'` 并回贴 `pgrep -fc chromium` 结果（目标 0）。
- 浏览器命令模板：
  ```
  /usr/bin/chromium --headless=new --no-sandbox --disable-gpu --disable-dev-shm-usage \
    --user-data-dir=/tmp/rr-verify --virtual-time-budget=8000 --window-size=1280,720 \
    --screenshot=/tmp/rr-1280.png http://127.0.0.1:8000/index.html
  # 读诊断： --dump-dom 后从 DOM 里取 id="diag" 的 textContent（JSON）
  ```
  `390,844` 换 `--window-size=390,844`；`file://` 用 `file:///workspace/roadrash/index.html`。
- 需要页面内交互（点按钮、键盘、`__game.sim`）时，用 node 24 内置 `fetch` + `WebSocket` 走 CDP（`--remote-debugging-port=9222`），不引入 npm 包；做不到就把该项标 `UNVERIFIED`，不得用"逻辑测试通过"冒充浏览器通过。
- 只有带证据且会改变结论的失败才判 FAIL；无法验证判 `UNVERIFIED`，不算 PASS。
- **输入约定**：下文 AC 里的 `hold('gas', true)`、`press('punchL')`、`sim(2)` 在两种环境同义——浏览器用 `window.__game`（ARCHITECTURE §11），node 测试用 `tests/lib/load.js` 的 `driver(RR, state)`（ARCHITECTURE §10）。**node 测试直接改写 `state.player.x/z/hp`、`state.rivals[i].z` 等字段是允许的（测试持有 state 对象），node 侧一律这样写，不调 `__game.debug`**；浏览器侧只能用 `__game.debug(patch)` 的白名单字段。需要隔离某一类伤害时，按各 AC 写的前置条件直接改 `cooldown`/`z`（也是允许的）。
- **事件字段约定**：`playerHit{amount, kind, source?}`、`riderHit{id, amount, down, kind, source?}`、`playerCrash{kind, source?}`——**判定一律用 `kind`**；`source` 是同值兼容别名（可缺省），实现可两个都发（ARCHITECTURE §8）。

## A. 可运行与工程约束

**AC-01 可运行（双击亦可玩）** — 方法：`python3.13 -m http.server 8000 --directory /workspace/roadrash` 与 `file:///workspace/roadrash/index.html` 各起一次 chromium headless（1280×720），截图 + `--dump-dom`。通过：`#diag` JSON 存在且 `ok:true, scene:'title'`；截图可见标题/按钮/公路背景；控制台无未捕获错误（CDP 或 `--enable-logging=stderr` 输出中无 `Uncaught`）。owner：A/E。

**AC-02 约束：无依赖、无构建、无 module、无外链** — 方法（**只扫运行代码与测试**：`index.html css js tests`；**不含 `specs/` 与 `prototype/`**，避免规范/原型文档里的示例文本自命中；全部用 `-E`，**不用 PCRE 前瞻**）：
1. `node --check` 12 个 js 全过；
2. `grep -rnE "type=\"module\"|[^A-Za-z_]import[^A-Za-z_]|[^A-Za-z_]export[^A-Za-z_]|fetch\(|XMLHttpRequest|<script src=\"https?:|href=\"https?:" index.html css js tests` → **0 命中**（ES module / 网络请求 / 外链脚本样式全部禁止）；
3. `grep -rn "url(" index.html css js tests` → 0 命中，或每条命中都是 `url(data:` / `url("data:`（数据 URI 才允许，外链背景图禁止）；
4. `ls roadrash` 无 `package.json`/`node_modules`/`dist`/构建脚本；
5. `grep -rn "TODO\|FIXME" index.html css js tests` → 0 命中（`specs/` 的规范文字由 architect 自查，不进这条 grep）。
通过：5 条全部满足，且 `file://` 打开无 404/无请求。owner：全包。

**AC-03 模块加载顺序、命名空间与测试钩子** — 方法：`index.html` 的 12 个 `<script src>` 顺序与 `ARCHITECTURE §2` 完全一致（逐个 grep 行号）；浏览器 `#diag` 存在；`window.__game` 存在（CDP 或 `--dump-dom` 里 diag.ok）；`node --test tests/engine.test.js` 通过（含 loader 自检、`RR.Util/RR.Road/RR.Tracks/RR.Game.createState` 存在）。通过：顺序一致、全部 `RR.*` 模块就绪、测试通过。owner：A/E。

**AC-27 规模与代码卫生** — 方法：`find roadrash -type f \( -name '*.js' -o -name '*.html' -o -name '*.css' -o -name '*.test.js' -o -name '*.md' \) | sort`；统计实现文件（12 js + index.html + css + 6 tests = 20）；`wc -l` 汇总；`grep -n "console.log" js`；`grep -rn "innerHTML" js`。通过：实现/测试文件与 `FILE_LIST.md` 完全一致、每文件单一 owner、`console.log` 0 处、`innerHTML` 0 处（或仅用于清空 `''`）、`grep -rn "TODO\|FIXME" index.html css js tests` 0 处；行数记录在 evidence（`FILE_LIST.md §1` 目标合计 2,255，**Lead 2026-12-29 已接受 ≤2,450**，按包上限执行、不砍功能）。owner：Lead/architect。

**AC-28 稳定性与确定性** — 方法：node 测试里对每条赛道 `RR.Race.start(...,true)` + `__game` 同路径 `sim(120)`（7200 步）不抛错；同一 seed 与同一输入两次运行结果（`snapshot()` 的 player.z/speed 与 rank）逐字段相等；浏览器 headless 跑 8 s 无 `Uncaught`。通过：无异常、结果可复现。owner：A/B/C/D。

## B. 赛道与竞速

**AC-04 三条赛道与解锁** — 方法：node 测试断言 `RR.Tracks.list.length===3`、id 依次 `coast/canyon/city`、`lengthSeg` 600/800/1000、每 def 的 `prize` 长度 8、`traffic/rivals/police` 字段齐全；`coast` 的 `traffic.speedOncoming` 为 `[0,0]` 且 `oncoming===0`（`canyon`/`city` 的 `speedOncoming` 为 70–95 / 80–105 的二元数组）；`RR.Race.start(state,'coast',true)` → `state.track.lengthM===6000`；`RR.Save.isUnlocked({best:{coast:0,canyon:0,city:0}}, 'canyon')===false`，`best.coast=3` 时 true；`best.canyon=2` 时 `city` true。选赛道界面（390×844 与 1280×720 截图）显示 3 张卡、锁定卡带"锁定"与解锁提示。通过：全部满足。owner：D/E。

**AC-05 驾驶物理** — 方法：node 测试用 `RR.Game.step`/`sim`（**直接改 `state.player.*`，不用 `__game.debug`**）：**隔离前置（本条全部子断言共用）**：`RR.Race.start(state,'coast',true)` 之后、`sim` 之前立即 `state.rivals=[]; state.traffic=[]; state.police=[]`（等价：把三者全部移到玩家前方 1 km 外）——否则对手接触/还手与车流会把 10 s 实测速度削到 ~140，`[205,220]` 不可判；`tests/engine.test.js` 的 AC-05 全栈用例**照此改**（owner A）。`coast` 开赛、过倒计时后 `hold('gas',true)` 4 s → `speed>110` 且 `z` 增加（起点 `player.z===0`）；继续到累计 10 s → `speed ∈ [205,220]`；累计 16 s → `speed ≥ 217`（基础极速 220 的渐近上限）；`hold('gas',false); hold('brake',true)` 1 s → 速度下降 ≥80；`hold('left',true)` 0.5 s → `x` 变小；`state.player.x=1.05` + 2 s → 速度 ≤90 且 `hp` 下降；`state.player.x=1.3` → 下一步 `state==='crash'`；装 engine L1 后从静止 15 s → `speed ∈ [235,240]`（上限 240）。通过：各断言全过（容差 ±2 km/h、x ±0.05）。owner：A/C。

**AC-06 发车与 8 名骑手** — 方法：`RR.Race.start(state,'coast',true)` 后 `snapshot()`：`rivals.length===7`（8 人含玩家），7 个 `name` 互不相同且来自名池、`hp` 与 GAME_DESIGN §5.7 公式一致（60+6i），`palette` 互异；**发车格：`rivals[i].z = (i+1)×2.2`（2.2, 4.4, …, 15.4），玩家 `player.z === 0`（全场最小）**；`race.rank===8`（与玩家 z 最小一致）、`race.status==='countdown'`、`countdown===3`、`race.policeSpawned===0`。通过：逐项相等。owner：B。

**AC-07 名次实时更新** — 方法：前置：`RR.Race.start(state,'coast',true)` 后 `sim(3.05)` 进 running，**不按油门**（玩家 `speed≈0`，`z` 不会自己变）。node 测试直接改 `state.player.z` / `state.rivals[i].z`（不用 `__game.debug`）：起跑瞬间 `race.rank===8`（玩家 z=0，对手 2.2..15.4）；`state.player.z=5000` → `sim(0.1)` 后 `race.rank===1`，且 8 个 `rank` 恰为 1..8 的排列（`rivals` 与玩家互不重复）；`state.player.z=0`（对手仍在 2.2..15.4）→ `sim(0.1)` 后 `race.rank===8`；`state.player.z=5000` 且把 3 名对手 `z` 设到 5001/5002/5003 → `sim(0.1)` 后 `race.rank===4`。通过：排序公式符合"已冲线者 finishTime 升序在前，未冲线 z 降序"。owner：B。

**AC-08 冲线与结算（第 1 名）** — 方法：`coast`、过倒计时、`state.player.z=5995`（node 测试直接写，不用 `__game.debug`）+ `hold('gas',true)` → 1 s 内 `race.status==='finished'`、`outcome==='finished'`、`finalRank` 等于"已冲线对手数+1"；`race.result` 含 `prize/knockdownBonus/policeBonus/fine/total/moneyBefore/moneyAfter`，`prize===1200`（无击倒时 `knockdownBonus===0`）、`fine===0`、`total===prize + bonuses`、`save.money` 增加同额；`race.finishDelay` 过后 `scene==='result'`；`best.coast===1`；`unlocked` 含 `canyon`。通过：字段与数值一致。owner：D。

**AC-09 名次奖金表（1–8）** — 方法：node 参数化测试（测试直接读写 `state.rivals[i].z` 与 `state.rivals[i].finished`）：每条赛道让 N 名对手先冲线（N=0..7），玩家冲线 → `finalRank=N+1` 且 `prize === def.prize[N]`；被捕 → `finalRank===8, prize===0, fine===300`。通过：三赛道 × 8 名次全对（24 例）。owner：D。

## C. 打斗、伤害、车流、警察

**AC-10 打斗命中与招式差异** — 方法：node 测试（`coast`、过倒计时）：把 1 名对手放到玩家前 2 m、x 相同；`press('punchL')`+`sim(0.2)` 后该对手 hp 减少 18（或 1 次判定内的 `18×meleeMul`，基础 1.0）；对手放在右侧时 `punchL` 不命中、`punchR` 命中；`kick` 命中减 26（基础）；连按同一拳（不满足 0.45 s 冷却）第二次不生效；`sim` 中 hp 不会出现负值；命中产生 `riderHit` 事件；`weapon` 满级后单次伤害为 31.5 左右（±0.1）；`punchL/punchR/kick` 在 `state.player.attack` 出现与消失时间符合 `windup/active`（0.12±0.02 / 0.16±0.02；踢 0.16/0.19）。通过：全部断言。owner：C。

**AC-11 击倒、掉队与奖金** — 方法：node 测试：把对手 hp 打到 ≤0 → `rival.state==='down'`、`down≈4.0`、`speed===0`；`race.knockdowns` +1、`race.heat` +1；`riderDown` 事件 `{bonus:120}`；**在 `down` 归零的那一步**（判法：把 `sim` 拆成小段，直到 `rival.down` 首次为 0 的那一步立即断言；**不要**断言 `sim(4.2)` 之后的 `speed`）→ `state==='ride'`、`hp≈maxHp*0.5`、`speed ∈ [39,42]`（复活瞬间 40；若同一步 World 已推进一帧则 ≈40.6；全栈里此后按 34 km/h/s 加速，4.2 s 后约 47–57 属正常，见 GAME_DESIGN §5.5）；在 `down` 期间该对手 `z` 不变，且玩家 `sim` 4 s 后 `player.z - rival.z` 增大 ≥120 m（掉队）。玩家 `down` 目标不可再被攻击（再打不扣血）。通过：全部断言。owner：C/B。

**AC-12 被还手与接触伤害** — 方法：前置：`coast`、过倒计时；**两个子测试互相隔离**（否则还手与接触会互相污染 hp 断言）：
- 还手：取 1 名 `aggression` 最大（0.75）的对手放到 `|Δz|≤3.0`、`|Δx|≤0.34`，设该对手 `cooldown.attack=0`、**`cooldown.contact=999`**（关掉接触伤害），`sim(3)` → 玩家 hp 至少下降一次、单次幅度 7.4–9（`6+4×aggression`）、事件含 `playerHit{kind:'rivalHit'}`；
- 接触：把对手与玩家放到 `|Δz|≤1.6`、`|Δx|≤0.17`，设该对手 **`cooldown.attack=999`**（关掉还手）、`cooldown.contact=0`，`sim(2)` → 玩家 hp 每次 −4（0.6 s 冷却，总减量为 4 的倍数）、玩家与该对手速度各 ×0.90、事件 `playerHit{kind:'contact'}`、无 `riderDown`。
通过：数值在容差内、两项无交叉污染。owner：B/C。

**AC-13 玩家摔车与复位** — 方法：node 测试（前置：`coast`、过倒计时；**直接写 `state.player.*`，不用 `__game.debug`**）：把 `state.player.hp=5` 后让对手/车流再打一下（或撞对向车 / `state.player.x=1.3` 撞路边障碍，任选一条触发路径）：`player.crash≈crashRecover`、`speed===0`、`race.crashes` +1、`state==='crash'`；撞路边障碍（`x=1.3`）也进 crash；`sim(crashRecover+0.1)` 后 `state==='ride'`、`speed≈60`、`invuln>0`、`hp≈round(maxHp*0.6)`、**`x===0`**（摔车期间 `x` 归 0，复位在道路中央；否则会因残留 `x=1.3` 立刻二次触发障碍摔车、或被路外限速压到 ~52）；`armor` L3 时 `crashRecover===2.25`；`crash>0` 期间再受击不扣血。通过：全部断言。owner：C。

**AC-14 车流碰撞** — 方法：前置：`coast` 过倒计时；**先把 `state.rivals` 全部 `z` 设到 1000（远离玩家，隔离对手接触/还手）**、`state.player.hitCooldown=0`：
- 数量：`coast` 无对向车（`traffic` 全 `dir===1`，长度 6）；`canyon` 长度 10（8 同向 + 2 对向）；`city` 14（10+4）；
- 同向：取一辆同向车设 `z=state.player.z`、`x=state.player.x`、`dir=1`、`speed=state.player.speed`（相对速度 0，保证当步判定成立）→ `sim(0.02)` 后玩家 hp −20、速度变为碰撞前 ×0.45（±2%）、事件 `trafficHit{kind:'same'}`、`hitCooldown>0`；再 `sim(0.4)` 内不二次结算（hp 不再 −20）；
- 对向：取一辆对向车设 `z=state.player.z`、`x=state.player.x` → `sim(0.02)` 后 `player.crash>0`、事件 `trafficHit{kind:'oncoming'}`；
- 不撞：把一辆同向车放 `state.player.z+60`、`x=state.player.x+0.5`，玩家不按油门 `sim(2)` → 无 `trafficHit`、`hp` 不变。
通过：全部断言。owner：B。

**AC-15 警察** — 方法：node 测试（生成门槛 = `policeSpawned < def.police.max && heat ≥ def.police.heat + policeSpawned`，**不要求"当前无在场警骑"**）：`coast`：`sim(30)` 后 `police.length===0`，击倒对手也不出警（`race.policeSpawned===0`）；`canyon`（`{max:1,heat:1}`）：击倒对手 1 次（`race.heat===1`）后 `sim(0.5)` → `police.length===1`、事件 `policeSpawn`、`race.policeSpawned===1`；`city`（`{max:2,heat:1}`）：第 1 次击倒（heat=1）出 1 名（`policeSpawned===1`），第 2 次击倒（heat=2）出第 2 名（`policeSpawned===2`、`police.length===2`）；把警骑 `z` 设为 `player.z−2`、`x` 设为 `player.x` 并 `sim(2.5)` → `race.busted===true` → 结算 `finalRank===8, prize===0, fine===300`；把警骑 hp 打到 0 → `state==='down'`、`race.policeKnockdowns` +1、事件 `policeDown{bonus:400}`、`heat` +1；把警骑 `z` 设为 `player.z−60`（`gap=player.z−cop.z=60`：不在 `0<gap<60` 的追赶区，落在 `gap>45` 的脱离区，`escapeT` 连续 3.0 s 后移除）并 `sim(3.2)` → 警骑被移除、事件 `policeEscape`；`player.crash>0` 时 `bustT` 不累积（`sim` 后不 busted）。通过：全部断言。owner：B/C/D。

## D. 经济与存档

**AC-16 商店升级** — 方法：node 测试：`save.money=300`；`Shop.next(state,'engine')` → `{cost:600, canBuy:false, reason:'poor'}`；`Shop.buy` → `{ok:false, reason:'poor'}` 且 money 不变、等级不变；`money=600` → `buy` 成功：money 0、`upgrades.engine=1`、返回 `{ok:true,cost:600,level:1}`、`upgradeBought` 事件、`localStorage`（传入的 fake storage）里已写入；`RR.Player.stats(state)` 的 `maxSpeed===240`、`accel===44`；`money=99999` 连买 3 次后第 4 次 `{ok:false, reason:'max'}`、等级停在 3；4 件升级价格与 GAME_DESIGN §7 表一致（逐项断言）；tires/armor/weapon 满级后 `steerRate≈1.546`、`maxHp===175`、`crashRecover===2.25`、`meleeMul===1.75`。通过：全部断言。owner：D。

**AC-17 存档持久化** — 方法：node 测试用 fake storage：`Save.load()` → 默认（money 300、unlocked ['coast']、upgrades 全 0）；`Save.applyResult` 落盘后 `Save.load(fake)` 读回一致；`Store` 后 `localStorage.getItem('roadrash.save')` JSON 含全部字段；`setMuted(true)` → `roadrash.muted==='1'` 且 `getMuted()` true。浏览器：http://127.0.0.1:8000 下用 CDP 调 `__game.act('select:start')`…或者直接 `localStorage.setItem` 一个 save 后 `location.reload()`，读 `#diag` 的 `save` 字段（`--user-data-dir` 固定同一 profile 跑两次）。通过：node 断言全过；http 下 reload 后金币/升级/unlocked/best 恢复。`file://` 下若浏览器禁 localStorage，则降级为内存且无报错——记为 PASS 并在 evidence 注明"file:// 浏览器限制"。owner：D。

**AC-18 存档容错** — 方法：node 测试（`fake(str)` = 带 `getItem→str` / `setItem` 的假 storage；**语义以 ARCHITECTURE §3.3/§9 为准：`version !== 1` → 整包回退 `defaults()`，不做逐字段合并/夹取**）：
- `load(fake('not json'))` → `defaults()`（不抛）；
- `load(fake('{}'))` → `version` 缺失 ≠ 1 → **整包 `defaults()`**（money 300、unlocked `['coast']`、upgrades 全 0、best 全 0）；
- `load(fake('{"version":99,"money":-5,"upgrades":{"engine":9},"best":{"coast":99}}'))` → **整包 `defaults()`**（`version!==1` → 回退默认，所以 `money===300` 而**不是** 0、`engine===0`、`best.coast===0`）；
- `load(fake('{"version":1,"money":-5,"upgrades":{"engine":9,"zzz":2},"best":{"coast":99,"nope":1}}'))` → 合法 save：`money===0`（负值夹到 0）、`upgrades.engine===3`（夹到 3）、未知 key `zzz` 丢弃、`best.coast===8`（夹到 8）、未知 key `nope` 丢弃、`unlocked` 为 `['coast',...]` 且由 best 派生、不抛异常；
- `load(null)` / 无 localStorage 不抛异常；`store` 抛异常（fake 的 `setItem` 抛）时被吞掉且模拟继续。
通过：全部断言。owner：D。

## E. 音效与输入

**AC-19 音效（WebAudio 合成、无音频文件）** — 方法：`grep -rnE "<audio|\.(mp3|wav|ogg|m4a)|new Audio\(|fetch\(" index.html css js tests` = 0；`grep -c "createOscillator\|AudioContext" js/audio.js` > 0；node 测试用 fake `AudioContext`，**挂在 `window` 上**：`const win = load(['js/util.js','js/save.js','js/audio.js'], { window: { AudioContext: FakeCtx } })`——loader 的 `extra.window` 不再被覆盖（ARCHITECTURE §10），且 `audio.js` 只读 `root.AudioContext`（root = window），**不要**只挂到 `extra.AudioContext`（sandbox 全局，读不到）。`FakeCtx` 契约：`{ currentTime:0, state:'running', sampleRate:44100, destination:{}, resume(){}, createOscillator(), createGain(), createBufferSource(), createBiquadFilter() }`；每个节点返回带 `connect/disconnect` 与必要字段的对象（osc：`type`/`frequency.value`/`start`/`stop`；gain：`gain.value`；bufferSource：`buffer`/`loop`；filter：`type`/`frequency.value`），并用计数器记录创建次数。断言：`init()/unlock()/onEvent` 对 `countdownTick/countdownGo/punchSwing/kickSwing/riderHit/riderDown/playerCrash/trafficHit/policeSpawn/policeBust/upgradeBought/raceFinish` 都创建了振荡器（或发起发声调用），`setEngine({active:true,speedNorm:0.8,throttle:1})` 与 `setSiren(true)` 不抛错且可关闭；无 AudioContext 时（不注入 window.AudioContext）全部方法不抛错；`setMuted(true)` → `roadrash.muted==='1'` 且 `onEvent` 不再发声，刷新后 `isMuted()` 仍真。浏览器：headless 带 `--autoplay-policy=no-user-gesture-required`，`#diag.audio.ready===true` 且无 Uncaught。真实听感由 AC-29 用户签认。通过：node 断言 + 无外部音频 + 用户听感确认。owner：E。

**AC-20 键盘输入** — 方法：node 测试：`RR.Input.mapKey('ArrowUp')` 含 `gas` 与 `up`、`KeyJ→punchL`、`KeyK→punchR`、`KeyL→kick`、`KeyP→pause`、`Escape→back`、`Enter/Space→confirm`、`KeyM→mute`、`KeyA→left`、`KeyD→right`、`KeyW→gas`、`KeyS→brake`；未知键 `mapKey('KeyZ')` 返回 `[]`，且返回的是**副本**（改返回值不影响内部 KEYMAP 与下次调用）；`press/release/snapshot`：按键 → `held` 与 `pressed` 同时为真，第二次 `snapshot` 后 `pressed` 为假而 `held` 仍真；用假 doc（**ARCHITECTURE §10 的 `fakeDoc` 契约**：`addEventListener(type, fn)`、`defaultView: { addEventListener(type, fn) }`、`querySelectorAll('[data-act]')` 返回假按钮数组）`bind(fakeDoc, buf)`：在 doc 上派发 `keydown {code:'KeyJ', repeat:false}` → `pressed.punchL`；`keyup {code:'KeyJ'}` 后 `held.punchL` 假；`repeat:true` 不重复置 pressed；在 `fakeDoc.defaultView` 上派发 `blur` → 全部 `held` 为假；`unbind()` 后不再响应。通过：全部断言；浏览器真实按键由 AC-29 用户签认。owner：E。

**AC-21 触控按钮** — 方法：`index.html` 的 `#touch` 内**含且仅含 8 个 `data-act`**：`left right gas brake punchL punchR kick pause`（grep 计数：`data-act=` 恰 8 条；且不含 `#btn-pause`、不含 `data-action="race:pause-btn"`）；node 测试：假 doc 的 `querySelectorAll('[data-act]')` 返回 8 个假按钮（`{dataset:{act}, addEventListener(type, fn)}`），`bind` 后对 `gas` 派发 `pointerdown` → `held.gas && pressed.gas`；`pointerup`/`pointercancel`/`pointerleave` 任一 → `held.gas` 假；`pause` 按钮同理并断言 `pressed.pause`（暂停走 input，不经 `act`）。浏览器 390×844 截图：8 个按钮可见；`#diag.rects.controls` 存在且每个可见 `.touch-btn` rect ≥44×44（CDP 或截图度量），`rects.controls.y===640`。通过：全部断言。owner：E。

## F. 界面、布局与视觉签认

**AC-22 双视口布局无溢出、无遮挡、无截断** — 方法：chromium headless 在 1280×720 与 390×844（另加 844×390 兼容视口）打开，`--dump-dom` 取 `#diag`：`ok===true`；`overflowX===false`；`rects.hud` 在视口内（`x≥0,y≥0,x+w≤w_view+1,y+h≤h_view+1`）；**`rects.controls` 是可见 `.touch-btn` 的并集（契约字段是 `.y`，不是 `.top`）**：触控视口下 `rects.controls.y ≥ rects.player.y + rects.player.h`（竖屏 640 ≥ 597，横屏 312 ≥ 265），且竖屏 `rects.controls.y===640`、横屏 `===312`；桌面视口 `rects.controls===null`（`#touch` 隐藏）；HUD 所有 `.hud-item` 的 `scrollWidth ≤ clientWidth`（CDP 检查，或截图无截断为退化证据）；`document.documentElement.scrollWidth ≤ innerWidth`。通过：全部几何断言（桌面/竖屏/横屏各一套）。owner：E/A。

**AC-23 场景流程与暂停** — 方法：node 测试走 `RR.Game.act`：`title:start` → scene select；`select:start`（未解锁）无效果；解锁后 → race + countdown；`sim(3.05)` → running；`act('pause:toggle')` → paused=true，`sim(5)` 后 `race.elapsed` 不变、玩家 z 不变；`act('pause:resume')` → 继续；倒计时期间 `sim(1)` 玩家/对手不动；终局 `scene` 在 `finishDelay≥1.2` 后变 `result`；`result:again` 重开（倒计时重启、elapsed 归零）；`result:garage` → garage → `garage:back` → result；`pause:quit` → select。浏览器：暂停覆盖层可见（截图/`#diag.scene` + `paused`）。通过：全部断言。owner：A/D/E。

**AC-24 界面信息完整** — 方法：浏览器（1280×720 与 390×844）逐场景截图 + DOM 文本：标题 4 个按钮；选赛道 3 卡（含锁定提示、最佳名次）；车库 4 行（名称/等级 3 格/效果/价格/余额）且金币不足时按钮 disabled、满级显示 MAX；比赛 HUD **7 个单元 id 全部存在**（`#hud-pos #hud-time #hud-hp #hud-money #hud-siren #hud-heat #hud-speed`；警笛/通缉按条件 `display:none`）且含数值；结算明细行含 名次（`N/8`）/用时/名次奖金/击倒奖金/警察击倒奖金/罚款(仅被捕)/合计/余额 与 3 个按钮；**被捕结算：标题 `被捕！`、名次 `8/8`、名次奖金 `$0`、罚款 `$300`**；暂停 3 个按钮 + 触控暂停键 `data-act="pause"`。通过：DOM 文本与截图逐项存在、与 GAME_DESIGN §7 数字一致。owner：E/D。

**AC-25 视觉门（ui-gate）对照冻结基线** — 方法：`devstudio-ui-reviewer` 以 `mode: ui-gate` 在真实浏览器按 1280×720 与 390×844 截图（标题/选赛道/比赛/车库/结算/暂停，双视口），逐项对照 `UI_BASELINE.md §13` 的 A1–A5 与参考原型截图。通过：A1–A5 全 PASS 且有截图路径；FAIL 须定位到 file:line 或截图区域。**不得**以编译/测试/自动指标通过代替视觉判定。owner：ui-reviewer。

**AC-26 用户原型目审签认** — 方法：Lead 用 `ask_user_question` 送 `prototype/shots/`（标题/比赛/商店或结算，双视口）给用户；记录用户选择（确认 / 调整后再看 / 暂不开发）与时间。通过：用户明确"确认"或 Lead 记录豁免；"调整"需重截后再送（不占 AI 返修轮次）。owner：Lead。

**AC-29 最终用户视觉与可玩签认** — 方法：Lead 送最终实现双视口关键截图 + 操作说明给用户；用户在本地用键盘与手机触控（或窄窗口触控布局）各跑一场，确认：画面风格满意、按钮好按、无遮挡、音效可听、结算/存档正常。通过：用户明确"确认"（或记录豁免）与时间。owner：Lead。

**AC-30 文档交付一致** — 方法：`README.md` 与 `CHANGELOG.md` 存在；README 涵盖启动方式（双击 / http.server 8000）、键盘与触控操作、3 赛道、商店、存档、目录结构；CHANGELOG 记 `v0.1.0` 功能清单；文中数值/键位与 `GAME_DESIGN.md`、实际键位 grep 一致。通过：抽查 10 条信息全对。owner：doc-writer（Lead 验收）。

## 未列入 AC 的观察项（不阻塞）

- 性能目标（60 fps 感受）只记录不设 AC：headless 下以 `sim` 稳定性（AC-28）与用户体感（AC-29）覆盖。
- 横屏 844×390 只要求"不溢出可操作"（含在 AC-22 的几何断言里），不单独设 AC。
- 音色好坏由 AC-29 用户听感决定，不在 AC-19 做主观判定。

## 追溯矩阵（AC ↔ node 测试 ↔ owner）

| AC | 主证据 | owner |
|---|---|---|
| 01 03 05 28 | `tests/engine.test.js` + 浏览器 diag | A（+C 的 player 断言） |
| 06 07 12 14 | `tests/world.test.js` | B |
| 10 11 12 13 15 | `tests/combat.test.js` | C |
| 04 08 09 15 16 17 18 23 | `tests/race.test.js` | D |
| 19 20 21 | `tests/input.test.js`（+ fake AudioContext） | E |
| 22 24 25 29 | 浏览器截图 + `#diag` + 人工/用户 | E / ui-reviewer / Lead |
| 02 27 30 | grep + wc | Lead / doc-writer |
