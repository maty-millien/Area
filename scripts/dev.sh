#!/usr/bin/env bash
set -u
cd "$(dirname "$0")/.." || exit 1

db=area-db
if [ -f .env ]; then
  set -a
  . ./.env
  set +a
fi
export DATABASE_URL=postgres://postgres:area@localhost:5432/postgres
export BETTER_AUTH_URL=http://localhost:8080
export BETTER_AUTH_SECRET=${BETTER_AUTH_SECRET:-$(openssl rand -base64 32)}
export CONNECTIONS_KEY=${CONNECTIONS_KEY:-$(openssl rand -base64 32)}
export EXPO_PUBLIC_API_URL=${EXPO_PUBLIC_API_URL:-http://localhost:8080}

stop() {
  trap - EXIT INT TERM HUP
  jobs -p | xargs kill 2>/dev/null
  wait
  docker rm -f "$db" >/dev/null 2>&1
  exit
}
trap stop EXIT INT TERM HUP

docker rm -f "$db" >/dev/null 2>&1
docker run --rm --name "$db" -p 5432:5432 -e POSTGRES_PASSWORD=area \
  -v "$db:/var/lib/postgresql" postgres:19 >/dev/null 2>&1 &
postgres=$!
echo "Starting PostgreSQL on localhost:5432"
until docker exec "$db" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; do
  if ! kill -0 "$postgres" 2>/dev/null; then
    echo "PostgreSQL didn't start: is Docker running and port 5432 free?" >&2
    exit 1
  fi
  sleep 0.5
done

(cd server && exec bun --watch src/index.ts) &
(
  until curl -fs http://localhost:8080/about.json >/dev/null 2>&1; do sleep 1; done
  bun scripts/seed.ts || echo "The demo account couldn't be created" >&2
) &
(cd app && exec node_modules/.bin/expo start) <&0 &
wait $!
