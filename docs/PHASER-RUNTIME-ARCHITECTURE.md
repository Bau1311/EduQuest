# EduQuest — Phaser Game Client Runtime Architecture (Phase 5.0)

## 1. Backend Data Contract Audit & Mapping

Verified against `backend/app/Http/Resources/` and `backend/app/Enums/`:

| Backend Entity / Field | Phaser Runtime Field | Transformation / Validation | Secret / Authority |
| --- | --- | --- | --- |
| `Game` (`id, course_id, title, description, status, version`) | `GameSummary` | Only `published` games in actively enrolled courses are returned to students | Server-filtered |
| `Room` (`id, game_id, name, description, sort_order, layout`) | `RoomData` | `layout` defaults to `{ width: 960, height: 540 }` if null/missing dimensions | Client renders |
| `GameObject` (`id, room_id, type, name, x, y, sort_order, config`) | `RuntimeObjectData` | Mapped via `GameObjectType` (`door, chest, key, note, book, switch, npc, terminal, prop`) | Fallback for unknown |
| `ChallengeStudent` (`id, room_id, game_object_id, type, title, description, public_config, sort_order, status`) | `ChallengeData` | Mapped via `ChallengeType` (`multiple_choice, text_answer, code_cipher, sequence_order, item_interaction`) | `secret_config` **excluded** |
| Authoritative `GameSession`, `/interact`, `/challenges/{id}/submit`, XP, Inventory, Unlocks | `SubmissionAdapter` | **Pending Phase 6** — Phase 5 does not invent endpoints or evaluate answers locally | Server-only (Phase 6) |

---

## 2. Layered Runtime Architecture (`frontend/game-client/src/`)

- **Application Layer (`main.ts`, `ui/GameLauncher.ts`, `ui/LoginOverlay.ts`):**
  - Authenticates student via Sanctum Bearer Token (stored strictly in memory via `InMemoryAuthState`).
  - Lists eligible published games (`GET /api/v1/games`) so the student can enter/exit a game cleanly, destroying the Phaser instance on exit to prevent duplicate instances or memory leaks.
- **Game & Asset Layer (`config/gameConfig.ts`, `assets/assets.ts`):**
  - Responsive `Phaser.Scale.FIT` + `Phaser.Scale.CENTER_BOTH` viewport (`960x540` logical coordinate space).
  - Controlled asset manifest + procedural placeholder texture generator (`AssetService`) for player and object types—no arbitrary untrusted URLs or external script loading.
- **Scene Layer (`src/scenes/`):**
  - `BootScene`: Verifies authenticated session & active game selection.
  - `PreloadScene`: Loads manifest assets / generates placeholder textures with progress feedback and failure handling, fetches `Room[]`, `GameObject[]`, and `ChallengeData[]` via `GameDataService`.
  - `WorldScene`: Renders active room bounds, `Player` entity, `InteractiveObject` entities, Arcade Physics collision, camera follow & bounds, and proximity interaction detection (`[E]`).
  - `HudScene`: Parallel overlay displaying game title, current room name, room switcher (for multi-room preview/navigation), interaction hint, temporary client-side inventory presentation drawer, and Pause menu trigger.
- **Domain & System Layer (`src/entities/`, `src/systems/`, `src/services/`):**
  - `PlayerController`: Keyboard input (WASD + Arrows), movement speed, facing direction, input lock during modals/pause, cleanup on scene shutdown.
  - `InteractionSystem`: Range check, nearest-object selection, `[E]` trigger, blocked when paused or modal open.
  - `ChallengeSubmissionAdapter`: Clean Phase 6 boundary interface; displays "Awaiting Phase 6 Server Evaluation" rather than faking correctness or awarding points.
- **UI Layer (`src/ui/`):**
  - `LoginOverlay.ts`, `GameSelectorOverlay.ts`, `ChallengeModal.ts`, `PauseMenuOverlay.ts`, `InventoryModal.ts`.

---

## 3. GameObjectType Runtime Support Matrix

| `GameObjectType` | Placeholder Visual | Solid Collision | Interactable | Notes |
| --- | --- | --- | --- | --- |
| `door` | Amber/brown rectangle | Yes (unless `config.passable === true`) | Yes | Opens info / linked challenge |
| `chest` | Gold box | Yes | Yes | Inspects / linked challenge |
| `key` | Yellow diamond/badge | No | Yes | Temporary presentation pickup |
| `note` / `book` | Cream/blue icon | No | Yes | Displays `config.text` or prompt |
| `switch` | Cyan toggle | No | Yes | Triggers linked challenge/info |
| `npc` | Green character | Yes | Yes | Displays dialogue / linked challenge |
| `terminal` | Indigo console | Yes | Yes | Opens linked challenge |
| `prop` | Slate block | `config.solid === true` | Optional | Decorative or inspectable |
| *Unknown type* | Gray fallback box | No | Safe inspect | Logs non-secret diagnostic |

---

## 4. ChallengeType UI Matrix (No Local Answer Evaluation)

| `ChallengeType` | Public Config Fields | Student Input UI |
| --- | --- | --- |
| `multiple_choice` | `prompt`, `options: string[]` | Radio/button choice selection |
| `text_answer` | `prompt`, `placeholder?` | Text input field |
| `code_cipher` | `prompt`, `cipher_text?` | Monospace code/cipher input |
| `sequence_order` | `prompt`, `items: string[]` | Ordered item arrangement / sequence input |
| `item_interaction` | `prompt`, `required_item_hint?` | Item selection / action confirmation |
