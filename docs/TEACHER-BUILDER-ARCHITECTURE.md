# EduQuest — Teacher Builder Architecture (Phase 4.0)

## 1. Verified Backend API Audit (`/api/v1/`)

All endpoints below are verified against `backend/routes/api.php`, FormRequests, Policies, and API Resources:

| Group | Method & Endpoint | Auth / Role / Ownership | Request / Validation | Response / Business Errors |
| --- | --- | --- | --- | --- |
| **Auth** | `POST /auth/login` | Public (`throttle:auth-login`) | `email`, `password`, `device_name: "teacher-builder"` | `200 { data: { token, token_type, expires_at, user } }` \| `401`, `403`, `422`, `429` |
| **Auth** | `POST /auth/logout` | `auth:sanctum` | — | `200 { data: { message } }` |
| **Auth** | `GET /auth/me` | `auth:sanctum`, `active` | — | `200 { data: AuthUser }` |
| **Courses** | `GET /courses` | `auth:sanctum`, `active` | Query: `page` (15/page) | `200 { data: Course[], meta }` (teacher: owned only) |
| **Courses** | `POST /courses` | `teacher\|admin` | `code` (alpha_dash, unique), `title`, `description?` (`teacher_id` prohibited for teacher) | `201 { data: Course }` \| `422`, `403` |
| **Courses** | `GET /courses/{course}` | `CoursePolicy@view` | — | `200 { data: Course }` \| `403` |
| **Courses** | `PATCH /courses/{course}` | `CoursePolicy@update` | `code?`, `title?`, `description?` | `200 { data: Course }` \| `403`, `422` |
| **Courses** | `POST /courses/{course}/archive` | `CoursePolicy@archive` | — | `200 { data: Course }` \| `403` |
| **Enrollments** | `GET /courses/{course}/enrollments` | `CoursePolicy@manageEnrollments` | Query: `page` (15/page) | `200 { data: Enrollment[], meta }` \| `403` |
| **Enrollments** | `POST /courses/{course}/enrollments` | `CoursePolicy@manageEnrollments` | `student_id` (existing student user id) | `201 { data: Enrollment }` \| `409 COURSE_ARCHIVED\|DUPLICATE_ENROLLMENT`, `422` |
| **Enrollments** | `PATCH /courses/{course}/enrollments/{enrollment}` | `CoursePolicy@manageEnrollments` | `status` (`active\|inactive\|removed`) | `200 { data: Enrollment }` \| `404`, `422` |
| **Games** | `GET /games` & `GET /courses/{course}/games` | `auth:sanctum`, `active` (+ `CoursePolicy@view`) | Query: `page` (15/page) | `200 { data: Game[], meta }` |
| **Games** | `POST /courses/{course}/games` | `GamePolicy@createInCourse` | `title`, `description?` | `201 { data: Game }` \| `403`, `422` |
| **Games** | `GET /games/{game}` | `GamePolicy@view` | — | `200 { data: Game }` \| `403` |
| **Games** | `PATCH /games/{game}` | `GamePolicy@update` (draft only) | `title?`, `description?` | `200 { data: Game }` \| `409 GAME_NOT_EDITABLE` |
| **Games** | `POST /games/{game}/publish` | `GamePolicy@publish` | — | `200 { data: Game }` \| `409 INVALID_STATUS_TRANSITION` |
| **Games** | `POST /games/{game}/archive` | `GamePolicy@archive` | — | `200 { data: Game }` \| `409 INVALID_STATUS_TRANSITION` |
| **Rooms** | `GET /games/{game}/rooms` | `GamePolicy@view` | Query: `page` (25/page) | `200 { data: Room[], meta }` |
| **Rooms** | `POST /games/{game}/rooms` | `GamePolicy@update` (draft only) | `name`, `description?`, `sort_order?`, `layout?` (`SafeJsonConfig`) | `201 { data: Room }` \| `409 GAME_NOT_EDITABLE`, `422` |
| **Rooms** | `GET/PATCH/DELETE /games/{game}/rooms/{room}` | `GamePolicy@view` / `@update` | Nested `room.game_id === game.id` | `200` \| `404`, `409`, `422` |
| **Rooms** | `POST /games/{game}/rooms/reorder` | `GamePolicy@update` (draft only) | `ordered_ids: number[]` | `200 { data: Room[] }` \| `409`, `422` |
| **Objects** | `GET /rooms/{room}/objects` | `GamePolicy@view` | Query: `page` (50/page) | `200 { data: GameObject[], meta }` |
| **Objects** | `POST/PATCH/DELETE /rooms/{room}/objects...` | `GamePolicy@update` (draft only) | `type` (`GameObjectType`), `name`, `x`, `y`, `config?` (`SafeJsonConfig`) | `201`/`200` \| `404`, `409`, `422` |
| **Objects** | `POST /rooms/{room}/objects/reorder` | `GamePolicy@update` (draft only) | `ordered_ids: number[]` | `200 { data: GameObject[] }` |
| **Challenges** | `GET /rooms/{room}/challenges` | `GamePolicy@view` | Query: `page` (25/page) | `200` (`ChallengeAuthorResource` with `secret_config` for teacher/admin; `ChallengeStudentResource` without for student) |
| **Challenges** | `POST/PATCH/DELETE /rooms/{room}/challenges...` | `GamePolicy@update` (draft only) | `type` (`ChallengeType`), `title`, `description?`, `game_object_id?`, `public_config`, `secret_config`, `status` | `201`/`200` \| `404`, `409`, `422` |
| **Challenges** | `POST /rooms/{room}/challenges/reorder` | `GamePolicy@update` (draft only) | `ordered_ids: number[]` | `200 { data: Challenge[] }` |

### Audit Findings & Constraints
1. **No dedicated stats endpoint:** Dashboard aggregates real totals from `GET /courses` and `GET /games` without fabricating metrics.
2. **Enrollment uses `student_id`:** Since no student directory lookup endpoint exists in Phase 3, enrollment UI accepts `student_id` directly and surfaces backend `422`/`409` validation clearly.
3. **Draft-only editing:** Published games reject room/object/challenge edits with `409 GAME_NOT_EDITABLE`. Teacher Builder displays a clear read-only banner when viewing non-draft games.

---

## 2. UX/UI Flow & Route Map

```text
/login ──> / (Dashboard)
             └── /courses/:courseId (Course Detail: Metadata + Enrollments + Games)
                   └── /games/:gameId (Game Workspace: Rooms + Preview + Publish)
                         └── /games/:gameId/rooms/:roomId (Room Editor: Layout + Objects + Challenges)
```

- **Shared Shell (`AppLayout.vue`):** Top navigation bar with breadcrumbs, role badge, and Sign Out button.
- **Feedback & Safety:** Loading spinners, empty states, inline `422` field error mapping, confirmation prompts before Archive/Delete/Publish, and `onBeforeRouteLeave` unsaved-changes guard on editor forms.
- **Security:** Tokens remain strictly in memory (`useAuthStore`); no `v-html` rendering of user-supplied JSON/config; `secret_config` is never logged or exposed outside teacher/admin authoring views.

---

## 3. Frontend Module Architecture (`frontend/teacher-builder/src/`)

- `src/types/api.ts` — Typed DTOs matching Laravel API Resources and enums (`Course`, `Enrollment`, `Game`, `Room`, `GameObject`, `ChallengeAuthor`).
- `src/api/` — `client.ts` (core HTTP + 401 handler), `courses.ts`, `games.ts`, `rooms.ts`, `objects.ts`, `challenges.ts`.
- `src/stores/authStore.ts` — In-memory Sanctum token & user state.
- `src/composables/useUnsavedGuard.ts` — Dirty-form navigation warning.
- `src/utils/jsonValidation.ts` — Client-side mirror of `SafeJsonConfig` (16 KB, max depth 4, no `<script`/`javascript:`/`on*=`).
- `src/components/` — Reusable `StatusBadge.vue`, `BreadcrumbNav.vue`, `ConfirmDialog.vue`, `GameObjectEditorPanel.vue`, `ChallengeEditorPanel.vue`, `GamePreviewPanel.vue`.
- `src/views/` — `LoginView.vue`, `DashboardView.vue`, `CourseDetailView.vue`, `GameWorkspaceView.vue`, `RoomEditorView.vue`.
