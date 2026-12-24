---
name: vue-teacher-builder
description: Implement Vue 3 + TypeScript views, reusable components, composables, and API integration for the EduQuest Teacher Builder authoring interface.
---

# Vue Teacher Builder Skill

Use this skill when building or updating lecturer-facing pages, editors, forms, or analytics views in `frontend/teacher-builder/`.

## Step-by-Step Workflow

1. **Review Frontend Rules & API Contract**
   - Read `.agents/rules/02-coding-standards.md` and `docs/API-CONTRACT.md`.
   - Verify exact DTO shapes and validation rules expected by the Laravel backend.

2. **Design Components & Composables**
   - Use `<script setup lang="ts">` with explicit `defineProps<...>()` and `defineEmits<...>()` interfaces.
   - Keep page views focused on layout and composition; extract reusable UI widgets into `components/` and API/state logic into `composables/` or stores.
   - Avoid giant components (>250–300 lines); split complex editors (e.g., room editor, challenge question builder, unlock rule builder) into subcomponents.

3. **Implement Form Validation & API Error Handling**
   - Validate form inputs client-side for immediate UX feedback, and map backend `422` field errors cleanly to form fields.
   - Show explicit loading, empty, and error states for all async operations.

4. **Verify TypeScript & Build**
   - Run `tsc --noEmit`, linter, component/unit tests, and `vite build` after final edits.
