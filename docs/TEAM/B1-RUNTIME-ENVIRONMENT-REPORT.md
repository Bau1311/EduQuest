# EduQuest — B1 Runtime Verification Environment Report

- **Date:** 2026-12-24
- **Branch:** `work/backend`
- **Scope:** Survey and prepare an isolated runtime verification environment for B1 without modifying business logic, API contracts, or frontend code.

---

## 1. Current Environment Assessment

| Component | Requirement (`composer.json` / `.github/workflows/ci.yml`) | Current Local State | Status |
|---|---|---|---|
| **PHP** | `^8.3` (CI uses `8.5`; Docker test uses `8.4-cli`) | `php.exe` not installed / not in `PATH` (`C:\xampp\php` missing) | MISSING |
| **PHP Extensions** | `mbstring`, `pdo_mysql`, `pdo_sqlite`, `intl`, `bcmath`, `zip`, `pcntl` | N/A (no local PHP) | MISSING |
| **Composer** | Composer 2.x (`composer.lock` present) | `composer.bat` installed, fails without `php` | BLOCKED |
| **Composer Dependencies** | `laravel/framework ^13.17`, `laravel/sanctum ^4.0`, `phpunit/phpunit ^12.5.12`, `laravel/pint ^1.27` | `backend/vendor/` not installed | MISSING |
| **SQLite Test Config** | `backend/phpunit.xml` (`DB_CONNECTION=sqlite`, `:memory:`) | Present and valid | READY |
| **MySQL Test Config** | `backend/phpunit.mysql.xml` (`DB_CONNECTION=mysql`) | Present and valid | READY |
| **Host MySQL 8.0** | `MySQL80` Windows service (`127.0.0.1:3306`) | Running (`Automatic`) — **DO NOT USE FOR `RefreshDatabase`** | PROTECTED |
| **Docker** | Docker Engine + Compose | `Docker 28.4.0` installed; `com.docker.service` / Docker Desktop is `Stopped` | STOPPED |

### Observations on Configuration Files
- `backend/composer.json` requires `"php": "^8.3"` and `"laravel/framework": "^13.17"`.
- `backend/phpunit.xml` configures isolated in-memory SQLite (`:memory:`) for fast tests.
- `backend/phpunit.mysql.xml` switches `DB_CONNECTION` to `mysql` and inherits `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, and `DB_PASSWORD` from process environment variables.
- `.github/workflows/ci.yml` already defines the authoritative CI workflow (`backend-mysql` job using `mysql:8.0` and PHP `8.5`).

---

## 2. Missing Components

1. Active PHP 8.3+ runtime (`php.exe`) with required extensions (`mbstring`, `pdo_mysql`, `pdo_sqlite`, `intl`).
2. Installed `backend/vendor/` packages (`composer install`).
3. Running Docker daemon (Docker Desktop) to spin up the isolated `php-test` + `mysql-test` (`mysql:8.0` InnoDB) containers.

---

## 3. Recommended Option for Windows

**Recommended:** **Isolated Docker Compose (`backend/docker-compose.test.yml`)** with `php:8.4-cli` and `mysql:8.0` InnoDB.

**Why Docker Compose over native Windows PHP installation:**
1. **Zero risk to host `MySQL80`:** `MySQL80` is already running on Windows port `3306`. `backend/docker-compose.test.yml` runs `mysql:8.0` on an isolated internal bridge network (`mysql-test:3306`) with **no host port `3306` binding**, eliminating any chance of `RefreshDatabase` or `migrate:fresh` wiping a real local database.
2. **Matches CI (`ubuntu-latest` + `mysql:8.0`):** Reproduces Linux case-sensitivity, `utf8mb4_unicode_ci`, and InnoDB row-locking behavior (`lockForUpdate()`, `VIRTUAL` generated column `active_lock`).
3. **No secrets in Git:** Uses `MYSQL_ALLOW_EMPTY_PASSWORD: "yes"` on the non-exposed internal test network only.

*(Alternative: Install PHP 8.4/8.5 + Composer on Windows and run `php artisan test` against SQLite `:memory:`, plus a dedicated `eduquest_test` schema on `MySQL80` — higher risk of accidental DB targeting if `.env` is misconfigured.)*

---

## 4. Configuration Files Added (Test-Only)

- [`backend/docker/php-test.Dockerfile`](file:///c:/Users/tungb/Downloads/EduQuest/backend/docker/php-test.Dockerfile) — PHP 8.4 CLI + Composer 2 + `mbstring`, `pdo_mysql`, `pdo_sqlite`, `intl`, `bcmath`, `pcntl`, `zip`.
- [`backend/docker-compose.test.yml`](file:///c:/Users/tungb/Downloads/EduQuest/backend/docker-compose.test.yml) — Isolated `mysql:8.0` (`eduquest_test`) + `php-test` service.

No production configuration, `.env`, business logic, API contract, or frontend files were modified.

---

## 5. Execution Guide (Run After Starting Docker Desktop)

1. **Start Docker Desktop** on Windows and wait until `docker info` succeeds.
2. **Start isolated MySQL 8.0 & build PHP test container:**
   ```powershell
   docker compose -f backend/docker-compose.test.yml up -d --build mysql-test
   ```
3. **Install Composer dependencies & prepare test `.env` (inside container):**
   ```powershell
   docker compose -f backend/docker-compose.test.yml run --rm php-test bash -lc "composer install --no-interaction --prefer-dist && cp -n .env.example .env && php artisan key:generate --ansi"
   ```
4. **PHP Syntax Lint:**
   ```powershell
   docker compose -f backend/docker-compose.test.yml run --rm php-test bash -lc "find app database tests -name '*.php' -print0 | xargs -0 -n1 php -l"
   ```
5. **Laravel Pint Style Check:**
   ```powershell
   docker compose -f backend/docker-compose.test.yml run --rm php-test ./vendor/bin/pint --test
   ```
6. **B1 Regression Tests (SQLite & MySQL 8.0):**
   ```powershell
   docker compose -f backend/docker-compose.test.yml run --rm php-test php artisan test --filter=Phase10
   docker compose -f backend/docker-compose.test.yml run --rm php-test bash -lc "php artisan migrate --force && ./vendor/bin/phpunit -c phpunit.mysql.xml --filter=Phase10"
   ```
7. **Full PHPUnit Suite (MySQL 8.0 InnoDB & SQLite):**
   ```powershell
   docker compose -f backend/docker-compose.test.yml run --rm php-test bash -lc "php artisan migrate --force && ./vendor/bin/phpunit -c phpunit.mysql.xml"
   docker compose -f backend/docker-compose.test.yml run --rm php-test php artisan test
   ```
8. **Teardown:**
   ```powershell
   docker compose -f backend/docker-compose.test.yml down -v
   ```

---

## 6. Data Protection Risks & Safeguards

- **Host `MySQL80` Protection:** Never run `php artisan migrate:fresh` or `phpunit.mysql.xml` against `127.0.0.1:3306` if `MySQL80` holds real data. The provided `docker-compose.test.yml` uses `DB_HOST=mysql-test` on an isolated Docker network with no host port mapping.
- **No Secrets Committed:** `docker-compose.test.yml` contains no production credentials or tokens.
- **Test Execution:** No tests have been executed yet in this task.

---

## 7. Verdict

**`ENVIRONMENT_PARTIALLY_READY`**

Test configuration (`phpunit.xml`, `phpunit.mysql.xml`, `backend/docker/php-test.Dockerfile`, `backend/docker-compose.test.yml`) and execution instructions are prepared and isolated. Runtime execution remains blocked until Docker Desktop is started (or native PHP 8.3+ is installed) and `composer install` is run.
