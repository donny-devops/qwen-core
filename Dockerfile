# syntax=docker/dockerfile:1
# ==============================================================================
# Multi-stage Dockerfile for QwenCore Pomodoro Timer
# Author: donny-devops
#
#   docker build -t qwencore .                      # production (default, last stage)
#   docker build --target development -t qwencore:dev .
# ==============================================================================

# ------------------------------------------------------------------------------
# Stage 1: Development image (Vite dev server) — only built with --target
# ------------------------------------------------------------------------------
FROM node:20-alpine AS development

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

EXPOSE 5173
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]

# ------------------------------------------------------------------------------
# Stage 2: Build the application
# ------------------------------------------------------------------------------
FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# ------------------------------------------------------------------------------
# Stage 3: Production image — unprivileged nginx (runs as uid 101, port 8080).
# Kept LAST so a plain `docker build .` produces the production image.
# ------------------------------------------------------------------------------
FROM nginxinc/nginx-unprivileged:stable-alpine AS production

LABEL maintainer="donny-devops" \
      org.opencontainers.image.title="QwenCore" \
      org.opencontainers.image.description="QwenCore - Pomodoro Web Tool" \
      org.opencontainers.image.source="https://github.com/donny-devops/qwen-core" \
      org.opencontainers.image.licenses="MIT" \
      org.opencontainers.image.vendor="donny-devops"

COPY docker/nginx.conf /etc/nginx/nginx.conf
COPY --from=builder --chown=nginx:nginx /app/dist /usr/share/nginx/html

USER nginx
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:8080/health || exit 1

CMD ["nginx", "-g", "daemon off;"]
