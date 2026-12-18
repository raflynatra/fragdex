# One image for the web app, the worker and the one-shot migrate step; compose picks the command.
FROM node:22-bookworm-slim
# sqlite3 CLI is for the nightly `.backup` (see README); python3/make/g++ are for better-sqlite3 when no prebuilt binary matches
RUN apt-get update && apt-get install -y --no-install-recommends sqlite3 python3 make g++ \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
# devDependencies stay: the worker runs through tsx and migrate through drizzle-kit (ponytail: bigger image, no standalone output to maintain)
RUN npm ci --include=dev
COPY . .
RUN npm run build
# the named volume mounted here inherits this owner
RUN mkdir -p /app/data && chown node:node /app/data
USER node
EXPOSE 3000
CMD ["npx", "next", "start"]
