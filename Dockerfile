# Multi-stage Dockerfile to keep the Cloud Run production image well under 250 MB.
# Stage 1: Build Vite frontend (dist/) and bundle server.ts into a single minified server.cjs
FROM node:22-slim AS builder
WORKDIR /app

COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then \
      npm ci --include=dev --no-audit --no-fund; \
    else \
      npm install --include=dev --no-audit --no-fund; \
    fi

COPY . .
RUN npm run build && ./node_modules/.bin/esbuild server.ts --bundle --platform=node --format=cjs --outfile=server.cjs --external:vite --minify

# Stage 2: Minimal Alpine runtime with zero node_modules (~35 MB app payload)
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server.cjs ./server.cjs
COPY --from=builder /app/package.json ./package.json

EXPOSE 3000
CMD ["node", "server.cjs"]
