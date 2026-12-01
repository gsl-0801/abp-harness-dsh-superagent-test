This is by an automated agent, not a human.

## 这次做了什么

新增一个「颜色记忆」小游戏，单个 `index.html`，纯原生 HTML/CSS/JavaScript，没有任何依赖或构建步骤，**双击用浏览器打开就能玩**。

玩法按要求实现：

- 每轮依次亮起彩色方块，按相同顺序点击即可过关
- 第一轮 3 个，之后每轮多 1 个（难度递增），并保留已出现的序列
- 亮起期间棋盘锁定，防止抢点；轮到时棋盘中央浮出「轮到你了」提示，状态栏显示已点进度
- **点错就显示本轮得分**（本轮通过之前累积的分数），并出现「重新开始」
- 4 色 2×2 简洁棋盘，卡片式浅色界面，手机/桌面自适应，支持系统「减少动效」

## 界面一览

所有截图均由脚本在本机 Chrome 中实际打开 `index.html` 后截取（`evidence/shots/`）。

### 界面状态（基线：页面刚打开；之后的截图是"改后"版本的运行状态）

| 状态 | 桌面 1280×800 | 手机 390×844 |
| --- | --- | --- |
| 刚打开（基线，尚未开始） | ![baseline](https://raw.githubusercontent.com/gsl-0801/abp-harness-dsh-superagent-test/agent/color-memory-game-ef636b8751a2/evidence/shots/before-initial-1280x800.png) | — |
| 亮起序列中 | ![showing](https://raw.githubusercontent.com/gsl-0801/abp-harness-dsh-superagent-test/agent/color-memory-game-ef636b8751a2/evidence/shots/after-round1-showing-1280x800.png) | ![lit](https://raw.githubusercontent.com/gsl-0801/abp-harness-dsh-superagent-test/agent/color-memory-game-ef636b8751a2/evidence/shots/lit-390x844.png) |
| 轮到玩家（第 1 轮） | ![input](https://raw.githubusercontent.com/gsl-0801/abp-harness-dsh-superagent-test/agent/color-memory-game-ef636b8751a2/evidence/shots/after-round1-input-1280x800.png) | ![input-mobile](https://raw.githubusercontent.com/gsl-0801/abp-harness-dsh-superagent-test/agent/color-memory-game-ef636b8751a2/evidence/shots/after-round1-input-390x844.png) |
| 点错 / 显示本轮得分 | ![wrong](https://raw.githubusercontent.com/gsl-0801/abp-harness-dsh-superagent-test/agent/color-memory-game-ef636b8751a2/evidence/shots/after-wrong-click-1280x800.png) | — |
| 已结束（可重新开始） | ![over](https://raw.githubusercontent.com/gsl-0801/abp-harness-dsh-superagent-test/agent/color-memory-game-ef636b8751a2/evidence/shots/after-game-over-1280x800.png) | ![over-mobile](https://raw.githubusercontent.com/gsl-0801/abp-harness-dsh-superagent-test/agent/color-memory-game-ef636b8751a2/evidence/shots/after-game-over-390x844.png) |

## 怎么试

1. 下载分支里的 `index.html`，双击打开
2. 点「开始游戏」，记住亮起顺序，再依次点击
3. 点错 → 看到本轮得分 → 点「重新开始」

## 验证

用本机 Chrome（Puppeteer 驱动，headless）实际打开 `index.html`（`file://`）跑了脚本化检查，**30/30 通过**，另加 21 项布局/亮度检查全部通过：

- 初始状态：4 个方块、按钮为「开始游戏」、棋盘锁定
- 每轮亮起数量 3 → 4 → 5，序列与后续输入一致
- 正确完成一轮：状态提示「正确」、得分累加（3 → 7）、进入下一轮
- 点错：错误方块高亮、状态显示「点错了，本轮得分 N」、随后出现「重新开始」、重开后轮次与得分归零
- 无页面报错；320/390/1280 宽度下无横向溢出，棋盘保持正方形
- 输入阶段棋盘中央出现「轮到你了」浮层，点错后立即隐藏
- 已包含实际截图（桌面 1280×800 与手机 390×844 多状态）

## 说明（请人工确认截图）

本会话使用的模型无法直接查看图片，因此截图由脚本生成、由数值断言（元素尺寸、颜色、透明度、文本、无溢出等）代替肉眼检查。截图位于 `evidence/shots/`，建议合入前扫一眼确认视觉效果符合预期。

## 改动范围

- `index.html`（新文件，游戏本体）
- `evidence/verify.mjs`、`evidence/layout.mjs`、`evidence/shots/*.png`（验证脚本与截图）

没有改动其它文件。