#!/usr/bin/env bash
set -eo pipefail

cd "$(dirname "$0")"
PORT="${PORT:-3090}"

if [ ! -f "frontend/dist/index.html" ]; then
  echo "[1/3] 构建前端静态资源..."
  (cd frontend && npm install --include=dev && npm run build)
fi

if [ ! -d "backend/node_modules" ]; then
  echo "[2/3] 安装后端依赖..."
  (cd backend && npm install --omit=dev)
fi

echo "[3/3] 启动红薯游戏大厅公网后端 (端口 ${PORT}) 与 Cloudflare 公网 HTTPS 隧道..."
PORT="$PORT" node backend/src/server.js &
SERVER_PID=$!

cleanup() {
  kill "$SERVER_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

sleep 1
exec cloudflared tunnel --url "http://127.0.0.1:${PORT}"
