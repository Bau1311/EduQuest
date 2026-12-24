# ADR 0001 — Core Architecture and Technology Stack

- **Status:** Accepted
- **Date:** 2026-12-24
- **Context:** EduQuest is an academic group project requiring a playable 2D educational escape-room game for students, a web-based authoring tool for lecturers, and reliable progression/scoring persistence across multiple developers and AI coding sessions.

---

## Decisions

### 1. Laravel (PHP + Sanctum + Eloquent + MySQL) as the Backend
- **Why:** Laravel provides mature, batteries-included REST API scaffolding, Sanctum token/SPA authentication, FormRequest validation, Policy-based RBAC, Eloquent ORM, database migrations, and built-in PHPUnit/Pest testing.
- **Constraint:** Built as a modular monolith—no microservices—to keep deployment, transactions, and team velocity manageable.

### 2. Phaser 3 + TypeScript as the Game Client
- **Why:** EduQuest must be a **real playable 2D game** (tilemaps, character movement, Arcade Physics collision, interactive objects, NPCs, HUD) running directly in the browser without heavy plugin/engine overhead. Phaser 3 + TypeScript provides fast 2D rendering and strong typing for game entities and API DTOs.
- **Constraint:** Focused, data-driven 2D escape-room runtime—not a general-purpose game engine.

### 3. Vue 3 + TypeScript as the Teacher Builder
- **Why:** Lecturers need structured forms, editors, and dashboards rather than a 2D canvas. Vue 3 with `<script setup lang="ts">` offers a clean, productive component model for building multi-step authoring interfaces while sharing TypeScript API contracts.

### 4. Data-Driven Game Architecture
- **Why:** Escape rooms (maps, rooms, objects, items, quests, challenges, unlock rules) are stored as structured data in MySQL rather than hardcoded in Phaser scenes. This allows lecturers to author new games in the Teacher Builder and the Phaser client to render any valid game dynamically.

### 5. Server-Authoritative Progression and Rewards
- **Why:** Client-side state in browser games can be inspected and manipulated. Therefore, Laravel validates all meaningful actions (unlocking doors, solving challenges, acquiring/using items, completing quests) and computes all XP, scores, and achievements on the server. Phaser handles local rendering, movement, collision, and proximity prompts without per-frame network calls.

---

## Consequences
- Every new gameplay mechanic must define its data model, backend engine rule, and API contract before frontend implementation.
- Frontend teams cannot bypass the REST API or duplicate unlock/scoring logic locally.
