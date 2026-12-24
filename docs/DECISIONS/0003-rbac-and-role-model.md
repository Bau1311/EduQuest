# ADR 0003 — RBAC and Role Model

- **Status:** Accepted
- **Date:** 2026-12-24
- **Context:** EduQuest requires clear authorization boundaries between students, teachers, and administrators without introducing unnecessary database join complexity in the MVP.

---

## Decisions

### 1. Single Primary Role via `users.role` + PHP Backed Enum
- **Decision:** Store `users.role` as a `string(32)` column (indexed, default `'student'`) rather than a database-specific `ENUM` type, mapped to a PHP Backed Enum `App\Enums\UserRole`:
  - `student`
  - `teacher`
  - `admin`
- **Terminology Normalization:** Standardize on `teacher` (replacing `lecturer` in code and API contracts) for consistency across backend and Teacher Builder.
- **Why:** In the MVP, each user holds one primary role. A `string(32)` column avoids MySQL-specific `ENUM` migration friction while `UserRole` provides strict type safety in PHP. A full `roles`/`permissions`/`role_permissions` pivot schema is deferred unless multi-role or custom per-user permissions are required post-MVP.

### 2. Server-Side Enforcement via Middleware and Policies
- **Middleware:**
  - `EnsureUserIsActive` (`active`) verifies the authenticated user's status is `active` on every protected request.
  - `EnsureRole` (`role:teacher,admin`) enforces route-level role access.
- **Policies:** Resource ownership (e.g., a `teacher` editing only their own courses/games, or a `student` accessing only their own profile/session/results) is enforced via Laravel `Policy` classes—never by trusting client-supplied owner IDs or roles.

### 3. Role Boundaries (Permission Matrix)
- **`student`:** Access own profile/account, play authorized games, view own results. Cannot access teacher/admin endpoints or mutate scores/XP/rewards/unlocks.
- **`teacher`:** Access own profile, manage own educational content (courses/games/rooms/challenges), view permitted results for own games. Cannot access another teacher's resources, cannot manage users/roles, and cannot directly mutate authoritative student scores.
- **`admin`:** Provision student/teacher accounts, assign roles, activate/deactivate/suspend accounts, and manage system-level operations. Admin privileges do **not** grant permission to directly manipulate server-authoritative game scores, XP, or reward calculations.
