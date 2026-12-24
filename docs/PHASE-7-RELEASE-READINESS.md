# EduQuest — Phase 7 Release-Readiness & Demo Runbook

- **Verdict:** `PHASE_7_PASS_WITH_MYSQL_BLOCKER`
- **Production Readiness:** **NOT PRODUCTION READY** until live MySQL/InnoDB integration tests, SMTP infrastructure, and production environment hardening are verified.

---

## 1. Local Demo Setup & Runbook

### Prerequisites
- PHP `8.5+` (with `pdo_mysql` / `pdo_sqlite`), Composer `2.10+`
- Node.js `24 LTS` (see `.nvmrc`), npm `11+`
- Local MySQL `8.0+` (or SQLite for local dry-run)

### Step 1: Backend API (`backend/`)
```powershell
cd backend
composer install --no-interaction
# Configure .env (DB_CONNECTION=mysql, DB_DATABASE=eduquest_demo, DEMO_TEACHER_PASSWORD, DEMO_STUDENT_PASSWORD)
php artisan migrate
php artisan db:seed --class=DemoEscapeRoomSeeder
php artisan serve --port=8000
```

### Step 2: Teacher Builder (`frontend/teacher-builder/`)
```powershell
cd frontend/teacher-builder
npm install
npm run dev   # http://localhost:5174
```

### Step 3: Phaser Game Client (`frontend/game-client/`)
```powershell
cd frontend/game-client
npm install
npm run dev   # http://localhost:5173
```

### Demo Accounts (Created by `DemoEscapeRoomSeeder`)
- **Teacher:** `demo.teacher@eduquest.test` (password via `DEMO_TEACHER_PASSWORD` env)
- **Student:** `demo.student@eduquest.test` (password via `DEMO_STUDENT_PASSWORD` env)
- **Demo Content:** Course `DEMO-101`, Published Game `The Algorithm Vault` (2 rooms, 5 challenges covering all 5 `ChallengeType`s).

---

## 2. Known Risks & Remaining Items Before Production
1. **MySQL / InnoDB Verification (`BLOCKED`):** Start MySQL, create an isolated `eduquest_test` database, and run `php artisan test` against MySQL to verify `lockForUpdate()`, InnoDB foreign keys, and migration compatibility.
2. **Production Assets:** Phaser Game Client currently uses procedural placeholder textures (`generatePlaceholderTextures`) until production spritesheets/tilemaps are supplied.
3. **SMTP & Queue:** Password reset uses configurable mail broker (`log`/`array` locally); configure production SMTP before go-live.
4. **Dev Dependency Advisories:** Teacher Builder has 5 moderate dev-only advisories inside `@vue/test-utils` (`js-beautify`/`minimatch` chain); not included in production `dist/`.
