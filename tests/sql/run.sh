#!/usr/bin/env bash
# Prueba la migración en un PostgreSQL local (NO en Supabase).
# Uso: PGHOST=localhost PGPORT=5432 PGUSER=postgres bash tests/sql/run.sh
set -euo pipefail
DB="${TEST_DB:-qr_mascotas_test}"
dropdb --if-exists "$DB"
createdb "$DB"
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f tests/sql/supabase_shim.sql
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/migrations/0001_qr_mascotas.sql 2>/dev/null
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f tests/sql/test_rls_and_rpc.sql 2>&1 | grep -E "OK:|FALLÓ|ERROR|TODAS"
