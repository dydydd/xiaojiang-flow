#!/usr/bin/env python3
"""小鲸流量卡查询工具。

通过网站 /app/card/login 登录后用 /app/client/card/get 读取流量。
仅依赖 Python 标准库。
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass, field
from http.cookiejar import CookieJar
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any

DEFAULT_BASE = "http://xj.mywuliankj.cn"
MB_PER_GB = 1024.0
USER_AGENT = (
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) "
    "AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0"
)


class XJError(RuntimeError):
    def __init__(self, message: str, code: int | None = None, payload: dict | None = None):
        super().__init__(message)
        self.code = code
        self.payload = payload or {}


@dataclass
class Flow:
    card: str
    used_mb: float
    remaining_mb: float | None
    total_mb: float | None
    used_gb: float
    remaining_gb: float | None
    total_gb: float | None
    used_percent: float | None
    plan: str | None = None
    state: int | None = None
    expiration_time: str | None = None
    flow_refresh_time: str | None = None
    raw: dict[str, Any] = field(default_factory=dict, repr=False)

    def to_dict(self, include_raw: bool = False) -> dict[str, Any]:
        data = {
            "card": self.card,
            "used_mb": self.used_mb,
            "remaining_mb": self.remaining_mb,
            "total_mb": self.total_mb,
            "used_gb": self.used_gb,
            "remaining_gb": self.remaining_gb,
            "total_gb": self.total_gb,
            "used_percent": self.used_percent,
            "plan": self.plan,
            "state": self.state,
            "expiration_time": self.expiration_time,
            "flow_refresh_time": self.flow_refresh_time,
        }
        if include_raw:
            data["raw"] = self.raw
        return data


def _mb_to_gb(value: float | None) -> float | None:
    return None if value is None else round(value / MB_PER_GB, 3)


class XiaoJingClient:
    """登录并读取小鲸卡信息。

    verify 为登录校验值：手机号后四位，或安全密码的 md5。
    """

    def __init__(self, base: str = DEFAULT_BASE, timeout: float = 20.0):
        self.base = base.rstrip("/")
        self.timeout = timeout
        self._opener = urllib.request.build_opener(
            urllib.request.HTTPCookieProcessor(CookieJar())
        )
        self.card: str | None = None
        self.plan: str | None = None
        self._verify: str | None = None
        self._verify_is_md5 = False
        self._logged_in = False

    # ---- HTTP -----------------------------------------------------------

    def _request(
        self,
        path: str,
        *,
        method: str = "GET",
        data: dict[str, Any] | None = None,
        form: bool = False,
    ) -> dict[str, Any]:
        url = f"{self.base}{path}"
        body: bytes | None = None
        headers = {
            "Accept": "application/json, text/plain, */*",
            "User-Agent": USER_AGENT,
        }

        if data is not None:
            if form or method == "GET":
                query = urllib.parse.urlencode(data)
                if method == "GET":
                    url = f"{url}?{query}"
                else:
                    body = query.encode()
                    headers["Content-Type"] = (
                        "application/x-www-form-urlencoded; charset=UTF-8"
                    )
            else:
                body = json.dumps(data).encode()
                headers["Content-Type"] = "application/json;charset=UTF-8"

        request = urllib.request.Request(url, data=body, headers=headers, method=method)
        try:
            with self._opener.open(request, timeout=self.timeout) as response:
                raw = response.read()
        except urllib.error.HTTPError as exc:
            raw = exc.read()
            if not raw:
                raise XJError(f"HTTP {exc.code}: {exc.reason}") from exc
        except urllib.error.URLError as exc:
            raise XJError(f"网络错误: {exc.reason}") from exc

        try:
            payload = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise XJError(f"接口返回非 JSON: {raw[:200]!r}") from exc

        if payload.get("code") != 0:
            raise XJError(
                str(payload.get("msg") or "接口返回失败"),
                code=payload.get("code"),
                payload=payload,
            )
        return payload

    # ---- 认证 -----------------------------------------------------------

    def login(self, card: str, verify: str, *, verify_is_md5: bool = False) -> dict:
        secret = (
            hashlib.md5(verify.encode()).hexdigest() if verify_is_md5 else verify
        )
        payload = self._request(
            "/app/card/login",
            method="POST",
            data={"card": card, "verify": secret},
            form=True,
        )
        self.card = str(payload.get("data", {}).get("card") or card)
        self.plan = payload.get("data", {}).get("name")
        self._verify = secret
        self._verify_is_md5 = False
        self._logged_in = True
        return payload.get("data", {})

    def _relogin(self) -> None:
        if not self.card or self._verify is None:
            raise XJError("登录已失效，请重新提供卡号和校验码", code=14)
        self.login(self.card, self._verify)

    def _authed(self, path: str, **kwargs: Any) -> dict[str, Any]:
        if not self._logged_in:
            raise XJError("尚未登录", code=14)
        try:
            return self._request(path, **kwargs)
        except XJError as exc:
            if exc.code in (14, 27) and self._verify is not None:
                self._relogin()
                return self._request(path, **kwargs)
            raise

    # ---- 业务接口 -------------------------------------------------------

    def card_info(self) -> dict[str, Any]:
        return self._authed("/app/client/card/get").get("data", {})

    def refresh(self) -> dict[str, Any]:
        """请求上游刷新流量。上游忙时会返回 code 23，不影响读取缓存值。"""
        return self._authed("/app/client/card/refresh")

    def flow(self, *, refresh: bool = False) -> Flow:
        if refresh:
            try:
                self.refresh()
            except XJError as exc:
                print(f"[warn] 刷新流量失败({exc.code}): {exc}", file=sys.stderr)

        info = self.card_info()
        used_mb = float(info.get("used") or 0.0)
        free = info.get("free")
        remaining_mb = None if free is None else float(free)
        total_mb = None if remaining_mb is None else used_mb + remaining_mb
        percent = (
            None if not total_mb else round(used_mb / total_mb * 100, 2)
        )

        return Flow(
            card=str(info.get("card") or self.card or ""),
            used_mb=round(used_mb, 2),
            remaining_mb=None if remaining_mb is None else round(remaining_mb, 2),
            total_mb=None if total_mb is None else round(total_mb, 2),
            used_gb=_mb_to_gb(used_mb),
            remaining_gb=_mb_to_gb(remaining_mb),
            total_gb=_mb_to_gb(total_mb),
            used_percent=percent,
            plan=self.plan,
            state=info.get("state"),
            expiration_time=info.get("expirationTime"),
            flow_refresh_time=info.get("flowRefreshTime"),
            raw=info,
        )


# ---- CLI ----------------------------------------------------------------


def _client_from_args(args: argparse.Namespace) -> XiaoJingClient:
    card = args.card or os.environ.get("XJ_CARD")
    verify = args.verify or os.environ.get("XJ_VERIFY")
    if not card or not verify:
        raise XJError("缺少卡号或校验值，请用 --card/--verify 或 XJ_CARD/XJ_VERIFY 提供")
    client = XiaoJingClient(args.base, args.timeout)
    client.login(card, verify, verify_is_md5=args.password)
    return client


def _print_human(flow: Flow) -> None:
    total = "无限" if flow.total_gb is None else f"{flow.total_gb:.2f} GB"
    remaining = "无限" if flow.remaining_gb is None else f"{flow.remaining_gb:.2f} GB"
    print(f"卡号: {flow.card}" + (f"  套餐: {flow.plan}" if flow.plan else ""))
    print(f"已用流量: {flow.used_gb:.2f} GB ({flow.used_mb:.2f} MB)")
    print(f"剩余流量: {remaining}")
    print(f"总流量:   {total}")
    if flow.used_percent is not None:
        print(f"使用比例: {flow.used_percent:.2f}%")
    if flow.expiration_time:
        print(f"到期时间: {flow.expiration_time}")
    if flow.flow_refresh_time:
        print(f"数据更新: {flow.flow_refresh_time}")


def _cmd_flow(args: argparse.Namespace) -> int:
    client = _client_from_args(args)
    flow = client.flow(refresh=args.refresh)
    if args.json:
        json.dump(flow.to_dict(include_raw=args.raw), sys.stdout, ensure_ascii=False, indent=2)
        print()
    else:
        _print_human(flow)
    return 0


def _cmd_login(args: argparse.Namespace) -> int:
    client = _client_from_args(args)
    print(json.dumps({"card": client.card, "plan": client.plan}, ensure_ascii=False))
    return 0


_cache_lock = threading.Lock()
_cache: dict[str, Any] = {"at": 0.0, "data": None}


def _serve(args: argparse.Namespace) -> int:
    card = args.card or os.environ.get("XJ_CARD")
    verify = args.verify or os.environ.get("XJ_VERIFY")
    if not card or not verify:
        raise XJError("serve 模式需要通过 --card/--verify 或 XJ_CARD/XJ_VERIFY 提供凭据")

    ttl = max(args.cache, 0)

    def current() -> dict[str, Any]:
        with _cache_lock:
            if _cache["data"] is not None and time.time() - _cache["at"] < ttl:
                return _cache["data"]
        client = XiaoJingClient(args.base, args.timeout)
        client.login(card, verify, verify_is_md5=args.password)
        data = client.flow(refresh=args.refresh).to_dict(include_raw=args.raw)
        with _cache_lock:
            _cache["at"] = time.time()
            _cache["data"] = data
        return data

    class Handler(BaseHTTPRequestHandler):
        def _send(self, code: int, payload: dict[str, Any]) -> None:
            raw = json.dumps(payload, ensure_ascii=False).encode()
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(raw)

        def do_GET(self) -> None:  # noqa: N802
            path = urllib.parse.urlparse(self.path).path.rstrip("/") or "/"
            if path in ("/", "/flow", "/api/flow"):
                try:
                    self._send(200, {"ok": True, "data": current()})
                except XJError as exc:
                    self._send(502, {"ok": False, "error": str(exc), "code": exc.code})
            elif path == "/health":
                self._send(200, {"ok": True})
            else:
                self._send(404, {"ok": False, "error": "not found"})

        def log_message(self, fmt: str, *values: Any) -> None:
            print(f"[http] {self.address_string()} {fmt % values}", file=sys.stderr)

    server = ThreadingHTTPServer((args.host, args.port), Handler)
    print(f"监听 http://{args.host}:{args.port}/flow  (Ctrl+C 退出)", file=sys.stderr)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


def _add_common(parser: argparse.ArgumentParser, *, sub: bool = False) -> None:
    """sub=True 时使用 SUPPRESS，避免子命令的默认值覆盖全局参数。"""

    def default(value: Any) -> Any:
        return argparse.SUPPRESS if sub else value

    parser.add_argument("--base", default=default(os.environ.get("XJ_BASE", DEFAULT_BASE)))
    parser.add_argument("--timeout", type=float, default=default(20.0))
    parser.add_argument("--card", default=default(None), help="卡号，或环境变量 XJ_CARD")
    parser.add_argument(
        "--verify", default=default(None), help="手机号后四位，或环境变量 XJ_VERIFY"
    )
    parser.add_argument(
        "--password",
        action="store_true",
        default=default(False),
        help="把 --verify 当作安全密码并做 md5",
    )


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="小鲸流量卡查询")
    _add_common(parser)

    sub = parser.add_subparsers(dest="command")

    flow = sub.add_parser("flow", help="查询流量（默认命令）")
    _add_common(flow, sub=True)
    flow.add_argument("--json", action="store_true", help="输出 JSON")
    flow.add_argument("--raw", action="store_true", help="JSON 中包含原始字段")
    flow.add_argument("--refresh", action="store_true", help="先请求上游刷新流量")
    flow.set_defaults(func=_cmd_flow)

    login = sub.add_parser("login", help="仅测试登录")
    _add_common(login, sub=True)
    login.set_defaults(func=_cmd_login)

    serve = sub.add_parser("serve", help="启动 HTTP JSON 接口")
    _add_common(serve, sub=True)
    serve.add_argument("--host", default="127.0.0.1")
    serve.add_argument("--port", type=int, default=8787)
    serve.add_argument("--cache", type=float, default=60.0, help="结果缓存秒数")
    serve.add_argument("--json", action="store_true", help=argparse.SUPPRESS)
    serve.add_argument("--raw", action="store_true")
    serve.add_argument("--refresh", action="store_true")
    serve.set_defaults(func=_serve)

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    if not getattr(args, "func", None):
        args.command = "flow"
        args.json = False
        args.raw = False
        args.refresh = False
        args.func = _cmd_flow
    try:
        return args.func(args)
    except XJError as exc:
        print(f"错误: {exc}" + (f" (code={exc.code})" if exc.code else ""), file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        return 130


if __name__ == "__main__":
    raise SystemExit(main())
