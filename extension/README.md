# 小鲸流量助手（Chrome 扩展）

在 `xj.mywuliankj.cn` 的 H5 页面右下角显示已用流量 / 总量 / 剩余，每 60 秒自动刷新。
Manifest V3，兼容 Chrome / Edge。

## 安装

1. 打开 `chrome://extensions`（Edge 为 `edge://extensions`）。
2. 开启右上角「开发者模式」。
3. 点「加载已解压的扩展程序」，选择本目录 `extension/`。
4. 打开并登录 `http://xj.mywuliankj.cn/wap/pages/home/home`，右下角会出现浮窗。

浮窗依赖页面已有的登录 Cookie，所以需要先在网站里正常登录。未登录时会提示「去登录」。

也可以直接安装 Release 中的 `xiaojiang-extension.zip`（解压后加载）。

## 行为

- 读取 `GET /app/client/card/get` 的 `used`、`free`（单位 MB）。
- 总量 = `used + free`，页面上按 `/1024` 显示为 GB。
- 拖动标题栏可移动位置，位置和收起状态会记住。

## 隐私

- 不读取、不保存账号密码。
- 仅请求 `xj.mywuliankj.cn` 的 `/app/client/card/get`。
- 位置与收起状态保存在 `chrome.storage.local`。
