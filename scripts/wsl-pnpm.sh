#!/usr/bin/env bash
set -euo pipefail

export PATH="/home/hy/.nvm/versions/node/v22.22.3/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
export WUXIA_VITE_CACHE_DIR="/tmp/wuxia-mud-vite-cache"

node_ver="$(node -v)"
if [[ "$node_ver" != "v22.22.3" ]]; then
  echo "[wsl-pnpm] expected node v22.22.3, got ${node_ver}" >&2
  exit 1
fi

if ! command -v pnpm >/dev/null 2>&1; then
  echo "[wsl-pnpm] pnpm not found in /home/hy/.nvm/versions/node/v22.22.3/bin; activate pnpm@10.34.10 via corepack first." >&2
  exit 1
fi

pnpm_ver="$(pnpm -v)"
if [[ "$pnpm_ver" != "10.34.10" ]]; then
  echo "[wsl-pnpm] expected pnpm 10.34.10, got ${pnpm_ver}" >&2
  exit 1
fi

cd /mnt/d/projects/wuxia-mud
exec pnpm "$@"
