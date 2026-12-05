#!/usr/bin/env bash
# Disposable local PostgreSQL test only. Never accepts a remote URL or project ID.
set -euo pipefail
cd "$(dirname "$0")"
command -v docker >/dev/null || { echo 'Docker required. No live database contacted.' >&2; exit 2; }
container="abedin-crm-rls-$(date +%s)-$$"
docker run -d --name "$container" --network none -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17 >/dev/null
trap 'docker rm -f "$container" >/dev/null 2>&1 || true' EXIT
for i in {1..40}; do if docker exec "$container" pg_isready -U postgres >/dev/null 2>&1; then break; fi; sleep 1; done
docker exec "$container" pg_isready -U postgres >/dev/null
for file in fixture-bootstrap.sql install-crm-v11.sql fixture-members.sql test-rls-staging.sql; do
  docker exec -i "$container" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres < "$file"
done
echo 'Disposable PostgreSQL checks completed. Supabase-specific API and cross-module checks still required.'
