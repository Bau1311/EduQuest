# EduQuest `v1.0.0-rc.1` — Release Notes

- **Date:** 2026-12-24
- **Branch:** `main`
- **Release Candidate Tag:** `v1.0.0-rc.1`

---

## Highlights
- **Authentication & RBAC (Phase 2):** Sanctum Bearer tokens (`480` min TTL), `student`/`teacher`/`admin` roles, account lifecycle (`active`/`inactive`/`suspended`), admin provisioning, and password reset foundation.
- **Core Escape-Room Data Model (Phase 3):** Courses, Enrollments, Games (`draft`/`published`/`archived`), Rooms, data-driven GameObjects (9 types), and Challenges (5 types with `public_config`/`secret_config` separation).
- **Teacher Builder (Phase 4):** Vue 3 + TypeScript authoring app (Dashboard, Courses/Enrollments, Game lifecycle, Room/Object/Challenge editors, Structural Preview, Publish).
- **Phaser 3 Game Client (Phase 5 + 6.6):** Student 2D tile/grid runtime with movement, Arcade Physics collision, proximity interaction (`[E]`), 5 Challenge UIs, HUD, Pause, and authoritative API integration.
- **Server-Authoritative Gameplay Engines (Phase 6–7):** `GameEngine`, `ChallengeEngine`, `ScoringEngine` (`v1`), `InventoryEngine`, `RuleEngine`, `ProgressEngine`, immutable score/reward ledger, idempotency, rate limiting, and `DemoEscapeRoomSeeder`.
- **CI/CD & Operational Readiness (Phase 8–9):** GitHub Actions CI with MySQL 8.0 InnoDB full test suite, automated `mysqldump` + isolated restore drill, and `/api/v1/health` + `/api/v1/health/ready` probes.
