# EduQuest — Phase 8.2 Environment & Secrets Management

## 1. Environment Variable Classification

### Backend (`backend/.env.example`)
- **Required (All Environments):** `APP_NAME`, `APP_ENV`, `APP_KEY` (unique per environment), `APP_URL`, `DB_CONNECTION=mysql`, `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`, `SANCTUM_EXPIRATION=480`.
- **Required (Production-Only):** `APP_DEBUG=false`, `FRONTEND_GAME_URL` (HTTPS origin), `FRONTEND_BUILDER_URL` (HTTPS origin), `MAIL_MAILER=smtp`, `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_FROM_ADDRESS`, `MYSQL_ATTR_SSL_CA` (if remote DB).
- **Optional:** `LOG_CHANNEL=daily`, `LOG_LEVEL=info`, `LOG_DAILY_DAYS=14`, `QUEUE_CONNECTION=database`.
- **Development/Demo-Only (Never set in Production):** `DEMO_TEACHER_PASSWORD`, `DEMO_STUDENT_PASSWORD`.
- **Test-Only (`phpunit.xml`):** `APP_ENV=testing`, `DB_CONNECTION=sqlite`, `DB_DATABASE=:memory:`, `MAIL_MAILER=array`, `CACHE_STORE=array`.

### Frontends (`frontend/game-client/.env.example`, `frontend/teacher-builder/.env.example`)
- **Required (Production Build):** `VITE_API_BASE_URL` (must point to HTTPS API origin, never `http://127.0.0.1:8000` in production).
- **Prohibited in Frontend Env:** Database credentials, `APP_KEY`, Sanctum tokens, SMTP secrets, or challenge `secret_config`.

---

## 2. Secrets Audit & History Check
- `.gitignore` excludes `.env`, `.env.*` (except `!.env.example`), `*.pem`, `*.key`, `*.crt`, `vendor/`, `node_modules/`, and `dist/`.
- No `.env` files, private keys, or live credentials have been committed to Git history.
- **Rotation Policy:** Rotate `APP_KEY`, DB passwords, and SMTP secrets independently per environment (`staging` vs `production`). Never log `Authorization` headers, passwords, reset tokens, or `secret_config`.
