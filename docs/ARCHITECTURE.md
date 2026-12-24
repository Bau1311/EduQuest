# EduQuest — System Architecture

## 1. System Overview
EduQuest is a data-driven educational escape-room platform composed of three decoupled applications sharing a single REST API:

```text
+---------------------------+       HTTPS / REST JSON       +---------------------------+
|  Phaser 3 Game Client     | <---------------------------> |                           |
|  (TypeScript, Student)    |     Laravel Sanctum Auth      |   Laravel 11+ Backend     |
+---------------------------+                               |   (PHP, Modular Monolith) |
                                                            |                           |
+---------------------------+       HTTPS / REST JSON       |   Core Game Engines       |
|  Vue 3 Teacher Builder    | <---------------------------> |   & Eloquent ORM          |
|  (TypeScript, Lecturer)   |     Laravel Sanctum Auth      +-------------+-------------+
+---------------------------+                                             |
                                                                          v
                                                            +---------------------------+
                                                            |          MySQL            |
                                                            +---------------------------+
```

**Core Principle:** Laravel is **authoritative** for all meaningful game state changes (progression, inventory, quests, unlocks, challenges, XP, and scores). Phaser handles **real-time 2D rendering, player movement, collision, and local interaction prompts**.

---

## 2. Component Responsibilities

### 2.1 Game Client (`frontend/game-client/`)
- **Technology:** TypeScript + Phaser 3.
- **Responsibilities:**
  - Load tile-based maps, sprites, and room definitions from the API.
  - Render the 2D escape-room world, controllable player character, NPCs, doors, and interactive objects.
  - Run local 60 FPS Arcade Physics movement, wall/object collision, and proximity detection.
  - Display HUD overlays (inventory bar, active quests, XP/score) and challenge/dialogue modals.
  - Dispatch discrete API requests only on meaningful player actions (start/resume session, interact, submit answer, use item)—never per frame or per movement step.

### 2.2 Teacher Builder (`frontend/teacher-builder/`)
- **Technology:** Vue 3 + TypeScript.
- **Responsibilities:**
  - Provide teacher workflows for managing courses, escape-room games, maps/rooms, interactive objects, items, quests, challenges, and unlock rules.
  - Publish/unpublish games and review student completion results and scores.
  - Consume the same domain definitions and API contract as the Game Client.

### 2.3 Laravel Backend (`backend/`)
- **Technology:** PHP, Laravel, Laravel Sanctum, Eloquent ORM.
- **Responsibilities:**
  - Serve the versioned `/api/v1/` REST API.
  - Enforce authentication (Sanctum Bearer Tokens) and role-based authorization (`student`, `teacher`, `admin`) via `EnsureUserIsActive`, `EnsureRole`, and Laravel Policies.
  - Validate all requests and execute authoritative game logic inside dedicated engines.
  - Persist state atomically in MySQL via database transactions.

---

## 3. Core Backend Engines

All game rules live once in `backend/app/Engines/` (or `Services/`)—never duplicated in Phaser or Vue:

1. **Game Engine**: Manages `GameSession` lifecycle (start, resume, room transitions, completion, timeout/abandonment) and aggregates state snapshots for the client.
2. **Rule Engine**: Evaluates `UnlockRule` conditions (required items, completed quests, solved challenges, prerequisite flags) to determine whether a door, object, or room transition is permitted.
3. **Quest Engine**: Tracks quest activation, objective progression, and completion triggers.
4. **Challenge Engine**: Validates student answers/solutions for educational puzzles and challenges, enforces attempt limits, and records outcomes.
5. **Inventory Engine**: Manages item acquisition, consumption, and capacity/uniqueness rules within a `GameSession`.
6. **Scoring Engine**: Computes authoritative XP, challenge points, time/hint modifiers, and final game scores.
7. **Progress Engine**: Persists per-session and per-room progress, completion timestamps, and achievement triggers.

---

## 4. Data Storage (MySQL)
- Relational persistence via Eloquent ORM and strict Laravel migrations.
- Foreign keys, unique constraints, and composite indexes enforce referential integrity.
- Neither frontend connects directly to MySQL.

---

## 5. Communication & Future Realtime Note
- **MVP Communication:** Synchronous REST over HTTPS with JSON payloads and Laravel Sanctum bearer/cookie authentication.
- **Optional Future Realtime Communication:** WebSockets (e.g., Laravel Reverb) for live lecturer dashboards or cooperative multiplayer are **explicitly out of scope for the MVP** and would require a future ADR.

---

## 6. Typical Gameplay Data Flow
1. Student authenticates via Sanctum and selects a published game.
2. Game Client calls `POST /api/v1/games/{game}/sessions` (or resumes an active session) and receives the current room map, objects, quests, inventory, and score snapshot.
3. Student moves locally in Phaser (no network calls).
4. Student approaches a locked door or puzzle terminal and presses `[E]` -> Phaser sends a discrete `POST /api/v1/sessions/{session}/interact` or `.../challenges/{challenge}/submit` request.
5. Laravel authenticates the student, verifies session ownership, runs `RuleEngine` / `ChallengeEngine` / `InventoryEngine` / `QuestEngine` / `ScoringEngine` inside a `DB::transaction`, and returns the updated authoritative state delta.
6. Phaser updates local visuals (unlocks door, updates HUD inventory/quests/XP).

---

## 7. Security Boundaries
- **Trust Boundary:** Everything running in the browser (Phaser & Vue) is untrusted.
- Client-submitted scores, XP, unlock flags, or inventory mutations are rejected by design; the server computes all outcomes from validated actions and persisted state.
- Teachers can only mutate their own courses/games; students can only mutate their own active sessions.
- Challenge validation secrets (`secret_config`) are never returned in student-facing API responses.
- Authentication tokens are kept in application memory only (never `localStorage` or `sessionStorage`).
