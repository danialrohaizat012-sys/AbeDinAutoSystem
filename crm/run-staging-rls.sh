#!/usr/bin/env bash
# Disposable local PostgreSQL test only. Never accepts a remote URL or project ID.
set -euo pipefail
cd "$(dirname "$0")"
command -v docker >/dev/null || { echo 'Docker required. No live database contacted.' >&2; exit 2; }
container="abedin-crm-rls-$(date +%s)-$$"
tmp="$(mktemp -d)"
cleanup() { local rc=$?; if [ "$rc" -ne 0 ]; then echo "Test failed (exit $rc)"; docker logs "$container" 2>&1 || true; fi; docker rm -f "$container" >/dev/null 2>&1 || true; rm -rf "$tmp"; }
trap cleanup EXIT
trap 'echo "Error at script line $LINENO"' ERR
docker run -d --name "$container" --network none -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17 >/dev/null
echo 'Waiting for final PostgreSQL server (TCP loopback inside isolated container)'
ready=0
for i in {1..90}; do
  if docker exec "$container" psql -h 127.0.0.1 -X -U postgres -d postgres -Atqc 'select 1' >/dev/null 2>&1; then ready=1; break; fi
  sleep 1
done
if [ "$ready" -ne 1 ]; then echo 'Database did not become ready'; exit 2; fi
echo 'PostgreSQL ready'
run_sql() { echo "Running $1"; docker exec -i "$container" psql -h 127.0.0.1 -X -v ON_ERROR_STOP=1 -U postgres -d postgres < "$1"; }
snapshot() { docker exec "$container" pg_dump -h 127.0.0.1 -U postgres -d postgres --schema=public --schema=auth | sed -E '/^\\(un)?restrict /d'; }
run_sql fixture-bootstrap.sql
run_sql fixture-cross-module-v12.sql
snapshot > "$tmp/before.sql"
run_sql install-crm-v11.sql
run_sql fixture-members.sql
run_sql test-rls-staging.sql
run_sql test-cross-module-v12.sql
snapshot > "$tmp/after.sql"
diff -u "$tmp/before.sql" "$tmp/after.sql"
echo 'PASS original synthetic public and auth schema/data/ACL dump unchanged.'
echo 'Disposable PostgreSQL V11/V12 checks completed. Live Supabase Auth and Data API checks remain required.'
