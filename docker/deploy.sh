#!/usr/bin/env bash
set -euo pipefail

cd "$HOME/area"
if [[ "$(git branch --show-current)" != main || -n "$(git status --porcelain)" ]]; then
  echo "Deployment requires a clean checkout of main in ~/area." >&2
  exit 1
fi

GIT_TERMINAL_PROMPT=0 git fetch origin main
git merge --ff-only FETCH_HEAD
if [[ "$(git rev-parse HEAD)" != "$(git rev-parse FETCH_HEAD)" ]]; then
  echo "The VM checkout does not match origin/main." >&2
  exit 1
fi

compose=(docker compose --project-name area --env-file .env -f docker-compose.yml -f docker-compose.production.yml)
"${compose[@]}" config --quiet
"${compose[@]}" up --detach --build --wait --wait-timeout 90 db server web
git log -1 --format='Deployed %h %s'
