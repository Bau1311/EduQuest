# Rule 03 — API and Database Standards

## 1. REST API Conventions & Versioning
- All endpoints are served under a versioned prefix: `/api/v1/...`.
- Use plural, resource-oriented nouns (`games`, `rooms`, `quests`, `challenges`, `sessions`) and standard HTTP verbs (`GET`, `POST`, `PUT`/`PATCH`, `DELETE`).
- Use action sub-resources only when a state transition does not map cleanly to CRUD (e.g., `POST /api/v1/sessions/{session}/interact`, `POST /api/v1/sessions/{session}/challenges/{challenge}/submit`).

## 2. Standard Response & Error Format
- All API responses use JSON with consistent envelopes:
  - **Success**: `{ "data": <payload>, "meta": { ... } }` (omit `meta` if empty).
  - **Error**: `{ "error": { "code": "ERROR_CODE", "message": "Human-readable summary", "details": { ... } } }`.
- Use accurate HTTP status codes (`200`, `201`, `204`, `400`, `401`, `403`, `404`, `422`, `409`, `500`).
- All request inputs must be validated via Laravel `FormRequest` classes; invalid input returns `422`.

## 3. API Contract Synchronization
- `docs/API-CONTRACT.md` is the shared reference between `backend/`, `frontend/game-client/`, and `frontend/teacher-builder/`.
- Never silently alter an endpoint path, payload shape, or status code. Update `docs/API-CONTRACT.md` and the TypeScript DTOs in both frontends whenever a contract changes.

## 4. Database Naming & Migration Rules
- Table names: plural `snake_case` (`game_objects`, `unlock_rules`, `player_progress`).
- Primary keys: `id` (`BIGINT UNSIGNED AUTO_INCREMENT`).
- Foreign keys: `<singular_table>_id` (`game_id`, `room_id`, `user_id`) with explicit `constrained()->cascadeOnDelete()` or `restrictOnDelete()` as appropriate.
- Timestamps: `created_at`, `updated_at` on all domain tables; `deleted_at` where soft deletes are required.
- Every schema change must be a new, reversible Laravel migration (`up()` and `down()`). Never edit an already-merged migration.

## 5. Indexes, Transactions & Data Integrity
- Add indexes on all foreign keys, lookup slugs/codes, and frequent filter columns (e.g., `(game_session_id, quest_id)`).
- Enforce uniqueness at the database level (unique constraints) for natural keys and one-to-one relationships—never rely solely on application checks.
- Wrap multi-table state mutations (e.g., completing a challenge + granting an item + updating quest + awarding XP) in `DB::transaction(...)`.
- **No direct DB access**: Neither Phaser nor Vue may connect to MySQL directly.
