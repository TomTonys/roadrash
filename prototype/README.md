# prototype/ — 《暴力摩托》静态高保真原型（ui-prototype）

**不是生产代码**：不接业务逻辑/存档/音效，不含后端；只用于对照 `specs/UI_BASELINE.md` 目审视觉。
生产实现文件在 `/workspace/roadrash/index.html`（由后续任务产出），本目录不参与构建。

## 怎么看

双击 `index.html`，或用 URL 参数（file:// 也能用）：

- `index.html?screen=title` — 标题页（Canvas 海岸公路 + 4 按钮）
- `index.html?screen=race`  — 比赛主画面（canyon 主题 + HUD 7 单元 + 竖屏 8 键触控）
- `index.html?screen=shop`  — 车库 / 商店（4 行升级 + 金币 + 返回）

原型里按 `1 / 2 / 3` 也能切这三个状态；标题按钮可直接跳到 race / shop。
加 `?diag=1` 会把布局量测（HUD 各单元 rect、scroll 溢出、playerBox、触控坐标）写进 `#diag[hidden]`。

## 文件

- `index.html` — 三层结构：`canvas#game` / DOM HUD + 覆盖层 / `#touch`
- `css/style.css` — 色板 CSS 变量、HUD/触控/面板/按钮样式（照 UI_BASELINE §2/§6/§7/§8）
- `js/proto.js` — Canvas 绘制：5 段天空色带、2 层远景剪影、透视公路、24×36 像素骑手、车流、道具
- `shots/` — 3 状态 × 2 视口截图（1280×720 / 390×844）

## 哪些是占位

HUD 数值、金币、升级等级、对手/车流/道具的位置与距离都是写死的演示常量；
树/山/车/骑手造型按 §5 网格手绘（允许差异内），真实实现由玩法状态驱动。
