# EduQuest — Project Handover Guide

## 1. System Overview
EduQuest is a data-driven educational escape-room platform built as a modular monolith:
- **Backend (`backend/`):** PHP `8.5`, Laravel `13.49`, Sanctum `4.5`, Eloquent ORM, MySQL `8.0` (InnoDB)
- **Game Client (`frontend/game-client/`):** TypeScript `5.8`, Phaser `3.88`, Vite `6`
- **Teacher Builder (`frontend/teacher-builder/`):** TypeScript `5.8`, Vue `3.5`, Vue Router `4.5`, Vite `6`

---

## 2. Local Development & Demo Runbook

### Prerequisites
- PHP `8.5+` (`pdo_mysql`, `pdo_sqlite`, `mbstring`, `intl`), Composer `2.10+`, Node.js `24 LTS` (`.nvmrc`), MySQL `8.0+` (or SQLite for local dry-run).

### 1. Start Backend (`:8000`)
```powershell
cd backend
composer install --no-interaction
cp .env.example .env
# Set APP_ENV=local, DB_CONNECTION=mysql (or sqlite), DEMO_TEACHER_PASSWORD, DEMO_STUDENT_PASSWORD
php artisan key:generate
php artisan migrate
php artisan db:seed --class=DemoEscapeRoomSeeder
php artisan serve --port=8000
```

### 2. Start Teacher Builder (`:5174`)
```powershell
cd frontend/teacher-builder
npm ci
npm run dev
```

### 3. Start Phaser Game Client (`:5173`)
```powershell
cd frontend/game-client
npm ci
npm run dev
```

### Demo Flow
1. Sign in to Teacher Builder (`:5174`) with `demo.teacher@eduquest.test` to inspect `DEMO-101` / `The Algorithm Vault`.
2. Sign in to Game Client (`:5173`) with `demo.student@eduquest.test`, launch `The Algorithm Vault`, collect `Silver Key` (`[E]`), solve challenges, and click `[ Finish ]`.
*(Passwords are supplied via `DEMO_TEACHER_PASSWORD` and `DEMO_STUDENT_PASSWORD` environment variables—never hardcode or commit credentials.)*
