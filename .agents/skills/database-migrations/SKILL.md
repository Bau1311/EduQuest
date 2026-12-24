---
name: database-migrations
description: Design and implement safe, reversible Laravel MySQL migrations with proper foreign keys, indexes, unique constraints, and alignment with docs/DATABASE-DESIGN.md.
---

# Database Migrations Skill

Use this skill whenever creating or modifying database tables, columns, indexes, or relationships in `backend/database/migrations/`.

## Step-by-Step Workflow

1. **Check Conceptual Design & Rules**
   - Read `.agents/rules/03-api-and-database.md` and `docs/DATABASE-DESIGN.md`.
   - Never modify already-merged migrations; always create a new migration file.

2. **Design Schema & Constraints**
   - Use plural `snake_case` table names and `<singular_table>_id` foreign keys.
   - Define explicit foreign key actions (`cascadeOnDelete()` or `restrictOnDelete()`).
   - Add indexes on foreign keys, status/filter columns, and composite lookup pairs.
   - Enforce uniqueness at the DB level (`->unique()`) where domain invariants require it.

3. **Ensure Reversibility & Data Safety**
   - Implement both `up()` and `down()` cleanly.
   - For column alterations or data backfills on existing tables, ensure zero accidental data loss and handle nullable transitions safely.

4. **Synchronize Models & Documentation**
   - Update corresponding Eloquent `$fillable`, `$casts`, and relationship methods.
   - Update `docs/DATABASE-DESIGN.md` to reflect finalized table/column decisions.

5. **Verify Migration Execution**
   - Run `php artisan migrate:fresh --seed` (in test/local env) or `php artisan migrate` and `php artisan migrate:rollback` checks to confirm clean execution and reversibility.
