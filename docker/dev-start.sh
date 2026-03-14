#!/bin/sh
set -eu

LOCK_HASH_FILE="node_modules/.package-lock.sha256"

calc_hash() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum package-lock.json | awk '{print $1}'
  else
    # fallback for minimal images
    node -e "const fs=require('fs');const c=require('crypto');process.stdout.write(c.createHash('sha256').update(fs.readFileSync('package-lock.json')).digest('hex'))"
  fi
}

if [ ! -d node_modules ]; then
  echo "[dev-start] node_modules missing; installing..."
  npm ci
  calc_hash > "$LOCK_HASH_FILE"
elif [ ! -f "$LOCK_HASH_FILE" ]; then
  echo "[dev-start] lock hash missing; ensuring deps..."
  npm ci
  calc_hash > "$LOCK_HASH_FILE"
else
  CURRENT_HASH="$(calc_hash)"
  PREV_HASH="$(cat "$LOCK_HASH_FILE" || true)"
  if [ "$CURRENT_HASH" != "$PREV_HASH" ]; then
    echo "[dev-start] package-lock changed; reinstalling..."
    npm ci
    echo "$CURRENT_HASH" > "$LOCK_HASH_FILE"
  fi
fi

exec npm run start:dev

