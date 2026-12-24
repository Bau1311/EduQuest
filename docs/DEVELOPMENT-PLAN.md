# EduQuest — Development Plan

## Phase 0: Governance and Project Foundation
- **Goal:** Establish architecture boundaries, coding standards, agent rules, skills, and initial documentation before writing application code.
- **Dependencies:** None.
- **Expected Deliverables:** `AGENTS.md`, `GEMINI.md`, `README.md`, `.agents/rules/*`, `.agents/skills/*`, `docs/*`, and empty target folders.
- **Acceptance Criteria:** All governance docs exist, are mutually consistent, match the locked stack, and contain no application code.
- **Main Risks:** Ambiguous boundaries leading to drift in later phases (mitigated by explicit rules and ADRs).

---

## Phase 1: Application Initialization
- **Goal:** Initialize Laravel (`backend/`), Phaser 3 + TypeScript (`frontend/game-client/`), and Vue 3 + TypeScript (`frontend/teacher-builder/`) with compatible stable versions and local tooling.
- **Dependencies:** Phase 0 approved.
- **Expected Deliverables:** Working skeleton apps, configured `tsconfig.json` (`strict: true`), linters/formatters, MySQL connection, and documented chosen framework versions.
- **Acceptance Criteria:** Backend health route responds, both frontends build cleanly (`tsc --noEmit` + production build), and test runners execute.
- **Main Risks:** Incompatible Node/PHP/package versions across team machines.

---

## Phase 2: Authentication and Authorization
- **Goal:** Implement Laravel Sanctum Bearer Token authentication, `users.role` / `users.status` lifecycle, RBAC middleware & Policies, admin user provisioning, password reset foundation, and in-memory frontend auth.
- **Dependencies:** Phase 1.
- **Expected Deliverables:** ADRs `0002` & `0003`, `users` migration, `UserRole`/`UserStatus` enums, `/api/v1/auth/*` & `/api/v1/admin/users/*` endpoints, `EnsureUserIsActive` & `EnsureRole` middleware, Policies, auth/RBAC tests, and frontend login/token-in-memory flows.
- **Acceptance Criteria:** Unauthenticated requests return `401`; unauthorized role or inactive-account actions return `403`; token expiration/revocation and rate limiting are verified by automated tests.
- **Main Risks:** Token persistence anti-patterns in browser storage (mitigated by strict in-memory token policy) or CORS misconfiguration across ports `5173`/`5174`.

---

## Phase 3: Core Game Data
- **Goal:** Finalize and implement core database schema and CRUD APIs for courses, enrollments, games (with publication lifecycle), rooms, game objects, and challenges (with public/secret data separation).
- **Dependencies:** Phase 2.
- **Expected Deliverables:** ADR 0004, finalized `DATABASE-DESIGN.md`, reversible Laravel migrations, Eloquent models/enums, FormRequests, Policies, API Resources, and full ownership/secret-leakage tests.
- **Acceptance Criteria:** Migrations run and roll back cleanly; teacher ownership & nested parent checks enforced; students cannot access draft/archived games or `secret_config`; all tests pass.
- **Main Risks:** Nested IDOR or accidental `secret_config` exposure (mitigated by parent-scoped route bindings and separate `ChallengeStudentResource`).

---

## Phase 4: Teacher Builder
- **Goal:** Build the Vue 3 + TypeScript authoring interface for lecturers to create, configure, and publish escape-room games.
- **Dependencies:** Phase 3.
- **Expected Deliverables:** Course/game management views, room/object placement UI, quest/challenge/unlock-rule editors, and publish controls.
- **Acceptance Criteria:** Lecturer can create a complete playable escape room end-to-end via the UI and persist it to MySQL.
- **Main Risks:** Giant Vue components or diverging DTOs from the backend API.

---

## Phase 5: Phaser Game Client
- **Goal:** Build the core Phaser 3 + TypeScript 2D game runtime (scenes, tilemap rendering, player movement, collision, camera, HUD shell).
- **Dependencies:** Phase 3 (for map/room API).
- **Expected Deliverables:** `BootScene`, `PreloadScene`, `WorldScene`, `HudScene`, `Player` controller, tilemap collision, and proximity detection.
- **Acceptance Criteria:** Student can load a room from the API, move smoothly with collision, and see interaction prompts without per-frame API calls.
- **Main Risks:** Tilemap coordinate/asset-loading mismatches between Teacher Builder and Phaser.

---

## Phase 6: Game Engines
- **Goal:** Implement the 7 server-authoritative backend engines (`GameEngine`, `RuleEngine`, `QuestEngine`, `ChallengeEngine`, `InventoryEngine`, `ScoringEngine`, `ProgressEngine`) and session/interaction APIs.
- **Dependencies:** Phase 3 & Phase 5.
- **Expected Deliverables:** Engine classes, transactional interaction/submission endpoints, and comprehensive unit + anti-tampering feature tests.
- **Acceptance Criteria:** All unlock, quest, inventory, challenge, and scoring decisions are computed server-side and pass unit/integration tests.
- **Main Risks:** Race conditions or replay exploits on item/XP rewards (mitigated via DB transactions and idempotency checks).

---

## Phase 7: Complete Escape-Room Gameplay
- **Goal:** Integrate Phaser Game Client with the Phase 6 Game Engines for full end-to-end playable escape rooms.
- **Dependencies:** Phase 4, Phase 5, Phase 6.
- **Expected Deliverables:** Interactive doors/keys/clues/NPCs, in-game challenge modals, live HUD inventory & quest tracker, room transitions, and completion results screen.
- **Acceptance Criteria:** A student can play a lecturer-authored escape room from start to finish, earn authoritative XP/score, and view results.
- **Main Risks:** Desynchronization between Phaser visual state and server session state after errors or page reloads.

---

## Phase 8: Integration, Testing and Security
- **Goal:** Harden security, run end-to-end integration/regression tests, verify performance, and audit against all `.agents/rules/`.
- **Dependencies:** Phase 7.
- **Expected Deliverables:** Security audit fixes, full passing test suites, static analysis/build verification, and finalized docs.
- **Acceptance Criteria:** Zero failing tests, zero high-severity security/anti-tampering gaps, and verified production builds.
- **Main Risks:** Late discovery of edge-case state bugs in complex multi-room quests.

---

## Phase 9: Demo and Delivery
- **Goal:** Prepare seeded demo escape-room content, deployment/runbook documentation, and final project presentation.
- **Dependencies:** Phase 8.
- **Expected Deliverables:** Reproducible seeders, setup guide in `README.md`, and verified live demo walkthrough.
- **Acceptance Criteria:** Clean setup from scratch succeeds and demo scenario runs end-to-end without manual DB edits.
- **Main Risks:** Environment-specific setup issues during presentation.
