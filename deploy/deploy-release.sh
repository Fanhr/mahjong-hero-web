#!/usr/bin/env bash
set -euo pipefail

# ------------------------------------------------------------------------------
# MahjongHero-Web 线上发版脚本（本地打包 -> 上传版本目录 -> Linux 装生产依赖 -> 原子切换软链）
# 用法:
#   bash deploy/deploy-release.sh <tag> <user@host> [optional-linux-server-bin]
# 示例:
#   bash deploy/deploy-release.sh v0.7.0 <user>@<server-ip>
#   DEPLOY_REMOTE=<user>@<server-ip> SSH_KEY=~/.ssh/id_ed25519 bash deploy/deploy-release.sh v0.7.0
# ------------------------------------------------------------------------------

TAG="${1:-$(date +%Y%m%d-%H%M%S)}"
REMOTE="${2:-${DEPLOY_REMOTE:-}}"
SERVER_BIN="${3:-}"
if [[ -z "${REMOTE}" ]]; then
  echo "用法: bash deploy/deploy-release.sh <tag> <user@host> [optional-linux-server-bin]" >&2
  echo "或设置环境变量 DEPLOY_REMOTE=<user>@<server-ip>" >&2
  exit 1
fi
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STAGING_DIR="$(mktemp -d)"
ARCHIVE="/tmp/mahjong-release-${TAG}.tar.gz"

SSH_OPTS=()
if [[ -n "${SSH_KEY:-}" ]]; then
  SSH_OPTS+=(-i "${SSH_KEY}")
elif [[ -f "${HOME}/.ssh/id_ed25519_mahjong_hk" ]]; then
  SSH_OPTS+=(-i "${HOME}/.ssh/id_ed25519_mahjong_hk")
fi
SSH_OPTS+=(-o BatchMode=yes -o ConnectTimeout=15)

cleanup() {
  rm -rf "${STAGING_DIR}" "${ARCHIVE}"
}
trap cleanup EXIT

echo "[1/4] 打包线上生产构建产物 (${TAG})..."
cd "${ROOT_DIR}"
PATH="${ROOT_DIR}/.tools/node/bin:${PATH}" npm run build:prod

mkdir -p \
  "${STAGING_DIR}/gateway/packages/shared" \
  "${STAGING_DIR}/gateway/packages/ws-gateway" \
  "${STAGING_DIR}/gateway/packages/web-client" \
  "${STAGING_DIR}/web-dist"

# 复制 workspace 根清单 + 锁文件（保留 web-client/package.json 确保 lockfile 严格匹配，仅装后端生产依赖）
cp package.json package-lock.json "${STAGING_DIR}/gateway/"
cp packages/shared/package.json "${STAGING_DIR}/gateway/packages/shared/"
cp -R packages/shared/dist "${STAGING_DIR}/gateway/packages/shared/"
cp packages/ws-gateway/package.json "${STAGING_DIR}/gateway/packages/ws-gateway/"
cp -R packages/ws-gateway/dist "${STAGING_DIR}/gateway/packages/ws-gateway/"
cp packages/web-client/package.json "${STAGING_DIR}/gateway/packages/web-client/"
cp -R packages/web-client/dist/. "${STAGING_DIR}/web-dist/"

if [[ -n "${SERVER_BIN}" ]]; then
  mkdir -p "${STAGING_DIR}/bin"
  cp "${SERVER_BIN}" "${STAGING_DIR}/bin/mahjong_hero_server"
  chmod +x "${STAGING_DIR}/bin/mahjong_hero_server"
fi

tar -czf "${ARCHIVE}" -C "${STAGING_DIR}" .

echo "[2/4] 上传发布包到 ${REMOTE}:/tmp/ ..."
scp "${SSH_OPTS[@]}" "${ARCHIVE}" "${REMOTE}:/tmp/mahjong-release-${TAG}.tar.gz"

echo "[3/4] 远端解压、安装 Linux 生产依赖并原子切换软链 ..."
ssh "${SSH_OPTS[@]}" "${REMOTE}" "set -euo pipefail
  RELEASE_DIR=/srv/mahjong/releases/${TAG}
  sudo mkdir -p \"\${RELEASE_DIR}\"
  sudo tar -xzf /tmp/mahjong-release-${TAG}.tar.gz -C \"\${RELEASE_DIR}\"
  rm -f /tmp/mahjong-release-${TAG}.tar.gz
  sudo chown -R ubuntu:ubuntu \"\${RELEASE_DIR}\"
  sudo chmod a+rx /srv/mahjong/releases \"\${RELEASE_DIR}\"
  sudo chmod -R a+rX \"\${RELEASE_DIR}/web-dist\"
  cd \"\${RELEASE_DIR}/gateway\"
  npm ci --omit=dev --workspace=@mahjong-web/shared --workspace=@mahjong-web/ws-gateway
  sudo rm -rf /srv/mahjong/gateway /srv/mahjong/web-dist
  sudo ln -sfn \"\${RELEASE_DIR}\" /srv/mahjong/current
  sudo ln -sfn \"\${RELEASE_DIR}/gateway\" /srv/mahjong/gateway
  sudo ln -sfn \"\${RELEASE_DIR}/web-dist\" /srv/mahjong/web-dist
  if [[ -f \"\${RELEASE_DIR}/bin/mahjong_hero_server\" ]]; then
    sudo cp \"\${RELEASE_DIR}/bin/mahjong_hero_server\" /srv/mahjong/bin/mahjong_hero_server
    sudo chmod +x /srv/mahjong/bin/mahjong_hero_server
    sudo systemctl restart mahjong-hero-server
  fi
  sudo systemctl restart mahjong-ws-gateway
"

echo "[4/4] 发布完成！当前线上版本：${TAG}"
echo "如需秒级回滚，请在服务器执行："
echo "  sudo ln -sfn /srv/mahjong/releases/<prev-tag> /srv/mahjong/current"
echo "  sudo ln -sfn /srv/mahjong/releases/<prev-tag>/gateway /srv/mahjong/gateway"
echo "  sudo ln -sfn /srv/mahjong/releases/<prev-tag>/web-dist /srv/mahjong/web-dist"
echo "  sudo systemctl restart mahjong-ws-gateway"
