#!/bin/sh
set -eu

uci set uhttpd.main.max_connections='512'
uci set uhttpd.main.max_requests='20'
uci set uhttpd.main.script_timeout='30'
uci commit uhttpd

/etc/init.d/uhttpd restart

echo "uhttpd tuned: max_connections=512 max_requests=20 script_timeout=30"
