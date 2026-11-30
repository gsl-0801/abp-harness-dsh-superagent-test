# abp-harness-dsh-superagent-test

agentcare-test

abc
Native Windows SuperAgent verified.
企业微信接入测试
Github test 10

## 测试示例命令

```bash
pnpm test
```

在仓库根目录执行上述命令，即可运行项目的测试。

完整说明：

- **运行位置**：在仓库根目录执行，需先按“快速开始”完成 `pnpm install`，确保依赖已安装。
- **命令含义**：`pnpm test` 会调用 `package.json` 中 `scripts.test` 配置的测试脚本。若该脚本未配置，请先确认仓库中已存在测试脚本，再执行此命令。
- **预期输出**：测试全部通过时，命令以退出码 `0` 结束，并打印测试通过的数量或汇总结果。
- **判断测试成功**：命令执行完成且退出码为 `0`（例如终端执行 `echo $?`，Windows PowerShell 中执行 `echo $LASTEXITCODE`，输出为 `0`），说明测试全部通过。
- **判断测试失败**：命令以非 `0` 退出码结束，或输出中包含失败的测试用例信息、报错堆栈，则说明存在测试失败，需要根据报错定位并修复。
- **只运行部分测试**：如需只运行某个测试文件，可在命令后追加文件路径，例如 `pnpm test path/to/test-file`，具体参数以项目使用的测试框架为准。