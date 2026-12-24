# EduQuest — Phase 8.3 CI/CD & Deployment Strategy

## 1. Continuous Integration (`.github/workflows/ci.yml`)
- **Triggers:** Every `push` and `pull_request` targeting `main`.
- **Least Privilege:** Workflow `permissions: contents: read`.
- **Required Jobs (no `continue-on-error`):**
  1. `backend-mysql`: PHP `8.5` + MySQL `8.0` service container -> `pint --test`, `php artisan migrate --force`, `MySqlCompatibilityTest`, and full `php artisan test`.
  2. `game-client`: Node `24` (`.nvmrc`) -> `npm ci`, `npm test`, and `npm run build` with non-localhost `VITE_API_BASE_URL`.
  3. `teacher-builder`: Node `24` (`.nvmrc`) -> `npm ci`, `npm test`, and `npm run build` with non-localhost `VITE_API_BASE_URL`.

---

## 2. Deployment & Rollback Strategy (Not Executed in Phase 8)
1. **Pre-Deploy:** Verify all 3 CI jobs pass; take an automated MySQL snapshot before schema changes.
2. **Deploy Order:**
   - Put maintenance mode on API if breaking schema change (`php artisan down --retry=60`).
   - Deploy backend artifact, run `php artisan migrate --force` using `eduquest_migrator` credentials, warm caches (`php artisan config:cache`, `route:cache`).
   - Deploy static `dist/` bundles for `game-client` and `teacher-builder` with `VITE_API_BASE_URL` pointing to the HTTPS `/api/v1` origin.
   - Verify `GET /api/v1/health` and `GET /api/v1/health/ready` return `200`, then `php artisan up`.
3. **Rollback Rules:**
   - **Code-only rollback:** Switch symlink/container back to previous release tag.
   - **Schema rollback:** All Phase 2/3/6 migrations implement `down()`, **but** rolling back `DROP TABLE` migrations in production destroys newly written gameplay/course rows—prefer forward-fix migrations or restoring from the pre-deploy MySQL backup.
