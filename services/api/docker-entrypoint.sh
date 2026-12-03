#!/bin/sh
# ==============================================================================
# PC Mall API Production Container Entrypoint
# Chạy migration database và khởi động tiến trình Node với exec để bắt đúng SIGTERM
# ==============================================================================
set -e

echo "🚀 [API Entrypoint] Running canonical database migrations..."
npx --no-install tsx scripts/migrate.js

echo "⚡ [API Entrypoint] Starting API server on port ${PORT:-4000}..."
exec npx --no-install tsx src/server.ts
