#!/usr/bin/env bash
set -euo pipefail

# ------------------------------------------------------------------------------
# MahjongHero-Web GitHub Pages 前端发布脚本（gh-pages 分支）
# 用法:
#   bash deploy/publish-pages.sh
# 可选环境变量:
#   VITE_BASE_PATH=/mahjong-hero-web/
#   VITE_WS_URL=wss://43.161.236.163.sslip.io/ws
# ------------------------------------------------------------------------------

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BASE_PATH="${VITE_BASE_PATH:-/mahjong-hero-web/}"
WS_URL="${VITE_WS_URL:-wss://43.161.236.163.sslip.io/ws}"
REMOTE_URL="$(git -C "${ROOT_DIR}" remote get-url origin)"
TMP_DIR="$(mktemp -d)"

cleanup() {
  rm -rf "${TMP_DIR}"
}
trap cleanup EXIT

echo "[1/3] 构建生产前端 (BASE=${BASE_PATH}, WS=${WS_URL})..."
cd "${ROOT_DIR}"
PATH="${ROOT_DIR}/.tools/node/bin:${PATH}" \
  VITE_APP_ENV=production \
  VITE_ENABLE_DEV_TOOLS=0 \
  VITE_BASE_PATH="${BASE_PATH}" \
  VITE_WS_URL="${WS_URL}" \
  npm run build:pages

echo "[2/3] 打包 gh-pages 静态分支..."
mkdir -p "${TMP_DIR}/site"
cp -R "${ROOT_DIR}/packages/web-client/dist/." "${TMP_DIR}/site/"
cp "${TMP_DIR}/site/index.html" "${TMP_DIR}/site/404.html"
touch "${TMP_DIR}/site/.nojekyll"

cd "${TMP_DIR}/site"
git init -b gh-pages
git config user.name "$(git -C "${ROOT_DIR}" config user.name || echo 'Fanhr')"
git config user.email "$(git -C "${ROOT_DIR}" config user.email || echo 'noreply@users.noreply.github.com')"
git add -A
git commit -m "deploy(pages): publish production frontend ($(git -C "${ROOT_DIR}" rev-parse --short HEAD))"

echo "[3/3] 推送至 origin gh-pages..."
git remote add origin "${REMOTE_URL}"
git push --force origin gh-pages

echo "恢复本地根目录默认构建 (BASE=/)..."
cd "${ROOT_DIR}"
PATH="${ROOT_DIR}/.tools/node/bin:${PATH}" npm run build:prod >/dev/null

echo "完成！GitHub Pages 分支已更新：${BASE_PATH}"
