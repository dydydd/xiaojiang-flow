# uhttpd 看门狗（可选）

部分厂商固件的 uhttpd 在长时间运行后会耗尽连接槽或事件循环卡死，
表现为：

- `ping` 正常、SSH 正常
- `443` 可能仍能访问，`80` 超时
- uhttpd 进程存在，但 `/proc/<pid>/fd` 数量接近或超过 `max_connections`
- `netstat -lnt` 中 80 端口 `Recv-Q` 堆积

本目录提供一个不依赖额外软件的健康检查看门狗，并附带一组更宽松的
uhttpd 上限配置。

## 安装

在路由器上执行：

```sh
sh install.sh
sh tune-uhttpd.sh
```

`tune-uhttpd.sh` 会设置：

| 选项 | 值 |
| --- | --- |
| `max_connections` | `512` |
| `max_requests` | `20` |
| `script_timeout` | `30` |

重启 uhttpd 会使当前 LuCI 登录会话失效，但不影响拨号、Wi-Fi 或已建立的网络连接。

## 检查

```sh
ps | grep uhttpd-watchdog
logread -e uhttpd-watchdog
```

默认每 30 秒检查一次本地静态资源；连续 2 次失败，或 fd 数达到 400 时，
自动执行 `/etc/init.d/uhttpd restart`。

可通过环境变量调整（需修改 init 脚本中的 `procd_set_param command`）：

- `UHTTPD_WATCHDOG_INTERVAL`：检查间隔，默认 `30`
- `UHTTPD_WATCHDOG_FAILS`：连续失败次数，默认 `2`
- `UHTTPD_WATCHDOG_FD_LIMIT`：fd 阈值，默认 `400`
- `UHTTPD_WATCHDOG_URL`：健康检查 URL

## 卸载

```sh
sh uninstall.sh
```

uhttpd 的上限配置不会被自动还原，可用 `uci set` 手动改回。
