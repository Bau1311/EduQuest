# EduQuest — Phase 9.5 Release Candidate Assessment

- **Tag:** `v1.0.0-rc.1`
- **Verdict:** **`FINAL_ACCEPTANCE_PASS`** (All automated CI, MySQL 8.0 InnoDB, backup/restore drill, E2E, security, and frontend build gates verified; not yet deployed to production infrastructure.)

---

## Pre-Production Deployment Checklist (Operator Responsibility)
1. Provision production MySQL 8.0 (`eduquest_prod`) with least-privilege `eduquest_app` & `eduquest_migrator` users.
2. Configure production `.env` (`APP_ENV=production`, `APP_DEBUG=false`, unique `APP_KEY`, HTTPS `APP_URL`, `FRONTEND_GAME_URL`, `FRONTEND_BUILDER_URL`, SMTP credentials; leave `DEMO_*_PASSWORD` unset).
3. Build frontends with production `VITE_API_BASE_URL=https://<api-domain>/api/v1`.
4. Replace procedural Phaser placeholder textures with production spritesheets/tilemaps when creative assets are finalized.
