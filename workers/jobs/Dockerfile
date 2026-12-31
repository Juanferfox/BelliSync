FROM node:22-alpine

WORKDIR /app

# Install pnpm
RUN corepack enable && corepack prepare pnpm@latest --activate

# Copy workspace root manifests
COPY pnpm-workspace.yaml ./
COPY package.json ./
COPY pnpm-lock.yaml ./

# Copy packages needed by the worker
COPY packages/db/package.json ./packages/db/
COPY packages/notifications/package.json ./packages/notifications/
COPY workers/jobs/package.json ./workers/jobs/

# Install all deps (workspace-aware)
RUN pnpm install --frozen-lockfile

# Copy source
COPY packages/db ./packages/db
COPY packages/notifications ./packages/notifications
COPY workers/jobs ./workers/jobs

WORKDIR /app/workers/jobs

CMD ["pnpm", "start"]
