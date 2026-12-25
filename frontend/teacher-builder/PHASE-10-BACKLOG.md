# Phase 10 Teacher Builder

Branch `work/teacher-builder` starts from `399df81df3a52b1d75494a9ef8e418141ae4d039`. The verified T1 implementation is at `5db0881`.

| Milestone | Classification | Status | Work |
| --- | --- | --- | --- |
| T1 | Independent | Completed | Existing API pagination, route isolation, request lifecycle, session expiry, unsaved changes and regressions. |
| T2 Refinement | Independent | Completed | App shell, shared tokens, accessible navigation, Dashboard, course and game directories, and course enrollment workflows. Checkpoint `44be9fbdf2efd1d31561c15fcfb8045b5356734f` passed 47 automated tests, type-check and production build. |
| T3.1 | Independent | Completed | Responsive Room Editor workspace with lifecycle status, unsaved changes, and advanced layout JSON. Metadata-only saves omit the layout field. |
| T3.2 and T3.3 | Independent | Completed | Coordinate canvas, navigator and object inspector share one paginated API snapshot. Supports grouped markers, search, object CRUD, full-sibling reorder, and read-only inspection. |
| T3.4 | Contract-dependent | Waiting for approved contract | The authoring shell renders an unavailable state and disabled metadata fields. Listing, editing and pagination await CR-01 and the matching Backend implementation. Type-specific fields also await Challenge Config. |
| T3.5 | Independent | Completed | Structure Preview shows saved room order, available object lists and positions, and exact totals when all pages load. Partial failures identify unavailable rooms and allow retry. |
| T3.6 | Contract-dependent | Waiting for approved contract | Readiness panel shows that server checks are unavailable. The existing publish action still uses the Backend decision and displays returned errors. Readiness integration awaits an approved response and Backend implementation. |
| T1 / T3 | Contract-dependent | Waiting for approved contract | Safe challenge author responses and protection for existing answers (CR-01). |
| T1 / T3 | Blocked | Waiting for approved contract | Challenge author integration and pagination require the secret-safe CR-01 response. |
| T3 | Contract-dependent | Waiting for approved contract | Room Layout and type-specific Challenge Config schemas. |
| T1 / T3 | Contract-dependent | Integration required | Atomic sibling set validation for reorder under concurrent writes. The client submits the complete sibling set and refreshes after a conflict. |
| T2 / T3 | Contract-dependent | Waiting for approved contract | Publish Readiness and Gameplay Preview. |
| T2 / T3 | Contract-dependent | Waiting for approved contract | Student lookup by name or email needs an ownership-scoped Backend contract. Enrollment continues to accept an existing Student User ID. |

## T3 verification

- `npm test` passed all 63 tests across 15 files. `npm run typecheck` and `npm run build` passed. T3 includes the 47-test T2 Refinement baseline.
- Chrome used the baseline Laravel API and an isolated SQLite database. Room Editor and Structure Preview passed at 360, 390, 768 and 1440 px. Eleven screenshots document the desktop and mobile workspace, canvas selection, object inspector and creation, shared coordinates, empty and read-only rooms, JSON validation, Structure Preview and the CR-01 gate. MySQL verification is pending.
- Live checks covered keyboard selection and focus, draft protection, object CRUD, reorder with 53 siblings across two API pages, read-only published and archived games, 3 rooms and 59 objects in Structure Preview, session expiry, and zero Challenge author requests.
- A metadata-only room save preserved the existing layout. The API returned `[]` after submitting `{}` and preserved explicit `null`. The editor uses the returned value and omits `layout` in subsequent metadata-only saves.

## Contract gates

The current Room Layout field remains opaque JSON. The coordinate canvas uses the existing object `x` and `y` fields. Tiles, collision, layout units and type-specific validation require agreement before integration.

### CR-01 proposal for challenge author responses

Approval pending. For the existing challenge list and detail requests and the create, update and reorder responses, return public author metadata and the existing pagination envelope where applicable, with `secret_config` and answers omitted. Keep the current write request shape. On update, use the existing optional `secret_config` field only for an intentional full replacement. Its omission preserves the current answer. Keep challenge DTO and configuration semantics unchanged until the separate Challenge Config gate is approved.

This changes the response for any author client that reads back answers. Coordinate the cutover with all author consumers or version the safe representation if legacy compatibility is required. The Teacher Builder stays disconnected until the safe representation is available. Backend owns response serialization and answer storage. Game Client keeps the existing student representation and server-side answer evaluation.

Acceptance requires response-contract tests for list, detail, create, update and reorder, including later pages and errors. Verify that the response never echoes an existing or newly submitted answer, authorization stays intact, and an update without a replacement preserves answer evaluation.

### Reorder consistency proposal

Keep the existing `ordered_ids` request and success response. For reorder operations that require all siblings, validate that the submitted set equals the current sibling set in the same transaction as the reorder. Return the existing error envelope with HTTP `409` and a stable conflict code if the set changed. Confirm compatibility with other author consumers that may currently send a subset before enforcing this behavior. The Teacher Builder can keep its current conflict reload and use the same request. Game Client can keep reading the resulting order.

Acceptance requires concurrent insert/delete tests around reorder, no partial write on conflict, and successful reorder for users with existing permissions. This proposal addresses sibling membership changes. Detecting concurrent changes to order alone would require an agreed precondition.

### Decisions still needed

- Room Layout requires approved coordinate and tile semantics, versioning, and legacy JSON handling across all three modules.
- Challenge Config requires a per-type schema and validation ownership across Backend, Teacher Builder and Game Client.
- Publish Readiness requires a server-owned definition of blocking issues and its compatibility with existing publish behavior.
- Gameplay Preview requires an approved session lifecycle, role policy and Game Client integration.
