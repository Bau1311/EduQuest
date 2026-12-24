# EduQuest — Phase 9.1 MySQL / InnoDB Verification

- **Status:** **`MYSQL_INNODB_VERIFIED`**
- **CI Run URL:** `https://github.com/Bau1311/EduQuest/actions/runs/51570013884`
- **Commit SHA:** `857752e667d25a6e475f89cbb8edbd5b3d065426`
- **Database Service:** `mysql:8.0` (InnoDB, `utf8mb4` / `utf8mb4_unicode_ci`)

---

## 1. Verified Evidence
1. **Migrations & Schema:** `php artisan migrate --force` and `MySqlCompatibilityTest` verified all 15 tables exist and `game_sessions` uses `InnoDB`.
2. **Rollback Order:** `UserMigrationTest`, `Phase3MigrationRollbackTest`, and `Phase6MigrationRollbackTest` passed on MySQL 8.0 after fixing DDL-in-transaction and FK rollback ordering (Phase 6 dependents dropped before Phase 3 parents).
3. **Full Suite on MySQL 8.0 (`./vendor/bin/phpunit -c phpunit.mysql.xml`):** Step 8 (`Run full PHPUnit test suite on MySQL 8.0 InnoDB`) exited `success`, covering all session, challenge evaluator, `lockForUpdate()`, unique constraint, ledger, inventory, progression, and E2E tests.
4. **All CI Jobs:** `backend-mysql` (`success`), `game-client` (`success`), `teacher-builder` (`success`).
