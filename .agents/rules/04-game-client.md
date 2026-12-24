# Rule 04 — Game Client (Phaser 3 + TypeScript)

## 1. Scene Organization
Organize Phaser scenes by lifecycle responsibility—not one giant scene:
- `BootScene`: Minimal setup and configuration loading.
- `PreloadScene`: Asset loading with progress feedback.
- `WorldScene` (or `RoomScene`): Active 2D tilemap, player, NPCs, interactive objects, physics/collision.
- `HudScene` (parallel overlay scene): Inventory bar, quest tracker, XP/score display, pause/menu triggers.
- `ChallengeOverlay` / UI modals: Triggered cleanly via events/state without coupling puzzle UI rendering into physics loops.

## 2. Game Object Architecture & Asset Management
- Encapsulate entities (`Player`, `InteractiveObject`, `Npc`, `Door`) in dedicated TypeScript classes/factories rather than raw sprite manipulation inside scenes.
- Centralize asset keys and manifests in a typed registry (`assets.ts`); never scatter raw string paths across scenes.

## 3. Input, Movement & Collision
- Centralize input bindings (WASD / Arrow keys / Interact key) in an Input Manager.
- Handle tilemap collision layers, object colliders, and interaction trigger zones locally in Phaser Arcade Physics for smooth 60 FPS responsiveness.

## 4. Interaction System & State Boundaries
- Proximity detection and interaction prompts (`[E] Inspect`) run locally in Phaser.
- When the player triggers a meaningful action (e.g., unlock door, pick up key item, talk to NPC with state change, submit puzzle answer), the client sends a discrete API request and awaits the server's authoritative response.
- **NEVER send HTTP requests every frame (`update()`) or on ordinary player movement/tile steps.**
- **NEVER compute authoritative scores, XP, quest completion, or unlock permissions on the client.**

## 5. Inventory, Quests & Separation of Concerns
- Keep a clean separation between **Phaser rendering/physics** and **API/session state management**.
- Inventory and Quest state in the client are read-only projections of the server's `GameSession` state, updated from API responses and broadcasted to `HudScene` via typed client events.
- Build a focused, data-driven 2D escape-room runtime—do not build a generic game engine.
