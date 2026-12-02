#!/bin/sh
# docker/npx-standin.sh -- installed in the migrator image as /usr/local/bin/npx.
#
# Why it exists: the npm CLI in the node:22-alpine base image bundles cross-spawn 7.0.6
# (CVE-2026-137199, register row D-456), and the image scan fails on it. Neither production
# image needs npm, so the Dockerfile deletes it from both. Every operator command in the
# runbooks is written `migrator npx prisma ...`, and the migrator's CMD is `npx prisma migrate
# deploy`, so the migrator gets this stand-in under the name `npx` and those commands keep
# working unchanged. Prisma also runs its seed command (`npx tsx prisma/seed.ts`) through a
# shell, which finds this file on PATH.
#
# What it does: runs one tool from /app/node_modules/.bin, with that directory first on PATH,
# and hands the remaining arguments over exactly as they came (quoted "$@").
#
# What it never does: download or install anything, touch the network, take flags of its own
# (-y, --yes, -p and the rest of npx's options), or run anything outside /app/node_modules/.bin.
# A missing tool, a name that is not an executable file, a flag, a path in place of a tool name, or no
# argument at all exits 127 with one line on stderr that starts `npx stand-in:`.
set -eu

bin=/app/node_modules/.bin

if [ "$#" -eq 0 ]; then
  echo "npx stand-in: no tool named. Usage: npx <tool> [arguments]; it runs only tools in $bin." >&2
  exit 127
fi

tool=$1

case $tool in
  -*)
    echo "npx stand-in: '$tool' is a flag, and this stand-in takes none. Usage: npx <tool> [arguments]; it never downloads anything." >&2
    exit 127
    ;;
  */*)
    echo "npx stand-in: '$tool' is a path, not a tool name. It runs only tools in $bin." >&2
    exit 127
    ;;
esac

# A regular executable file only: `-x` alone is also true for a directory, and the name may be empty, `.` or `..`.
if [ -z "$tool" ] || [ ! -f "$bin/$tool" ] || [ ! -x "$bin/$tool" ]; then
  echo "npx stand-in: '$tool' is not an installed tool in $bin, and this stand-in never downloads it." >&2
  exit 127
fi

shift
PATH="$bin:$PATH"
export PATH
exec "$bin/$tool" "$@"
