---
name: testing-and-debugging
description: Reproduce defects systematically, isolate root causes, apply minimal targeted fixes, run automated test suites and static checks, and report verified results accurately.
---

# Testing and Debugging Skill

Use this skill when diagnosing bugs, writing regression tests, or verifying a completed feature across backend or frontend.

## Step-by-Step Workflow

1. **Reproduce & Scope the Issue**
   - Gather exact error messages, stack traces, API responses, or failing test names.
   - Reproduce the failure locally via an automated test or minimal reproduction command before editing code.

2. **Isolate the Root Cause**
   - Trace the request/event flow across boundaries (`Vue/Phaser -> API Contract -> Laravel Controller -> FormRequest/Policy -> Engine/Service -> Eloquent/MySQL`).
   - Fix the underlying cause rather than masking symptoms or adding silent fallbacks.

3. **Apply Minimal, Standards-Compliant Fix**
   - Keep the diff tightly scoped; do not refactor unrelated modules.
   - Add a regression test that fails before the fix and passes after the fix.

4. **Run Verification Suite**
   - Run relevant backend tests (`php artisan test`), frontend type-checks/builds (`tsc --noEmit`, `npm run build`), and linters/formatters after the final edit.
   - Never skip, delete, or weaken existing assertions to force a pass.

5. **Report Verified Outcomes**
   - Report exact commands executed, pass/fail counts, and any remaining warnings or untested paths. Never claim verification that was not actually run.
