#!/bin/sh
# Points a git worktree at a Postgres database of its own, created and seeded on first use,
# through its .env. A database shared by worktrees holds the migrations of other branches:
# it skips a migration whose number another branch applied, and the app fails on the new
# column. The main checkout keeps the database of .env.example.
set -eu
[ "$(git rev-parse --git-dir)" = "$(git rev-parse --git-common-dir)" ] && exit 0
root=$(git rev-parse --show-toplevel)
env_file="$root/.env"
[ -e "$env_file" ] || cp "$root/.env.example" "$env_file"
if [ -L "$env_file" ]; then
  cp "$env_file" "$env_file.copy" && mv "$env_file.copy" "$env_file"
fi
name="zenvie_$(basename "$root" | tr -c 'a-zA-Z0-9\n' '_' | tr 'A-Z' 'a-z' | cut -c1-50)"
url="postgres://zenvie:zenvie@127.0.0.1:54321/$name"
compose="docker compose -f $root/compose.yaml"
$compose up --wait postgres
sql() { $compose exec -T postgres psql -U zenvie -d zenvie -v ON_ERROR_STOP=1 -qtAc "$1"; }
if [ -z "$(sql "SELECT 1 FROM pg_database WHERE datname = '$name'")" ]; then
  sql "CREATE DATABASE $name"
  DATABASE_URL="$url" node "$root/apps/server/src/seed-main.ts"
fi
if grep -q '^DATABASE_URL=' "$env_file"; then
  sed -i.bak "s#^DATABASE_URL=.*#DATABASE_URL=$url#" "$env_file" && rm "$env_file.bak"
else
  printf 'DATABASE_URL=%s\n' "$url" >> "$env_file"
fi
