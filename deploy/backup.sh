#!/usr/bin/env bash
# ==============================================================================
# backup.sh：SQLite (auth.db / game.db) 与 Redis 每日安全热备份
# 建议通过 cron 每天凌晨 04:00 执行：
#   0 4 * * * /srv/mahjong/scripts/backup.sh >> /srv/mahjong/logs/backup.log 2>&1
# ==============================================================================
set -euo pipefail

BASE_DIR="/srv/mahjong"
DATA_DIR="${BASE_DIR}/data"
BACKUP_ROOT="${BASE_DIR}/backups"
DATE_TAG="$(date +%Y-%m-%d_%H%M%S)"
DEST="${BACKUP_ROOT}/${DATE_TAG}"
KEEP_DAYS=14

mkdir -p "${DEST}"

echo "[$(date '+%F %T')] Starting backup -> ${DEST}"

# 1. SQLite 安全在线热备（WAL 模式下使用 .backup 避免锁损坏）
for db in auth.db game.db; do
  if [[ -f "${DATA_DIR}/${db}" ]]; then
    sqlite3 "${DATA_DIR}/${db}" ".backup '${DEST}/${db}'"
    echo "  backed up ${db}"
  fi
done

# 2. Redis RDB 快照备份（仅当文件存在且可读时复制）
if [[ -r /var/lib/redis/dump.rdb ]]; then
  cp /var/lib/redis/dump.rdb "${DEST}/redis-dump.rdb"
  echo "  backed up redis-dump.rdb"
elif command -v redis-cli >/dev/null 2>&1; then
  redis-cli --rdb "${DEST}/redis-dump.rdb" >/dev/null 2>&1 || true
  if [[ -f "${DEST}/redis-dump.rdb" ]]; then
    echo "  backed up redis-dump.rdb (via redis-cli)"
  fi
fi

# 3. 打包并 zstd 压缩（若目录非空）
if [[ -n "$(ls -A "${DEST}")" ]]; then
  ARCHIVE="${BACKUP_ROOT}/mahjong-backup-${DATE_TAG}.tar.zst"
  tar -C "${BACKUP_ROOT}" -cf - "${DATE_TAG}" | zstd -T0 -q -o "${ARCHIVE}"
  rm -rf "${DEST}"
  echo "  archive created: ${ARCHIVE} ($(du -h "${ARCHIVE}" | cut -f1))"

  # 4. [预留] 上传至腾讯云轻量对象存储 (50GB 免费额度)
  # 启用方式：安装配置 coscli 后取消注释并填入桶名
  # if command -v coscli >/dev/null 2>&1; then
  #   coscli cp "${ARCHIVE}" "cos://YOUR-BUCKET/backups/$(basename "${ARCHIVE}")"
  #   echo "  uploaded to COS"
  # fi
else
  rmdir "${DEST}"
  echo "  nothing to back up yet (no db or rdb found)"
fi

# 5. 清理超过 KEEP_DAYS 天的本地旧备份
find "${BACKUP_ROOT}" -maxdepth 1 -name "mahjong-backup-*.tar.zst" -mtime +"${KEEP_DAYS}" -delete
echo "[$(date '+%F %T')] Backup done."
