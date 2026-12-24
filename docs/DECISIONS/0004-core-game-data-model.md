# ADR 0004 — Core Game Data Model (Phase 3)

- **Status:** Accepted
- **Date:** 2026-12-24
- **Context:** Phase 3 establishes the relational data foundation for courses, enrollments, escape-room games, rooms, interactive objects, and educational challenges without implementing gameplay engines or frontend editors.

---

## Decisions

### 1. Relational Hierarchy & Single-Source Ownership
- **Hierarchy:** `User (teacher) -> Course -> Game -> Room -> GameObject -> Challenge` (with `Challenge` anchored to `Room` and optionally linked to a `GameObject`), plus `Course <-> User (student)` via `Enrollment`.
- **Ownership:** `Course.teacher_id` is the authoritative owner. `Game`, `Room`, `GameObject`, and `Challenge` derive ownership by traversing up to `Course`—never duplicating `teacher_id` across child tables. Client-supplied owner IDs are ignored/rejected.

### 2. Deletion & Data Retention Strategy
- **Restrictive Foreign Keys (`restrictOnDelete`):** All core parent-child relationships (`courses.teacher_id`, `enrollments.course_id`, `enrollments.student_id`, `games.course_id`, `rooms.game_id`, `game_objects.room_id`, `challenges.room_id`) use `restrictOnDelete()` so valuable course, game, or student records are never silently cascade-deleted.
- **Soft Deletes:** `courses`, `games`, `rooms`, `game_objects`, and `challenges` use `softDeletes()` (`deleted_at`) for safe archival/retention. `challenges.game_object_id` uses `nullOnDelete()` when an optional object link is cleared.

### 3. Data-Driven Objects & Bounded JSON
- `GameObject` uses a `type` enum (`door`, `chest`, `key`, `note`, `book`, `switch`, `npc`, `terminal`, `prop`) and a validated `config` JSON column rather than per-type tables or PHP classes.
- All JSON configuration columns (`rooms.layout`, `game_objects.config`, `challenges.public_config`, `challenges.secret_config`) are validated server-side for allowed structure, maximum payload size (16 KB), maximum nesting depth (4), and rejection of executable HTML/script patterns.

### 4. Separation of Public vs. Secret Challenge Data
- `Challenge` splits configuration into `public_config` (prompts, choices, non-secret metadata) and `secret_config` (answer keys, accepted answers, validation rules).
- Student-facing queries omit `secret_config` at the database `SELECT` level and serialize exclusively through `ChallengeStudentResource`, guaranteeing answer keys cannot leak to students.

### 5. Game Publication Lifecycle
- `Game` uses `GameStatus` (`draft`, `published`, `archived`) and an integer `version` counter.
- Students can only view `published` games in courses where they hold an `active` enrollment.
- Generic `PATCH /games/{game}` cannot mutate `status` or `published_at`; lifecycle transitions occur only through dedicated `/publish` and `/archive` endpoints.
- Published game content (`rooms`, `game_objects`, `challenges`) cannot be mutated while `published`—teachers must keep edits in `draft` (or archive/restore to `draft`) so active student experiences remain stable.
