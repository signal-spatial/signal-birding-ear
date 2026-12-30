#!/usr/bin/env bash
# Shared dependency install for the dev container, Cursor cloud agents, and CI.
# Failures exit non-zero; nothing is swallowed.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${ROOT}"

EXPECTED_NODE="$(tr -d '[:space:]' < "${ROOT}/.nvmrc")"
if [[ -z "${EXPECTED_NODE}" ]]; then
  echo "setup: .nvmrc is empty" >&2
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "setup: node is not on PATH" >&2
  exit 1
fi

ACTUAL_NODE="$(node -v | sed 's/^v//')"
if [[ "${ACTUAL_NODE}" != "${EXPECTED_NODE}" ]]; then
  echo "setup: expected Node.js ${EXPECTED_NODE}, found ${ACTUAL_NODE} ($(command -v node))" >&2
  echo "setup: install the pinned version (nvm install, or scripts/install-node.sh)" >&2
  exit 1
fi

if ! command -v npm >/dev/null 2>&1; then
  echo "setup: npm is not on PATH" >&2
  exit 1
fi

if [[ ! -f package-lock.json ]]; then
  echo "setup: package-lock.json is missing" >&2
  exit 1
fi

echo "setup: Node.js ${ACTUAL_NODE}, npm $(npm -v)"
npm ci
echo "setup: dependencies installed"
