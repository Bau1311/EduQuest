# EduQuest

**EduQuest** is a game-based learning platform where lecturers create educational escape-room games and students play them as real 2D games featuring tile-based maps, controllable characters, movement and collision, interactive objects and NPCs, inventory, quests, puzzles, and progression.

## Architecture & Stack

- **Backend**: PHP, Laravel, Laravel Sanctum, Eloquent ORM (REST API, server-authoritative game engines)
- **Database**: MySQL
- **Game Client**: TypeScript + Phaser 3 (2D rendering, movement, collision, local interaction)
- **Teacher Builder**: Vue 3 + TypeScript (web-based content creation interface)

## Repository Structure

```text
eduquest/
├── AGENTS.md                  # Authoritative AI agent governance instructions
├── GEMINI.md                  # Compatibility pointer to AGENTS.md
├── README.md                  # Project overview
├── .agents/
│   ├── rules/                 # Global engineering rules (01–06)
│   └── skills/                # Task-specific agent workflow skills
├── backend/                   # Laravel REST API (Phase 1+)
├── frontend/
│   ├── game-client/           # Phaser 3 + TypeScript runtime (Phase 1+)
│   └── teacher-builder/       # Vue 3 + TypeScript authoring UI (Phase 1+)
└── docs/
    ├── ARCHITECTURE.md        # System & engine architecture
    ├── DATABASE-DESIGN.md     # Conceptual domain model & relationships
    ├── API-CONTRACT.md        # API principles & proposed endpoint groups
    ├── DEVELOPMENT-PLAN.md    # Phased roadmap (Phase 0–9)
    ├── CODING-CONVENTIONS.md  # Summary of code & repo conventions
    └── DECISIONS/             # Architecture Decision Records (ADRs)
```

## Current Status

**Phase 0 — Governance and Project Foundation**: Governance rules, agent skills, and foundational architecture documentation are established. Application scaffolding (`backend/`, `frontend/game-client/`, `frontend/teacher-builder/`) will be initialized in Phase 1.
