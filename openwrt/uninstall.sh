#!/bin/sh

/etc/init.d/xiaojiang stop 2>/dev/null || true
/etc/init.d/xiaojiang disable 2>/dev/null || true

rm -f /etc/init.d/xiaojiang
rm -f /usr/bin/xj-flow
rm -f /usr/share/rpcd/ucode/xiaojiang.uc
rm -f /usr/share/rpcd/acl.d/luci-app-xiaojiang.json
rm -f /usr/share/luci/menu.d/luci-app-xiaojiang.json
rm -f /www/luci-static/resources/view/status/include/99_xiaojiang.js
rm -f /www/luci-static/resources/view/xiaojiang/overview.js
rm -f /www/luci-static/resources/view/xiaojiang/widget.js
rmdir /www/luci-static/resources/view/xiaojiang 2>/dev/null || true
rm -f /tmp/xj-flow.json /tmp/xj-flow-session

HOME_JS=/www/luci-static/resources/view/mu300/home.js
HOME_XJ=/www/luci-static/resources/view/mu300/home_xj.js
MENU=/usr/share/luci/menu.d/luci-app-mu300.json

if [ -f "$MENU.orig-xiaojiang" ]; then
	mv "$MENU.orig-xiaojiang" "$MENU"
fi

rm -f "$HOME_XJ"

if [ -f "$HOME_JS.orig-xiaojiang" ]; then
	mv "$HOME_JS.orig-xiaojiang" "$HOME_JS"
fi

/etc/init.d/rpcd restart
rm -f /tmp/luci-indexcache* 2>/dev/null || true
rm -rf /tmp/luci-modulecache 2>/dev/null || true

echo "uninstalled (config /etc/config/xiaojiang kept)"
