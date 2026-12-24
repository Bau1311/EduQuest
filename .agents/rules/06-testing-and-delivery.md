# Rule 06 — Testing and Delivery

## 1. Required Testing
Every new feature or bug fix must include appropriate automated tests:
- **Backend (Laravel / PHPUnit or Pest)**:
  - Unit tests for domain engines (`RuleEngine`, `ScoringEngine`, `QuestEngine`, `ChallengeEngine`).
  - Feature/Integration tests for API endpoints covering happy paths, validation failures (`422`), unauthorized access (`401`/`403`), and anti-tampering edge cases.
- **Frontends (Game Client & Teacher Builder)**:
  - Unit tests for pure state/API-client/utility modules and Vue composables/components where applicable.
  - TypeScript type-checking (`tsc --noEmit`) and production build verification.

## 2. Regression, Formatting & Static Analysis
- Run existing test suites to verify no regressions before completing a task.
- Run configured linters, formatters, and static analysis tools (e.g., Laravel Pint, PHPStan/Larastan if configured, ESLint, `tsc --noEmit`) after final edits.

## 3. Handling Failing Tests
- Never delete, skip, or weaken an assertion to make a failing test pass.
- Diagnose the root cause, fix the defect or update tests only when requirements legitimately changed, and re-run to confirm.

## 4. Definition of Done (DoD)
A task is done only when:
1. Code adheres to `.agents/rules/` and `docs/CODING-CONVENTIONS.md`.
2. Relevant tests are written and passing.
3. Static analysis, type-checking, and build checks pass.
4. `docs/` (including `API-CONTRACT.md` / `DATABASE-DESIGN.md`) are updated if contracts or schemas changed.
5. No unrelated files or temporary artifacts were left behind.

## 5. Verification & Reporting Integrity
- **Never claim a command, test, or build passed unless you actually executed it after your final edit and observed it pass.**
- Every implementation report must state:
  - Files created/modified.
  - Exact commands run and their observed outcomes (pass/fail counts, or explicit note if a suite is not yet initialized).
  - Any remaining risks or unresolved decisions.
