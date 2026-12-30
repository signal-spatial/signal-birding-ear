# Pin the digest of mcr.microsoft.com/devcontainers/javascript-node:26-bookworm
# (also tagged 5.2.7-26-bookworm as of 2026-12-30). The image ships Node 26.13.1;
# scripts/install-node.sh replaces it with the .nvmrc pin (26.15.1).
FROM mcr.microsoft.com/devcontainers/javascript-node:26-bookworm@sha256:001e44cb39fceaafcd8ee3cca2e0005399a78694b26e7682acf9dece827ea7e6

USER root
COPY .nvmrc /tmp/opi-node/.nvmrc
COPY scripts/install-node.sh /tmp/opi-node/scripts/install-node.sh
RUN bash /tmp/opi-node/scripts/install-node.sh \
    && rm -rf /tmp/opi-node
USER node
