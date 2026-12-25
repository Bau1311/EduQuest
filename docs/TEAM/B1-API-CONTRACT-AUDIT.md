# EduQuest — Phase 10 / B1.3 API Contract Audit

- **Date:** 2026-12-24
- **Branch:** `work/backend`
- **Baseline:** `399df81df3a52b1d75494a9ef8e418141ae4d039` (`v1.0.0-rc.1`)
- **Audited Contract:** `docs/API-CONTRACT.md`
- **Audited Implementation:** `backend/routes/api.php`, `backend/app/Http/Controllers/Api/V1/*`, `backend/app/Http/Requests/*`, `backend/app/Http/Resources/*`, `backend/bootstrap/app.php`

---

## 1. Executive Summary

1. **Contract Status Staleness:** `docs/API-CONTRACT.md` still carries the header note *"All endpoints below are PROPOSED for MVP planning"* and labels Section 2 *"Proposed Endpoint Groups"*, even though all listed endpoint groups are **IMPLEMENTED** in `backend/routes/api.php`.
2. **Undocumented Implemented Endpoints:** `GET /api/v1/games`, `GET /api/v1/health`, and `GET /api/v1/health/ready` are implemented in `backend/routes/api.php` but omitted from `docs/API-CONTRACT.md`.
3. **Section Numbering Gap:** `docs/API-CONTRACT.md` jumps from `2.4` to `2.6` (missing `2.5`).
4. **Error Envelope Mismatch (Framework Exceptions):** Controller-level errors return `{ "error": { "code": "...", "message": "..." } }`, whereas Laravel framework exceptions (`422` `ValidationException`, `401` `AuthenticationException`, `403` `AuthorizationException`, `404` `ModelNotFoundException`) are rendered by Laravel's default JSON exception handler (`{ "message": "...", "errors"?: {...} }`) because `backend/bootstrap/app.php` only configures `shouldRenderJsonWhen`.
5. **No Breaking Shared Contract Changes Made in B1:** Per B1 rules, no shared contract fields, paths, or status codes were altered without Project Owner approval. B1.1/B1.2 security fixes only enforce server-side room/item/unlock invariants and return standard `{ "error": { "code": ..., "message": ... } }` responses on invalid gameplay actions.

---

## 2. Endpoint-by-Endpoint Audit Table

| Endpoint | Contract status | Implementation status | Mismatch | Frontend impact | Recommendation |
|---|---|---|---|---|---|
| `GET /api/v1/health` | MISSING (not in contract) | IMPLEMENTED (`HealthController::liveness`) | Not documented in `API-CONTRACT.md` | None (infra/ops) | Document in `API-CONTRACT.md` (B2) |
| `GET /api/v1/health/ready` | MISSING (not in contract) | IMPLEMENTED (`HealthController::readiness`) | Not documented in `API-CONTRACT.md` | None (infra/ops) | Document in `API-CONTRACT.md` (B2) |
| `POST /api/v1/auth/login` | PROPOSED | IMPLEMENTED (`AuthController::login`) | Contract says `PROPOSED`; validation 422 uses Laravel `{message, errors}` | Low if frontends already parse Laravel 422 | Update status to `IMPLEMENTED`; confirm 422 envelope |
| `POST /api/v1/auth/logout` | PROPOSED | IMPLEMENTED (`AuthController::logout`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |
| `GET /api/v1/auth/me` | PROPOSED | IMPLEMENTED (`AuthController::me`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |
| `POST /api/v1/auth/password/forgot` | PROPOSED | IMPLEMENTED (`PasswordResetController::forgot`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |
| `POST /api/v1/auth/password/reset` | PROPOSED | IMPLEMENTED (`PasswordResetController::reset`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |
| `POST /api/v1/admin/users` | PROPOSED | IMPLEMENTED (`AdminUserController::store`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |
| `PATCH /api/v1/admin/users/{user}/role` | PROPOSED | IMPLEMENTED (`AdminUserController::updateRole`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |
| `PATCH /api/v1/admin/users/{user}/status` | PROPOSED | IMPLEMENTED (`AdminUserController::updateStatus`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |
| `GET /api/v1/courses` | PROPOSED | IMPLEMENTED (`CourseController::index`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |
| `POST /api/v1/courses` | PROPOSED | IMPLEMENTED (`CourseController::store`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |
| `GET /api/v1/courses/{course}` | PROPOSED | IMPLEMENTED (`CourseController::show`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |
| `PATCH /api/v1/courses/{course}` | PROPOSED | IMPLEMENTED (`CourseController::update`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |
| `POST /api/v1/courses/{course}/archive` | PROPOSED | IMPLEMENTED (`CourseController::archive`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |
| `GET /api/v1/courses/{course}/enrollments` | PROPOSED | IMPLEMENTED (`EnrollmentController::index`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |
| `POST /api/v1/courses/{course}/enrollments` | PROPOSED | IMPLEMENTED (`EnrollmentController::store`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |
| `PATCH /api/v1/courses/{course}/enrollments/{enrollment}` | PROPOSED | IMPLEMENTED (`EnrollmentController::update`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |
| `GET /api/v1/games` | MISSING (not in contract) | IMPLEMENTED (`GameController::index`) | Implemented (`student` sees published+enrolled, `teacher` sees owned, `admin` sees all) but missing from `API-CONTRACT.md` | High if Game Client/Builder relies on it | Add to `API-CONTRACT.md` (B2) |
| `GET /api/v1/courses/{course}/games` | PROPOSED | IMPLEMENTED (`GameController::indexByCourse`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |
| `POST /api/v1/courses/{course}/games` | PROPOSED | IMPLEMENTED (`GameController::store`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |
| `GET /api/v1/games/{game}` | PROPOSED | IMPLEMENTED (`GameController::show`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |
| `PATCH /api/v1/games/{game}` | PROPOSED | IMPLEMENTED (`GameController::update`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |
| `POST /api/v1/games/{game}/publish` | PROPOSED | IMPLEMENTED (`GameController::publish`) | Publish only checks status transition (`draft -> published`); does not enforce minimum rooms/challenges readiness | Medium (teacher could publish empty game) | Confirm publish readiness rules with Project Owner |
| `POST /api/v1/games/{game}/archive` | PROPOSED | IMPLEMENTED (`GameController::archive`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |
| `GET /api/v1/games/{game}/rooms` | PROPOSED | IMPLEMENTED (`RoomController::index`) | Contract says `PROPOSED`; paginated 25/page | None | Update status to `IMPLEMENTED` |
| `POST /api/v1/games/{game}/rooms` | PROPOSED | IMPLEMENTED (`RoomController::store`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |
| `GET /api/v1/games/{game}/rooms/{room}` | PROPOSED | IMPLEMENTED (`RoomController::show`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |
| `PATCH /api/v1/games/{game}/rooms/{room}` | PROPOSED | IMPLEMENTED (`RoomController::update`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |
| `DELETE /api/v1/games/{game}/rooms/{room}` | PROPOSED | IMPLEMENTED (`RoomController::destroy`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |
| `POST /api/v1/games/{game}/rooms/reorder` | PROPOSED | IMPLEMENTED (`RoomController::reorder`) | Contract says `PROPOSED`; expects `{ ordered_ids: int[] }` | None | Document `ordered_ids` schema in B2 |
| `GET /api/v1/rooms/{room}/objects` | PROPOSED | IMPLEMENTED (`GameObjectController::index`) | Contract says `PROPOSED`; paginated 50/page | None | Update status to `IMPLEMENTED` |
| `POST /api/v1/rooms/{room}/objects` | PROPOSED | IMPLEMENTED (`GameObjectController::store`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |
| `PATCH /api/v1/rooms/{room}/objects/{object}` | PROPOSED | IMPLEMENTED (`GameObjectController::update`) | Route param is `{gameObject}`, contract writes `{object}` | None (URL path identical) | Align doc param naming |
| `DELETE /api/v1/rooms/{room}/objects/{object}` | PROPOSED | IMPLEMENTED (`GameObjectController::destroy`) | Route param is `{gameObject}`, contract writes `{object}` | None | Align doc param naming |
| `POST /api/v1/rooms/{room}/objects/reorder` | PROPOSED | IMPLEMENTED (`GameObjectController::reorder`) | Contract says `PROPOSED`; expects `{ ordered_ids: int[] }` | None | Document `ordered_ids` schema in B2 |
| `GET /api/v1/rooms/{room}/challenges` | PROPOSED | IMPLEMENTED (`ChallengeController::index`) | Contract says `PROPOSED`; `secret_config` omitted for students | None | Update status to `IMPLEMENTED` |
| `POST /api/v1/rooms/{room}/challenges` | PROPOSED | IMPLEMENTED (`ChallengeController::store`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |
| `GET /api/v1/rooms/{room}/challenges/{challenge}` | PROPOSED | IMPLEMENTED (`ChallengeController::show`) | Contract says `PROPOSED`; `secret_config` omitted for students | None | Update status to `IMPLEMENTED` |
| `PATCH /api/v1/rooms/{room}/challenges/{challenge}` | PROPOSED | IMPLEMENTED (`ChallengeController::update`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |
| `DELETE /api/v1/rooms/{room}/challenges/{challenge}` | PROPOSED | IMPLEMENTED (`ChallengeController::destroy`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |
| `POST /api/v1/rooms/{room}/challenges/reorder` | PROPOSED | IMPLEMENTED (`ChallengeController::reorder`) | Contract says `PROPOSED`; expects `{ ordered_ids: int[] }` | None | Document `ordered_ids` schema in B2 |
| `POST /api/v1/games/{game}/sessions` | PROPOSED | IMPLEMENTED (`GameSessionController::store`) | Contract says `PROPOSED`; returns 201 on create, 200 on resume | None | Update status to `IMPLEMENTED` |
| `GET /api/v1/sessions` | PROPOSED | IMPLEMENTED (`GameSessionController::index`) | Contract says `PROPOSED`; paginated 15/page | None | Update status to `IMPLEMENTED` |
| `GET /api/v1/sessions/{session}` | PROPOSED | IMPLEMENTED (`GameSessionController::show`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |
| `POST /api/v1/sessions/{session}/interact` | PROPOSED | IMPLEMENTED (`GameplayController::interact`) | B1.1 added `403 OBJECT_NOT_IN_CURRENT_ROOM` when object is not in `current_room_id` | Positive (blocks out-of-room exploit) | Update status to `IMPLEMENTED` |
| `POST /api/v1/sessions/{session}/challenges/{challenge}/submit` | PROPOSED | IMPLEMENTED (`ChallengeSubmissionController::store`) | B1.1 added `403 CHALLENGE_NOT_IN_CURRENT_ROOM` & `403 UNLOCK_REQUIREMENT_NOT_MET` | Positive (blocks room/lock bypass) | Update status to `IMPLEMENTED` |
| `GET /api/v1/sessions/{session}/inventory` | PROPOSED | IMPLEMENTED (`GameplayController::inventory`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |
| `POST /api/v1/sessions/{session}/inventory/{item}/use` | PROPOSED | IMPLEMENTED (`GameplayController::useItem`) | B1.1/B1.2 enforce room check, `is_consumed` lock check, and `RuleEngine` unlock validation | Positive (blocks invalid/double use) | Update status to `IMPLEMENTED` |
| `POST /api/v1/sessions/{session}/rooms/{room}/enter` | PROPOSED | IMPLEMENTED (`GameplayController::enterRoom`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |
| `POST /api/v1/sessions/{session}/complete` | PROPOSED | IMPLEMENTED (`GameSessionController::complete`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |
| `POST /api/v1/sessions/{session}/abandon` | PROPOSED | IMPLEMENTED (`GameSessionController::abandon`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |
| `GET /api/v1/sessions/{session}/results` | PROPOSED | IMPLEMENTED (`GameSessionController::results`) | Contract says `PROPOSED` | None | Update status to `IMPLEMENTED` |

---

## 3. Items Requiring Project Owner Decision (Deferred to B2)

1. **Global Exception Envelope Standardization (`bootstrap/app.php`):**
   - Currently, Laravel's `ValidationException` (422), `AuthenticationException` (401), `AuthorizationException` (403), and `ModelNotFoundException` (404) return `{ "message": "...", "errors"?: {...} }` rather than `{ "error": { "code": "...", "message": "...", "details": {...} } }`.
   - **Impact:** Both `frontend/game-client/` and `frontend/teacher-builder/` may already expect Laravel's default `errors` shape on `422` or `{ error: ... }`. Changing this requires coordinated Project Owner approval across all three teams.
2. **Publish Readiness Policy (`GameController::publish`):**
   - Decide whether publishing a game should require at least 1 room and/or 1 active challenge (`422` / `409` if empty), or remain a pure status transition.
3. **Contract Documentation Sync (`docs/API-CONTRACT.md`):**
   - Approve updating endpoint statuses from `PROPOSED` to `IMPLEMENTED`, adding `GET /api/v1/games` and `/health` endpoints, and documenting detailed request/response schemas in B2.
