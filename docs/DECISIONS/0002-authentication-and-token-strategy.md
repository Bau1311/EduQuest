# ADR 0002 — Authentication and Token Strategy

- **Status:** Accepted
- **Date:** 2026-12-24
- **Context:** EduQuest has two independent frontend applications—the Phaser 3 Game Client (`frontend/game-client/`) and the Vue 3 Teacher Builder (`frontend/teacher-builder/`)—communicating with a single Laravel REST API (`backend/`) under `/api/v1/`.

---

## Decisions

### 1. Sanctum Personal Access Tokens (Bearer Token) for Both Frontends
- **Decision:** Both the Phaser Game Client and Vue Teacher Builder authenticate using **Laravel Sanctum Personal Access Tokens** (`Authorization: Bearer <token>`). SPA cookie authentication is **not** used in the MVP.
- **Why:** Both frontends run as separate Vite applications on distinct origins/ports. Bearer tokens avoid cross-origin cookie/CSRF domain coupling while keeping a single, uniform `ApiClient` pattern across both clients.

### 2. Token Naming, Expiration, and Revocation
- **Token Names:** Tokens are issued with explicit client names (`game-client` or `teacher-builder`).
- **Expiration:** Sanctum `expiration` is set to **480 minutes (8 hours)**, and every issued token is also assigned an explicit `expires_at` timestamp (`now()->addMinutes(480)`).
- **Revocation:**
  - `POST /api/v1/auth/logout` revokes **only** the current access token (`currentAccessToken()->delete()`), preserving other active device sessions.
  - Password change/reset and account suspension/deactivation revoke **all** tokens for that user (`$user->tokens()->delete()`).

### 3. Account Lifecycle & Protected Requests
- Users have a `status` (`active`, `inactive`, `suspended`) and soft deletes (`deleted_at`).
- Non-`active` accounts are rejected at login (`403 ACCOUNT_INACTIVE`) **and** blocked on every protected API request via `EnsureUserIsActive` middleware, preventing suspended users from continuing to use previously issued tokens.

### 4. Frontend In-Memory Token Handling
- Access tokens **must** be kept strictly in application memory.
- Tokens **must never** be written to `localStorage`, `sessionStorage`, URL query parameters, or persistent browser storage. Page refresh may require re-authentication.

### 5. Account Provisioning & Password Reset
- **No public self-registration in Phase 2:** Accounts are provisioned by authorized `admin` users. Registration/profile payloads cannot set `role`, `status`, or privileges.
- **Password Reset:** Uses Laravel's one-time, time-limited password reset tokens (`password_reset_tokens`). Successful reset revokes all active Sanctum tokens. SMTP delivery is configurable (using a safe local mail sink such as `log`/`array` when SMTP infrastructure is not configured).

### 6. Threat Mitigations
- **Brute-force login:** Rate-limited to 5 attempts per minute per `email + IP` (`429`).
- **Information leakage:** Invalid login responses do not reveal whether an email exists (`401 INVALID_CREDENTIALS`); password hashes and raw reset tokens are never exposed in API responses or logs.
- **CORS:** Configured via `config/cors.php` with explicit allowed origins (no wildcard `*` with credentials).
