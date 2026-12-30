#!/usr/bin/env bash
# Prepara cloudflare/dist (sin docs/ ni README) y lo publica en Cloudflare Pages.
#   ./publicar.sh --preparar   solo arma la carpeta, no publica
set -euo pipefail
cd "$(dirname "$0")"
rm -rf dist
mkdir dist
cp -r ../index.html ../landing.html ../assets ../css ../js ../vendor _routes.json dist/
if [ "${1:-}" = "--preparar" ]; then echo "Listo: cloudflare/dist"; exit 0; fi
if grep -q PENDIENTE wrangler.toml; then echo "Falta poner el database_id en wrangler.toml" >&2; exit 1; fi
npx wrangler pages deploy --branch main
