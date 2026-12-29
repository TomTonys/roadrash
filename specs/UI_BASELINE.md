# 《暴力摩托》UI_BASELINE.md — 16-bit 复古街机视觉基线（写码前冻结）

- 状态：待 `devstudio-ui-reviewer` 以 `mode: ui-baseline` 审查；PASS 后冻结，coder 不得改视觉语言。
- 本文足以让 coder 直接照着画：色板（hex）、字体与字号、三层分层与视口定标、HUD/触控/菜单/商店/结算坐标、像素精灵网格、组件清单、需求区域映射、允许差异、禁止项。
- 布局数字与 `ARCHITECTURE.md §7` 的投影常量严格一致（focal / horizon / behind / playerBox）。
- 本文所有坐标单位为 **CSS 像素**，原点为视口左上角；`1280×720` 与 `390×844` 是 AC 的硬性视口，`844×390` 为兼容视口（不溢出、可操作）。

## 1. 参考母版与复用清单

**母版（构图语言，不复制素材）**：经典《Road Rash》(1991, Sega Mega Drive) 的比赛画面构图——底部居中的骑手背面、向灭点收拢的透视公路、天际线只占上方约 40%、顶部 HUD 横条同时承载"名次/时间/速度/金钱/耐久"、路边道具飞出画面带来速度感。公开资料条目（仅作参照，不下载/不复制任何图像）：
- https://en.wikipedia.org/wiki/Road_Rash_(video_game)
- https://www.mobygames.com/game/road-rash
- https://segaretro.org/Road_Rash

本项目是从零开发的原创游戏：**没有既有页面/截图可复用**；"可照抄的母版"就是本文 §2–§8 的色板、坐标与骨架，外加 `prototype/shots/`（T5 静态原型产出、经用户目审确认的截图）作为实现对照。原型与实现若不一致，以本基线为准，并把差异报 Lead 记 change log。**冻结时 `prototype/shots/` 尚未产出**（由 task-5 产出后登记路径）；在此之前以本文数值为唯一对照，不因缺少落盘参考截图而阻塞。

**复用清单（工程约定来自 `/workspace/tetris`，视觉不复用）**：
| 复用项 | 来自 | 用法 |
|---|---|---|
| `:root` CSS 变量放色板 | tetris `styles.css:1-6` | `css/style.css` 顶部定义本文 §2 全部 hex |
| `data-act` 触控按钮 + pointer 事件 | tetris `game.js:849-878` | 8 个触控按钮（§7），`input.js` 绑定 |
| 系统字体栈（无外链字体） | tetris `styles.css:18` | 本文 §3 字体栈 |
| localStorage 带项目前缀 | tetris `game.js:13-14` | `roadrash.save` / `roadrash.muted` |
| WebAudio 纯合成、带静音持久化 | tetris `game.js:151-203` | `js/audio.js` |
| `window.__x` 测试钩子 | tetris `game.js:907-919` | `window.__game`（ARCHITECTURE §11） |
| 单 IIFE、`<script src>` 放 body 末 | tetris `index.html:100` | 12 个 `<script src>`（ARCHITECTURE §2） |
| 触控条显示条件 | tetris `styles.css:285` | `(pointer: coarse), (max-width: 860px)` |

## 2. 色板（全部 hex，CSS 变量名以 `--` 开头）

**通用（三主题共用）**
| 变量 | hex | 用途 |
|---|---|---|
| `--ink0` | `#0b0716` | HUD 底 / 面板底 / 硬阴影 |
| `--ink1` | `#17111f` | 卡片底 / 按钮底 |
| `--ink2` | `#2c2338` | 描边 / 条槽 / 车身暗部 |
| `--paper` | `#f5efdf` | 主文字 / 边框 / 头盔 |
| `--gold` | `#ffd23f` | 强调：金钱 / 名次 / 选中 / 主角车壳 |
| `--red` | `#e63946` | 主角夹克 / 危险 / 罚款 / 警灯 |
| `--blue` | `#3b7dd8` | 对手蓝 / 警察条 |
| `--green` | `#38b24a` | 耐久条（>30%）/ GO! |
| `--orange` | `#f28c28` | 对手橙 / 警示 |
| `--purple` | `#8e44ad` | 对手紫 |
| `--cyan` | `#57d6e6` | 霓虹 / 轮胎升级色 / 夜港窗光 |
| `--roadA` | `#45454f` | 路面浅条（i 偶数段） |
| `--roadB` | `#3a3a43` | 路面深条（i 奇数段） |
| `--rumbleA` | `#d24a3a` | 路肩红 |
| `--rumbleB` | `#f0e7d2` | 路肩白 |
| `--lane` | `#f0e7d2` | 车道虚线 / 路缘线 |
| `--grassA` | `#2f7a3e` | 草地浅（coast） |
| `--grassB` | `#276a35` | 草地深（coast） |
| `--dirtA` | `#a4672f` | 沙地浅（canyon） |
| `--dirtB` | `#8a5526` | 沙地深（canyon） |
| `--nightA` | `#141a33` | 夜地浅（city） |
| `--nightB` | `#1c2441` | 夜地深（city） |
| `--policeBody` | `#f5efdf` | 警骑白车壳 |
| `--policeBlue` | `#1b3fa0` | 警骑蓝条 / 警灯蓝 |
| `--policeLight` | `#ff2a2a` | 警灯红 |

**主题色（`theme` → 天空 5 段 / 远景 2 层 / 地面 2 色）**——天空必须画成 **5 条等宽水平色带**（从视口顶到 horizon，高度占比 22% / 24% / 22% / 18% / 14%），**禁止 Canvas 渐变**。

| theme | sky1 | sky2 | sky3 | sky4 | sky5（贴近地平线） | far1（最远剪影） | far2（近层剪影） | groundA / groundB |
|---|---|---|---|---|---|---|---|---|
| `coast` 海岸公路 | `#2f6fd0` | `#4a90e2` | `#7fc0f2` | `#c7e6f7` | `#ffe9a3` | `#6f9ec9` | `#3f6c8f` | `--grassA` / `--grassB` |
| `canyon` 红石峡谷 | `#2b1e4d` | `#6b2f6e` | `#c34a5a` | `#f0803c` | `#ffd166` | `#8a3a52` | `#4a1f38` | `--dirtA` / `--dirtB` |
| `city` 霓虹夜港 | `#070a1e` | `#101736` | `#1b2a5c` | `#27306b` | `#3a2f6e` | `#1a2244` | `#0d1230` | `--nightA` / `--nightB` |

**实体色**
| 用途 | hex |
|---|---|
| 玩家：车壳/挡泥板 `gold`，夹克 `red`，头盔 `paper`，车架/轮胎 `#111118`，尾灯 `#ff3b3b` |
| 7 名对手（`palette`）：`blue #3b7dd8`、`green #38b24a`、`purple #8e44ad`、`orange #f28c28`、`teal #2fa8a0`、`pink #e05a9b`、`red #d23b3b`（夹克=该色，车壳 `--ink2` + 该色 2px 饰条，头盔 `--paper`） |
| 车流 sedan | `#d8d8d8`、`#c1440e`、`#3f8fb5`、`#7a7f8a`；van `#6b8f3a`、`#d9a441`；truck 车头 `#e0a526` + 货厢 `--ink2` |
| 车灯 | 车流尾灯 `#ff4d4d`，对向车头灯 `#ffe9a3`，警灯 `--policeLight` / `--policeBlue` |
| 特效 | 命中星 `--gold`；摔车烟尘 `#8a8578`；速度线 `rgba(245,239,223,0.55)` |
| 路边道具 | coast 棕榈：树干 `#6b4a2b`、叶 `#2a8a4a`；canyon 岩柱：`#7a3b2e` / `#5a2a22`；city 路灯：杆 `#2c2338`、灯 `#ffd23f`、霓虹招牌 `#57d6e6` |

## 3. 字体与字号

- 字体栈（唯一，不引入外部字体）：
  `--font: "Courier New", Courier, "Lucida Console", Menlo, Consolas, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", monospace;`
- 所有文字 `font-weight: 700`，`font-variant-numeric: tabular-nums`，`-webkit-font-smoothing: none`（可用则用）。
- `letter-spacing`：标签/英文小字 `0.12em`；按钮与标题 `0.04em`；大数字与值 `0`。
- 字号表（桌面 / 竖屏；**以 §6/§8 的实际值为准**，全表唯一口径，不得另立一套）：

| 用途 | 桌面 | 竖屏 | 出处 |
|---|---|---|---|
| logo | 72 | 40 | §8 |
| 面板 h1（面板标题） | 32 | 24 | §8 |
| 面板 h2 | 20 | 18 | §6 §8 |
| 结算大标题（`第 N 名` / `被捕！`） | 44 | 36 | §8 |
| 赛道卡名称 | 26 | 20 | §8 |
| 车库行名 `.row-name` | 20 | 18 | §8 |
| HUD 名次值 `#hud-pos` | 24 | 18 | §6 |
| HUD 速度值 `#hud-speed` | 28 | 18 | §6 |
| HUD 其它值（时间/金钱） | 22 | 18 | §6 |
| HUD 标签 / 单位 | 11 | 10 | §6 |
| HUD 耐久数字 `#hud-hp-num` | 11 | 10 | §6 |
| 按钮 / 触控按钮文字 | 16 | 16（主要按钮）/ 14（小键） | §7 §8 |
| 触控大字（`油/刹/踢`） | — | 18 | §7 |
| 正文 | 14 | 13 | §8 |
| 小字/提示/底注 | 12 | 11 | §8 |
| 倒计时 | 120 | 96 | §6 |
| toast | 14 | 13 | §6 |
- 文字一律 `color: var(--paper)`，强调用 `--gold`，危险/罚款用 `--red`，成功/GO 用 `--green`。标题与 HUD 值的硬阴影 `text-shadow: 3px 3px 0 var(--ink0)`（禁止模糊阴影）。

## 4. 三层分层与视口定标

三层 = ①天空层 ②远景剪影层（2 层视差）③路面层。镜头常量（`ARCHITECTURE §7.1`）：`focal=(h/2)/tan25°`，`behind`、`horizon=round(h×ratio)`。

| 视口 | horizonRatio | horizon y | focal | behind / follow | 玩家精灵盒 `playerBox`（`RR.Render.playerBox`，`x` 为 `player.x=0` 时） | 触控 |
|---|---|---|---|---|---|
| **1280×720 桌面** | 0.42 | **302** | 772 | 7 / 0.75 | x 574 / y 357 / w 132 / h 210（底 567） | 不显示（除非窄窗） |
| **390×844 竖屏** | 0.34 | **287** | 905 | 7 / 0.90 | x 118 / y 351 / w 155 / h 246（底 597） | 显示 |
| 844×390 横屏触控 | 0.36 | **140** | 418 | 8 / 0.75 | x 391 / y 166 / w 63 / h 99（底 265） | 显示 |

- 镜头横向只跟随 75%（竖屏 90%）：玩家 `|x|=1` 时精灵中心相对屏幕中心偏移约 ±165 px（桌面）/ ±78 px（竖屏），`|x|=1.3` 时约 ±215 / ±101 px——始终在视口内，骑手确实会在路面上左右滑，不要写成"骑手永远居中"。

**分层尺寸**
1. 天空层：`y: 0 → horizon`；5 条水平色带（22/24/22/18/14%）。桌面各带高约 66/72/66/54/44 px（和 302）；竖屏 63/69/63/52/40（和 287）。可在 sky4 区域画一个像素太阳（`coast`/`canyon`：32×32 的 `gold` 方块圆，用 3 个嵌套矩形做阶梯圆；`city` 不画太阳，改画 3 颗 2×2 星星/月亮）。
2. 远景剪影层：底边贴 horizon，向上长：桌面层 1 高 60 px（顶 242）、层 2 高 34 px（顶 268）；竖屏层 1 高 44 px、层 2 高 26 px；横屏层 1 高 30 px、层 2 高 18 px。形状用阶梯矩形拼（山/楼/岩），颜色 `far1`/`far2`；视差 = 道路横向累积偏移的 0.25×（far1）与 0.5×（far2）；`city` 的 far1/far2 上点 2×2 窗光（`#ffd23f` 与 `#57d6e6`，每楼 2–4 个）。**剪影不得盖过 horizon 以下**。
3. 路面层：从 horizon 到底边。地面两色按 `i%2` 交替（`groundA/B`），路面两色按 `i%2` 交替（`roadA/B`），两侧各画一条 6 px 宽路肩（`rumbleA/rumbleB` 按段交替）。4 条车道（`GAME_DESIGN §5.1`），车道分隔线在 x 比例 −0.5 / 0 / +0.5，每条线每 4 段画 2 段（`lane` 色，宽度按透视缩放，至少 1 px）。路缘线在 x=±0.96（`lane` 色）。
- **道路宽度定标**（半宽 6 m，屏幕上的整幅路宽 = 2×6×focal/d）：
  | 距镜头 d | 1280×720 整路宽 / 占屏宽 | 390×844 整路宽 / 占屏宽 |
  |---|---|---|
  | 21 m | 443 px / 34.6% | 517 px / 133%（两侧溢出屏幕） |
  | 60 m | 154 px / 12.0% | 181 px / 46.4% |
  | 120 m（最远绘制） | 77 px / 6.0% | 90 px / 23.1% |
  玩家所在行（d=7 m）路面必然铺满底部——这是基准构图（路面 ≥ 屏宽），不得把公路画窄成"飘带"。
- 玩家骑手必须画在 `playerBox` 内、脚/后轮贴 `playerBox` 底边；**不得**用 DOM 图片替代。玩家在路面上的横向位置 = `playerBox` 中心跟随 `player.x`（由 `ARCHITECTURE §7.1` 的 follow 投影决定，不要额外手调偏移）。
- 速度感：`speed/maxSpeed > 0.8` 时在屏幕左右各画 6 条 40–90 px 的速度线（`rgba(245,239,223,0.55)`，1–2 px 粗），逐帧向下移动；`player.offroad` 时在 `playerBox` 下方画 3 块 `#8a8578` 尘团。
- 雾：距镜头 > 80 段时 4 档阶梯混向 `sky5`（35% 封顶），禁止线性渐变。

## 5. 像素精灵规格（全部 `ctx.fillRect` 拼块，`imageSmoothingEnabled=false`；无图片素材）

**骑手（背面；玩家/对手/警察共用，24×36 网格）**：在 `playerBox` 内取 `cell = box.w / 24`，精灵 24 列×36 行：宽 `24×cell = box.w`，高 `36×cell = 1.5×box.w ≤ box.h`（1280×720：cell 5.5、高 198；390×844：cell 6.46、高 232），水平居中于 `box.x + box.w/2`，底对齐 `box.y + box.h`。轴心为后轮底中点，按屏幕 x 微调以对齐投影中心。颜色槽：`jacket`（玩家 `red`；对手=其 `palette`；警察 `--policeBlue`）、`fairing`（玩家 `gold`；对手 `--ink2`+palette 饰条；警察 `--policeBody`+`--policeBlue` 条）、`helmet`（`paper`）、`dark` `#111118`、`skin` `#e0a97a`。

| 网格行（自上而下，0–35） | 内容 | 列（0–23） |
|---|---|---|
| 0–2 | 头盔顶（helmet，6 宽） | 9–14 |
| 3–12 | 头盔侧 + 颈（dark 描边 1 格，内部 helmet） | 8–15 |
| 5–6 | 肩甲（dark，向两侧各伸 4 格） | 4–19 |
| 6–15 | 夹克背（jacket，12 宽） | 6–17 |
| 8–9 | 手臂外伸（jacket→skin 手 2 格；横向到把横） | 1–5 与 18–22 |
| 9–10 | 车把（dark，横条 2 格高） | 2–21 |
| 15–20 | 车壳/尾罩（fairing，10 宽） | 7–16 |
| 18–19 | 尾灯（`#ff3b3b`，2 格） | 11–12 |
| 20–21 | 后挡泥板（fairing，14 宽） | 5–18 |
| 21–31 | 后轮（dark，6 宽；轮毂 `#6b6b78` 2 格宽居中） | 9–14 |
| 31–34 | 轮胎接地（dark，8 宽） | 8–15 |
| 34–35 | 地面阴影（`rgba(11,7,22,0.35)`，12 宽，2 格高） | 6–17 |

- 对手与玩家同网格、换色。警察额外在行 3–4 画警灯（左 `--policeLight`、右 `--policeBlue` 各 2 格，闪烁由 `Math.floor(state.time*8)%2` 决定亮哪边）。
- 攻击姿态：`player.attack` 存在时，把行 8–9 的手臂向出手侧多伸 4 格并画 2 格 `skin` 拳；前方 6 段内画 1 帧金色弧线（3 个阶梯矩形）。命中时在目标处画 5 个 `gold` 2×2 星点（0.15 s）。
- 摔车姿态（`player.crash>0`）：骑手精灵旋转 90°（用 `ctx.translate/rotate`，角度 = `min(crash 进度,1)×π/2`）并下移 10%；下方尘团。
- 对手 `state==='down'`：同摔车姿态。

**车流**
- `car` 后视 24×14 网格：车身 20×8（行 4–11，列 2–21，`color`）、车顶 12×4（行 0–3，列 6–17，`color` 暗 15% → 用 `--ink2` 替代）、后窗 10×3（`#1b2a3a`）、尾灯 2×2 两个（`#ff4d4d`）、轮胎 3×3 两个（行 11–13，`#111118`）、保险杠 1 格（`paper` 暗）、排气管 1 格。对向车（`dir=-1`）画前视：车头灯 `#ffe9a3` 两个、挡风玻璃 `#1b2a3a`。
- `van`：24×18（高车身）；`truck`：24×26（行 0–14 货厢 `--ink2` + 2 条 `paper` 捆带，行 15–25 车头 `#e0a526`，6 个轮子）。
- 车流按透视缩放：**`spriteWidth = spriteW × scale`**，`spriteW` 取 `state.traffic[i].spriteW`（米，`ARCHITECTURE §6.2`）：`car` **1.8**、`van` **2.2**、`truck` **2.6**。精灵 24 列网格 → `cell = spriteWidth / 24`，高度 = 行数 × cell；底边贴在投影点。**视觉宽 > 碰撞宽是允许且预期的**：碰撞按 `halfW`（car/van 0.13、truck 0.15 路面比例 → 全宽 1.56 / 1.56 / 1.8 m），精灵宽 1.8 / 2.2 / 2.6 m 略宽于碰撞盒（"擦边不撞"），不得用精灵宽反推碰撞宽或反过来。

**路边道具**（确定性：按段号 `i` 布置，`i % 9 === 0` 才放；左右交替；屏幕 x = 路缘外 6–10 格）
- coast 棕榈：16×40（树干 3 宽 `#6b4a2b`，5 片叶用 6×3 阶梯块 `#2a8a4a`，树冠宽 14）；canyon 岩柱：16×36（`#7a3b2e` 主体 + `#5a2a22` 侧影 + 顶部 2 格平）；city 路灯：6×44（灯杆 `#2c2338`，灯头 6×4 `#ffd23f`，霓虹招牌 12×8 `#57d6e6` 挂杆上，每 3 个路灯 1 个招牌）。
- `|x| ≥ 1.2` 的路外区域必须能看到障碍物（否则 §5.2 的"撞障碍摔车"视觉上无依据）：在每 6 段的 `|x|≈1.25` 处放 1 个低矮障碍（`coast` 灌木 10×12 `#1f6b3a`、`canyon` 石块 12×10、`city` 护栏 14×8 `#7a7f8a`）。

**远景剪影**：用 `far1`/`far2` 画阶梯矩形（不要逐像素噪声）；`coast` 画低山 + 海平线；`canyon` 画方柱岩壁；`city` 画高低差 ≥ 20 px 的楼群 + 窗光。

## 6. HUD 布局（DOM，非 Canvas；`#hud` 常显于 race 场景）

样式：`position:absolute; left:0; right:0; top:0; background: var(--ink0); border-bottom: 3px solid var(--gold); color: var(--paper);`；单元结构 `.hud-item > .hud-label + .hud-value`（label 11px gold、value 按 §3）。**HUD 不用 flex**：每个 `.hud-item` 用 `position:absolute; left/top/width/height` 绝对定位，**下表坐标就是 `left/top/width/height`**（不存在 flex gap 与坐标两套口径）。数字 `font-variant-numeric: tabular-nums`、`white-space:nowrap`。

**1280×720 桌面**（`#hud{height:56px}`；单元统一 `top:10px; height:36px`）目标坐标（±4px）：
| 单元 | id | x | y | 宽×高 | 内容 |
|---|---|---|---|---|---|
| 名次 | `#hud-pos` | 16 | 10 | 90×36 | label `名次`；value `3/8`（24px，gold） |
| 时间 | `#hud-time` | 116 | 10 | 128×36 | label `时间`；value `01:23.4`（22px） |
| 耐久 | `#hud-hp` | 254 | 10 | 240×36 | label `耐久`；条 `#hud-hp-fill` 160×14（2px paper 边框、槽 `--ink2`；>30% `green`、≤30% `red`）；`#hud-hp-num` `100/100`（11px） |
| 金钱 | `#hud-money` | 504 | 10 | 130×36 | label `金钱`；value `$1,200`（22px，gold） |
| 警笛 | `#hud-siren` | 644 | 10 | 226×36 | 警骑在场时显示 `▲ 警笛 追捕中`（`--red`，闪 0.5 s 周期）；否则 `display:none` |
| 通缉 | `#hud-heat` | 880 | 10 | 70×36 | label `通缉`；`race.heat>0` 时显示最多 5 个 6×6 `gold` 点（点距 2px）；`heat=0` 时 `display:none` |
| 速度 | `#hud-speed` | 1104 | 10 | 160×36 | 右对齐；label `速度`；value `183`（28px）+ `km/h`（11px） |

**390×844 竖屏**（`#hud{height:88px}`；两行）目标坐标（±4px）：
| 行 | 单元 | id | x | y | 宽×高 | 内容 |
|---|---|---|---|---|---|---|
| 1 | 名次 | `#hud-pos` | 10 | 6 | 64×32 | label `名次`（10px）；value `3/8`（18px，gold） |
| 1 | 耐久 | `#hud-hp` | 80 | 6 | 150×32 | label `耐久`（10px）；条 `#hud-hp-fill` **72×12**；`#hud-hp-num` `100/100`（**10px**） |
| 1 | 金钱 | `#hud-money` | 236 | 6 | 144×32 | label `金钱`（10px）；value `$1,200`（18px，gold） |
| 2 | 时间 | `#hud-time` | 10 | 46 | 120×32 | label `时间`（10px）；value `01:23.4`（18px） |
| 2 | 速度 | `#hud-speed` | 136 | 46 | 80×32 | `183`（18px）+ `km/h`（10px），**不显示 label** |
| 2 | 通缉 | `#hud-heat` | 226 | 46 | 40×32 | 最多 5 个 6×6 `gold` 点（5×6 + 4×2 = 38 ≤ 40），**不显示 label**；`heat=0` 时 `display:none` |
| 2 | 警笛 | `#hud-siren` | 270 | 46 | 110×32 | `▲ 警笛 追捕中`（10px，`--red`）；无警骑时 `display:none` |

- **竖屏耐久单元宽度算式（必须 ≤150，AC-22 的 `scrollWidth ≤ clientWidth`）**：`耐久` 20（2 字×10px）+ 间隔 6 + 条 72 + 间隔 6 + `100/100` 44（7 字符×10px 等宽）+ 余 2 = **150**（满值 `100/100` 时刚好不溢出；`175/175` 时 44 不变）。若实现取更大字号/间距导致溢出，改为去掉 label 或缩条宽，不得改单元宽 150。
- **任一 `.hud-item` 的 `scrollWidth ≤ clientWidth`**（AC-22）；标签与数值不得换行。通缉点用 `.heat-dot`（6×6 `gold`，`display:inline-block`），由 `ui.js` 按 `Math.min(5, race.heat)` 增删。
- 倒计时：`#countdown` 绝对居中 `left:50%; top:36%; transform:translate(-50%,-50%)`，120px（竖屏 96px）`gold`，`text-shadow: 6px 6px 0 var(--ink0)`；`GO!` 用 `green`；非 countdown 时 `display:none`。
- toast：`#toast` 绝对定位 `top:64px; left:50%; transform:translateX(-50%)`（竖屏 `top:96px`），单条 `.toast`：`background: var(--ink0); border:3px solid var(--gold); color: var(--gold); padding: 6px 14px; font-size:14px; box-shadow: 4px 4px 0 rgba(0,0,0,.5)`；显示 2 s 后移除；同一时刻只保留 1 条（新的替换旧的）。

## 7. 触控区（`#touch` 是**按钮区盒子**；仅在 `(pointer: coarse)` 或视口宽 ≤ 860px 时 `display:block`）

容器：`position:absolute; left:0; right:0; bottom:14px;` + 竖屏 `top:640px` / 横屏 `top:312px`；`pointer-events:none;`。**不是 `inset:0`**——`#touch` 只包住按钮区（盒子上沿 = 竖屏 640、横屏 312），`#diag.rects.controls` 取可见 `.touch-btn` 的并集，其上沿同样是 640 / 312（AC-22）。

按钮（`.touch-btn[data-act]`）：`pointer-events:auto`，`border-radius:0`、`border:3px solid var(--paper)`、`background: rgba(23,17,31,.90)`、`color: var(--paper)`、`font:700 16px var(--font)`、`box-shadow: 3px 3px 0 var(--ink0)`、`touch-action:none; user-select:none; -webkit-tap-highlight-color:transparent;`。按压态 `.is-down`/`:active`：`background: var(--gold); color: var(--ink0); transform: translate(2px,2px); box-shadow:1px 1px 0 var(--ink0)`。最小命中尺寸 **≥ 44×44**。

**8 个按钮全部在 `#touch` 内、全部带 `data-act`**：`left` `right` `gas` `brake` `punchL` `punchR` `kick` `pause`。**暂停 = 第 8 键 `data-act="pause"`，48×48，放 `#touch` 内右上角**；**不存在** HUD 里的 `#btn-pause`，也**不存在** `data-action="race:pause-btn"`（暂停只走 `pause` action → `RR.Game.step` 的 `pressed.pause`）。

**390×844 竖屏**（坐标即 `left/top/width/height`；下方 14 px 为安全区，按钮底边 ≤ 830）：
| 按钮 | `data-act` | x | y | w×h | 文案 |
|---|---|---|---|---|---|
| 左转 | `left` | 14 | 746 | 84×84 | `◀` |
| 右转 | `right` | 106 | 746 | 84×84 | `▶` |
| 刹车 | `brake` | 204 | 758 | 68×68 | `刹` |
| 油门 | `gas` | 284 | 738 | 92×92 | `油` |
| 左拳 | `punchL` | 120 | 648 | 64×64 | `左拳` |
| 踢 | `kick` | 192 | 640 | 72×72 | `踢` |
| 右拳 | `punchR` | 266 | 648 | 64×64 | `右拳` |
| 暂停 | `pause` | 336 | 640 | 48×48 | `Ⅱ` |

- 触控区上沿 y=640，必须在 `playerBox` 底边（597）之下（AC-22：`rects.controls.y (640) ≥ rects.player.y+h (597)`）。左拇指转/右拇指油，打击键位于中右，暂停在最右上。
- 字号：大字按钮（`油/刹/踢`）18px；`左拳/右拳` 14px；`◀ ▶` 22px；`Ⅱ` 20px。

**844×390 横屏触控**（兼容；`#hud{height:44px}`，单元 `top:4px;height:36px`，字号取 §3 竖屏列即值 18 / 标签与单位 10）：HUD 紧排 `#hud-pos`(8,4,60×36) `#hud-time`(74,4,104×36) `#hud-hp`(184,4,172×36，条 90×12、数字 10px) `#hud-money`(362,4,96×36) `#hud-siren`(464,4,150×36) `#hud-heat`(620,4,50×36，仅 5 个点、无 label) `#hud-speed`(736,4,100×36，无 label)。8 个按钮 64×64（暂停 48×48）：`left`(14,314) `right`(86,314) `brake`(158,314) `punchL`(236,318) `kick`(308,312) `punchR`(380,318) `pause`(708,312,48×48) `gas`(766,314)；按钮底边 ≤382、右边界 ≤830。触控区上沿 y=312，玩家盒底 265 之上（AC-22：`312 ≥ 265`）。不得溢出（`overflowX=false`）。

**禁**：不使用虚拟摇杆、不使用 `opacity` 玻璃态、不使用图标库；`◀ ▶ Ⅱ 油 刹 踢 左拳 右拳` 全部为文字/Unicode 符号。

## 8. 菜单 / 商店 / 结算 / 暂停（DOM 覆盖层，`position:absolute; inset:0`）

通用面板：`.panel{ background: rgba(11,7,22,.86); border:3px solid var(--gold); box-shadow: 8px 8px 0 rgba(0,0,0,.5); border-radius:0; padding: 20px 24px; }`；`.overlay{ background: rgba(11,7,22,.45); display:flex; align-items:center; justify-content:center; }`。按钮 `.btn{ min-height:48px; padding:0 22px; font:700 16px var(--font); color: var(--paper); background: var(--ink1); border:3px solid var(--paper); box-shadow: 4px 4px 0 var(--ink0); border-radius:0; letter-spacing:.04em }`；主按钮 `.btn--primary{ background: var(--gold); color: var(--ink0); border-color: var(--ink0) }`；禁用 `[disabled]{ opacity:.45; box-shadow:none; transform:translate(4px,4px) }`；焦点 `.btn.is-focus{ outline:3px solid var(--gold); outline-offset:2px }`（键盘菜单）。

**标题 `#scene-title`**（背景由 Canvas 画 coast 公路自动前进，覆盖层仅文字/按钮）
- 桌面：logo（`暴力摩托`，72px，`gold`，`text-shadow:5px 5px 0 var(--ink0)`）居中于 y≈128–210；副标 `ROAD RASH · 16-BIT STREET RACING`（12px，`paper`，letter-spacing .18em）y≈232；按钮列居中（x 490 起，宽 300，高 52，纵向 gap 10）从 y=300 起：`开始生涯`（primary）、`车库商店`、`静音：关/开`、`重置存档`；底注（12px）：`W/↑ 油门 · S/↓ 刹车 · A/D 转向 · J/K 出拳 · L 踢 · P 暂停`，y=668；右上角金币 `#title-money`（18px gold）x≈1100 y≈20。
- 竖屏：logo 40px y≈150；副标 10px y≈206；按钮 300×56 从 y=260 起（gap 12）；金币在 y≈118 居中；底注两行 y≈770。

**选赛道 `#scene-select`**：桌面面板 1040×560（x=120, y=80）：标题 `选择赛道`（32px）左上，金币右上；3 卡片横排（x 起 140，宽 300，高 380，gap 20，y=160），`#track-cards`；卡片内容见下；底部按钮行 y=560：`开赛`（primary，200×48）、`车库`（140×48）、`返回`（120×48）。
- 卡片 `.card`：`background: var(--ink1); border:3px solid var(--ink2); padding:14px; position:relative;`；选中 `.card.is-selected{ border-color: var(--gold); transform: translate(-4px,-4px); box-shadow:6px 6px 0 var(--ink0) }`。内容自上而下：名称（26px `paper`）、英文（11px `gold`，letter-spacing .12em）、难度星（18px `gold`，`★☆☆`）、长度 `6.0 km`（14px）、头奖 `头奖 $1,200`（14px gold）、最佳 `最佳：第 3 名` / `最佳：未完成`（12px）。锁定 `.card.is-locked`：加覆盖块 `background: rgba(11,7,22,.78)` 居中显示 `锁定`（20px red）+ `unlockText`（12px，如 `在「海岸公路」进入前三名`）；不可点。
- 竖屏：卡片竖排（x=20, 宽 350, 高 112, y=150 起, gap 10）；卡内三行：名称+星（一行，名称 20px、星 14px）、`6.0 km · 头奖 $1,200`（14px）、最佳/解锁提示（11px）；按钮行 y=748：`开赛`(150×52) `车库`(100×52) `返回`(80×52)，按钮文字 16px。

**车库 `#scene-garage`**：桌面面板 900×580（x=190, y=70）：标题 `车库`（32px）+ 金币 `#garage-money` 右上；4 行 `#shop-rows`（每行 100%×76，y 从 150 起 gap 10）。行 `.row`：`background: var(--ink1); border-left:4px solid <部件色>; display:flex; align-items:center; gap:14px; padding:0 14px;`
- `.row-icon` 48×48 `--ink2` 方块，内有 1 个 24px 汉字（`引/胎/甲/拳`）；`.row-name` 20px；`.pips`（3 个 14×14 方块：已升级 `gold`，未升级 `--ink2`，1px `paper` 边）；`.row-effect` 12px（`下一级：极速 +20 km/h · 加速 +4 km/h/s`）；右侧 `.row-buy`（150×44，`升级 $600` / `MAX` / 金币不足）。
- 部件色：engine `gold`、tires `cyan`、armor `green`、weapon `red`。
- 底部：`返回`（160×48）左，右侧小字 `金币不足时按钮置灰`（12px）。
- 竖屏：面板铺满（x=8, 宽 374, y=70, 高 700）；4 行各 350×96；`.row-buy` 96×40；文字 18/12/11；金币在标题行右侧。

**结算 `#scene-result`**：桌面面板 560×470（x=360, y=120）：`#result-body` 内：大标题（`第 N 名` 44px `gold`；被捕时 `被捕！` `red`）居中；副标 `海岸公路 · 6.0 km`（13px）；明细行（`.result-row{display:flex; justify-content:space-between; font-size:16px; padding:6px 0; border-bottom:1px dotted var(--ink2)}`，标签左、值右）：`完赛时间 01:23.4`、`名次奖金 $1,200`、`击倒奖金 2 × $120 = $240`、`警察击倒奖金 $0`、`罚款 $300`（仅被捕，`red`）；分隔后 `.result-total`：`合计 +$1,440`（20px gold）、`余额 $1,740`（20px）；按钮行 y=540：`再来一场`（primary 190×48）`车库`（130×48）`选赛道`（130×48）。
- 竖屏：面板 x=12 宽 366 y=110 高 590；标题 36px；明细 14px；按钮行三枚横排（110×52 / 110×52 / 110×52）居中于 y=760 附近（须在 844 内，底 ≤ 830）。
- **被捕结算**：大标题换成红色 `被捕！`（44px / 竖屏 36px）、名次行显示 `8/8`、`名次奖金 $0`、`罚款 $300`（`red`）、`合计` 为负（如 `−$300`）、余额 `max(0, money−300)`；与 `GAME_DESIGN §5.8/§8` 一致。

**暂停 `#scene-pause`**：覆盖层 `rgba(11,7,22,.78)`；面板 320×320 居中：`暂停`（32px gold）、`继续`（primary 240×52）、`重新开始`（240×52）、`退出赛道`（240×52）、小字 `P / Esc 继续`（12px）。竖屏面板 320×360。

**重置存档确认**：点击 `重置存档` 后在标题页原位显示二次确认条（`再次点击确认重置`，5 s 内有效），不弹系统 `confirm()`。

## 9. 组件清单（类名固定，供 coder/审查对齐）

| 组件 | 选择器 | 说明 |
|---|---|---|
| 舞台 | `#stage[data-scene]` | scene 同步（`data-scene` 用于 CSS 显隐 `.overlay`） |
| 画布 | `canvas#game` | 100% 铺满，`image-rendering: pixelated` |
| HUD | `#hud > .hud-item` | 7 个单元，逐个绝对定位（§6）；`.hud-label` / `.hud-value` / `.hud-unit` |
| HUD 单元 id | `#hud-pos` `#hud-time` `#hud-hp` `#hud-money` `#hud-siren` `#hud-heat` `#hud-speed` | 见 §6 坐标表；`#hud-siren`/`#hud-heat` 按条件 `display:none` |
| 耐久条 | `.hpbar > #hud-hp-fill` + `#hud-hp-num` | 桌面 160×14、竖屏 **72×12**、横屏 90×12；数字 11px（竖屏/横屏 10px） |
| 警笛/热度 | `#hud-siren`（闪烁）；`#hud-heat > .heat-dot`（6×6 `gold`，最多 5 个） | 闪烁用 CSS `@keyframes` 阶梯（steps(2)），禁渐变 |
| 倒计时 | `#countdown` | 大数字 |
| 触控 | `#touch .touch-btn[data-act]` | 8 个按钮（含 `data-act="pause"`，48×48），坐标 §7；`#touch` 是按钮区盒子（上沿 640 / 312） |
| 覆盖层 | `.overlay#scene-*` | `[hidden]` 控制显隐 |
| 面板 | `.panel` / `.panel-title` / `.panel-sub` | |
| 按钮 | `.btn` / `.btn--primary` / `.btn.is-focus` / `[disabled]` | 最小 48 高（竖屏主要按钮 52） |
| 卡片 | `.card` / `.is-selected` / `.is-locked` / `.stars` | |
| 升级行 | `.row` / `.row-icon` / `.row-name` / `.pips` / `.row-effect` / `.row-buy` | |
| 结算行 | `.result-row` / `.result-total` | |
| 提示 | `#toast .toast` | 2 s |
| 诊断 | `#diag[hidden]` | main 写入 JSON（不显示） |

## 10. 需求 → 区域映射

| 需求 | 屏幕区域 / 元素 | 规格出处 |
|---|---|---|
| 16-bit 复古气质 | 天空 5 段色带 + 2 层剪影 + 像素精灵 + 硬边 UI | §2 §4 §5 |
| 竞速视线 | `playerBox`（底部居中）+ 透视路面 + 速度线 | §4 §7.3(ARCH) |
| 名次/时间/速度/金钱/耐久/警笛/通缉 | `#hud` 7 单元（`#hud-pos #hud-time #hud-hp #hud-money #hud-siren #hud-heat #hud-speed`） | §6 |
| 打斗 | `punchL/punchR/kick` 触控 + `J/K/L` + 命中星点 | §5 §7 |
| 车流/警察 | Canvas 精灵 + `#hud-siren` + toast | §5 §6 |
| 3 条赛道 | 选赛道卡（星/长度/头奖/最佳/锁定） | §8 |
| 商店升级 | 车库 4 行 + 金币 + 购买按钮 | §8 |
| 结算/奖金 | 结算面板明细行 + 余额 | §8 |
| 存档 | 金币/升级/最佳名的显示 + 重置确认条 | §8 |
| 触控操作 | `#touch` 8 按钮 | §7 |
| 键盘操作 | 标题页底注 + `.btn.is-focus` 焦点 | §8 §3 |
| 暂停 | `#scene-pause` + `#touch .touch-btn[data-act="pause"]` | §7 §8 |

## 11. 允许差异

- 精灵的具体造型/剪影轮廓可变，但必须是块状像素（可辨认出"骑手背面/摩托/车"）、色值必须来自 §2、比例必须落在 `playerBox` 内、玩家与对手可区分（玩家车壳 `gold`、夹克 `red`）。
- 远景剪影/道具的摆放由段号确定性生成，具体形状自由；数量不得少于：每 9 段 1 个路边道具、每 6 段 1 个路外障碍、每 120 段 1 个主题变化的明显地标（如棕榈群/牌坊/霓虹门）。
- 面板宽度/坐标允许 ±20px、字号 ±2px、圆角必须为 0；配色错误不可接受。
- 按钮文案可微调，但动作与信息必须保留；键盘提示可换排版。
- 触控按钮在竖屏下允许 ±8px 微调，前提是仍满足 §7 的最小尺寸与 AC-22 的"不遮玩家"。
- 竖屏主要按钮高度可 52–56；横屏为兼容视口，允许等比缩小到 44–64。
- **键盘菜单的初始焦点**：`.btn.is-focus` 的样式（§8：`outline:3px solid var(--gold); outline-offset:2px`）是基线要求；但**不要求**首屏焦点落在哪个按钮上——`select`/`garage`/`result` 的首个可聚焦按钮默认带 `.is-focus`（或首屏无焦点、首次方向键才出现）都算合规，不做 ui-gate 判定项。

## 12. 禁止项（违反即 UI 门 FAIL）

1. 禁 **Canvas/CSS 渐变**（`linear-gradient`/`radial-gradient`/`createLinearGradient`）用于天空、路面、按钮、面板；天空/雾一律色带/阶梯混色。
2. 禁 **毛玻璃**（`backdrop-filter`、`filter: blur`）、禁半透明模糊叠层。
3. 禁 **圆角**（`border-radius` 非 0）、禁大圆角卡片、禁胶囊按钮、禁圆形头像。
4. 禁 **柔和阴影/发光**（`box-shadow` 只能硬边 offset、`text-shadow` 只能 offset 无 blur）。
5. 禁 **外部图片/字体/图标/音频**（`<img>`、`url(...)` 外链、Google Fonts、iconfont、`<audio>`、`.mp3/.wav/.ogg`、CSS 背景图）。
6. 禁现代扁平/极简风：白底、大片留白、细线图标、无边框卡片。
7. 禁 emoji 作为主图标或装饰（触控按钮只用文字/Unicode 几何符号 `◀ ▶ Ⅱ`）。
8. 禁 `innerHTML` 拼接动态数据（统一 `textContent`）；禁把玩法数值写进 UI 文案（保持与 GAME_DESIGN 一致，改数值先改规范）。
9. HUD 字号层级以 §3/§6 为准（桌面：标签/单位 11、名次值 24、速度值 28、其它值 22；竖屏：标签/单位/耐久数字 10、所有值 18），**不得再新增其它字号档**；禁标签换行/截断/溢出；禁触控按钮 < 44×44；禁触控区压住玩家摩托（竖屏 `#touch` 上沿 640 必须 > `playerBox` 底边 597）。
10. 禁复制 Road Rash 的 logo、角色、赛道名、原版像素/截图；禁出现"Road Rash"字样作为本作标题（副标可用 `ROAD RASH · 16-BIT STREET RACING` 作风格致敬）。
11. 禁加载动画/骨架屏/前端路由/滚动条外观改造；页面不得出现横向滚动条（`overflowX=false`）。

## 13. 对照验收要点（ui-gate 逐项核对）

- **A1 构图**：1280×720 截图里 horizon 在 y≈302（±6）、玩家骑手在底部居中（`playerBox` 区域）、天空 5 段色带、远景色带可见、路面从灭点向下铺满（近处路宽 ≥ 屏宽）。
- **A2 HUD**：7 个单元 id 全部存在、按 §6 条件显隐、不截断、颜色为 §6 指定；耐久条宽度随 hp 变化；数字使用等宽数字；无毛玻璃/圆角。
- **A3 触控**：390×844 截图里 8 个按钮（含 `pause`）可见、≥44×44、不遮玩家（玩家底边 597 < 触控上沿 640）、不溢出；无 HUD 内暂停按钮。
- **A4 界面**：标题/选赛道/车库/结算/暂停 5 个状态截图（桌面+竖屏各 1）面板不溢出、按钮可辨、卡片锁定态正确、结算数字与 GAME_DESIGN §7 一致。
- **A5 像素感**：精灵块状无抗锯齿、颜色来自色板、无渐变/圆角/柔光/外链资源（grep 校验）。
