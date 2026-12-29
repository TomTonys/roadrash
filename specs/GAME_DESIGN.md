# 《暴力摩托》GAME_DESIGN.md — 游戏设计规格（唯一事实源）

- 项目：`/workspace/roadrash` · 纯静态前端（HTML+CSS+原生 JS，无 npm、无构建、无 ES module），双击 `index.html` 可玩。
- 版本：v0.1.0 标准版。范围锁定 **3 条赛道**，不扩到 5 赛道。
- 本文与 `ARCHITECTURE.md`（模块/接口/state 字段）、`ACCEPTANCE.md`（AC-01…）、`FILE_LIST.md`（owner）、`UI_BASELINE.md`（像素/配色/布局）配套；字段名以 `ARCHITECTURE.md §5` 为准，本文提到的 state 字段名与之完全一致。
- 所有权：视觉与布局细节以 `UI_BASELINE.md` 为准；本文只定数值、规则与流程。

---

## 1. 一句话定位与原创边界

16-bit 复古街机气质的摩托车公路竞速 + 近身打斗：你骑摩托在四车道公路上超车、揍飞对手、躲车流、甩警察，拿名次奖金，去车库买升级，打穿三条赛道。

- **原创**：不复制 Road Rash 的任何素材、角色名、赛道名、UI 图形或代码；只借鉴其"构图语言"（见 `UI_BASELINE.md §1`）。所有画面由 Canvas 程序化绘制，所有声音由 WebAudio 合成，**零图片/音频文件**。
- 玩家角色名：`阿飞`（state.player.name）；对手名池见 §5.7（原创）。

## 2. 核心玩法循环

```
标题 → 选赛道（3 条，按名次解锁）→ 倒计时 → 比赛（8 名骑手）
       ↑                                     ├─ 途中：超车 / 出拳·踢打斗 / 躲避车流 / 甩警察
       │                                     └─ 冲线或被捕 → 结算（名次/用时/奖金明细/罚款）
       ├──── 车库商店（4 件升级 ×3 级，金币消费）←──────────────┘
       └──── 存档（金币/升级/解锁/最佳名次/累计统计，localStorage 持久化）
```

一局 = 一条赛道跑一次。重复跑可刷金币；名次进前三解锁下一条赛道。
打斗之所以有意义：**击倒对手 → 对手摔倒停 4 秒 → 掉队约 150–250 米，且立刻拿 $120 击倒奖金**；但击倒会累积"通缉值"，在赛道 2/3 会招来警察（被截停 = 本场零奖金 + 罚款）。打空/打中都会进冷却，被对手还手会掉耐久，耐久归 0 会摔车——所以"打不打、打谁"是有代价的决策。

## 3. 操作映射（键盘 + 触控共用同一套 action）

`RR.Input`（`js/input.js`）把物理键与触控按钮都映射成 action 名；`state` 里不存在按键概念。

| action | 键盘（`event.code`） | 触控按钮 `data-act` | 用途 |
|---|---|---|---|
| `left` | `ArrowLeft` / `KeyA` | `left` | 左转（前进中为左移；菜单里为左） |
| `right` | `ArrowRight` / `KeyD` | `right` | 右转 |
| `gas` | `ArrowUp` / `KeyW` | `gas` | 油门 |
| `brake` | `ArrowDown` / `KeyS` | `brake` | 刹车 |
| `punchL` | `KeyJ` | `punchL` | 左拳（打左侧） |
| `punchR` | `KeyK` | `punchR` | 右拳（打右侧） |
| `kick` | `KeyL` | `kick` | 踢（打最近的人，不分左右） |
| `pause` | `KeyP` | `pause` | 暂停/继续 |
| `back` | `Escape` | —（用面板按钮） | 菜单返回 / 比赛中=暂停 |
| `confirm` | `Enter` / `Space` | — | 菜单确认 |
| `up` / `down` | `ArrowUp`+`KeyW` / `ArrowDown`+`KeyS` | — | 菜单上下移动光标（与 `gas`/`brake` 同键，按场景取用） |
| `mute` | `KeyM` | — | 静音切换（全局有效） |

- 一次 `keydown` 产生 `pressed[action]=true`（边沿，只被读取一帧），按住则 `held[action]=true`；`keyup`/失焦/`pointerup`/`pointercancel`/`pointerleave` 释放。
- 触控按钮只在 `(pointer: coarse)` 或视口宽 ≤ 860px 时显示（CSS 控制，见 `UI_BASELINE.md §7`）。
- 菜单全部可用触控直接点 DOM 按钮；键盘用 `up/down/left/right` 移焦点、`confirm` 触发、`back` 返回。

## 4. 场景流程（与 ARCHITECTURE §3 一致）

`state.scene` ∈ `title` → `select` → `race` → `result`，另有 `garage`；暂停是 `state.paused=true` 的叠加层，不换 scene。

| 场景 | 内容 | 主要出口动作 |
|---|---|---|
| `title` | 标题、开始生涯、车库商店、静音、重置存档 | `title:start`→select；`title:garage`→garage；`mute:toggle`；`reset:save` |
| `select` | 3 张赛道卡（名称/难度星/长度/头奖/最佳名次/锁态） | `select:start`(trackId)→race；`select:garage`→garage；`select:back`→title |
| `garage` | 4 行升级（等级/下一级效果/价格/购买）、金币、返回 | `garage:buy`(key)；`garage:back`→`state.ui.returnTo` |
| `race` | 倒计时 3 秒 → 比赛 → 冲线/被捕后停 1.2 秒 | 自动→result；`pause:toggle` / `pause:resume` / `pause:restart` / `pause:quit` |
| `result` | 名次/用时/奖金明细/合计/余额；再来一场/车库/选赛道 | `result:again`→race；`result:garage`；`result:select` |

倒计时：`race.status='countdown'`、`race.countdown=3.0`，每秒一次 `countdownTick`（3/2/1），归零发 `countdownGo` 并 `status='running'`；倒计时期间玩家与对手不动。开赛后 `race.elapsed` 从 0 累加。
暂停：`state.paused=true` 时不推进任何模拟、`race.elapsed` 不走表；继续后原样恢复。

## 5. 数值（全部为唯一口径；实现必须照此）

### 5.1 量纲与换算

- 1 路段（segment）= **10 米**（`segLen=10`）；赛道长度用 `lengthSeg`（段）表达，`lengthM = lengthSeg×10`。
- 路面全宽 **12 米**（`halfWidth=6` 米）：4 条车道，中心线 x（横向，路面比例，-1=左路缘，+1=右路缘）= **-0.75 / -0.25 / +0.25 / +0.75**；左侧两条为对向车道，右侧两条为同向车道。
- 横向坐标 `x` 一律用"路面比例"（1.0 = 6 米），碰撞阈值也用它。世界坐标（米）= `x × track.halfWidth`。
- 速度显示单位 km/h。内部换算：`米/秒 = speed / 3.6`；`z += speed / 3.6 × dt`。
- 转向按键给出 `steer ∈ {-1,0,+1}`；操纵大小按 §5.2。

### 5.2 玩家驾驶（`RR.Player.stats / tick`，基础值 + 升级加成）

基础值（`save.upgrades` 全 0 时）：

| 量 | 基础 | 升级后（满级 3） | 说明 |
|---|---|---|---|
| `maxSpeed` | **220 km/h** | 280（engine 每级 +20） | 极速上限 |
| `accel` | **40 km/h/s** | 52（engine 每级 +4） | 油门加速度 |
| `brake` | **90 km/h/s** | 90 | 刹车减速度 |
| `coast` | **14 km/h/s** | 14 | 松油滑行减速 |
| `steerRate` | **1.10 /s** | 1.10×1.12^L（L3≈1.546） | 横向移动速率（x 单位/秒） |
| `driftScale` | **1.00** | ×0.88^L（L3≈0.68） | 弯道离心力系数 |
| `offRoadCap` | **90 km/h** | 90+15×L（L3=135） | 路外限速 |
| `maxHp` | **100** | 100+25×L（L3=175） | 耐久 |
| `crashRecover` | **3.0 s** | 3.0−0.25×L（L3=2.25） | 摔车复位时间 |
| `meleeMul` | **1.00** | 1.00+0.25×L（L3=1.75） | 近战伤害倍率 |

每帧速度（`dt` 秒）：
```
if (brake)                    a = -90
else if (gas)                 a = 40 × (1 - (v/maxSpeed)²)     // 升级后 accel=52、maxSpeed=280
else                          a = -14
if (offroad) { a -= 60; v 封顶 offRoadCap }                     // 路外：草地
v = clamp(v + a×dt, 0, maxSpeed)
z += v/3.6 × dt
```
- **初速**：发车（倒计时结束）时 `speed=0`，由油门从 0 拉起；摔车复位后 `speed=60`；碰撞按 §5.3 的倍率衰减。`z` 从发车格位置（玩家 **0 m**，全场最后一位）起算，冲线判定为 `z ≥ lengthM = lengthSeg × 10`。
- 节奏估算（按平均 170–190 km/h）：赛道 1 约 110–140 s，赛道 2 约 150–180 s，赛道 3 约 190–230 s。
- 转向：`x += steer × steerRate × (0.6 + 0.4 × v/maxSpeed) × dt`。
- 弯道离心：`x -= curveNorm × (v/maxSpeed)² × 0.9 × driftScale × dt`，其中 `curveNorm = RR.Road.curveAt(track, z)`（-1..1，+ 表示向右弯；离心把它推向左侧即 x 减小）。
- 横向夹取：`x ∈ [-1.3, 1.3]`；`|x| > 1.0` 视为路外（`player.offroad=true`）：速度封顶 `offRoadCap`、额外减速 60 km/h/s、耐久 `−3/s`（经 `RR.Combat.applyDamage`，`kind:'offroad'`）；`|x| ≥ 1.2` 撞路边障碍 → 立即摔车（`kind:'obstacle', knockdown:true`）。
- 低耐久抖动：`player.wobble>0` 时（见 §5.5），每帧 `x += sin(state.time×40) × 0.30 × dt`（确定性，无随机）。
- 摔车中（`player.crash>0`）：忽略输入，`speed=0`，`z` 不变，**`x` 归 0（回道路中央，由 `RR.Player.tick` 写）**；`offroad=false`。
- 负向保护：`z` 不小于 0；`z` 到达 `track.lengthM` 即冲线（由 `RR.Race.tick` 判定）。
- 单帧最大 `dt` 截断到 1/30 s（固定步长 1/60，见 ARCHITECTURE §4）。

### 5.3 耐久、伤害与摔车

`player.hp` 浮点，HUD 显示取整；`maxHp` 来自 `RR.Player.stats`。对手/警察的 hp 见 §5.7/§5.8。

| 事件 | 耐久伤害 | 速度/状态后果 | 来源 kind |
|---|---|---|---|
| 被对手拳击中 | `6 + 4×aggression`（aggression 0.35–0.75 → **7.4–9**） | 速度 ×0.92 | `rivalHit` |
| 骑手侧面接触（对手机车贴上来） | **4** | 双方速度 ×0.90，互相推开 Δx=0.08 | `contact` |
| 撞同向车流 | **20** | 速度 ×0.45 | `traffic` |
| 撞对向车流 | **45** | 立即摔车 | `traffic` + `knockdown` |
| 被警察撞 | **10** | 速度 ×0.85 | `police` |
| 路外草地 | **3/s** | 见 §5.2 | `offroad` |
| 撞路边障碍 | **40** | 立即摔车 | `obstacle` + `knockdown` |
| 摔车（hp≤0 或 `knockdown`） | hp 清零后**复位为 maxHp×0.6**（基础 60） | 见下 | — |
| 被捕 | — | 本场结束（§5.8） | — |

摔车流程（`RR.Combat.applyDamage` 触发，`RR.Combat.tick` 计时）：
1. `player.crash = crashRecover`（基础 3.0 s）、`player.speed = 0`、`player.state='crash'`、`player.attack=null`、`race.crashes++`，事件 `playerCrash`；玩家原地停住（不倒退进度）；`crash>0` 期间 `x` 归 0（`RR.Player.tick` 写，每帧保持）。
2. 计时归零：`player.crash=0`、`player.invuln=1.5`、`player.speed=60`（`z` 不变、`x` 已为 0）、事件 `playerRecover`，可继续操作。
3. 摔车期间不吃新伤害；`invuln>0` 期间也不吃新伤害（含路外掉血）。
4. `hp < maxHp×0.3` 且未摔车时，每次受伤后 `player.wobble=0.8`（0.8 s 转向抖动，见 §5.2）。

> **唯一口径**：警骑对玩家的碰撞只有「被警察撞」一种（10，速度 ×0.85）；不设"玩家主动撞警察"的独立伤害与数值。**摔车复位以 `x=0` 为准**：`x=1.3` 触发障碍摔车后，复位回到道路中央、`speed=60`；若保留原 `x` 会因 `|x|≥1.2` 立刻二次摔车，或被路外限速压到 ~52。

### 5.4 打斗（`RR.Combat`，全部数值）

| 招式 | 冷却 | 出手前摇 | 有效判定窗 | 距离 | 横向容差 | 伤害（×meleeMul） | 事件 |
|---|---|---|---|---|---|---|---|
| 左拳 `punchLeft` | 0.45 s | 0.12 s | 0.16 s | `|Δz| ≤ 3.2 m` | `|Δx| ≤ 0.30` 且目标在左侧（`target.x ≤ player.x`） | **18**（L3=31.5） | `punchSwing`→命中 `riderHit` / 打空 `punchMiss` |
| 右拳 `punchRight` | 0.45 s | 0.12 s | 0.16 s | 3.2 m | 0.30，目标在右侧（`target.x ≥ player.x`） | **18**（L3=31.5） | 同上 |
| 踢 `kick` | 0.90 s | 0.16 s | 0.19 s | **2.8 m** | 0.34，不分左右，取最近者 | **26**（L3=45.5） | `kickSwing`→命中 `riderHit`(source=melee) / 打空 `kickMiss` |

- 判定窗内**只结算一次**：从 `state.rivals` + `state.police` 里取"未 down、未 finished、有 hp"的实体，满足距离/横向/侧向条件者中取 `|Δz|` 最小者。
- **命中效果**：`RR.Combat.applyDamage(state, target.id, 伤害, {kind:'melee', from:'player'})`：
  - 目标未死：`hp -= dmg`；`target.wobble = 0.8`（AI 速度 ×0.75、转向抖动）；`target.speed ×= 0.75`；`target.x` 被推开 `+0.08 × sign(target.x - player.x)`（同侧为 0 时推 0.08）；事件 `riderHit`{id,amount,down:false}。
  - `hp ≤ 0`：击倒，见 §5.5。事件 `riderHit`{id,amount,down:true}。
- **击倒奖励**：玩家造成对手击倒 → `race.knockdowns++`、`race.heat++`、事件 `riderDown`{id,name,bonus:120}；玩家造成警察击倒 → `race.policeKnockdowns++`、`race.heat++`、事件 `policeDown`{id,bonus:400}。
- 出手冷却归 `player.cooldown.punch`（两拳共用）/`player.cooldown.kick`，`tryAttack` 在冷却中或 `crash>0` 时返回 false。
- 对手还手伤害见 §5.3 第一行；对手只在"身边且有攻击性"时出手（§5.7）。
- 打斗不减速玩家（保持 100% 速度），以便街机手感。

### 5.5 对手击倒/复位（`RR.Combat` 计时，`RR.World` 读）

- 对手 hp ≤ 0：`state='down'`、`down=4.0` s、`speed=0`、`attack=null`；期间不可被攻击、不再还手、不参与名次前进（z 冻结）。
- 4.0 s 后：`state='ride'`、`hp = maxHp×0.5`、`invuln=1.5` s、`speed=40 km/h`、AI 恢复 (重新选车道)。
- 复活**瞬间** `speed=40`；从下一步起按 §5.7 的 **34 km/h/s** 朝目标速度加速（World 也参与的全栈运行里，`down` 归零 0.2 s 后 ≈47–48）。**AC-11 用"`down` 归零那一步"断言 `speed≈40`（容差 [39,42]），不拿 `sim(4.2)` 之后的值断言 40。**
- 掉队量 ≈ 4 s × 该对手巡航速度（150–215 km/h ≈ 42–60 m/s）→ **150–250 米**（含恢复期爬速）。
- 骑手接触（§5.3）每 0.6 s 最多触发一次（`cooldown.contact`），由 `RR.World` 判定。

### 5.6 车流与路外

- 车流数（同时在场）：赛道 1 **6 辆同向、0 辆对向**；赛道 2 **8 同向 + 2 对向**；赛道 3 **10 同向 + 4 对向**。`state.traffic.length` 始终等于这两个数之和。
- 车型：`car`（半长 2.2 m、半宽 0.13、精灵宽 `spriteW=1.8 m`）、`van`（2.6 / 0.13 / 2.2）、`truck`（3.8 / 0.15 / 2.6）；同向车速度 `speedSame` 区间内随机、对向车 `speedOncoming` 区间内随机（见 §6 表；`oncoming:0` 的赛道该区间写 `[0,0]`、不参与随机），对向车 `dir=-1`（`z` 递减）。`spriteW` 是纯视觉宽（`spriteWidth = spriteW × scale`，见 `UI_BASELINE.md §5`），只由 `RR.Render` 读；碰撞仍用 `halfW`。
- 同向车道 x ∈ {+0.25, +0.75}（±0.04 抖动）；对向车道 x ∈ {−0.25, −0.75}。
- 生成/回收：同向车 `z` 从"玩家前方 150–250 m"循环回收（`car.z < player.z − 40` 时重生到前方）；对向车从"玩家前方 140–200 m"循环；初始同向车沿赛道 `[120, lengthM−20]` 均匀铺开，对向车初始在玩家前方 150–300 m。
- 碰撞判定（`RR.World`，玩家）：`|car.z − player.z| ≤ car.halfLen + 1.2` 且 `|car.x − player.x| ≤ car.halfW + 0.09`，且 `player.hitCooldown ≤ 0`：
  - 同向：`applyDamage(player, 20, {kind:'traffic'})`，`player.speed ×= 0.45`，`player.x` 被推离 `±0.08`，`hitCooldown=0.5`，事件 `trafficHit`{kind:'same'}。
  - 对向：`applyDamage(player, 45, {kind:'traffic', knockdown:true})`，`hitCooldown=0.5`，事件 `trafficHit`{kind:'oncoming'}。
- 对手骑手不做"撞车流伤害"，只做避让转向（§5.7）；与车流重叠时**只避让、不 `wobble`、不扣血**（`wobble` 只归 Combat 的受击写入，World 无此写权），避免雪球。
- 路边障碍：`|x| ≥ 1.2` 即触发摔车（无需独立判定），因此在路外画面上 0.2 个路面比例（1.2 m）处必须画障碍物（树/护栏/岩石），见 UI_BASELINE。

### 5.7 对手（7 名 + 玩家 = 8 人）

- 每场固定 8 名参赛者：玩家 `阿飞` + 7 名对手。发车格：玩家最后一位。
  - 第 i 名对手（i=0..6，慢→快）：`z = (i+1) × 2.2 m`（2.2, 4.4, …, 15.4），`x = (i % 2 === 0) ? -0.45 : +0.45`；玩家 `z = 0`，`x = 0`。
  - 初始名次按 z 降序：玩家 z=0 为全场最小 → **玩家 8 名**（`race.rank===8` 与发车格一致）。
- 对手属性（由赛道 `rivals` 参数生成，见 §6）：
  - `cruiseKmh = lerp(speed[0], speed[1], i/6) × (0.97 + 0.06×rng)`；
  - `hp = hpBase + hpStep × i`（基础赛道 60→96）；
  - `aggression = lerp(agg[0], agg[1], i/6)`（0.35→0.75）。
  - 名字：从 12 个原创名池（`js/world.js`：铁皮·杰克、红发薇拉、黑胡子、哑巴老K、独眼龙、铁娘子、小旋风、老烟枪、灰狼、铁锤、夜莺、秃鹫）按 `seed` 洗牌取前 7 个；配色从 7 色板轮取（`blue/green/purple/orange/teal/pink/red`，对应 `UI_BASELINE.md` 的对手色）。
- 行驶：每帧 `speed` 以 34 km/h/s 逼近目标速度 `target`（减速 50 km/h/s）；`z += speed/3.6 × dt`；`x` 以 1.0 /s 逼近 `ai.targetX`。
- 目标速度：`target = cruiseKmh × band`，`band = 1 + clamp((player.z − rival.z)/100, −1, 1) × 0.06`（橡皮筋 ±6%，落后加速、领先略松）；`wobble>0` 时再 ×0.75；`down` 时 0；`finished` 时保持当前速度直行。
- 车道：初始 `targetX` 由 seed 取 {−0.6,−0.4,−0.2,0,0.2,0.4,0.6}；前方 35 m 内有车流且 `|car.x − rival.x| < 0.22` → 改道（`targetX = car.x ± 0.4`，取不越界一侧）。
- 攻击：`|player.z − rival.z| ≤ 3.0` 且 `|player.x − rival.x| ≤ 0.34`，`aggression ≥ 0.3`，`cooldown.attack ≤ 0` 时由 `RR.World` 调 `RR.Combat.startRivalAttack(state, rival)` 开始出手（Combat 置 `state='attack'`、`attack={t:0,resolved:false}`，World 向玩家靠拢 `x` 以 1.4/s）；出手后 0.18–0.26 s 内若仍在范围内 → `applyDamage(player, 6+4×aggression, {kind:'rivalHit', from:rival.id})`；冷却 `1.6 − 0.6×aggression` s。玩家 `crash>0` 时不出手。
- 接触（同 §5.3）：`|Δz| ≤ 1.6 m` 且 `|Δx| ≤ 0.17`，`cooldown.contact ≤ 0` 时双方各速度 ×0.90、玩家 `applyDamage(player,4,{kind:'contact'})`、互推 0.08、冷却 0.6 s。
- 冲线：`rival.z ≥ track.lengthM` → `rival.finished=true`、`rival.finishTime=race.elapsed`（**World 只写这两个字段，不写 `rival.state`**），名次冻结（排名与成绩一律用 `finished/finishTime`，见 §5 排名公式）。`rival.state='finished'` 只是 `RR.Combat.tick` 依据 `r.finished` 派生的展示态（ARCHITECTURE §3.8/§6.1），不是判定依据。
- 对手不因撞车流扣血；被车流挡住时只改道避让（上一行"车道"规则），**不 `wobble`**。

### 5.8 警察

| 赛道 | `police.max` | 触发 `police.heat` | 警骑速度上限 |
|---|---|---|---|
| 海岸公路 | 0（无警察） | — | — |
| 红石峡谷 | 1 | 累计击倒 ≥1 | 225 km/h |
| 霓虹夜港 | 2（第 2 名需 heat≥2） | 累计击倒 ≥1 | 235 km/h |

- 触发：`state.race.heat` 只在"玩家击倒对手/警察"时 +1；**`state.race.policeSpawned < def.police.max` 且 `heat ≥ def.police.heat + state.race.policeSpawned`**（第 n 名警骑（n = `policeSpawned`，从 0 计）需要 `heat ≥ def.police.heat + n`；**不要求"当前无在场警骑"**，否则 city 的第 2 名永远出不来）→ 生成警骑：`z = player.z − 70`、`x = player.x`、`speed=0`、`state='chase'`、`hp=80`、`race.policeSpawned++`、事件 `policeSpawn`。
- 追击：令 `gap = player.z − cop.z`；**仅当 `0 < gap < 60`** 时目标速度为 `min(def.police.speed, player.speed + 15)` 并以 45 km/h/s 逼近（`x` 以 1.6 /s 逼近 `player.x`）；`gap ≤ 0`（并排/被超）或 `gap ≥ 60` 时目标速度 0（保持/减速停住，不再追）。
- 撞击：`|Δz| ≤ 3.0` 且 `|Δx| ≤ 0.20` 且 `ramCooldown ≤ 0` → `applyDamage(player, 10, {kind:'police'})`、`player.speed ×= 0.85`、`ramCooldown=1.5`、事件 `policeRam`。
- 抓捕：`|Δz| ≤ 6.0` 且 `|Δx| ≤ 0.18` 时 `cop.bustT += dt`，否则 `cop.bustT −= 2×dt`（下限 0）；玩家摔车时 `bustT` 清零；`bustT ≥ 2.0` → `state.race.busted = true`、事件 `policeBust`（`RR.Race` 随即以 `busted` 收尾）。
- 玩家可反击（同 §5.4）：警骑 `hp ≤ 0` → `state='down'`、`down=4.0`、事件 `policeDown`{bonus:400}，`race.policeKnockdowns++`、`heat++`；`down` 结束后该警骑从 `state.police` 移除。
- 摆脱：`gap > 45`（即 `cop.z < player.z − 45`）连续 **3.0 s** → 该警骑移除，事件 `policeEscape`（无奖金）；`gap ≤ 45` 时 `escapeT` 清零。
- 被捕后果：本场立即结束（`race.outcome='busted'`、`finalRank=8`、名次奖金 0、**罚款 300**、`race.busted=true`）；结算页显示"被捕！"。

## 6. 三条赛道与难度曲线

| # | id | 名称 | 主题 | 长度 | 段数 | 难度★ | 头奖 | 对手速度区间(km/h) | 对手 hp | 车流(同/对) | 车流速度(同/对) km/h | 警察 | 解锁条件 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `coast` | 海岸公路 | 白天海岸 | **6.0 km** | 600 | ★☆☆ | $1,200 | 150–180 | 60→96 | 6 / 0 | 55–80 / — | 无 | 默认解锁 |
| 2 | `canyon` | 红石峡谷 | 黄昏峡谷 | **8.0 km** | 800 | ★★☆ | $2,200 | 165–200 | 60→96 | 8 / 2 | 60–85 / 70–95 | 1（225） | 赛道 1 名次 ≤3 |
| 3 | `city` | 霓虹夜港 | 霓虹夜城 | **10.0 km** | 1000 | ★★★ | $3,600 | 180–215 | 60→96 | 10 / 4 | 65–90 / 80–105 | 2（235） | 赛道 2 名次 ≤3 |

- 对手参数：`rivals = {count:7, speed:[lo,hi], hpBase:60, hpStep:6, aggression:[0.35,0.75]}`。
- 车流：`traffic = {same, oncoming, speedSame:[lo,hi], speedOncoming:[lo,hi]}`；赛道 1 的 `oncoming:0`，`speedOncoming` 统一写 `[0,0]`（不生成对向车、不参与随机；AC-04 断言它存在且为 `[0,0]`）。
- 警察：`police = {max, heat, speed}`，赛道 1 写 `{max:0, heat:99, speed:0}`。
- 奖金表（按名次 1→8，`state.race.finalRank` 索引）：

| 名次 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---|---|---|---|---|---|---|
| coast | 1200 | 700 | 400 | 200 | 100 | 50 | 25 | 0 |
| canyon | 2200 | 1300 | 800 | 400 | 200 | 100 | 50 | 0 |
| city | 3600 | 2200 | 1400 | 800 | 400 | 200 | 100 | 0 |

- 弯道剖面 `curves: [[at, len, c], ...]`（`c ∈ [-6,6]`，正=右弯；`at` 为起始段、`len` 为该弯持续段数，超出即回 0；同段多弯取后写者覆盖）：
  - `coast`：`[80,40,3] [180,50,-4] [300,35,2] [400,55,-3] [500,45,3]`
  - `canyon`：`[70,35,-4] [160,45,5] [270,40,-3] [380,50,4] [500,40,-5] [620,55,3] [710,40,-2]`
  - `city`：`[60,30,4] [140,45,-5] [250,35,3] [350,50,-4] [470,40,5] [600,45,-3] [720,40,4] [860,50,-5] [950,30,2]`
- 坡度剖面 `hills: [[at, len, meters], ...]`（在这 `len` 段内线性升降 `meters` 米，叠加累计；`RR.Road.build` 由此得到每段 `segment.y`）：
  - `coast`：`[60,40,1.5] [200,60,-2.0] [360,50,1.2] [480,60,-1.2]`
  - `canyon`：`[50,30,2.0] [150,50,-1.5] [260,60,2.5] [420,50,-2.0] [560,70,1.8] [700,50,-1.5]`
  - `city`：`[40,30,1.0] [180,50,-1.5] [320,40,1.2] [480,60,-2.0] [640,50,1.5] [800,60,-1.2] [920,40,1.0]`
- 解锁判定（`RR.Save.isUnlocked(save, id)`，唯一实现）：`coast` 恒真；`canyon` 当 `best.coast ∈ [1,3]`；`city` 当 `best.canyon ∈ [1,3]`。`best.*=0` 表示未完赛。
- 难度曲线设计意图：赛道 1 无警察无对向车、对手 150–180 低于玩家基础极速 220；赛道 2 对手上到 200（橡皮筋 6% 可到 212）+ 对向车 + 1 名警察；赛道 3 对手 180–215（橡皮筋可到 228，接近玩家基础 220，需要升级或打斗压制）+ 所有车流 + 2 名警察。**满级玩家（280）必须能明显碾压**；基础玩家在赛道 3 必须感到压力（必须至少靠击倒或 1–2 次升级）。

## 7. 经济：奖金、商店、升级

- 初始金币：**300**（`save.money`）。无入场费。
- 一场收入（玩家视角）：
  ```
  prize = track.prize[finalRank − 1]
  knockdownBonus = race.knockdowns × 120
  policeBonus    = race.policeKnockdowns × 400
  fine           = (outcome === 'busted') ? 300 : 0
  total          = prize + knockdownBonus + policeBonus − fine
  money          = max(0, money + total)
  ```
- 升级目录（`RR.Shop.catalog`，4 件 × 3 级；`costs` 按"当前等级"取下一级价格）：

| key | 名称 | L0→L1 | L1→L2 | L2→L3 | 每级效果（与 §5.2 一致） |
|---|---|---|---|---|---|
| `engine` | 引擎 | **600** | **1200** | **2000** | 极速 +20 km/h、加速 +4 km/h/s |
| `tires` | 轮胎 | **500** | **1000** | **1700** | 转向 +12%、弯道离心 −12%、路外限速 +15 km/h |
| `armor` | 装甲 | **500** | **1000** | **1700** | 耐久 +25、摔车复位 −0.25 s |
| `weapon` | 拳套 | **600** | **1200** | **2000** | 近战伤害 +25% |

- 购买规则（`RR.Shop.buy(state, key)`）：已满级 → `{ok:false, reason:'max'}`；金币不足 → `{ok:false, reason:'poor'}`；成功 → 扣款、`save.upgrades[key]++`、`RR.Save.store(state.save)` 立即落盘、事件 `upgradeBought`{key,level}、返回 `{ok:true, cost, level}`。
- 全部满级总花费：**14,000**（引擎 3,800 + 轮胎 3,200 + 装甲 3,200 + 拳套 3,800）。一条赛道按 1 名完赛约 1200–3600 + 击倒奖金；定位是"跑 2–3 轮全通关"。
- 重置存档（title 的「重置存档」）：清 `roadrash.save`、金币回 300、升级归零、解锁回 `['coast']`、最佳名次归零；需 UI 二次确认。

## 8. HUD / 菜单 / 结算（布局与像素规范见 UI_BASELINE.md）

- HUD 常驻单元（仅 `race` 场景，7 个 id，布局见 `UI_BASELINE.md §6`）：**名次** `#hud-pos`（`3/8`）、**时间** `#hud-time`（`01:23.4`）、**耐久** `#hud-hp`（条 `#hud-hp-fill` + 数字 `#hud-hp-num` 当前/上限）、**金钱** `#hud-money`（`$1,200`）、**警笛** `#hud-siren`（警骑在场时显示闪烁的 `▲ 警笛 追捕中`，否则隐藏；桌面 HUD 第 1 行 x=644、宽 226；竖屏第 2 行 (270,46) 110×32）、**通缉** `#hud-heat`（`race.heat>0` 时显示最多 5 个 6×6 金点；桌面 x=880、宽 70；竖屏 (226,46) 40×32）、**速度** `#hud-speed`（`183 km/h`）。
- 倒计时：屏幕中央大数字 `3`/`2`/`1`/`GO!`。
- 菜单：`title`（标题+4 按钮）、`select`（3 卡+开始/车库/返回）、`garage`（4 行+金币+返回）、`result`（名次/用时/明细/按钮）、`pause`（继续/重新开始/退出）。
- 结算页字段（明细行按此顺序，均可判）：`名次`（明细行固定显示 `N/8`；被捕时 `8/8`）、`完赛时间`、`名次奖金`、`击倒奖金（N × $120）`、`警察击倒奖金（M × $400）`、`罚款`（仅被捕）、`合计`、`余额`；按钮：`再来一场` / `车库` / `选赛道`。被捕时标题为红色 `被捕！`、名次显示 `8/8`、名次奖金 `$0`。
- 触控按钮区：`left/right/gas/brake/punchL/punchR/kick/pause`（8 个 `data-act` 全在 `#touch` 内，暂停 48×48 放 `#touch` 右上；**不设** HUD 内的暂停按钮），布局坐标见 `UI_BASELINE §7`；竖屏下不得遮挡玩家摩托（验收 AC-22）。

## 9. 存档内容（schema 见 ARCHITECTURE §9）

`localStorage` 键：`roadrash.save`（JSON）、`roadrash.muted`（`'1'`/`'0'`）。
存档内容：版本、金币、已解锁赛道、4 项升级等级、各赛道最佳名次、累计统计（场次/胜场/击倒数/摔车数/总收入）。
**自动保存时机**：每次比赛结算后、每次购买升级后、静音切换时。刷新页面后金币/升级/解锁/最佳名次必须恢复。

## 10. 音效清单（全部 WebAudio 合成，零音频文件）

`RR.Audio` 用 `AudioContext` + `OscillatorNode` / `GainNode` /（噪声用 `AudioBufferSourceNode` 或周期性 `Oscillator` 叠方波）合成；首次用户手势后 `unlock()`。**不允许** `<audio>`、`.mp3/.wav/.ogg`、外链。

| # | 音效 | 触发 | 合成方式（建议） | 时长 |
|---|---|---|---|---|
| 1 | 引擎（持续） | 比赛中：`setEngine` | 锯齿波 55–160 Hz（随 `speed/maxSpeed` 升）、低通、油门增益 0.05–0.12；路外时增益×0.6、频率下限 | 持续 |
| 2 | 出拳挥空 | `punchSwing` | 白噪声短促 + 带通下滑（1.2k→500 Hz） | 0.08 s |
| 3 | 拳中 | `riderHit`(melee) | 方波 110 Hz 快速下滑 + 噪声爆点 | 0.09 s |
| 4 | 踢挥空/踢中 | `kickSwing` / `riderHit`(source=melee) | 同上但频率更低（80 Hz），时长 1.25×；命中音与拳共用 `riderHit` | 0.11 s |
| 5 | 对手摔倒 | `riderDown` | 噪声（0.3 s）+ 锯齿波 220→60 Hz | 0.35 s |
| 6 | 玩家摔车 | `playerCrash` | 噪声 0.5 s + 锯齿 300→40 Hz + 低频轰 | 0.6 s |
| 7 | 撞车 | `trafficHit` | 两个方波（180 Hz、240 Hz）短促 + 噪声 | 0.25 s |
| 8 | 警笛（持续） | 警骑 `chase` 时 `setSiren(true)` | 方波在 700/900 Hz 间 0.4 s 周期交替，增益 0.04 | 持续 |
| 9 | 倒计时滴答 / 出发 | `countdownTick` / `countdownGo` | 方波 440 Hz 0.1 s / 880 Hz 0.3 s | 0.1/0.3 s |
| 10 | 冲线 | `raceFinish` | 方波琶音 523→659→784→1046 Hz，各 0.09 s | 0.4 s |
| 11 | 被捕 | `policeBust` | 锯齿 440→110 Hz 下滑 0.5 s | 0.5 s |
| 12 | 金币/购买 | `upgradeBought` | 方波 880→1320 Hz 两声 | 0.15 s |
| 13 | 点击/确认 | `click`（UI 按钮点击） | 方波 600 Hz 0.04 s | 0.04 s |

- 静音：`RR.Audio.setMuted(true)` 停掉引擎/警笛并把大增益置 0，写 `roadrash.muted='1'`；刷新后保持。
- 无 AudioContext（老浏览器/被禁）：全部方法安全空转，不得抛错（`try/catch`）。

## 11. 边界行为（必须实现）

| 情形 | 行为 |
|---|---|
| 比赛中按 `pause`/`back` | `state.paused=true`，时钟与模拟冻结，显示暂停面板；`confirm`/`pause`/`back` 或点"继续"恢复 |
| 暂停时切后台/页面失焦 | `visibilitychange`/`blur` 时自动暂停（scene=race 且 running 时） |
| 玩家撞到 `x=±1.3` | 先由 `|x|≥1.2` 触发障碍摔车，`x` 夹取避免越界 |
| 同时被多辆车轮砸中 | `hitCooldown=0.5` s 内只结算一次 |
| 对手/警察 hp 恰好降到 0 | 归入击倒（`down`），不"死亡"移除 |
| 玩家在终点线前摔车 | 仍可复位后冲线；名次按冲线顺序 |
| 全部对手先冲线 | 玩家名次 = 1 + 7 = 8（不会越界） |
| 被捕瞬间同时冲线 | 先判冲线（`player.z ≥ lengthM` 优先），再判 `busted` |
| 金币不够买 | 按钮置灰 + 不扣款 + `reason:'poor'`；满级显示 `MAX` |
| 存档损坏/版本不符 | 回退默认存档，不抛错、不阻断启动（`RR.Save.load` 容错） |
| `localStorage` 不可用（隐私模式/file:// 限制） | 捕获异常，用内存态继续游戏（本次会话有效，不报错） |
| 视口 resize / 旋转 | 重新计算 `state.view` 与投影，游戏不中断（不重建比赛） |

## 12. 非目标（本版不做）

5 赛道以上、多人联机、真实物理、手柄、存档云同步、成就系统、剧情过场、音乐 BGM（引擎/音效之外不做配乐）。排名持久榜单、赛道编辑器、可下载素材均不做。

## 13. 验收对应

本文件的数值在 `ACCEPTANCE.md` 中逐条落成可判定项：AC-05/06（驾驶与节奏）、AC-10/11（打斗与击倒）、AC-13（摔车）、AC-14（车流）、AC-15（警察）、AC-16（商店）、AC-17/18（存档）、AC-19（音效）、AC-20/21（输入）、AC-24（结算）、AC-25（视觉）。
