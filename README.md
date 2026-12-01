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
