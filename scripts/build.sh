#!/bin/sh
set -eu

ROOT=$(cd -- "$(dirname -- "$0")/.." && pwd)
DIST=${DIST:-"$ROOT/dist"}

rm -rf "$DIST"
mkdir -p "$DIST"

tar -C "$ROOT/openwrt" \
	--sort=name \
	--mtime='UTC 2026-01-01' \
	--owner=0 \
	--group=0 \
	--numeric-owner \
	-czf "$DIST/xiaojiang-openwrt.tar.gz" .

python3 - "$ROOT/extension" "$DIST/xiaojiang-extension.zip" <<'PY'
import os
import sys
import zipfile

source, target = sys.argv[1], sys.argv[2]

with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as archive:
    for root, dirs, files in os.walk(source):
        dirs.sort()
        for name in sorted(files):
            path = os.path.join(root, name)
            archive.write(path, os.path.relpath(path, source))
PY

python3 - "$DIST" <<'PY'
import hashlib
import os
import sys

dist = sys.argv[1]
names = ["xiaojiang-openwrt.tar.gz", "xiaojiang-extension.zip"]

with open(os.path.join(dist, "SHA256SUMS"), "w", encoding="utf-8") as out:
    for name in names:
        path = os.path.join(dist, name)
        digest = hashlib.sha256()
        with open(path, "rb") as handle:
            for chunk in iter(lambda: handle.read(1024 * 1024), b""):
                digest.update(chunk)
        out.write(f"{digest.hexdigest()}  {name}\n")
PY

echo "Built:"
ls -lh "$DIST"
cat "$DIST/SHA256SUMS"
