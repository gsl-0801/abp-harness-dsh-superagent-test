# abp-harness-dsh-superagent-test

agentcare-test

abc
Native Windows SuperAgent verified.
企业微信接入测试
Github test 10

## 本地环境检查

在仓库根目录依次执行以下命令，确认本地环境可用：

```bash
node --version    # 需为当前受维护的 Node.js LTS 版本
pnpm --version    # 需为可正常执行的 pnpm 版本
pnpm install      # 安装依赖，完成后应无报错
```

- 若提示命令不存在，请先安装 Node.js 与 pnpm，并确认已加入 `PATH`；Windows PowerShell 若因执行策略拒绝运行 `pnpm`，可在 `cmd` 中执行。
- `pnpm install` 结束后仓库新增 `node_modules` 依赖目录，工作区应只多出该忽略目录、无其他改动。

环境检查通过后，可运行以下命令验证代码：

```bash
pnpm run typecheck   # 类型检查
pnpm test            # 运行测试
```

- 两条命令均以退出码 `0` 结束表示通过，非 `0` 表示存在类型错误或失败的测试。
- 命令来自 `package.json` 的 `scripts`；若脚本名不同，请以仓库实际配置为准。

### Windows 下使用 PowerShell 执行

Windows 用户请在 PowerShell 中执行上述命令，命令内容与其他终端一致，无需改动：

```powershell
node --version
pnpm --version
pnpm install
pnpm run typecheck
pnpm test
```

- 打开 PowerShell 后先 `cd` 到仓库根目录再执行；若 `node`、`pnpm` 提示无法识别，请确认安装目录已加入 `PATH`，重新打开 PowerShell 后重试。
- 若提示 `因为在此系统上禁止运行脚本`，说明本机 PowerShell 执行策略禁止运行脚本，可在当前窗口执行 `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` 临时放开（仅对本次会话生效），再重试命令。
- 若 PowerShell 仍无法运行 `pnpm`，可改用系统自带的 `cmd` 执行同样命令。
