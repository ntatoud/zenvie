#!/bin/sh
# The race tests skip without RACE_DATABASE_URL, so `vp run ready` passes them unseen (ADR 0013).
set -e
docker compose up --wait postgres
cd apps/server
RACE_DATABASE_URL="${RACE_DATABASE_URL:-postgres://zenvie:zenvie@127.0.0.1:54321/zenvie}" exec vp test run race.test "$@"
