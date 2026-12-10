# Security Policy

## 报告问题

请通过 GitHub 仓库的 **Security → Report a vulnerability** 私密报告安全问题，
不要在公开 Issue 中粘贴卡号、手机号后四位、Cookie、抓包响应或路由器配置。

## 凭据处理

- LuCI 插件的账号配置保存在路由器 `/etc/config/xiaojiang`，安装脚本会设置权限 `600`。
- 采集缓存 `/tmp/xj-flow.json` 与会话 `/tmp/xj-flow-session` 仅保存在设备本地。
- 浏览器扩展复用网站登录 Cookie，不读取或保存账号密码。
- Python 工具仅在内存中保存登录会话，除用户主动输出的 JSON 外不会落盘。

## 支持范围

仅维护默认分支上的最新 Release。接口由第三方控制，若上游变更导致功能失效，
请提交 Issue 时附上脱敏后的请求路径与返回码，不要附上完整响应。
