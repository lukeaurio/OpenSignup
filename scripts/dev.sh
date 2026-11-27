#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'EOF'
Run from the OpenSignup repository root:
  signup setup          Install locked dependencies and create .env.local if absent
  signup db             Start local Postgres with Compose and wait for readiness
  signup migrate        Apply migrations using your existing environment settings
  signup dev            Start Next.js on :3000
  signup worker         Start the reminder worker in a separate terminal
  signup build          Build Next.js and check bundle budgets
  signup check          Run lint, formatting, types, unused-code and unit checks
  signup compose ARGS   Pass arguments to the local Postgres Compose file
  signup docker ARGS    Pass arguments to production Compose (requires configured .env)
  signup help           Show this help

Docker requires a running host daemon. Nothing starts on shell entry.
Use pnpm for this repository; npm is also available in the Nix shell.
EOF
}

command=${1:-help}
if (( $# > 0 )); then shift; fi
case "$command" in
  help|--help|-h) usage; exit 0 ;;
  setup|db|migrate|dev|worker|build|check)
    if (( $# > 0 )); then
      echo "signup $command does not accept arguments; use pnpm directly." >&2
      exit 2
    fi
    ;;
  compose|docker) ;;
  *) usage >&2; exit 2 ;;
esac

if [[ ! -f package.json || ! -f .env.example || ! -f docker-compose.yml ]]; then
  echo "Run signup from the OpenSignup repository root." >&2
  exit 1
fi

case "$command" in
  setup)
    if [[ ! -e .env.local && ! -L .env.local ]]; then
      (
        umask 077
        set -o noclobber
        secret=$(openssl rand -hex 32)
        sed \
          -e "s/^AUTH_SECRET=.*/AUTH_SECRET=$secret/" \
          -e 's/^NEXT_PUBLIC_INSTANCE_NAME=$/NEXT_PUBLIC_INSTANCE_NAME=OpenSignup (local)/' \
          -e 's/^NEXT_PUBLIC_SUPPORT_EMAIL=$/NEXT_PUBLIC_SUPPORT_EMAIL=support@example.com/' \
          -e 's/^NEXT_PUBLIC_GOVERNING_LAW=$/NEXT_PUBLIC_GOVERNING_LAW=local testing only/' \
          .env.example > .env.local
      )
      echo "Created .env.local for local testing only. Existing settings are never overwritten."
    fi
    pnpm install --frozen-lockfile
    ;;
  db) docker compose -f docker-compose.yml up --detach --wait db ;;
  migrate) pnpm db:migrate ;;
  dev) exec pnpm dev ;;
  worker) exec pnpm worker ;;
  build)
    pnpm build
    pnpm budgets
    ;;
  check)
    pnpm lint
    pnpm format:check
    pnpm typecheck
    pnpm knip
    pnpm test
    node --test scripts/container-config.test.mjs scripts/check-release.test.mjs scripts/dev.test.mjs
    ;;
  compose) exec docker compose -f docker-compose.yml "$@" ;;
  docker) exec docker compose -f docker-compose.prod.yml "$@" ;;
esac
