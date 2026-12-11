#!/bin/sh

/etc/init.d/uhttpd-watchdog stop 2>/dev/null || true
/etc/init.d/uhttpd-watchdog disable 2>/dev/null || true

rm -f /etc/init.d/uhttpd-watchdog
rm -f /usr/bin/uhttpd-watchdog

echo "uhttpd-watchdog uninstalled"
