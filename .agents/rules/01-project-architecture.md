# Rule 01 — Project Architecture

## 1. Overall System Architecture
EduQuest is a modular monolith backend paired with two independent TypeScript frontend clients communicating exclusively over a versioned REST API:
- **Backend (`backend/`)**: PHP + Laravel + Laravel Sanctum + Eloquent ORM + MySQL.
- **Game Client (`frontend/game-client/`)**: TypeScript + Phaser 3.
- **Teacher Builder (`frontend/teacher-builder/`)**: Vue 3 + TypeScript.

Do not introduce microservices, message brokers, or multiplayer/realtime servers in the MVP.

## 2. System Responsibilities
- **Laravel Backend**: Owns domain data, authentication/authorization, escape-room definitions, and all authoritative game engines (Game, Rule, Quest, Challenge, Inventory, Scoring, Progress). Validates meaningful player actions and persists state.
- **Phaser Game Client**: Owns 2D tilemap rendering, sprites/animations, camera, keyboard/pointer input, local movement, collision detection, proximity/interaction prompts, and local UI state synchronization with API responses.
- **Vue Teacher Builder**: Owns lecturer workflows—creating/editing courses, games, maps/rooms, objects, items, quests, challenges, and unlock rules, plus viewing student analytics.

## 3. Frontend / Backend Boundaries
- Neither frontend may access MySQL directly or bypass the REST API.
- The Game Client must NEVER compute authoritative scores, XP, rewards, permissions, or unlock outcomes. It submits player intent (e.g., interact, answer challenge, use item) and renders the server-returned state.
- The Teacher Builder must use the same backend domain models and API contracts as the Game Client.

## 4. Module Boundaries & Dependency Direction
- **Backend**: `Routes -> Controllers -> FormRequests / Policies -> Domain Services & Engines -> Models (Eloquent) -> MySQL`.
  - Controllers must stay thin: parse validated input, invoke a service/engine, return an API Resource.
  - Business logic belongs in dedicated Domain Services / Engines, never in controllers or models.
- **Game Client**: `Scenes -> Systems / Managers -> API Client -> Types/Contracts`.
  - Rendering/scene code must not contain raw `fetch`/HTTP logic or authoritative game rules.
- **Teacher Builder**: `Views -> Components -> Composables / Stores -> API Client -> Types/Contracts`.
  - Vue components must not contain raw HTTP calls or complex business transformations.

## 5. Circular Dependencies & Duplicated Logic
- **No circular dependencies**: Modules must form a directed acyclic graph (DAG). Shared types or utilities must live in a lower-level shared module, never imported mutually between peers.
- **No duplicated business logic**: Validation rules, unlock evaluation, scoring formulas, and quest state transitions must exist in exactly one place (the Laravel backend). Do not re-implement them in Phaser or Vue.

## 6. Architectural Changes & New Patterns
- Do not introduce new architectural patterns (e.g., CQRS, event sourcing, GraphQL, WebSockets, state-management swaps) without a documented Architecture Decision Record (ADR) in `docs/DECISIONS/` and explicit project approval.
- Any approved change to boundaries, engines, or data flow must be reflected in `docs/ARCHITECTURE.md` in the same task.
