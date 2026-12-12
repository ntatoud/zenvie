#!/bin/sh
# Generates db.gen.ts from a database of its own: the shared dev database also holds
# the migrations of other branches, which would leak their tables into it, and skips
# a migration whose number another branch already applied there.
set -eu
compose="docker compose -f ../../compose.yaml"
$compose up --wait postgres
name="zenvie_gen_$$"
url="postgres://zenvie:zenvie@127.0.0.1:54321/$name"
sql() { $compose exec -T postgres psql -U zenvie -d zenvie -v ON_ERROR_STOP=1 -qc "$1"; }
sql "CREATE DATABASE $name"
trap 'sql "DROP DATABASE IF EXISTS $name WITH (FORCE)"' EXIT
DATABASE_URL="$url" node src/modules/database/lib/migrate-main.ts
kysely-codegen --url "$url"
