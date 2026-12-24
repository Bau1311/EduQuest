# EduQuest — B1 Post-Implementation Code Review

- **Date:** 2026-12-24
- **Branch:** `work/backend`
- **Reviewed Range:** `399df81df3a52b1d75494a9ef8e418141ae4d039` .. `fbcdeb7624f40dab44fd94c957df50371fb2d09e` (plus review-fix commit)
- **Reviewer Role:** Independent Backend Code Reviewer

---

## 1. Review Summary

An independent line-by-line review was conducted across all four B1 checkpoint commits (`114eaa3`, `c07754f`, `e9cd590`, `fbcdeb7`), covering gameplay authorization, inventory concurrency, `RuleEngine`, `createOrFirst()` atomicity, migration safety, API compatibility, and test quality.

The core B1.1–B1.4 architecture and security fixes are sound and well-scoped to `backend/` and `docs/TEAM/`. Two `HIGH` concurrency/business-logic gaps were identified during review and fixed immediately on `work/backend`:
1. `InventoryEngine::useItem()` did not check whether `$targetObject` was already unlocked before consuming an item.
2. `GameplayController::enterRoom()` checked `status === ACTIVE` and `canEnterRoom()` outside `DB::transaction` without `lockForUpdate()`.

Runtime execution of PHPUnit, MySQL 8.0 InnoDB, and Laravel Pint remains **BLOCKED** in this local Windows environment (no `php.exe`, no `backend/vendor`, Docker daemon stopped).

---

## 2. Critical / High Findings

### [HIGH-1] Item Could Be Consumed on an Already-Unlocked Object
- **Location:** `backend/app/Engines/InventoryEngine.php` (`useItem()`, lines 152–166 prior to review fix)
- **Evidence:** `useItem()` validated `evaluateObjectUnlockWithItem()` and then set `$lockedItem->is_consumed = true` and called `SessionUnlock::query()->createOrFirst(...)` without checking if `SessionUnlock` already existed for `('object', $targetObject->id)`.
- **Failure Scenario:** If a target object was already unlocked (e.g., via `interact()` or another item), a subsequent `use` request with an unconsumed item would consume the item unnecessarily.
- **Impact:** Loss of valid player inventory item.
- **Fix Applied:** Added a `SessionUnlock` existence check inside the `DB::transaction` lock in `InventoryEngine::useItem()` returning `409 OBJECT_ALREADY_UNLOCKED` without consuming the item.

### [HIGH-2] `GameplayController::enterRoom()` Checked Session State Outside Transaction Lock
- **Location:** `backend/app/Http/Controllers/Api/V1/GameplayController.php` (`enterRoom()`, lines 183–220 prior to review fix)
- **Evidence:** `refreshExpiration()`, `status !== ACTIVE`, and `RuleEngine::canEnterRoom()` executed before `DB::transaction()`, and `DB::transaction()` updated `$session->current_room_id` without `lockForUpdate()`.
- **Failure Scenario:** Concurrent `abandon()` or `complete()` could transition the session out of `ACTIVE` while `enterRoom()` was mid-flight, still updating `current_room_id` and inserting a room `SessionUnlock`.
- **Impact:** State mutation on a non-active session.
- **Fix Applied:** Moved expiration refresh, `ACTIVE` check, `canEnterRoom()`, `current_room_id` update, and `SessionUnlock::createOrFirst()` inside `DB::transaction()` under `GameSession::lockForUpdate()`.

---

## 3. Medium / Low Findings

### [MEDIUM-1] `GameplayController::interact()` and `ChallengeSubmissionController::store()` Pre-Lock Room Check
- **Location:** `backend/app/Http/Controllers/Api/V1/GameplayController.php` (`interact()`), `backend/app/Http/Controllers/Api/V1/ChallengeSubmissionController.php` (`store()`)
- **Evidence:** Both controllers check `$session->current_room_id` and `$session->status === ACTIVE` before calling `InventoryEngine::collect()` / `ChallengeEngine::submit()`. `ChallengeEngine::submit()` re-locks `GameSession` and re-checks `ACTIVE`, but does not re-check `current_room_id` inside the lock.
- **Failure Scenario:** Only triggered under simultaneous `enterRoom()` + `interact()`/`submit()` requests from the same user.
- **Impact:** Low-probability race window; mitigated by client single-player flow, but worth hardening in B2 if needed.

### [MEDIUM-2] Migration Duplicate-Resolution Heuristic (`max('id')`)
- **Location:** `backend/database/migrations/2026_12_24_150000_add_active_session_uniqueness_to_game_sessions_table.php` (`up()`)
- **Evidence:** Older duplicate `active` sessions for the same `(user_id, game_id)` are marked `expired` based on `id < max(id)`. `down()` drops the column and unique index without reverting those `expired` rows back to `active`.
- **Impact:** Non-destructive (no rows deleted), and reverting old duplicate rows back to `active` in `down()` would be unsafe. Acceptable for production, provided no multi-active-session semantics are expected.

### [MEDIUM-3] True Multi-Process Concurrency Not Testable Locally
- **Location:** `backend/tests/Feature/Phase10InventoryAndIntegrityTest.php`
- **Evidence:** `test_engine_rechecks_consumed_flag_inside_lock_and_rolls_back_on_unlock_failure()` tests stale-model re-check inside `lockForUpdate()`, which proves the code path but does **not** prove MySQL 8.0 InnoDB multi-connection row-lock contention.
- **Impact:** Must be verified in CI against MySQL 8.0 InnoDB.

---

## 4. Migration Safety Review

- **File:** `backend/database/migrations/2026_12_24_150000_add_active_session_uniqueness_to_game_sessions_table.php`
- **MySQL 8.0 InnoDB Compatibility:** `VIRTUAL` generated column `active_lock` (`CASE WHEN status = 'active' THEN 1 ELSE NULL END`) with `UNIQUE (user_id, game_id, active_lock)` is supported on MySQL 8.0 InnoDB and SQLite 3.31+.
- **Invariant:** Because `NULL` values are distinct in SQL `UNIQUE` indexes, multiple `completed`, `abandoned`, or `expired` sessions per `(user_id, game_id)` remain allowed, while at most one `active` session per `(user_id, game_id)` is permitted.
- **Idempotency / Rollback:** `up()` non-destructively expires older duplicate `active` rows before adding the index. `down()` cleanly drops `game_sessions_user_game_active_unique` and `active_lock`.

---

## 5. Concurrency Review

- **`GameEngine::startOrResume()`:** Combines `lockForUpdate()` with DB unique index `game_sessions_user_game_active_unique` and `catch (UniqueConstraintViolationException)` fallback. Eliminates the gap-lock race when no active row exists.
- **`InventoryEngine::useItem()`:** Acquires `GameSession` lock first, then `SessionInventoryItem` lock. Matches lock order across `GameEngine`, `ProgressEngine`, and `ChallengeEngine` (no lock-order inversion). Re-checks `status === ACTIVE`, `game_session_id`, `is_consumed`, and `SessionUnlock` inside the transaction.
- **`SessionUnlock::createOrFirst()`:** Backed by `unique(['game_session_id', 'unlock_type', 'target_id'])` in `session_unlocks` and `#[Fillable(['game_session_id', 'unlock_type', 'target_id', 'unlocked_at'])]` on `SessionUnlock`. On MySQL 8.0 InnoDB, catching `UniqueConstraintViolationException` inside `DB::transaction` does not abort the transaction.

---

## 6. API Compatibility Review

- **New Error Codes:** `OBJECT_NOT_IN_CURRENT_ROOM` (`403`), `CHALLENGE_NOT_IN_CURRENT_ROOM` (`403`), `UNLOCK_REQUIREMENT_NOT_MET` (`403`), `OBJECT_ALREADY_UNLOCKED` (`409`).
- **Compatibility:** All use the standard `{ "error": { "code": "...", "message": "..." } }` envelope and only reject invalid/out-of-room/locked actions that were previously exploitable. No request/response schema, route path, or happy-path payload was altered.
- **Project Owner Approval:** Deferred items (global framework exception envelope, publish readiness, `API-CONTRACT.md` status sync) remain documented in `docs/TEAM/B1-API-CONTRACT-AUDIT.md` for B2.

---

## 7. Test Quality Review

- **`Phase10GameplayAuthorizationTest.php`:** Covers all 12 B1.1 authorization cases and asserts DB tables (`session_inventory_items`, `session_unlocks`, `challenge_attempts`, `challenge_completions`, `game_sessions.current_room_id`) remain unmodified on rejected requests.
- **`Phase10InventoryAndIntegrityTest.php`:** Covers cross-session item use, wrong item, non-item-accepting object, cross-game/cross-room target, repeated use, already-unlocked object (`409 OBJECT_ALREADY_UNLOCKED`), stale-model re-check, transaction rollback on `SessionUnlock::creating` failure, and DB-level active-session uniqueness (`QueryException` on duplicate active, allowed on completed + active). Explicitly noted that stale-model test does not replace real MySQL multi-connection concurrency testing.
- **`Phase10MigrationRollbackTest.php`:** Properly overrides `beginDatabaseTransaction()` (matching `Phase6MigrationRollbackTest`) and verifies `down()` / `up()` on `active_lock`.
- **Execution Status:** All tests remain **BLOCKED** locally due to missing `php.exe` and `backend/vendor`.

---

## 8. Changes Made During Review

1. [`backend/app/Engines/InventoryEngine.php`](file:///c:/Users/tungb/Downloads/EduQuest/backend/app/Engines/InventoryEngine.php) — Added `SessionUnlock` check in `useItem()` to return `409 OBJECT_ALREADY_UNLOCKED` without consuming the item if the target object is already unlocked.
2. [`backend/app/Http/Controllers/Api/V1/GameplayController.php`](file:///c:/Users/tungb/Downloads/EduQuest/backend/app/Http/Controllers/Api/V1/GameplayController.php) — Wrapped `enterRoom()` state checks and `current_room_id` update inside `DB::transaction` with `GameSession::lockForUpdate()`.
3. [`backend/tests/Feature/Phase10InventoryAndIntegrityTest.php`](file:///c:/Users/tungb/Downloads/EduQuest/backend/tests/Feature/Phase10InventoryAndIntegrityTest.php) — Added regression assertion for `409 OBJECT_ALREADY_UNLOCKED` without item consumption.

---

## 9. Remaining Blockers

- **PHP / Composer / MySQL Runtime Unavailable Locally:** `php artisan test`, `./vendor/bin/phpunit -c phpunit.mysql.xml`, and `./vendor/bin/pint --test` are `BLOCKED` until executed in CI or a PHP 8.x + MySQL 8.0 environment.

---

## 10. Final Review Verdict

**`REVIEW_APPROVED_WITH_WARNINGS`**

All `CRITICAL` and `HIGH` code defects found during review have been fixed and committed on `work/backend` with zero shared-contract violations. However, this review does **not** replace automated test execution: B1 acceptance remains incomplete until the full PHPUnit suite (including MySQL 8.0 InnoDB) and Pint pass in CI.
