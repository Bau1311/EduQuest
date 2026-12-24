# EduQuest — Database Design

> [!NOTE]
> Identity (`users`) was finalized in Phase 2. Core domain tables (`courses`, `enrollments`, `games`, `rooms`, `game_objects`, `challenges`) are finalized in Phase 3 (ADR 0004). Runtime tables (`game_sessions`, `player_progress`, `inventories`, `scores`, `achievements`, `items`, `quests`, `unlock_rules`) remain conceptual until Phases 5–6.

---

## 1. Entity-Relationship Diagram (Phase 3 Core)

```text
users (teacher) ──1:N──> courses ──1:N──> games ──1:N──> rooms ──1:N──> game_objects
                           │                              │                 │
                           │1:N                           └──────1:N────────┴──> challenges
                           v
                      enrollments <──N:1── users (student)
```

---

## 2. Finalized Tables (Phases 2–3)

### `users` *(Phase 2)*
- `id` (PK), `name`, `email` (unique), `email_verified_at`, `password`, `role` (`string(32)`, default `student`, indexed), `status` (`string(32)`, default `active`, indexed), `last_login_at`, `remember_token`, `created_at`, `updated_at`, `deleted_at`.

### `courses` *(Phase 3.1)*
- `id` (PK)
- `teacher_id` (FK -> `users.id`, `restrictOnDelete`)
- `code` (`string(32)`, unique)
- `title` (`string(255)`)
- `description` (`text`, nullable)
- `status` (`string(32)`, default `active`: `active` | `archived`)
- `created_at`, `updated_at`, `deleted_at`
- **Indexes:** `unique(code)`, `index(teacher_id, status)`

### `enrollments` *(Phase 3.1)*
- `id` (PK)
- `course_id` (FK -> `courses.id`, `restrictOnDelete`)
- `student_id` (FK -> `users.id`, `restrictOnDelete`)
- `status` (`string(32)`, default `active`: `active` | `inactive` | `removed`)
- `enrolled_at` (`timestamp`)
- `created_at`, `updated_at`
- **Indexes:** `unique(course_id, student_id)`, `index(student_id, status)`

### `games` *(Phase 3.2)*
- `id` (PK)
- `course_id` (FK -> `courses.id`, `restrictOnDelete`)
- `title` (`string(255)`)
- `description` (`text`, nullable)
- `status` (`string(32)`, default `draft`: `draft` | `published` | `archived`)
- `version` (`unsignedInteger`, default `1`)
- `published_at` (`timestamp`, nullable)
- `created_at`, `updated_at`, `deleted_at`
- **Indexes:** `index(course_id, status)`

### `rooms` *(Phase 3.3)*
- `id` (PK)
- `game_id` (FK -> `games.id`, `restrictOnDelete`)
- `name` (`string(255)`)
- `description` (`text`, nullable)
- `sort_order` (`unsignedInteger`, default `1`)
- `layout` (`json`, nullable, max 16 KB, max depth 4)
- `created_at`, `updated_at`, `deleted_at`
- **Indexes:** `index(game_id, sort_order)`

### `game_objects` *(Phase 3.3)*
- `id` (PK)
- `room_id` (FK -> `rooms.id`, `restrictOnDelete`)
- `type` (`string(32)`, indexed: `door`, `chest`, `key`, `note`, `book`, `switch`, `npc`, `terminal`, `prop`)
- `name` (`string(255)`)
- `x` (`integer`, default `0`), `y` (`integer`, default `0`)
- `sort_order` (`unsignedInteger`, default `1`)
- `config` (`json`, nullable, max 16 KB, max depth 4)
- `created_at`, `updated_at`, `deleted_at`
- **Indexes:** `index(room_id, sort_order)`, `index(type)`

### `challenges` *(Phase 3.3)*
- `id` (PK)
- `room_id` (FK -> `rooms.id`, `restrictOnDelete`)
- `game_object_id` (FK -> `game_objects.id`, nullable, `nullOnDelete`)
- `type` (`string(32)`, indexed: `multiple_choice`, `text_answer`, `code_cipher`, `sequence_order`, `item_interaction`)
- `title` (`string(255)`)
- `description` (`text`, nullable)
- `public_config` (`json`, max 16 KB, max depth 4 — prompt, options, hints)
- `secret_config` (`json`, max 16 KB, max depth 4 — answer keys, validation rules; never exposed to students)
- `sort_order` (`unsignedInteger`, default `1`)
- `status` (`string(32)`, default `active`: `active` | `inactive`)
- `created_at`, `updated_at`, `deleted_at`
- **Indexes:** `index(room_id, sort_order)`, `index(type, status)`

---

## 3. Phase 6 Authoritative Gameplay Tables
- **`game_sessions`**: `id`, `user_id` (FK `users`), `game_id` (FK `games`), `current_room_id` (nullable FK `rooms`), `status` (`active|completed|abandoned|expired`), `total_score`, `total_xp`, `started_at`, `expires_at`, `completed_at`, `timestamps`. Index: `(user_id, game_id, status)`.
- **`challenge_attempts`**: `id`, `game_session_id` (FK), `challenge_id` (FK), `idempotency_key` (nullable), `submitted_answer` (`json`), `is_correct` (`boolean`), `attempt_number`, `created_at`, `updated_at`. Unique: `(game_session_id, idempotency_key)`.
- **`challenge_completions`**: `id`, `game_session_id` (FK), `challenge_id` (FK), `score_awarded`, `xp_awarded`, `completed_at`, `timestamps`. Unique: `(game_session_id, challenge_id)`.
- **`score_transactions`**: `id`, `game_session_id` (FK), `challenge_id` (nullable FK), `reference_key` (`string(64)`), `score_delta`, `xp_delta`, `reason`, `policy_version`, `created_at`, `updated_at`. Unique: `(game_session_id, reference_key)`.
- **`reward_grants`**: `id`, `game_session_id` (FK), `reward_code` (`string(64)`), `title`, `metadata` (`json`, nullable), `granted_at`, `timestamps`. Unique: `(game_session_id, reward_code)`.
- **`session_inventory_items`**: `id`, `game_session_id` (FK), `game_object_id` (FK), `item_key` (`string(64)`), `name`, `quantity`, `is_consumed`, `acquired_at`, `timestamps`. Unique: `(game_session_id, game_object_id)`.
- **`session_unlocks`**: `id`, `game_session_id` (FK), `unlock_type` (`room|object`), `target_id`, `unlocked_at`, `timestamps`. Unique: `(game_session_id, unlock_type, target_id)`.
