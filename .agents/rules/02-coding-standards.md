# Rule 02 — Coding Standards

## 1. Naming Conventions
- **PHP / Laravel**:
  - Classes, Interfaces, Traits, Enums: `PascalCase` (e.g., `QuestEngine`, `UnlockRule`).
  - Methods, properties, variables: `camelCase` (`evaluateUnlockConditions`).
  - Config keys, routes, database columns: `snake_case`.
- **TypeScript (Phaser & Vue)**:
  - Types, Interfaces, Classes, Enums, Phaser Scenes: `PascalCase` (`RoomScene`, `GameSessionDto`).
  - Variables, functions, methods, composables (`use*`): `camelCase`.
  - Constants: `UPPER_SNAKE_CASE` for true compile-time/module constants.
- **Files & Folders**:
  - PHP classes: `PascalCase.php` matching PSR-4 namespace.
  - Vue components: `PascalCase.vue` (`ChallengeEditorModal.vue`).
  - TypeScript non-component modules: `kebab-case.ts` or `PascalCase.ts` for single-class files (consistent within each frontend).
  - Folders: `kebab-case` in frontends, `PascalCase` in `backend/app/`.

## 2. Function & Class Responsibilities
- Keep functions small, single-purpose, and shallowly nested (prefer early returns).
- Avoid giant controllers, giant Vue components, and giant "god" services. Split by domain capability.
- Every public class and non-trivial service method should have a concise docblock/JSDoc explaining intent and contract; comment *why* for non-obvious logic, never *what*.

## 3. Language-Specific Standards
- **TypeScript**: `strict: true` is mandatory (`noImplicitAny`, `strictNullChecks`). Never use `any` unless interfacing with an untyped third-party boundary and immediately narrow it.
- **PHP / Laravel**: Use PHP 8+ strict types (`declare(strict_types=1);` where appropriate), typed properties, return type hints, FormRequests for validation, Policies for authorization, and API Resources for output formatting.
- **Vue 3**: Use `<script setup lang="ts">` with Composition API. Define explicit `defineProps<...>()` and `defineEmits<...>()` TypeScript interfaces.

## 4. Error Handling & Logging
- Never swallow exceptions silently (`catch` blocks must handle, rethrow, or log with context).
- Use structured logging on the backend with correlation context (e.g., `user_id`, `session_id`, `game_id`)—never log passwords, tokens, or PII secrets.
- Frontends must handle API failures gracefully with user-facing feedback states rather than unhandled promise rejections.

## 5. Magic Values, Abstractions & Reuse
- **No magic values**: Extract repeated strings, status codes, role names, item types, and numeric thresholds into Enums or named constants.
- **No premature abstraction**: Do not create factories, wrappers, or generic base classes for single-use code. Extract shared helpers only when two or more concrete call sites share genuine logic.
- **Reuse first**: Before writing a new utility, component, or service, search the codebase for an existing one.
