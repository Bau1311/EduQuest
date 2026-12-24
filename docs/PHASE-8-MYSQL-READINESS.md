# EduQuest — Phase 8.1 MySQL & Production Database Readiness

- **Local MySQL Status:** **`MYSQL_INTEGRATION_BLOCKED`** (`127.0.0.1:3306` not running locally; `pdo_mysql` PHP extension is installed).
- **Important:** SQLite `:memory:` test passes do **not** verify MySQL InnoDB locking or foreign key behavior. Live MySQL verification must pass in CI (`mysql:8.0` service) or on a provisioned MySQL instance before production release.

---

## 1. Required Production MySQL Configuration
- **Version:** MySQL `8.0+`
- **Storage Engine:** `InnoDB` (required for `DB::transaction`, row-level `lockForUpdate()`, and foreign key constraints)
- **Charset & Collation:** `utf8mb4` / `utf8mb4_unicode_ci`
- **Transaction Isolation:** `REPEATABLE READ` (InnoDB default)
- **Strict Mode:** `strict => true` in `backend/config/database.php`

---

## 2. Least-Privilege Database Users (Never Use `root` in Production)
- **Runtime Application User (`eduquest_app`):**
  ```sql
  CREATE USER 'eduquest_app'@'%' IDENTIFIED BY '<STRONG_RANDOM_PASSWORD>';
  GRANT SELECT, INSERT, UPDATE, DELETE ON eduquest_prod.* TO 'eduquest_app'@'%';
  ```
- **Migration / Schema User (`eduquest_migrator`, used only during release step):**
  ```sql
  CREATE USER 'eduquest_migrator'@'%' IDENTIFIED BY '<SEPARATE_STRONG_PASSWORD>';
  GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, DROP, INDEX, REFERENCES ON eduquest_prod.* TO 'eduquest_migrator'@'%';
  ```

---

## 3. Migration, Rollback & Connection Strategy
- **Migrations:** All 11 migrations (Phases 2, 3, 6) implement reversible `up()` and `down()` methods and use `restrictOnDelete()` on core user/course/game/session tables.
- **Zero-Downtime Rule:** Never run `migrate:fresh` or `migrate:reset` in production. Always back up before running `php artisan migrate --force`.
- **Connection Limits:** Set PHP-FPM `pm.max_children` <= `max_connections * 0.75` and configure `MYSQL_ATTR_SSL_CA` when connecting over non-loopback networks.
