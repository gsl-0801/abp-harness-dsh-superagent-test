# abp-harness-dsh-superagent-test

agentcare-test

abc
Native Windows SuperAgent verified.
企业微信接入测试
Github test 10

## 常见启动问题

### 端口被占用

启动时若报错提示端口已被占用（如 `EADDRINUSE`，或中文提示“端口已被占用”“address already in use”），说明该端口已被其他程序使用。

1. 先确认占用端口的进程：
   - Windows PowerShell：`netstat -ano | findstr :3000`，最后一列为进程 PID。
   - macOS / Linux：`lsof -i :3000` 或 `netstat -tulpn | grep 3000`。
2. 结束或改端口，二选一：
   - 结束占用进程：Windows 执行 `taskkill /PID <PID> /F`；macOS / Linux 执行 `kill -9 <PID>`。结束前请确认该进程确实是可关闭的程序。
   - 改用其他端口启动，例如以 `3000` 以外的端口启动，具体命令以项目实际支持的方式为准。
3. 若使用 `pnpm start`，请以终端打印的访问地址为准；改端口后访问地址也会随之变化。

### 依赖安装失败

`pnpm install` 失败时，按报错类型排查：

- **网络或依赖源超时（如 `ETIMEDOUT`、`ECONNRESET`）**：检查网络与代理设置，可更换依赖源后重试，例如 `pnpm config set registry https://registry.npmmirror.com`，再执行 `pnpm install`。
- **权限错误（如 `EACCES`、`EPERM`）**：不要在系统目录下安装；确认仓库目录有读写权限，关闭占用 `node_modules` 目录的程序后重试。
- **版本冲突或锁文件不一致（如 `ERR_PNPM_*`）**：先执行 `pnpm store prune`，删除 `node_modules` 与锁文件后重新 `pnpm install`，并确认 Node.js 与 pnpm 版本（参考 `pnpm --version`、`node --version`）。
- **仍无法解决**：保留完整报错输出，连同操作系统、Node.js 与 pnpm 版本一并反馈。
