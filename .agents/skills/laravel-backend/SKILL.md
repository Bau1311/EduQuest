---
name: laravel-backend
description: Implement EduQuest Laravel backend modules following thin controllers, FormRequests, Policies, Domain Services/Engines, and API Resources with feature and unit tests.
---

# Laravel Backend Skill

Use this skill when implementing API endpoints, domain engines, authorization policies, or business services in `backend/`.

## Step-by-Step Workflow

1. **Review Contracts & Rules**
   - Read `.agents/rules/01-project-architecture.md`, `03-api-and-database.md`, and `05-security.md`.
   - Check `docs/API-CONTRACT.md` for the target endpoint path, request/response shape, and error codes.

2. **Define Request & Authorization Boundaries**
   - Create a `FormRequest` class for input validation (types, enums, ownership/existence checks).
   - Create or update a Laravel `Policy` to enforce RBAC (`student`, `lecturer`, `admin`) and resource ownership.

3. **Implement Domain Logic in Services / Engines**
   - Place business rules in dedicated classes under `app/Services/` or `app/Engines/` (e.g., `GameEngine`, `RuleEngine`, `QuestEngine`, `ChallengeEngine`, `InventoryEngine`, `ScoringEngine`, `ProgressEngine`).
   - Wrap multi-table state changes (progression, inventory grants, XP awards) in `DB::transaction(...)` with appropriate locking to prevent replay/duplicate exploits.
   - Keep Eloquent Models focused on relationships, casts, and scopes—never HTTP or complex orchestration logic.

4. **Wire Thin Controller & API Resource**
   - Controller method should only: authorize -> receive validated data -> call Service/Engine -> return `JsonResource` with the standard `{ "data": ... }` envelope.
   - Register routes under `/api/v1/` with `auth:sanctum` and role/policy middleware.

5. **Write Backend Tests & Verify**
   - Add unit tests for Engine/Service rules and feature tests for endpoints (happy path, `422` validation, `401`/`403` authorization, and anti-tampering cases).
   - Update `docs/API-CONTRACT.md` if any endpoint contract was finalized or changed.
