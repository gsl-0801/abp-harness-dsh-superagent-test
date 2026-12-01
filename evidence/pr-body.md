This is by an automated agent, not a human.

## 这次做了什么

新增一个「色彩序列挑战」小游戏（原「颜色记忆」，按反馈改名），单个 `index.html`，纯原生 HTML/CSS/JavaScript，没有任何依赖或构建步骤，**双击用浏览器打开就能玩**。

玩法按要求实现：

- 每轮依次亮起彩色方块，按相同顺序点击即可过关
- 第一轮 3 个，之后每轮多 1 个（难度递增），并保留已出现的序列
- 亮起期间棋盘锁定，防止抢点；轮到时棋盘中央浮出「轮到你了」提示，状态栏显示已点进度
- **点错就显示本轮得分**（本轮通过之前累积的分数），并出现「重新开始」
- **最高分记录**：每次结束与历史最高分比较，超过则更新并提示「新纪录！」；记录存在 `localStorage`，刷新页面后仍在
- **「清除最高分」按钮**：一键清空记录（无记录时置灰不可点）
- 4 色 2×2 简洁棋盘，卡片式浅色界面，手机/桌面自适应，支持系统「减少动效」

## 界面一览

所有截图均由脚本在本机 Chrome 中实际打开 `index.html` 后截取（`evidence/shots/`）：

| 状态 | 桌面 1280×800 | 手机 390×844 |
| --- | --- | --- |
| 刚打开（尚无最高分） | ![initial](https://raw.githubusercontent.com/gsl-0801/abp-harness-dsh-superagent-test/agent/color-memory-game-ef636b8751a2/evidence/shots/before-initial-1280x800.png) | — |
| 亮起序列中 | ![showing](https://raw.githubusercontent.com/gsl-0801/abp-harness-dsh-superagent-test/agent/color-memory-game-ef636b8751a2/evidence/shots/after-round1-showing-1280x800.png) | ![lit](https://raw.githubusercontent.com/gsl-0801/abp-harness-dsh-superagent-test/agent/color-memory-game-ef636b8751a2/evidence/shots/lit-390x844.png) |
| 轮到玩家（第 1 轮） | ![input](https://raw.githubusercontent.com/gsl-0801/abp-harness-dsh-superagent-test/agent/color-memory-game-ef636b8751a2/evidence/shots/after-round1-input-1280x800.png) | — |
| 点错 / 显示本轮得分 | ![wrong](https://raw.githubusercontent.com/gsl-0801/abp-harness-dsh-superagent-test/agent/color-memory-game-ef636b8751a2/evidence/shots/after-wrong-click-1280x800.png) | — |
| 已结束（可重新开始） | ![over](https://raw.githubusercontent.com/gsl-0801/abp-harness-dsh-superagent-test/agent/color-memory-game-ef636b8751a2/evidence/shots/after-game-over-1280x800.png) | — |
| 通过一轮 | ![cleared](https://raw.githubusercontent.com/gsl-0801/abp-harness-dsh-superagent-test/agent/color-memory-game-ef636b8751a2/evidence/shots/after-round1-cleared-1280x800.png) | ![cleared-mobile](https://raw.githubusercontent.com/gsl-0801/abp-harness-dsh-superagent-test/agent/color-memory-game-ef636b8751a2/evidence/shots/after-round2-cleared-390x844.png) |
| 结束并刷新最高分 | ![best](https://raw.githubusercontent.com/gsl-0801/abp-harness-dsh-superagent-test/agent/color-memory-game-ef636b8751a2/evidence/shots/after-game-over-best-1280x800.png) | ![best-mobile](https://raw.githubusercontent.com/gsl-0801/abp-harness-dsh-superagent-test/agent/color-memory-game-ef636b8751a2/evidence/shots/after-best-record-390x844.png) |
| 清除最高分之后 | ![cleared-best](https://raw.githubusercontent.com/gsl-0801/abp-harness-dsh-superagent-test/agent/color-memory-game-ef636b8751a2/evidence/shots/after-clear-best-1280x800.png) | — |

## 怎么试

1. 下载分支里的 `index.html`，双击打开
2. 点「开始游戏」，记住亮起顺序，再依次点击
3. 点错 → 看到本轮得分 → 点「重新开始」，结束后看看「最高分」是否更新
4. 刷新页面 → 最高分仍在；点「清除最高分」→ 归为 `--`，再刷新仍是 `--`

## 验证

用本机 Chrome（Puppeteer 驱动，headless）实际打开 `index.html`（`file://`）逐项操作，`evidence/verify.mjs` 跑 **45/45 项检查通过**（连续两次运行均通过），`evidence/layout.mjs` 的 320/390/1280 三档布局与亮度检查也全部通过：

- 初始状态：4 个方块、「开始游戏」、棋盘锁定、最高分为 `--`、清除按钮置灰
- 每轮亮起数量 3 → 4 → 5，新一轮保留原有序列；输入阶段无残留亮起的方块
- 正确点击推进进度、整轮通过后得分累加（3 → 7）
- 点错：错误方块高亮、显示「本轮得分」、随后出现「重新开始」
- 最高分：0 分不产生记录；7 分写入并提示「新纪录！」；之后 0 分不覆盖 7 分；刷新后仍为 7
- 清除：点「清除最高分」后显示 `--`、`localStorage` 键被移除、刷新后仍为 `--`
- 无页面报错；320/390/1280 宽度下无横向溢出，棋盘保持正方形，新增的最高分行不撑破卡片

过程中还修正了一个实际缺陷：点击反馈的 160ms 计时器原来在重新开始后仍会触发，可能把新一局的方块点亮成「残留闪烁」，现在改为独立计时并在重启/换轮时取消。

## 说明

本会话使用的模型无法直接查看图片，截图由脚本生成，并用数值断言（元素尺寸、位置、颜色、透明度、文本、存储值、无溢出等）代替肉眼检查。截图见 `evidence/shots/`，可对照上表确认视觉效果。

## 改动范围

- `index.html`（游戏本体）
- `evidence/verify.mjs`、`evidence/layout.mjs`、`evidence/shots/*.png`（验证脚本与截图）