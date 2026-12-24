# EduQuest — Root Agent Instructions

**EduQuest** is a game-based learning platform where lecturers create educational escape-room games and students play them as real 2D games (tile-based maps, controllable character, movement, collision, interactive objects/NPCs, inventory, quests, puzzles, and progression).

This file is the **authoritative entry point** for all AI coding agents and developers working in this repository.

---

## Mandatory Agent Workflow

Every coding agent working on EduQuest MUST follow these 12 rules:

1. **Read root instructions first**: Read this `AGENTS.md` completely before modifying any code or documentation.
2. **Read relevant rules and skills**: Before starting any task, read the applicable files in `.agents/rules/` and the relevant workflow skill in `.agents/skills/<skill>/SKILL.md`.
3. **Inspect the repository first**: Check existing files, folder structure, and documentation before proposing or making changes.
4. **Respect locked architecture & technology**: Follow the locked stack (Laravel + MySQL REST API, Phaser 3 + TypeScript Game Client, Vue 3 + TypeScript Teacher Builder) and architectural boundaries. Do not switch frameworks or introduce microservices without a documented ADR and explicit approval.
5. **Reuse existing modules**: Reuse established services, utilities, components, and patterns instead of duplicating logic.
6. **Never rewrite unrelated files**: Keep changes strictly scoped to the assigned task.
7. **Never silently change contracts or schemas**: Any change to `docs/API-CONTRACT.md` or database schema must be explicitly coordinated, documented, and synchronized across backend and frontends.
8. **Never install unnecessary dependencies**: Do not add packages unless justified, compatible, and approved for the current phase.
9. **Never delete or overwrite user work**: Never remove or overwrite existing work without explicit approval.
10. **Never claim unverified success**: Never report that a command, build, linter, or test passed unless you actually executed it after your final edit and observed it pass.
11. **Keep documentation synchronized**: Update relevant `docs/` and `docs/DECISIONS/` when architecture, contracts, or conventions change.
12. **Provide a clear implementation report**: After every task, report files changed, verification commands executed and their exact results, and any unresolved issues or risks.

---

## Locked Technology Stack

| Layer | Technology | Notes |
| --- | --- | --- |
| **Backend** | PHP, Laravel, Laravel Sanctum, Eloquent ORM | REST API, server-authoritative game logic |
| **Database** | MySQL | Relational storage with strict foreign keys & indexes |
| **Game Client** | TypeScript, Phaser 3 | 2D rendering, movement, collision, local interaction |
| **Teacher Builder** | Vue 3, TypeScript | Web-based escape-room content authoring UI |

*Compatible stable versions will be selected and documented during Phase 1 (Application Initialization).*

---

## Core Engineering Constraints

- **Server-authoritative**: The Game Client must NEVER determine authoritative scores, rewards, permissions, or unlock decisions. Laravel validates meaningful game actions and persists progression.
- **No per-frame networking**: The Game Client must NEVER send network requests every frame or on ordinary player movement.
- **Single source of truth**: Do not duplicate game rules across backend, Game Client, and Teacher Builder. Teacher Builder and Game Client must consume consistent API contracts and domain definitions.
- **Focused scope**: Build a focused, data-driven 2D escape-room runtime—not a general-purpose game engine, not a quiz website, and not a microservices architecture.
- **No giant classes**: Avoid giant controllers, giant Vue components, or giant services.
- **Phase discipline**: Do not implement features outside the current phase in `docs/DEVELOPMENT-PLAN.md` (no multiplayer/realtime in the initial MVP).

---

## Repository Map

- `.agents/rules/` — Mandatory engineering rules (`01` through `06`)
- `.agents/skills/` — Step-by-step workflow skills for planning, Laravel, Phaser, Vue, migrations, and testing
- `docs/` — Architecture, database design, API contract, development plan, coding conventions, and ADRs (`docs/DECISIONS/`)
- `backend/` — Laravel API application (initialized in Phase 1)
- `frontend/game-client/` — Phaser 3 + TypeScript game client (initialized in Phase 1)
- `frontend/teacher-builder/` — Vue 3 + TypeScript authoring UI (initialized in Phase 1)
