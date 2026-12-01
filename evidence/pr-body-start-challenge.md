This is by an automated agent, not a human.

## 这次做了什么

把「色彩序列挑战」的开始按钮文案从「开始游戏」改为「**开始挑战**」，与按钮联动的地方一并更新：

- 按钮初始文案
- 游戏结束点「重新开始」回到待开始时，按钮恢复的文案
- 页面顶部提示文案（点击「开始挑战」），保持与按钮一致

## 界面证据

| 状态 | 桌面 1280×800 | 手机 390×844 |
| --- | --- | --- |
| 待开始（新按钮文案） | ![initial](https://raw.githubusercontent.com/gsl-0801/abp-harness-dsh-superagent-test/agent/color-memory-game-ef636b8751a2-start-challenge/evidence/shots/before-initial-1280x800.png) | — |
| 点错 / 显示本轮得分 | ![wrong](https://raw.githubusercontent.com/gsl-0801/abp-harness-dsh-superagent-test/agent/color-memory-game-ef636b8751a2-start-challenge/evidence/shots/after-wrong-click-1280x800.png) | — |
| 已结束（重新开始） | ![over](https://raw.githubusercontent.com/gsl-0801/abp-harness-dsh-superagent-test/agent/color-memory-game-ef636b8751a2-start-challenge/evidence/shots/after-game-over-1280x800.png) | — |
| 刷新最高分 | ![best](https://raw.githubusercontent.com/gsl-0801/abp-harness-dsh-superagent-test/agent/color-memory-game-ef636b8751a2-start-challenge/evidence/shots/after-game-over-best-1280x800.png) | ![best-mobile](https://raw.githubusercontent.com/gsl-0801/abp-harness-dsh-superagent-test/agent/color-memory-game-ef636b8751a2-start-challenge/evidence/shots/after-best-record-390x844.png) |
| 清除最高分之后 | ![cleared-best](https://raw.githubusercontent.com/gsl-0801/abp-harness-dsh-superagent-test/agent/color-memory-game-ef636b8751a2-start-challenge/evidence/shots/after-clear-best-1280x800.png) | — |

说明：本次是按钮文字改动，上一版（PR #35，已合并）的界面与本版仅按钮文案不同，上表为改动后在真实浏览器中的运行截图；基线为 `main` 上按钮显示「开始游戏」，可直接在合并后的页面复核。

## 验证

`evidence/verify.mjs`（本机 Chrome + Puppeteer，headless，`file://` 打开 `index.html`）**45/45 项通过**，其中「初始按钮文案 = 开始挑战」；`evidence/layout.mjs` 的 320/390/1280 布局检查全部通过；无页面报错。

## 改动范围

- `index.html`（按钮文案 ×2 处、顶部提示 ×1 处）
- `evidence/verify.mjs`、`evidence/shots/*.png`（断言与重新采集的截图）