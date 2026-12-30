#!/usr/bin/env bash
# Install the Node.js version pinned in .nvmrc from the official tarball.
# Used by the dev container image and by Cursor cloud agent baseInstall.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERSION="$(tr -d '[:space:]' < "${ROOT}/.nvmrc")"
if [[ -z "${VERSION}" ]]; then
  echo "install-node: .nvmrc is empty" >&2
  exit 1
fi

if command -v node >/dev/null 2>&1; then
  current="$(node -v | sed 's/^v//')"
  if [[ "${current}" == "${VERSION}" ]]; then
    echo "install-node: Node.js ${VERSION} already active"
    node -v
    npm -v
    exit 0
  fi
fi

arch="$(uname -m)"
case "${arch}" in
  x86_64 | amd64)
    node_arch="x64"
    checksum="1866b4e5a0116e006cdffd40c32980429760613406df18fa5e8900efd0a662cd"
    ;;
  aarch64 | arm64)
    node_arch="arm64"
    checksum="445cbe20f8dd106dabd470c81bcb0f7758684dac81dc2b68dffcb8af6de927b5"
    ;;
  *)
    echo "install-node: unsupported architecture: ${arch}" >&2
    exit 1
    ;;
esac

tmpdir="$(mktemp -d)"
trap 'rm -rf "${tmpdir}"' EXIT

tarball="node-v${VERSION}-linux-${node_arch}.tar.gz"
url="https://nodejs.org/dist/v${VERSION}/${tarball}"
echo "install-node: downloading ${url}"
curl -fsSL "${url}" -o "${tmpdir}/${tarball}"
echo "${checksum}  ${tmpdir}/${tarball}" | sha256sum -c -

prefix="/usr/local"
if [[ ! -w "${prefix}" ]]; then
  if command -v sudo >/dev/null 2>&1; then
    sudo tar -xzf "${tmpdir}/${tarball}" -C "${prefix}" --strip-components=1 --no-same-owner
  else
    echo "install-node: ${prefix} is not writable and sudo is unavailable" >&2
    exit 1
  fi
else
  tar -xzf "${tmpdir}/${tarball}" -C "${prefix}" --strip-components=1 --no-same-owner
fi

# Dev container images put nvm's Node ahead of /usr/local/bin.
nvm_current="/usr/local/share/nvm/current"
if [[ -e "${nvm_current}" || -L "${nvm_current}" ]]; then
  nvm_bin="$(readlink -f "${nvm_current}/bin" || true)"
  if [[ -n "${nvm_bin}" && -d "${nvm_bin}" ]]; then
    if [[ -w "${nvm_bin}" ]]; then
      ln -sfn /usr/local/bin/node "${nvm_bin}/node"
      ln -sfn /usr/local/bin/npm "${nvm_bin}/npm"
      ln -sfn /usr/local/bin/npx "${nvm_bin}/npx"
      ln -sfn /usr/local/bin/corepack "${nvm_bin}/corepack"
    elif command -v sudo >/dev/null 2>&1; then
      sudo ln -sfn /usr/local/bin/node "${nvm_bin}/node"
      sudo ln -sfn /usr/local/bin/npm "${nvm_bin}/npm"
      sudo ln -sfn /usr/local/bin/npx "${nvm_bin}/npx"
      sudo ln -sfn /usr/local/bin/corepack "${nvm_bin}/corepack"
    fi
  fi
fi

hash -r
export PATH="/usr/local/bin:${PATH}"

installed="$(node -v | sed 's/^v//')"
if [[ "${installed}" != "${VERSION}" ]]; then
  echo "install-node: expected Node.js ${VERSION}, got ${installed} ($(command -v node))" >&2
  exit 1
fi

echo "install-node: Node.js ${VERSION} ready"
node -v
npm -v
