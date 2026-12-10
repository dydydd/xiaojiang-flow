# 小鲸流量卡工具集

[![CI](https://github.com/dydydd/xiaojiang-flow/actions/workflows/ci.yml/badge.svg)](https://github.com/dydydd/xiaojiang-flow/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/dydydd/xiaojiang-flow)](https://github.com/dydydd/xiaojiang-flow/releases)
[![License](https://img.shields.io/github/license/dydydd/xiaojiang-flow)](LICENSE)

非官方的小鲸流量卡（`xj.mywuliankj.cn`）查询工具集，提供三种形态：

- **OpenWrt / LuCI 插件**：在路由器首页看板显示今日用量、已用 / 总量、剩余、进度条，
  以及可切换 7 / 15 / 30 天的每日用量平滑折线图。
- **Chrome / Edge 扩展**：在流量卡 H5 页面右下角显示流量浮窗。
- **Python CLI / HTTP 服务**：命令行查询或暴露本地 JSON 接口，方便接入监控。

> 本项目通过抓包分析网站自身接口实现，**不是官方项目**。请仅用于查询本人账号，
> 并保持合理的刷新频率。

## 功能

| 形态 | 功能 |
| --- | --- |
| LuCI | 首页卡片、总量进度条、7/15/30 天平滑折线图、设置页、60 秒自动采集 |
| 浏览器扩展 | H5 页面浮窗、进度条、拖动位置、收起状态记忆、60 秒刷新 |
| Python | `flow` / `login` / `serve` 子命令，支持 JSON 输出和原始字段 |

OpenWrt 插件首页效果：

- 今日用量：当天 0 点起的上游统计值
- 已用 / 总量 / 剩余：单位 GB
- 进度条：显示已用百分比，75% 变橙、90% 变红
- 折线图：SVG 贝塞尔平滑曲线 + 渐变面积 + 悬停提示
- 天数切换：7 / 15 / 30 天，选择保存在浏览器本地

> 每日用量接口只返回账号已有的历史。套餐刚开始时可能不足 30 天，
> 此时 15 / 30 天视图会显示已有天数，并在卡片底部提示实际上限。

## 快速开始

### OpenWrt 插件

要求：OpenWrt 23.05+ / 24.10+ / 25.x，LuCI 使用 ucode 的 rpcd。
插件本身零额外依赖，使用 ucode socket 直接请求接口。

```sh
# 下载 Release 中的 xiaojiang-openwrt.tar.gz 后，在路由器上执行
tar -C /tmp -xzf xiaojiang-openwrt.tar.gz
sh /tmp/xiaojiang/install.sh

# 配置卡号与校验值
uci set xiaojiang.main.card='YOUR_CARD'
uci set xiaojiang.main.verify='YOUR_VERIFY'
uci set xiaojiang.main.enabled='1'
uci commit xiaojiang
/etc/init.d/xiaojiang restart
```

打开路由器首页即可看到卡片；设置页位于「服务 → 小鲸流量」。
卸载：

```sh
sh /tmp/xiaojiang/uninstall.sh
```

详细说明见 [`openwrt/README.md`](openwrt/README.md)。

### 浏览器扩展

1. 打开 `chrome://extensions`（Edge 为 `edge://extensions`）。
2. 开启「开发者模式」。
3. 选择「加载已解压的扩展程序」，指向本仓库的 `extension/` 目录。
4. 登录 `http://xj.mywuliankj.cn/wap/pages/home/home`，右下角出现浮窗。

扩展复用页面登录 Cookie，不会保存账号密码。详见
[`extension/README.md`](extension/README.md)。

### Python CLI

仅依赖 Python 标准库（Python 3.10+）：

```bash
python3 xj_card.py flow --card YOUR_CARD --verify YOUR_VERIFY
python3 xj_card.py flow --card YOUR_CARD --verify YOUR_VERIFY --json
python3 xj_card.py flow --card YOUR_CARD --verify YOUR_PASSWORD --password

# 本地 HTTP 接口
python3 xj_card.py serve --card YOUR_CARD --verify YOUR_VERIFY --port 8787
curl http://127.0.0.1:8787/flow
```

也支持环境变量：

```bash
export XJ_CARD=YOUR_CARD
export XJ_VERIFY=YOUR_VERIFY
python3 xj_card.py flow --json
```

## 工作原理

站点是同源 H5，接口没有额外签名，登录态为 Cookie
`APPLICATION_SESSION_NAME`（path=`/app`）。

```text
POST /app/card/login          # card + verify（手机号后四位或密码 md5）
GET  /app/client/card/get     # used / free / flowRefreshTime / expirationTime
GET  /app/client/card/daily/dosage/get/list?page=1&size=31&addTime=&endTime=
GET  /app/client/card/refresh # 触发上游刷新（可选）
```

字段说明（流量单位均为 **MB**）：

| 字段 | 含义 |
| --- | --- |
| `used` | 已用流量 |
| `free` | 剩余流量，`null` 表示不限量 |
| `total` | 由 `used + free` 计算 |
| `flowRefreshTime` | 上游数据更新时间 |
| `expirationTime` | 到期时间 |
| `state` | 卡状态 |

每日用量接口返回 `list[].time`（`YYYYMMDD`）和 `list[].used`（MB）。
接口会在账号历史不足时返回较少行数，采集端会原样缓存，由前端按天数切片。

### 返回码

| code | 含义 |
| --- | --- |
| `0` | 成功 |
| `14` | 未登录 / 登录失效 |
| `27` | 会话失效 |
| `23` | 上游忙（刷新接口常见，可忽略并读取缓存） |

## 仓库结构

```text
.
├── extension/                 # Chrome / Edge Manifest V3 扩展
├── openwrt/
│   ├── files/                 # 安装到路由器的文件
│   ├── install.sh             # 安装脚本（幂等）
│   └── uninstall.sh           # 卸载脚本
├── scripts/build.sh           # 构建 Release 产物
├── xj_card.py                 # Python CLI / HTTP 服务
└── .github/workflows/         # CI 与 Release 流水线
```

## 构建

```bash
./scripts/build.sh
```

产物输出到 `dist/`：

- `xiaojiang-openwrt.tar.gz`
- `xiaojiang-extension.zip`
- `SHA256SUMS`

## 发布

推送 `v*` 标签会自动运行 Release 流水线，构建产物并创建 GitHub Release：

```bash
git tag -a v1.0.0 -m "v1.0.0"
git push origin v1.0.0
```

扩展版本号在 `extension/manifest.json`，发布前需与标签版本保持一致。

## 安全与隐私

- 卡号和校验值只保存在路由器本地 `/etc/config/xiaojiang`，安装脚本会将其权限设为 `600`。
- 采集结果缓存在 `/tmp/xj-flow.json`，会话 Cookie 缓存在 `/tmp/xj-flow-session`。
- Python 工具与浏览器扩展不会把凭据上传到第三方。
- 请勿在 Issue 中粘贴卡号、手机号后四位、Cookie 或抓包原始响应。

## 免责声明

本项目与小鲸流量卡运营方无关，仅用于学习抓包与查询本人账号。接口可能随时变化；
由此产生的账号风险、服务中断或数据偏差由使用者自行承担。请遵守网站服务条款。

## License

[MIT](LICENSE)
