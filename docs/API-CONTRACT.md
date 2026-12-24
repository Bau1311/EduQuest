# EduQuest — API Contract

> [!NOTE]
> All endpoints below are **PROPOSED** for MVP planning. Detailed request/response schemas will be finalized in Phases 2–6 as domain models are locked. Never invent or consume unfinalized payloads without updating this document.

---

## 1. API Design Principles
- **Base Prefix:** `/api/v1`
- **Protocol:** REST over HTTPS, JSON request and response bodies.
- **Authentication:** Laravel Sanctum Personal Access Tokens (`Authorization: Bearer <token>`, 8-hour / 480-minute lifetime, named `game-client` or `teacher-builder`). SPA cookie auth is not used in the MVP.
- **Content-Type:** `application/json`, `Accept: application/json`.

### Standard Response Envelopes
**Success:**
```json
{
  "data": {},
  "meta": {}
}
```
**Error:**
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The given data was invalid.",
    "details": {}
  }
}
```

---

## 2. Proposed Endpoint Groups

### 2.1 Authentication & Account Management *(Phase 2)*
- `POST /api/v1/auth/login` — Authenticate (`email`, `password`, `device_name`) and issue named Sanctum Bearer token (`401 INVALID_CREDENTIALS`, `403 ACCOUNT_INACTIVE`, `429` rate limit)
- `POST /api/v1/auth/logout` — Revoke current Sanctum access token (`auth:sanctum`)
- `GET /api/v1/auth/me` — Get authenticated user profile, role, and status (`auth:sanctum`, `active`)
- `POST /api/v1/auth/password/forgot` — Issue one-time password reset token via Laravel password broker
- `POST /api/v1/auth/password/reset` — Reset password with valid token and revoke all active Sanctum tokens
- `POST /api/v1/admin/users` — Provision student or teacher account (`admin` only)
- `PATCH /api/v1/admin/users/{user}/role` — Assign user role (`admin` only)
- `PATCH /api/v1/admin/users/{user}/status` — Activate, deactivate, or suspend user (`admin` only; revokes tokens on non-active)

### 2.2 Courses & Enrollments *(Phase 3.1)*
- `GET /api/v1/courses` — Paginated list of accessible courses (`student`: active enrollments; `teacher`: owned; `admin`: all)
- `POST /api/v1/courses` — Create course (`teacher`, `admin`)
- `GET /api/v1/courses/{course}` — View course details (Policy-checked)
- `PATCH /api/v1/courses/{course}` — Update course (`teacher` owner / `admin`)
- `POST /api/v1/courses/{course}/archive` — Archive course (`teacher` owner / `admin`)
- `GET /api/v1/courses/{course}/enrollments` — List enrollments (`teacher` owner / `admin`; students see only own via `/courses/{course}`)
- `POST /api/v1/courses/{course}/enrollments` — Enroll a student (`teacher` owner / `admin`)
- `PATCH /api/v1/courses/{course}/enrollments/{enrollment}` — Update enrollment status (`teacher` owner / `admin`)

### 2.3 Games & Lifecycle *(Phase 3.2)*
- `GET /api/v1/courses/{course}/games` — List games in course (`student`: `published` only if actively enrolled)
- `POST /api/v1/courses/{course}/games` — Create draft game in owned course (`teacher` owner / `admin`)
- `GET /api/v1/games/{game}` — View game details (Policy-checked)
- `PATCH /api/v1/games/{game}` — Update draft game (`teacher` owner / `admin`)
- `POST /api/v1/games/{game}/publish` — Publish game (`teacher` owner / `admin`)
- `POST /api/v1/games/{game}/archive` — Archive game (`teacher` owner / `admin`)

### 2.4 Rooms, Game Objects & Challenges *(Phase 3.3)*
- `GET /api/v1/games/{game}/rooms` — List ordered rooms in game
- `POST /api/v1/games/{game}/rooms` — Create room in draft game (`teacher` owner / `admin`)
- `GET /api/v1/games/{game}/rooms/{room}` — View room (nested ownership verified)
- `PATCH /api/v1/games/{game}/rooms/{room}` — Update room
- `DELETE /api/v1/games/{game}/rooms/{room}` — Soft-delete room
- `POST /api/v1/games/{game}/rooms/reorder` — Reorder rooms deterministically
- `GET /api/v1/rooms/{room}/objects` — List ordered objects in room
- `POST /api/v1/rooms/{room}/objects` — Create object in draft game room
- `PATCH /api/v1/rooms/{room}/objects/{object}` — Update object (nested ownership verified)
- `DELETE /api/v1/rooms/{room}/objects/{object}` — Soft-delete object
- `POST /api/v1/rooms/{room}/objects/reorder` — Reorder objects
- `GET /api/v1/rooms/{room}/challenges` — List challenges (`ChallengeStudentResource` omits `secret_config` for students)
- `POST /api/v1/rooms/{room}/challenges` — Create challenge in draft game room
- `GET /api/v1/rooms/{room}/challenges/{challenge}` — View challenge (nested ownership verified; `secret_config` stripped for students)
- `PATCH /api/v1/rooms/{room}/challenges/{challenge}` — Update challenge
- `DELETE /api/v1/rooms/{room}/challenges/{challenge}` — Soft-delete challenge
- `POST /api/v1/rooms/{room}/challenges/reorder` — Reorder challenges

### 2.6 Authoritative Gameplay Sessions & Engines *(Phase 6 — `auth:sanctum`, `active`)*
- `POST /api/v1/games/{game}/sessions` — Start or resume active `GameSession` (checks published + active enrollment)
- `GET /api/v1/sessions` — List authenticated student's own session history (paginated)
- `GET /api/v1/sessions/{session}` — Get full authoritative session snapshot (score, xp, inventory, completions, unlocks, rewards)
- `POST /api/v1/sessions/{session}/interact` — Interact with a `GameObject` (collect item, unlock door/object via `RuleEngine`)
- `POST /api/v1/sessions/{session}/challenges/{challenge}/submit` — Submit challenge answer for server-authoritative evaluation (`idempotency_key` supported)
- `GET /api/v1/sessions/{session}/inventory` — List persisted session inventory items
- `POST /api/v1/sessions/{session}/inventory/{item}/use` — Use/consume a persisted inventory item
- `POST /api/v1/sessions/{session}/rooms/{room}/enter` — Validate room progression prerequisites and update `current_room_id`
- `POST /api/v1/sessions/{session}/complete` — Verify all required challenges are completed and finalize session + completion bonus
- `POST /api/v1/sessions/{session}/abandon` — Mark active session as `abandoned`
- `GET /api/v1/sessions/{session}/results` — Get safe authoritative completion results for owner student
