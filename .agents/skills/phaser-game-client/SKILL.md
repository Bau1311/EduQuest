---
name: phaser-game-client
description: Implement Phaser 3 + TypeScript scenes, game objects, tilemap collision, local interaction prompts, and discrete API integration for the EduQuest Game Client.
---

# Phaser Game Client Skill

Use this skill when building or modifying 2D gameplay, scenes, entities, or HUD integration in `frontend/game-client/`.

## Step-by-Step Workflow

1. **Review Game Client Rules & Contracts**
   - Read `.agents/rules/04-game-client.md` and `docs/API-CONTRACT.md`.
   - Confirm what data comes from the backend (`GameSession`, room/map data, objects, quests, inventory) and what remains local (movement, collision, animations).

2. **Structure Scenes & Entities**
   - Keep scenes focused (`BootScene`, `PreloadScene`, `WorldScene`, `HudScene`).
   - Encapsulate `Player`, `InteractiveObject`, `Npc`, and `Door` in typed TypeScript classes/factories.
   - Register all asset keys and paths in a centralized typed asset manifest.

3. **Implement Local Movement, Collision & Proximity**
   - Handle keyboard/pointer input via an Input Manager.
   - Configure Tiled/tilemap collision layers and object colliders in Phaser Arcade Physics.
   - Detect proximity locally and show non-blocking interaction prompts (`[E]`).

4. **Integrate Authoritative API Actions**
   - Send HTTP requests ONLY on discrete meaningful actions (start/resume session, interact/unlock, submit challenge answer, use item)—NEVER inside `update()` or on ordinary movement.
   - Update local client state (inventory, quests, unlocked doors, XP) strictly from the server response, then emit typed events to `HudScene`.

5. **Verify TypeScript & Build**
   - Run `tsc --noEmit`, linter, and production build checks after changes.
