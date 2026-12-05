#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
c="crm-bridge-test-$$"
docker run -d --name "$c" --network none -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17 >/dev/null
trap 'docker rm -f "$c" >/dev/null 2>&1 || true' EXIT
ready=0
for i in {1..90}; do
 if docker exec "$c" psql -h 127.0.0.1 -U postgres -d postgres -Atqc 'select 1' >/dev/null 2>&1;then ready=1;break;fi
 sleep 1
done
test "$ready" = 1
for f in fixture-bootstrap.sql fixture-bridge.sql install-crm-v11.sql fixture-members.sql owner-pilot-snapshot.sql test-bridge.sql owner-workspace-v3.sql test-workspace-v3.sql ../crm-sync-draft/transaction.sql ../crm-sync-draft/test-transaction.sql ../crm-sync-draft/test-paging.sql ../crm-sync-draft/test-load.sql;do
 echo "Running $f"
 docker exec -i "$c" psql -h 127.0.0.1 -X -v ON_ERROR_STOP=1 -U postgres -d postgres < "$f"
done
