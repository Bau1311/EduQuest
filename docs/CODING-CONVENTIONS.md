# EduQuest — Coding Conventions

This document summarizes the project conventions enforced by `.agents/rules/`.

## 1. Naming & File Structure
- **PHP / Laravel (`backend/`)**: PSR-4 `PascalCase.php` for classes; `camelCase` for methods/variables; `snake_case` for config keys, routes, and DB columns/tables (plural table names).
- **Vue 3 (`frontend/teacher-builder/`)**: `PascalCase.vue` for components; `use*.ts` (`camelCase`) for composables; `kebab-case` folders.
- **Phaser 3 (`frontend/game-client/`)**: `PascalCase` for Scenes and entity classes (`WorldScene`, `Player`); `camelCase` for methods/variables; centralized asset registry.

## 2. Backend Conventions
- Keep controllers thin: `FormRequest` (validation) -> `Policy` (authorization) -> `Engine/Service` (domain logic) -> `JsonResource` (output).
- Wrap multi-table state changes in `DB::transaction(...)`.
- Never place business logic in controllers or raw SQL in views/services.

## 3. Frontend Conventions
- Enable TypeScript `strict: true` in both `game-client` and `teacher-builder`.
- Use Vue 3 `<script setup lang="ts">` with typed `defineProps` and `defineEmits`.
- Keep Phaser rendering/physics separate from API calls; never send HTTP requests inside `update()`.

## 4. API & Database Conventions
- Version all routes under `/api/v1/`.
- Use standard `{ "data": ... }` and `{ "error": { "code", "message", "details" } }` JSON envelopes.
- Every schema change requires a new reversible migration (`up()` and `down()`).

## 5. Testing & Documentation Conventions
- Write unit tests for backend engines and feature tests for API endpoints (including `401`/`403`/`422` and anti-tampering cases).
- Run tests, `tsc --noEmit`, linters, and builds after final edits—never claim unverified passes.
- Keep `docs/API-CONTRACT.md`, `docs/DATABASE-DESIGN.md`, and `docs/DECISIONS/` synchronized with code changes.
