# ADR 0005 — Server-Authoritative Gameplay Engines (Phase 6)

- **Status:** Accepted
- **Date:** 2026-12-24
- **Context:** Phases 3–5 established data-driven games, Teacher Builder, and Phaser Game Client. Phase 6 replaces client-side pending stubs with server-authoritative engines in Laravel.

---

## Decisions

### 1. GameSession State Machine
- **States:** `active`, `completed`, `abandoned`, `expired`.
- **Single Active Session:** A student may have at most one `active` session per `(user_id, game_id)` at a time; `POST /api/v1/games/{game}/sessions` resumes the active session or starts a new one.
- **Eligibility:** Requires `GameStatus::PUBLISHED`, `CourseStatus::ACTIVE`, and `EnrollmentStatus::ACTIVE`.
- **Transitions:** Only `active` sessions accept gameplay mutations (`interact`, `challenges/{id}/submit`, `inventory/use`, `rooms/{id}/enter`, `complete`, `abandon`). Expired sessions transition to `expired` when `expires_at` has passed.

### 2. Challenge Evaluation Engine (`ChallengeEngine`)
- Evaluates all 5 `ChallengeType`s (`multiple_choice`, `text_answer`, `code_cipher`, `sequence_order`, `item_interaction`) strictly on the server against `Challenge.secret_config`.
- Every submission is persisted in `challenge_attempts` and wrapped in `DB::transaction` with `lockForUpdate()` on the session.
- **Idempotency:** Submissions accept an optional `idempotency_key` (unique per `game_session_id`), returning the original recorded result on retry without re-evaluating or double-awarding.
- **Secret Isolation:** Responses return `is_correct`, `is_completed`, `attempts_count`, `feedback`, and updated totals—never `secret_config` or expected answer keys.

### 3. Scoring, XP & Reward Policy (`ScoringEngine` — Policy `v1`)
- **Challenge Completion:** Base `100` score minus `10` per prior incorrect attempt (floor `20`), plus `50` XP.
- **Game Completion Bonus:** `200` score + `100` XP upon verified completion of all active challenges in the game.
- **Immutable Ledger:** All score, XP, and reward grants are recorded in `score_transactions` (`unique(game_session_id, reference_key)`) and `reward_grants` (`unique(game_session_id, reward_code)`), preventing duplicate awards under retries or concurrent requests.

### 4. Persistent Inventory & Unlock/Progression (`InventoryEngine`, `RuleEngine`, `ProgressEngine`)
- Collectible objects (`type === 'key'` or `config.collectible === true`) grant a session-scoped `SessionInventoryItem` (`unique(game_session_id, game_object_id)`).
- `item_interaction` challenges verify that the student actually owns the required item in `session_inventory_items` for that session before accepting.
- `RuleEngine` evaluates `config.unlock_requires` (`required_challenge_id`, `required_item_object_id`) and room entry prerequisites (`layout.requires_previous_room`) server-side.

### 5. Threat Model Summary
- **Forged score/XP/completion:** Client payloads never accept `score`, `xp`, `is_completed`, or `reward_id`.
- **Replay / Race conditions:** Handled via `DB::transaction`, row-level `lockForUpdate()`, `idempotency_key`, and DB unique constraints.
- **IDOR / Cross-student:** `GameSessionPolicy` enforces `$session->user_id === $user->id` on every session route.
