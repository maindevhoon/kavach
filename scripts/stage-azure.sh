#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

mkdir -p .azure-build
destination="$(mktemp -d "$PWD/.azure-build/kavach.XXXXXX")"
cp azure/{adapters.js,functions.js,host.json,package.json,package-lock.json} "$destination/"
cp api/service.js "$destination/"
printf '%s\n' "$destination"
