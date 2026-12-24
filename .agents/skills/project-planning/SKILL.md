---
name: project-planning
description: Analyze EduQuest feature requirements, break them into small phase-aligned tasks, map dependencies and risks, and define clear acceptance criteria without scope creep.
---

# Project Planning Skill

Use this skill before starting any multi-step feature, cross-layer change, or new phase in `docs/DEVELOPMENT-PLAN.md`.

## Step-by-Step Workflow

1. **Check Phase Alignment**
   - Read `docs/DEVELOPMENT-PLAN.md` and `AGENTS.md`.
   - Confirm the requested work belongs to the active phase. Reject or defer out-of-scope features (e.g., multiplayer, general-purpose engine features).

2. **Inspect Affected Modules & Contracts**
   - Identify which layers are impacted: `backend/`, `frontend/game-client/`, `frontend/teacher-builder/`, or `docs/`.
   - Check `docs/API-CONTRACT.md` and `docs/DATABASE-DESIGN.md` to see if contracts or schemas are affected.

3. **Break Down Into Small, Ordered Tasks**
   - Split work into vertical or dependency-ordered tasks (typically 3–8 tasks):
     - Schema / Migration (delegate to `database-migrations` skill).
     - Backend Engine / Service / API (delegate to `laravel-backend` skill).
     - Frontend Integration (delegate to `phaser-game-client` or `vue-teacher-builder` skill).
     - Verification (delegate to `testing-and-debugging` skill).

4. **Define Acceptance Criteria per Task**
   - Specify observable outcomes: endpoint status codes, validation rules, UI states, and required test cases.
   - Verify server-authoritative boundaries (no client-side score/unlock decisions).

5. **Identify Risks & Dependencies**
   - List technical blockers, contract synchronization needs, and data integrity risks before writing code.
