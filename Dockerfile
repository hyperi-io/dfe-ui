# Project:   dfe-ui
# File:      Dockerfile
# Purpose:   production container image for dfe-core-ui (Next.js standalone)
#
# License:   BUSL-1.1
# Copyright: (c) 2026 HYPERI PTY LIMITED
#
# docs/build-and-deploy.md covers the three stages.

# Trixie by name, so a new Debian release never moves under the build. Renovate moves both digests.
ARG NODE_IMAGE=node:26-trixie-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e
ARG BASE_IMAGE=ubuntu:26.04@sha256:a8417def3fc37c2d8cf513fe69ef871d415a45a27847779fae461c5047710edd

# The target arch's official image, the source of the runtime's node binary.
FROM ${NODE_IMAGE} AS node

# --- Workspace manifests ---
# The install layer is keyed on these alone, so a source edit leaves it cached.
FROM --platform=$BUILDPLATFORM ${NODE_IMAGE} AS manifests
WORKDIR /src
COPY apps/ apps/
COPY packages/ packages/
RUN mkdir /out && cp --parents apps/*/package.json packages/*/package.json /out/

# --- Builder ---
# Install and build run natively on the build host: yarn install under QEMU dies with EPIPE.
FROM --platform=$BUILDPLATFORM ${NODE_IMAGE} AS builder
WORKDIR /app
# Yarn's global cache sits outside the project, out of reach of the cache mount below.
ENV YARN_ENABLE_GLOBAL_CACHE=0
ENV NEXT_TELEMETRY_DISABLED=1
ENV TURBO_TELEMETRY_DISABLED=1

# node-gyp toolchain for native dependencies, in the builder stage alone.
# Unpinned: Debian removes superseded versions from its archive, so a version pin breaks the build at the next point release.
# hadolint ignore=DL3008
RUN apt-get update && apt-get install -y --no-install-recommends \
      python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

# Node 25 and later ship no corepack. Yarn's version comes from the packageManager pin.
ADD --checksum=sha256:6d6d915f2ff791d251248003ba839842735be525adec278f7058755c51f5ef60 \
    https://registry.npmjs.org/corepack/-/corepack-0.37.0.tgz /tmp/corepack.tgz
RUN npm install -g /tmp/corepack.tgz && rm /tmp/corepack.tgz && corepack enable

COPY package.json yarn.lock .yarnrc.yml turbo.json ./
COPY --from=manifests /out/ ./

# Every published arch's prebuilt packages, so the standalone trace carries each and app_tree keeps the target's.
RUN --mount=type=cache,id=dfe-ui-yarn,target=/app/.yarn/cache,sharing=locked \
    yarn config set supportedArchitectures.cpu --json '["x64","arm64"]' \
    && yarn install --immutable
COPY apps/ apps/
COPY packages/ packages/
# The app's lint-rule tests import repo-root scripts, and `yarn build` type-checks them.
COPY scripts/ scripts/
ENV NEXT_PUBLIC_API_URL=""
# VERSION exists in a publish build alone, and COPY of a missing file fails.
RUN --mount=type=bind,source=.,target=/src \
    if [ -f /src/VERSION ]; then cp /src/VERSION /app/VERSION; fi
RUN yarn build

# --- App tree ---
# The runtime /app, assembled on the build host so nothing here runs emulated.
FROM --platform=$BUILDPLATFORM ${NODE_IMAGE} AS app_tree
WORKDIR /app

# The standalone output leaves out .next/static and public/, so both are copied beside it.
COPY --from=builder /app/apps/dfe-core-ui/.next/standalone ./
COPY --from=builder /app/apps/dfe-core-ui/.next/static ./apps/dfe-core-ui/.next/static
COPY --from=builder /app/apps/dfe-core-ui/public ./apps/dfe-core-ui/public

# Drops the other arch's prebuilt packages, and fails the build on any binary not built for the target.
ARG TARGETARCH
RUN --mount=type=bind,source=scripts/native-arch.mjs,target=/usr/local/lib/native-arch.mjs \
    node /usr/local/lib/native-arch.mjs "$TARGETARCH" /app

# --- Runtime (Next.js standalone) ---
FROM ${BASE_IMAGE} AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
ENV NEXT_TELEMETRY_DISABLED=1

# Unpinned: the archive removes superseded versions, so a version pin breaks the build.
# hadolint ignore=DL3008
RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates libatomic1 libstdc++6 \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd -g 1001 nodejs && useradd -u 1001 -g nodejs -m nextjs

# The binary alone, so the image ships no npm, corepack or yarn.
COPY --from=node /usr/local/bin/node /usr/local/bin/

COPY --from=app_tree --chown=nextjs:nodejs /app ./

# Numeric, so a kubelet enforcing runAsNonRoot can verify it without reading /etc/passwd.
USER 1001:1001
EXPOSE 3000
CMD ["node", "apps/dfe-core-ui/server.js"]
