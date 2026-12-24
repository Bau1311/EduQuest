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

### 2.2 Games *(Proposed — Phase 3/4)*
- `GET /api/v1/games` — List games (students: published/enrolled; lecturers: owned)
- `POST /api/v1/games` — Create a new game (lecturer)
- `GET /api/v1/games/{game}` — Get game details
- `PATCH /api/v1/games/{game}` — Update game metadata/publish state (lecturer)
- `DELETE /api/v1/games/{game}` — Delete/archive game (lecturer)

### 2.3 Maps & Rooms *(Proposed — Phase 3/4)*
- `GET /api/v1/games/{game}/rooms` — List rooms for a game
- `POST /api/v1/games/{game}/rooms` — Create a room (lecturer)
- `GET /api/v1/rooms/{room}` — Get room layout, map data, and spawn point
- `PATCH /api/v1/rooms/{room}` — Update room or map configuration (lecturer)

### 2.4 Game Objects *(Proposed — Phase 3/4)*
- `GET /api/v1/rooms/{room}/objects` — List interactive objects in a room
- `POST /api/v1/rooms/{room}/objects` — Place/create a game object (lecturer)
- `PATCH /api/v1/objects/{object}` — Update object properties/unlock rules (lecturer)
- `DELETE /api/v1/objects/{object}` — Remove object (lecturer)

### 2.5 Challenges *(Proposed — Phase 3/4/6)*
- `GET /api/v1/games/{game}/challenges` — List challenges (lecturer authoring; student view strips answer keys)
- `POST /api/v1/games/{game}/challenges` — Create challenge & questions (lecturer)
- `PATCH /api/v1/challenges/{challenge}` — Update challenge (lecturer)
- `POST /api/v1/sessions/{session}/challenges/{challenge}/submit` — Submit student answer for server-side validation

### 2.6 Player Sessions *(Proposed — Phase 5/6)*
- `POST /api/v1/games/{game}/sessions` — Start or resume a student `GameSession`
- `GET /api/v1/sessions/{session}` — Get full authoritative session snapshot (room, objects, quests, inventory, score)
- `POST /api/v1/sessions/{session}/rooms/{room}/enter` — Validate unlock rules and transition student to target room

### 2.7 Interactions *(Proposed — Phase 6)*
- `POST /api/v1/sessions/{session}/interact` — Trigger discrete interaction with a `GameObject` (inspect clue, pick up item, unlock door, talk to NPC)

### 2.8 Inventory *(Proposed — Phase 6)*
- `GET /api/v1/sessions/{session}/inventory` — List items in current session inventory
- `POST /api/v1/sessions/{session}/inventory/{item}/use` — Use an item on a target object/door

### 2.9 Quests *(Proposed — Phase 6)*
- `GET /api/v1/sessions/{session}/quests` — List active and completed quests for the session

### 2.10 Progress & Results *(Proposed — Phase 6/7)*
- `GET /api/v1/sessions/{session}/progress` — Get current progress summary
- `GET /api/v1/sessions/{session}/results` — Get final completion summary (XP, score, time, achievements)
- `GET /api/v1/games/{game}/results` — Lecturer view of student results for a game
