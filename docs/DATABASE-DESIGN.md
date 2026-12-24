# EduQuest — Conceptual Database Design

> [!IMPORTANT]
> This document describes the **initial conceptual domain model** for EduQuest. It is **NOT** a final migration specification. Exact column types, JSON payload schemas, and pivot structures will be finalized during Phase 3 alongside `docs/API-CONTRACT.md`.

---

## 1. Core Domain Entities

### Identity & Academic Structure
- **Users (`users`)**: Platform accounts (`id`, `name`, `email`, `password`, timestamps).
- **Roles (`roles` / `role_user` or role column)**: Access roles (`student`, `lecturer`, `admin`).
- **Courses (`courses`)**: Academic courses owned by a lecturer (`lecturer_id -> users.id`), organizing games and enrolled students.

### Authoring / Game Definition (Data-Driven World)
- **Games (`games`)**: Top-level escape-room game belonging to a course (`course_id -> courses.id`), with title, description, difficulty, publish status, and settings.
- **Game Maps (`game_maps`)**: Tilemap asset/layout configuration for a game (`game_id -> games.id`), referencing Tiled JSON or structured grid data.
- **Rooms (`rooms`)**: Distinct playable spaces within a game (`game_id -> games.id`, `game_map_id -> game_maps.id`), including spawn coordinates and entry rules.
- **Game Objects (`game_objects`)**: Interactive entities placed in a room (`room_id -> rooms.id`)—e.g., doors, chests, terminals, clues, NPCs—with coordinates, sprite/type, and interaction metadata.
- **Items (`items`)**: Collectible or usable inventory items defined for a game (`game_id -> games.id`), such as keys, notes, or lab tools.
- **Quests (`quests`)**: Structured learning/gameplay objectives within a game (`game_id -> games.id`), ordered or branched with completion criteria.
- **Challenges (`challenges`)**: Educational puzzles or tasks attached to game objects/quests (`game_id -> games.id`, optional `game_object_id`, `quest_id`).
- **Challenge Questions (`challenge_questions`)**: Individual prompts, options, or puzzle steps within a challenge (`challenge_id -> challenges.id`), including server-side answer keys.
- **Unlock Rules (`unlock_rules`)**: Data-driven conditions (`game_id -> games.id`) linking a target entity (door, room, object, quest) to prerequisite conditions (e.g., has `item_id`, solved `challenge_id`, completed `quest_id`).

### Runtime / Student Progression (Authoritative State)
- **Game Sessions (`game_sessions`)**: A student's playthrough instance (`user_id -> users.id`, `game_id -> games.id`), tracking status (`in_progress`, `completed`, `abandoned`), `current_room_id`, start/end timestamps.
- **Player Progress (`player_progress`)**: Granular state per session (`game_session_id -> game_sessions.id`) tracking unlocked rooms/objects, completed quests, and solved challenges.
- **Inventory (`inventories` / `session_items`)**: Items currently held or consumed by a student in a session (`game_session_id`, `item_id`, `quantity`, `is_consumed`).
- **Scores (`scores`)**: Authoritative XP, challenge points, time/hint bonuses, and final score per session (`game_session_id -> game_sessions.id`).
- **Achievements (`achievements` / `user_achievements`)**: Milestone badges earned by students based on gameplay/learning outcomes.

---

## 2. Conceptual Relationships

```text
User (Lecturer) ──1:N──> Course ──1:N──> Game
Game ──1:N──> GameMap ──1:N──> Room ──1:N──> GameObject
Game ──1:N──> Item
Game ──1:N──> Quest ──1:N──> Challenge ──1:N──> ChallengeQuestion
Game ──1:N──> UnlockRule (references target Room/GameObject/Quest + required conditions)

User (Student) ──1:N──> GameSession <──N:1── Game
GameSession ──1:N──> PlayerProgress
GameSession ──1:N──> Inventory (SessionItem) ──N:1──> Item
GameSession ──1:1/N──> Score
User ──M:N──> Achievement
```

---

## 3. Unresolved Design Decisions (To Be Finalized in Phase 3)
1. **Role representation**: Single `role` enum column on `users` vs. many-to-many `roles`/`role_user` tables (if users can hold multiple roles).
2. **Course enrollment**: Explicit `course_enrollments` table vs. open access / join-code model for students.
3. **Map storage format**: Tiled JSON stored in `game_maps.data` (JSON column / file path) vs. normalized tile/layer tables.
4. **Unlock rule schema**: Polymorphic `target_type`/`target_id` with JSON condition payload vs. normalized `unlock_rule_conditions` table.
5. **Session replay policy**: Whether students can have multiple completed `game_sessions` per game (best score vs. latest score) or one active session at a time.
6. **Challenge types**: Exact set of MVP puzzle types (multiple-choice, short code/text, sequence/ordering, item-combination) and how `challenge_questions` stores answer keys.
