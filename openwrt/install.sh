#!/bin/sh
set -e

ROOT="$(cd "$(dirname "$0")" && pwd)/files"

install -d /etc/config
install -d /etc/init.d
install -d /usr/bin
install -d /usr/share/rpcd/ucode
install -d /usr/share/rpcd/acl.d
install -d /usr/share/luci/menu.d
install -d /www/luci-static/resources/view/status/include
install -d /www/luci-static/resources/view/xiaojiang

[ -f /etc/config/xiaojiang ] || install -m 644 "$ROOT/etc/config/xiaojiang" /etc/config/xiaojiang

if ! uci -q get xiaojiang.main.range >/dev/null 2>&1; then
	uci set xiaojiang.main.range='7'
fi
uci -q delete xiaojiang.main.days
uci commit xiaojiang
chmod 600 /etc/config/xiaojiang

install -m 755 "$ROOT/etc/init.d/xiaojiang" /etc/init.d/xiaojiang
install -m 755 "$ROOT/usr/bin/xj-flow" /usr/bin/xj-flow
install -m 644 "$ROOT/usr/share/rpcd/ucode/xiaojiang.uc" /usr/share/rpcd/ucode/xiaojiang.uc
install -m 644 "$ROOT/usr/share/rpcd/acl.d/luci-app-xiaojiang.json" /usr/share/rpcd/acl.d/luci-app-xiaojiang.json
install -m 644 "$ROOT/usr/share/luci/menu.d/luci-app-xiaojiang.json" /usr/share/luci/menu.d/luci-app-xiaojiang.json
install -m 644 "$ROOT/www/luci-static/resources/view/status/include/99_xiaojiang.js" /www/luci-static/resources/view/status/include/99_xiaojiang.js
install -m 644 "$ROOT/www/luci-static/resources/view/xiaojiang/overview.js" /www/luci-static/resources/view/xiaojiang/overview.js
install -m 644 "$ROOT/www/luci-static/resources/view/xiaojiang/widget.js" /www/luci-static/resources/view/xiaojiang/widget.js

HOME_JS=/www/luci-static/resources/view/mu300/home.js
HOME_XJ=/www/luci-static/resources/view/mu300/home_xj.js
MENU=/usr/share/luci/menu.d/luci-app-mu300.json

if [ -f "$HOME_JS.orig-xiaojiang" ]; then
	cp "$HOME_JS.orig-xiaojiang" "$HOME_JS"
	rm -f "$HOME_JS.orig-xiaojiang"
fi

if [ -f "$HOME_JS" ]; then
	cp "$HOME_JS" "$HOME_XJ"
	sed -i "s/^\t\treturn root;\$/\t\tL.require('view.xiaojiang.widget').then(function(XJ) { XJ.mount(root); });\n\t\treturn root;/" "$HOME_XJ"
fi

if [ -f "$MENU" ]; then
	[ -f "$MENU.orig-xiaojiang" ] || cp "$MENU" "$MENU.orig-xiaojiang"
	sed -i 's#"path": "mu300/home"#"path": "mu300/home_xj"#' "$MENU"
fi

/etc/init.d/xiaojiang enable
/etc/init.d/rpcd restart

rm -f /tmp/luci-indexcache* 2>/dev/null || true
rm -rf /tmp/luci-modulecache 2>/dev/null || true

/etc/init.d/xiaojiang restart
echo "installed"
