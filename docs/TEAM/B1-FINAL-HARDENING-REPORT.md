# EduQuest — B1 Final Hardening Report

- **Date:** 2026-12-24
- **Branch:** `work/backend`
- **Baseline:** `399df81df3a52b1d75494a9ef8e418141ae4d039` (`v1.0.0-rc.1`)
- **Prior Checkpoint:** `23bc33085d404643893f0a4e3173befdd8965459`

---

## 1. Issues Resolved

1. **`MEDIUM-1` — Gameplay Authorization Race Condition (`interact()` & `ChallengeSubmissionController::store()`):**
   - `GameplayController::interact()` previously checked `status === ACTIVE`, `current_room_id`, and `RuleEngine::evaluateObjectUnlock()` outside `DB::transaction()`. It now acquires `GameSession::lockForUpdate()` inside `DB::transaction()` and re-verifies all three invariants before collecting or unlocking.
   - `ChallengeSubmissionController::store()` previously checked `current_room_id` and linked `GameObject` unlock state outside `ChallengeEngine::submit()`. It now delegates directly to `ChallengeEngine::submit(..., enforceRoomContext: true)`, which re-verifies `status === ACTIVE`, `current_room_id`, challenge status/room/game, and linked `GameObject` unlock state inside its `GameSession::lockForUpdate()` transaction.
2. **`MEDIUM-2` — Migration Safety (`2026_12_24_150000_add_active_session_uniqueness_to_game_sessions_table.php`):**
   - Replaced automatic `MAX(id)` expiration of duplicate `active` sessions with a strict, non-destructive preflight check. If any `(user_id, game_id)` pair has `COUNT(*) > 1` active sessions, `up()` aborts by throwing a `RuntimeException` listing the exact `(user_id, game_id, session_ids)` without modifying any rows or adding `active_lock`.

---

## 2. Changed Files

- [`backend/app/Http/Controllers/Api/V1/GameplayController.php`](file:///c:/Users/tungb/Downloads/EduQuest/backend/app/Http/Controllers/Api/V1/GameplayController.php) — `interact()` wrapped in `DB::transaction` with `GameSession::lockForUpdate()`.
- [`backend/app/Engines/ChallengeEngine.php`](file:///c:/Users/tungb/Downloads/EduQuest/backend/app/Engines/ChallengeEngine.php) — Added `enforceRoomContext` authoritative re-checks inside `submit()`'s `GameSession::lockForUpdate()` transaction.
- [`backend/app/Http/Controllers/Api/V1/ChallengeSubmissionController.php`](file:///c:/Users/tungb/Downloads/EduQuest/backend/app/Http/Controllers/Api/V1/ChallengeSubmissionController.php) — Thinned controller to authorize and delegate to `ChallengeEngine::submit(..., enforceRoomContext: true)`.
- [`backend/database/migrations/2026_12_24_150000_add_active_session_uniqueness_to_game_sessions_table.php`](file:///c:/Users/tungb/Downloads/EduQuest/backend/database/migrations/2026_12_24_150000_add_active_session_uniqueness_to_game_sessions_table.php) — Preflight duplicate-active check without data mutation.
- [`backend/tests/Feature/Phase10GameplayAuthorizationTest.php`](file:///c:/Users/tungb/Downloads/EduQuest/backend/tests/Feature/Phase10GameplayAuthorizationTest.php) — Added stale-session room-switch and abandoned-status race regression tests.
- [`backend/tests/Feature/Phase10InventoryAndIntegrityTest.php`](file:///c:/Users/tungb/Downloads/EduQuest/backend/tests/Feature/Phase10InventoryAndIntegrityTest.php) — Verified `completed`, `abandoned`, and `expired` sessions coexist alongside `active`.
- [`backend/tests/Feature/Phase10MigrationRollbackTest.php`](file:///c:/Users/tungb/Downloads/EduQuest/backend/tests/Feature/Phase10MigrationRollbackTest.php) — Added preflight abort test verifying zero data mutation when duplicates exist.
- [`docs/TEAM/B1-CODE-REVIEW.md`](file:///c:/Users/tungb/Downloads/EduQuest/docs/TEAM/B1-CODE-REVIEW.md) — Updated `MEDIUM-1` and `MEDIUM-2` statuses to resolved.

---

## 3. Lock & Transaction Design

Strict lock acquisition order across all gameplay engines and controllers:
1. **`GameSession` (`lockForUpdate()`)** — Always acquired first in `GameEngine::startOrResume()`, `GameEngine::abandon()`, `ProgressEngine::complete()`, `GameplayController::enterRoom()`, `GameplayController::interact()`, `InventoryEngine::useItem()`, and `ChallengeEngine::submit()`.
2. **`SessionInventoryItem` (`lockForUpdate()`)** — Acquired strictly *after* `GameSession` in `InventoryEngine::useItem()` (and standalone in `InventoryEngine::collect()`, which never locks `GameSession` afterward).
3. **Idempotent / Unique-Constrained Writes** — `SessionUnlock::createOrFirst()`, `ChallengeAttempt` (`idempotency_key` unique), `ChallengeCompletion` (`(game_session_id, challenge_id)` unique), and `ScoreTransaction` (`(game_session_id, reference_key)` unique).

No lock-order inversion exists. `GameplayController::interact()` calls `InventoryEngine::collect()` inside the outer `GameSession` lock transaction (Laravel savepoint), preserving single-commit atomicity.

---

## 4. Migration Strategy

1. `up()` queries `game_sessions` for `(user_id, game_id)` groups with `status = 'active'` and `COUNT(*) > 1`.
2. If any duplicate exists, `up()` throws `RuntimeException` with exact `user_id`, `game_id`, and `session_ids` — zero rows mutated.
3. Only when clean does `up()` add virtual generated column `active_lock` (`CASE WHEN status = 'active' THEN 1 ELSE NULL END`) and unique index `game_sessions_user_game_active_unique (user_id, game_id, active_lock)`.
4. `down()` drops `game_sessions_user_game_active_unique` and `active_lock`.

---

## 5. Verification Status & CI Commands

All runtime tests and static checks remain **BLOCKED** in this local Windows environment because `php.exe`, `backend/vendor`, and a running Docker/MySQL 8.0 service are not present.

| Check | Command | Status | Reason |
|---|---|---|---|
| Phase 10 Tests | `php artisan test --filter=Phase10` | BLOCKED | Missing local PHP & `backend/vendor` |
| Full Suite (SQLite) | `php artisan test` | BLOCKED | Missing local PHP & `backend/vendor` |
| Full Suite (MySQL 8.0) | `./vendor/bin/phpunit -c phpunit.mysql.xml` | BLOCKED | Missing local PHP, `backend/vendor`, & MySQL service |
| Laravel Pint | `./vendor/bin/pint --test` | BLOCKED | Missing local PHP & `backend/vendor` |
| PHP Syntax Lint | `Get-ChildItem -Recurse -Filter *.php \| ForEach-Object { php -l $_.FullName }` | BLOCKED | Missing local PHP |

**Exact CI / Runtime Verification Commands:**
```bash
cd backend
composer install --no-interaction --prefer-dist
find app database tests -name "*.php" -print0 | xargs -0 -n1 php -l
./vendor/bin/pint --test
php artisan test
./vendor/bin/phpunit -c phpunit.mysql.xml
```

---

## 6. Git State

- **Branch:** `work/backend`
- **Working Tree:** Clean (verified after final commit)
- **Checkpoints on `work/backend`:** `114eaa3` -> `c07754f` -> `e9cd590` -> `fbcdeb7` -> `23bc330` -> `66e2dd3` -> `c9cc920` -> `85d8129` -> (final docs commit)

---

## 7. Remaining Risks

- **True Multi-Connection MySQL Contention:** Stale-model unit/feature tests verify the `lockForUpdate()` re-check logic, but real parallel HTTP/MySQL InnoDB lock contention should be verified in CI / staging.
- **Unverified Runtime Execution:** All Phase 10 code and tests must be executed on PHP 8.x + MySQL 8.0 InnoDB before `B1_ACCEPTED` can be declared.

---

## 8. Verdict

**`B1_READY_FOR_RUNTIME_VERIFICATION`**
