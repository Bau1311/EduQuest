# Rule 05 — Security

## 1. Authentication & Role-Based Access Control (RBAC)
- Use **Laravel Sanctum** for API authentication.
- Enforce role-based access control (`student`, `lecturer`, `admin`) via Laravel Policies and middleware on every protected route.
- Lecturers may only view/edit games, rooms, challenges, and student results belonging to their own courses/games.
- Students may only access published/assigned games and their own `GameSession`, `Inventory`, `Progress`, and `Score` records.

## 2. Server-Side Validation & Anti-Tampering
- **Never trust client-submitted scores, XP, inventory items, or unlock states.**
- Every meaningful progression action (challenge answer submission, item usage, door unlock, quest completion) must be validated on the server against:
  1. Authenticated user & session ownership.
  2. Current room/quest/prerequisite state (`RuleEngine`).
  3. Challenge correctness (`ChallengeEngine`).
- Prevent replay/duplicate reward exploits using idempotent state checks and database transactions with row locking where needed.

## 3. Input Validation & Sanitization
- Validate all incoming payloads with Laravel `FormRequest` rules (types, lengths, allowed enums, foreign key existence).
- Use Eloquent parameterized queries / query builder bindings exclusively; never concatenate raw user input into SQL.
- Escape/sanitize rich text or HTML content rendered in the Teacher Builder or Game Client to prevent XSS.

## 4. Secrets & Safe Error Responses
- Never commit `.env` files, API keys, database credentials, or Sanctum tokens to git.
- In production/non-debug responses, never leak stack traces, SQL queries, file paths, or internal class names in API error payloads. Return standardized error codes and safe messages.
