#!/bin/sh
set -eu

ROOT="$(cd -- "$(dirname -- "$0")" && pwd)"

install -m 755 "$ROOT/files/usr/bin/uhttpd-watchdog" /usr/bin/uhttpd-watchdog
install -m 755 "$ROOT/files/etc/init.d/uhttpd-watchdog" /etc/init.d/uhttpd-watchdog

/etc/init.d/uhttpd-watchdog enable
/etc/init.d/uhttpd-watchdog restart 2>/dev/null || /etc/init.d/uhttpd-watchdog start

echo "uhttpd-watchdog installed"
