# 小鲸流量 LuCI 插件

在 OpenWrt LuCI 首页显示小鲸流量卡数据：

- 今日用量
- 已用 / 总量 / 剩余
- 已用占比进度条（75% 橙色、90% 红色）
- 可切换 7 / 15 / 30 天的每日用量平滑折线图
- 「服务 → 小鲸流量」设置页

插件不依赖 `curl`，由 ucode 直接通过 socket 请求接口；采集结果写入
`/tmp/xj-flow.json`，LuCI 通过 `xiaojiang.flow` ubus 方法读取。

<p align="center">
  <img src="../docs/preview.png" alt="LuCI 首页流量卡片" width="900">
</p>

## 兼容性

- OpenWrt 23.05+ / 24.10+ / 25.x
- LuCI（ucode + rpcd 版本）
- 厂商定制首页看板（`view/mu300/home.js`）与标准 LuCI 均可使用

> 厂商定制首页采用“复制 `home.js` 为 `home_xj.js` 再注入”的方式，避免修改原文件，
> 也避免浏览器缓存旧资源。卸载时会还原菜单并删除副本。

## 安装

从 [Releases](https://github.com/dydydd/xiaojiang-flow/releases) 下载
`xiaojiang-openwrt.tar.gz`，上传到路由器后执行：

```sh
tar -C /tmp -xzf xiaojiang-openwrt.tar.gz
sh /tmp/xiaojiang/install.sh
```

然后配置账号：

```sh
uci set xiaojiang.main.card='YOUR_CARD'
uci set xiaojiang.main.verify='YOUR_VERIFY'
uci set xiaojiang.main.enabled='1'
uci set xiaojiang.main.interval='60'
uci commit xiaojiang
/etc/init.d/xiaojiang restart
```

`YOUR_VERIFY` 是手机号后四位；也可以填写安全密码的 MD5。
打开路由器首页并强制刷新即可看到卡片。

也可以直接在「服务 → 小鲸流量」页面填写并保存。

## 配置项

`/etc/config/xiaojiang`：

| 选项 | 默认值 | 说明 |
| --- | --- | --- |
| `enabled` | `0` | 是否启用采集 |
| `card` | 空 | 卡号 |
| `verify` | 空 | 手机号后四位或密码 MD5 |
| `base` | `http://xj.mywuliankj.cn` | 接口地址 |
| `interval` | `60` | 采集间隔（秒） |
| `range` | `7` | 首页默认天数（7 / 15 / 30） |

安装脚本会把配置文件权限设为 `600`。

## 天数与历史

采集脚本一次请求 `size=31`，缓存接口返回的全部记录；首页在本地按
7 / 15 / 30 天切片，切换天数不会重新请求接口。

每日用量接口只返回账号已有的历史。例如套餐刚开始时可能只有 14 天，
此时 30 天视图会显示 14 个点，并在卡片底部提示「接口仅提供 14 天历史」。

## 文件结构

| 路径 | 作用 |
| --- | --- |
| `/usr/bin/xj-flow` | ucode 采集脚本 |
| `/etc/init.d/xiaojiang` | procd 服务，按间隔循环采集 |
| `/usr/share/rpcd/ucode/xiaojiang.uc` | 暴露 `xiaojiang.flow` ubus 方法 |
| `/usr/share/rpcd/acl.d/luci-app-xiaojiang.json` | rpcd 权限 |
| `/usr/share/luci/menu.d/luci-app-xiaojiang.json` | 设置页菜单 |
| `view/xiaojiang/widget.js` | 厂商首页卡片 |
| `view/xiaojiang/overview.js` | 设置页 |
| `view/status/include/99_xiaojiang.js` | 标准状态页卡片 |

## 卸载

```sh
sh /tmp/xiaojiang/uninstall.sh
```

卸载不会删除 `/etc/config/xiaojiang`，方便重装后继续使用。

## 故障排查

```sh
# 手动采集并查看错误
/usr/bin/xj-flow refresh

# 查看缓存
/usr/bin/xj-flow print

# 查看服务状态
logread -e xiaojiang
```

- 首页一直显示「等待首次采集」：检查 `enabled`、`card`、`verify`，并确认路由器能访问接口域名。
- 修改后没有变化：执行 `/etc/init.d/xiaojiang restart` 并强制刷新浏览器。
- 首页卡在「加载视图中」：先禁用浏览器广告拦截扩展，或使用无痕窗口测试。

## License

[MIT](../LICENSE)
