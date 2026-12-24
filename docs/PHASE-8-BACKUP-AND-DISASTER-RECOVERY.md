# EduQuest — Phase 8.4 Backup, Restore & Disaster Recovery

- **Live Restore Verification Status:** **`BLOCKED`** (local MySQL `127.0.0.1:3306` is not running).

---

## 1. Proposed Targets (Unverified — Pending Operations Sign-Off)
- **Proposed RPO (Recovery Point Objective):** `<= 24 hours` (daily automated logical dump + pre-deploy snapshot; `<= 1 hour` if binary logs / point-in-time recovery is enabled).
- **Proposed RTO (Recovery Time Objective):** `<= 60 minutes` for logical restore into a replacement MySQL 8.0 instance.

---

## 2. Automated Backup Procedure
Use `--single-transaction` so InnoDB tables (`game_sessions`, `score_transactions`, etc.) are backed up consistently without locking reads:
```bash
mysqldump --single-transaction --routines --triggers --hex-blob \
  -h "$DB_HOST" -u "$BACKUP_USER" -p"$BACKUP_PASSWORD" \
  "$DB_DATABASE" | gzip > "eduquest_$(date +%Y%m%d_%H%M%S).sql.gz"
```
- **Retention:** Keep daily backups for 14 days, weekly backups for 8 weeks, encrypted at rest, and stored off-host. Never commit dumps to Git.

---

## 3. Isolated Restore Verification Runbook (To Execute on Provisioned MySQL)
1. Create an isolated verification database (`eduquest_restore_verify`).
2. Restore the dump: `gunzip -c backup.sql.gz | mysql -h "$DB_HOST" -u "$RESTORE_USER" -p "$VERIFY_DB"`.
3. Verify schema & foreign keys (`SHOW TABLES`, `information_schema.KEY_COLUMN_USAGE`).
4. Run smoke checks against restored data (`GET /api/v1/health/ready`, row counts for `users`, `courses`, `games`, `game_sessions`, `score_transactions`).
5. Drop `eduquest_restore_verify` after verification. Never overwrite production data during a drill.
