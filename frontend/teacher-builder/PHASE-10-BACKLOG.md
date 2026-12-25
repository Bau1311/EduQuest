# Phase 10 Teacher Builder

Branch `work/teacher-builder` starts from `399df81df3a52b1d75494a9ef8e418141ae4d039`. The verified T1 implementation is at `5db0881`.

| Milestone | Classification | Status | Work |
| --- | --- | --- | --- |
| T1 | Independent | Completed | Existing API pagination, route isolation, request lifecycle, session expiry, unsaved changes and regressions. |
| T2 | Independent | Completed | App shell, shared tokens, accessible navigation, Dashboard, course and game directories, and course enrollment workflows. Verified by 36 automated tests, type-check and production build. |
| T3 | Independent | Paused before integration | Preserved standalone `RoomCanvas`, `JsonConfigField` and `ChallengeAuthoringPanel` prototypes. Room workspace, inspectors and preview wiring await the Technical Leader's implementation prompt. |
| T1 / T3 | Contract-dependent | Waiting for approved contract | Safe challenge author responses and protection for existing answers (CR-01). |
| T1 / T3 | Blocked | Waiting for approved contract | Challenge author integration and pagination require the secret-safe CR-01 response. |
| T3 | Contract-dependent | Waiting for approved contract | Room Layout and type-specific Challenge Config schemas. |
| T1 | Contract-dependent | Integration required | Atomic sibling set validation for reorder under concurrent writes. |
| T2 / T3 | Contract-dependent | Waiting for approved contract | Publish Readiness and Gameplay Preview. |
| T2 | Contract-dependent | Waiting for approved contract | Student lookup by name or email needs an ownership-scoped Backend contract. Enrollment continues to accept an existing Student User ID. |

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
