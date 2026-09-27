# INDUSTRIA Testing and Quality Architecture

> Status: Phase 12 rule/Alert unit and integration baseline implemented (v0.3)  
> CI platform: GitHub Actions  
> Last reviewed: 2026-08-20

Testing follows risk and domain invariants, not only line coverage. Tenant isolation, lifecycle transitions, telemetry durability, independent Asset condition dimensions, 3D/business parity, and recovery after missed realtime events are release-blocking concerns.

## 1. Quality principles

- Test the rule at the lowest useful level, then prove critical wiring through integration/E2E.
- Keep tests deterministic: controlled clocks, IDs, random seeds, timezones, simulator sequences, and isolated Organization fixtures.
- Prefer real PostgreSQL, Redis, Mosquitto, object storage, and browser/WebGL boundaries in integration/E2E tests where mocks would hide protocol/configuration errors.
- Mock external provider edges, not the domain being tested.
- Every defect in tenant isolation, lifecycle, ordering, deduplication, or scene binding adds a regression test.
- Test negative paths and degraded dependencies as first-class behavior.
- Generated snapshots/images support review but do not replace semantic assertions.
- A feature is not complete without tests, observability assertions where relevant, and updated source-of-truth documentation.

## 2. Recommended test tool direction

The Engineering Foundation pins compatible versions and may adjust a tool through an ADR if necessary:

- one fast TypeScript runner across frontend/backend/domain (Vitest is the preferred baseline; Jest is acceptable only if NestJS/tool compatibility makes it materially safer);
- Testing Library for accessible React component interaction;
- NestJS testing utilities plus real adapter tests;
- Playwright for browser E2E, accessibility flows, WebSocket/reconnect, and WebGL smoke/visual checks;
- containerized PostgreSQL, Redis, Eclipse Mosquitto, and S3-compatible storage through Docker/Testcontainers or GitHub Actions services;
- glTF validator and custom manifest/budget checks for scene artifacts;
- k6 or an equivalent reproducible load harness for HTTP/WebSocket, plus the controlled IoT simulator/load publisher for MQTT;
- static type, lint, dependency-boundary, schema, secret, dependency, container, and infrastructure checks in GitHub Actions.

No tool choice permits sharing a mutable database or broker state across parallel tests without isolation.

## 3. Test layers

| Layer | Purpose | Typical dependencies | Runs |
|---|---|---|---|
| Static/architecture | Type safety, lint, imports, contracts, migration/schema checks, secrets/dependencies | None or generated artifacts | Every PR |
| Unit | Pure policies, state machines, calculations, presentation rules | In-memory values/fakes for clock/ID | Every PR, fast |
| Module integration | Module services/repositories/adapters with real infrastructure | PostgreSQL and selected Redis/Mosquitto/object store | Every PR for core paths |
| Contract | REST OpenAPI, WebSocket envelope, MQTT payload/topic compatibility | Runtime validators and fixtures | Every PR |
| E2E | User-visible workflows across browser/API/database/realtime | Full Dockerized test stack | Every PR critical subset; broader scheduled |
| Performance/resilience | Capacity, backpressure, failure/recovery, resource budgets | Production-like test environment | Scheduled and release gate |
| Security | RBAC/tenant abuse, session, upload, broker, dependency/image | Full stack and scanners | Every PR core; scheduled/release deep |

## 4. Unit tests

Unit tests cover policy without network/database setup:

- Organization Membership status and permission/Site-scope resolution.
- Work Order and Inspection lifecycle transitions, required reason/evidence, optimistic version behavior.
- Maintenance recurrence/due-soon/next-due calculations across Site timezone/DST boundaries.
- Inspection scheduling versus outcome/finding/document-validity rules.
- Inspection day/month/year recurrence with month-end clamping, Site-timezone calendar-day
  classification, configurable SAFE/WARNING/DUE_SOON/OVERDUE thresholds, and compliance outcome
  independence are implemented as pure unit tests.
- Alert threshold, hysteresis/debounce/cooldown/deduplication/recovery semantics.
- Telemetry payload value/unit normalization, timestamp skew, quality, ordering, late/duplicate/conflict handling.
- Operational, maintenance, compliance, telemetry, and predictive projections independently; no universal status function.
- Cursor encoding/validation, idempotency request hashing, error mapping.
- Document link/access policy and safe audit redaction.
- Twin mode presentation mapping, legend, selection reducer, camera target, transform conversion, replay/live separation.
- AI permission/tool policy/provider mapping later, including prompt-injection-shaped input and citation enforcement.

State-machine tests enumerate all permitted and forbidden transitions. Property-based tests are appropriate for recurrence, unit conversion, cursor ordering, and tenant relationship invariants where they add meaningful coverage.

## 5. Integration tests

### 5.1 PostgreSQL/Prisma

- Apply migrations from empty database and from supported prior version.
- Same-tenant composite foreign keys and unique constraints.
- Cross-Organization/Site parent/link failures at database and repository layers.
- Transaction atomicity for aggregate + domain timeline + AuditLog + OutboxEvent.
- Optimistic concurrency and idempotency under competing requests.
- Telemetry batch insert, partition routing, dedupe constraint, late data, latest projection ordering, retention query indexes.
- Typed document links and archive behavior without broken history.
- Outbox claim/retry/idempotency and recovery after process failure.
- Query plans/load samples for high-risk list/history endpoints.

Each test receives a unique Organization and transaction/database namespace. Never depend on execution order.

Phase 9 adds a real-PostgreSQL inspection suite covering Viewer denial, authorized Plant Manager
configuration/execution, cross-Organization and cross-Site attacks, recurrence generation, scoped
foreign keys, and proof that recording a compliance outcome leaves `Asset.operationalStatus`
unchanged. The current full API integration set contains 24 passing cases. Object-store upload/CORS,
malware scanning, signed-download expiry, and browser E2E remain release-gate work.

### 5.2 Redis

- Tenant key/channel naming and TTL/rebuild behavior.
- Membership cache invalidation/version and database fallback.
- Rate-limit correctness and degraded behavior.
- Pub/Sub cross-gateway fan-out and expected non-replay semantics.
- Lock expiry/fencing and duplicate worker behavior.
- Redis flush/restart proves no durable business loss and triggers client/server resync.

### 5.3 Object storage

- Pending upload, size/type/hash mismatch, scan/validation states, finalization, versioning, and signed URL expiry.
- Cross-tenant object-key guessing returns no access.
- Document metadata restore with missing object produces explicit degraded state.
- GLB objects require published SceneVersion authorization.

## 6. REST/API contract tests

- OpenAPI and runtime schema agree for success and Problem Details errors.
- All routes require expected authentication, Organization, Site, permission, validation, bounds, and correlation ID.
- Stable error codes/status for malformed, unauthorized, forbidden/hidden, stale version, idempotency conflict, rate limit, and dependency failure.
- Cursor pagination has no duplicates/omissions under stable ordering; invalid/cross-filter cursor is rejected.
- `If-Match`/expected version prevents lost update.
- Idempotency key returns original outcome for identical input and conflict for changed input.
- Telemetry history enforces time range/resolution/limit and reports gaps/quality.
- Lifecycle commands cannot be simulated by writing a `status` field through generic update.
- API compatibility diff blocks accidental breaking v1 changes.

## 7. End-to-end tests

Critical Gate A flows:

1. Authenticate, choose Organization/Site, open accessible factory overview.
2. Navigate list and 3D Twin, focus Production, select Injection Machine 02 (`M02`), preserve selection in URL/panel.
3. Create/generate and assign a maintenance Work Order, execute valid transitions, verify history/audit/maintenance projection without changing other dimensions.
4. Open Electrical Cabinet (`E01`) inspection, verify due-soon overlay/list consistency, execute an outcome, link evidence, and preserve completion/outcome distinction.
5. Run compressor simulator scenario, observe current values, freshness/provenance, threshold Alert, acknowledge through REST, and see other client update.
6. Disconnect WebSocket/Redis, continue safe REST behavior, reconnect, refetch, and restore correct Twin/Alert state.
7. Verify a VIEWER can read permitted data but cannot mutate; a Site-scoped user cannot discover another Site.
8. Verify GLB/WebGL failure leaves all critical non-3D workflows usable.

Phase 8 implements pure tests for timezone-aware calendar/month-end and runtime-hour calculations,
lead/overdue classification, required checklist completion, terminal lifecycle transitions, and 3D
maintenance visual mapping. Real-PostgreSQL integration tests cover manager creation, Viewer denial,
cross-Organization and cross-Site attacks, same-tenant foreign keys, one generated WorkOrder per
plan, assigned-Technician execution, unassigned execution denial, checklist-gated completion,
MaintenanceEvent history, runtime-trigger generation, and monotonic runtime rejection.

The canonical seeded demo remains exactly one Site, four Zones, and eight Assets. Tests fail if registry/scene parity changes unintentionally.

## 8. 3D state tests

### Pure semantic tests

- Asset ID ↔ binding/node registry, one-to-one uniqueness, same Site/Organization.
- Mode only changes presentation/query policy and cannot write business state.
- `NORMAL` does not collapse condition dimensions; `MAINTENANCE`, `COMPLIANCE`, and `LIVE` read the correct sources.
- `ENERGY`, `INCIDENT`, and `REPLAY` are feature-gated outside their releases.
- Stale/simulated/bad-quality/replay values have visibly distinct presentation.
- Late telemetry does not regress current visual state.
- Selection/hover/camera states remain independent from TanStack Query resource truth.

### Model/manifest tests

- glTF validation succeeds; external URIs/unsupported extensions/oversized resources are rejected.
- All eight demo Assets resolve exactly once in the published SceneVersion; unbound nodes are non-actionable.
- Zone bounds/camera presets resolve and every Asset’s business Zone agrees with manifest grouping.
- Artifact hash, units, axes, transforms, finite bounds, compression, byte/triangle/texture budgets pass.
- Publishing a new scene version is atomic and historical bindings remain intact.

### Browser/WebGL tests

- Scene loads or falls back cleanly in supported browsers.
- Pointer and accessible list selection stay synchronized.
- Keyboard selection, focus, reset, reduced motion, Zone focus, and mode legend work.
- WebSocket updates affect only relevant Assets and do not trigger whole-scene React churn beyond budget.
- Context loss/unmount/Site switch disposes resources without material memory growth.
- Visual regression checks selected representative view/modes on fixed fixture/camera, with semantic assertions alongside screenshots.

## 9. MQTT integration tests

Run against a real Mosquitto configuration and the NestJS MQTT adapter:

- valid client can publish only authorized prefix; anonymous/wrong-tenant/wrong-Site/wildcard access is denied;
- v1 topic maps to exact Sensor; renamed display values do not change topic mapping;
- valid numeric/state payload persists, normalizes, updates durable latest, and emits after commit;
- invalid JSON/schema, oversized payload, incompatible unit, wrong measurement, NaN-like input, bad timestamp, unknown Sensor, inactive source are rejected and not broadcast;
- QoS 1 identical duplicate has one durable effect; conflicting duplicate is rejected/observed;
- out-of-order/late reading enters history but does not regress latest projection;
- bad/uncertain quality and stopped publisher produce correct health/freshness behavior;
- broker/backend restart and persistent-session/reconnect/backoff behavior are observed;
- database outage creates no false accepted event; overload respects bounded memory/backpressure;
- simulator labels and deterministic seeds/scenario reset remain repeatable;
- no V1 control/command topic is accepted.

## 10. WebSocket tests

- handshake rejects missing/expired/revoked token, disabled User, inactive Membership, invalid Origin, and rate abuse;
- server—not client—derives room membership;
- cross-Organization/Site/Asset subscription attempts receive no data;
- role/Site-scope change invalidates cache and disconnects/resubscribes affected session;
- event envelope schema/version/correlation/entity version is valid;
- duplicate event is harmless; entity-version gap triggers refetch;
- reconnect/tab wake receives latest snapshot before declaring synchronized;
- Redis Pub/Sub loss/restart is recovered through REST without durable state loss;
- multi-gateway Redis adapter behavior is tested before horizontal deployment;
- slow client telemetry is coalesced/dropped safely, business state is recovered, and outbound memory remains bounded;
- business mutations over unsupported socket messages are denied.

### Phase 11 implemented coverage

- Pure tests cover strict topic/payload/realtime-envelope contracts, source/unit/timestamp policy,
  threshold and quality/freshness derivation, LIVE visual mapping, Twin navigation/adapter priority,
  and bounded client-store notification behavior.
- The MQTT adapter regression test proves malformed topic/JSON, retained input, and unexpected
  ingestion failures are rejected without crashing the consumer. The existing real-Mosquitto
  simulator integration proves authenticated QoS 1 delivery and payload compatibility.
- A real PostgreSQL/Redis/Socket.IO integration fixture proves durable append, identical retry,
  conflicting message ID, retained late history, latest ordering, bad-quality projection and fan-out,
  immutable routing keys, protected REST snapshots, handshake auth, Site denial, and committed
  selected-Asset delivery.
- A live local smoke published 56 NORMAL readings for all 28 Sensors and an accelerated C01
  overheating ramp through Mosquitto; PostgreSQL projected `FAULT`, and a final NORMAL frame restored
  `HEALTHY/RUNNING`.

Still required before pilot: automated broker/backend restart injection, Redis flush/resync browser
E2E, slow-client/coalescing load, partition/retention scale tests, WebGL browser verification, and
continuous end-to-end latency metrics. These are not represented as completed by Phase 11.

## 11. RBAC tests

Build a permission test matrix generated from stable permission codes:

- every REST command/query by each initial role;
- every WebSocket channel/subscription by role/Site scope;
- document upload/download/classification and audit subsets;
- Work Order assignment versus execution by TECHNICIAN;
- inspection manage/execute/sign policy;
- AlertRule management versus Alert response;
- OWNER powers remain Organization-scoped and never become platform superadmin;
- combined roles union permissions but Site scope/deny/suspension still restricts;
- unknown/missing permission defaults to deny;
- later AI tool permission equals direct API permission and mutations require confirmation.

Permission tests are policy-level plus representative endpoint/E2E wiring; duplicating every route-role pair manually is avoided through data-driven test cases.

## 12. Tenant isolation tests

For every tenant-owned resource type:

- create Organization A and B with IDs/codes designed to expose accidental omission;
- attempt read, list/filter/search, create child, update, archive, lifecycle command, attachment link, export, realtime subscribe, and indirect parent reference from the wrong tenant;
- verify no existence/data leaks in response, cache, socket, logs, metrics, signed URL, or audit shown to the wrong tenant;
- directly attempt composite foreign-key violations;
- test background jobs/outbox/notifications with mixed tenants;
- test Redis keys and Pub/Sub channels under concurrency;
- test MQTT publisher/client/topic/payload mismatches;
- test Site scopes inside one Organization separately from cross-Organization isolation;
- test AI retrieval/tool calls when introduced.

A tenant-isolation regression is release-blocking.

## 13. Performance tests

### Profiles

- **Demo:** approximately 10–40 Sensors and the canonical user path.
- **Pilot sustained:** 250 readings/second, normal REST/realtime use, 25 active twin viewers.
- **Pilot burst:** 1,000 readings/second for 60 seconds plus Alert evaluation and WebSocket coalescing.
- **Interactive:** 100 concurrent authenticated users across representative list/detail/workflow calls.
- **3D:** published model budgets on fixed reference browser/device profile.

### Measure

- MQTT source→receive→PostgreSQL commit→Redis publish→WebSocket/client latency;
- accepted/rejected/duplicate rate, DB batch duration/backlog, CPU/memory/event-loop lag;
- Alert qualification/commit/visible latency;
- REST p50/p95/p99 and error/saturation, connection pool/query plans;
- WebSocket connections, subscriptions, outbound queue, coalescing/drop/resync;
- Redis latency/memory/cardinality and failure recovery;
- GLB bytes/decode/compile, first usable frame, FPS/frame time, draw calls, GPU/heap/resource disposal;
- retention/partition maintenance and history query latency.

Pass criteria use `ARCHITECTURE.md` targets. Tests identify the saturation point and verify controlled degradation, not only a happy target run.

## 14. Resilience and recovery tests

- Restart/crash NestJS between business commit and outbox publish; event/notification eventually processes once logically.
- Stop/flush Redis; prove database correctness, degraded realtime, and snapshot recovery.
- Stop/restart PostgreSQL; prove fail-closed writes and no precommit broadcast.
- Stop/restart Mosquitto/publisher; prove reconnect/backoff and stale/disconnected state.
- Introduce late/duplicate/out-of-order messages and clock skew.
- Make object storage/scan unavailable during upload/finalization.
- Force WebSocket network loss and slow consumer.
- Roll forward migration, simulate failed deploy, restore backup in an isolated environment.
- Switch published SceneVersion while clients are active; no mixed binding/artifact state.

## 15. Security and accessibility testing

- OWASP-style IDOR, injection, XSS, CSRF, session fixation/reuse, brute force, upload, SSRF/external model URI, CORS/Origin/CSP tests.
- Secret/dependency/container/image scanning and minimal runtime-user check.
- Audit redaction tests prevent tokens/passwords/signed URLs/raw sensitive payloads.
- Keyboard, screen reader semantics, contrast/non-color cues, reduced motion, focus order, zoom/responsiveness, and full non-3D workflow.
- Error/loading/stale/simulated/replay states are understandable and not misleading.

Automated accessibility checks assist but do not replace manual keyboard/screen-reader review of core workflows.

## 16. GitHub Actions quality pipeline

### Pull request required checks

1. Documentation/link/ADR consistency and generated-contract diff.
2. Formatting, lint, strict TypeScript, dependency/module-boundary graph.
3. Unit/component tests and coverage-change report.
4. Database migration/schema validation from empty and prior fixture.
5. Integration tests with isolated PostgreSQL/Redis/Mosquitto/object-storage services.
6. Build Next.js/NestJS/simulator packages and Docker images without publishing production tags.
7. Critical Playwright E2E, RBAC/tenant negative paths, and 3D manifest/WebGL smoke.
8. Secret/dependency/license/container scan according to accepted policy.

### Scheduled/release checks

- full browser matrix and visual regression;
- performance sustained/burst/soak and memory/resource tests;
- resilience/failure injection and backup/restore;
- deeper security/dynamic scanning;
- full demo reset/replay and accessibility review.

GitHub Actions uses pinned action versions, least permissions, protected environments, immutable artifacts, and short-lived deployment credentials. Untrusted pull requests cannot access production secrets.

## 17. Test data and environment rules

- Use factory builders/fixtures with explicit Organization/Site scope and controlled clocks.
- The canonical demo fixture is versioned and separately validated; tests can create smaller focused fixtures.
- Simulator scenario and random seed are logged in test output.
- Tests never call real external AI/email/identity providers by default; provider contract sandboxes are explicit.
- Parallel tests use isolated database schema/database, Redis prefix, MQTT client/topic prefix, object prefix, and User/session.
- Sensitive production data is never copied into test environments without approved anonymization.

## 18. Phase quality gates

Engineering Foundation establishes runners, containers, fixture conventions, CI, strict checks, and one vertical infrastructure smoke test without implementing product features. Later phases add their own suites before exit. Gate A cannot pass with critical tenant/RBAC/data-loss/accessibility/demo defects, flaky critical tests, or unmeasured realtime/3D performance.

## 19. Phase 12 verification baseline

Pure unit tests cover all six comparisons, AND/OR and nested groups, unique metric collection,
fail-closed missing/BAD/non-numeric/unit-mismatched readings, trigger duration, recovery duration,
reactivation, immediate behavior, and disabled auto-resolution. RBAC tests cover Alert read,
acknowledge, resolve, and rule management separation. Web/Three tests cover ALERTS URL state,
highest-severity presentation mapping, and professional visual priority.

The real PostgreSQL/Redis/Socket.IO telemetry integration fixture adds a scoped Asset rule and proves:

1. BAD quality above threshold creates no Alert;
2. good committed telemetry triggers one durable Alert;
3. repeated violating telemetry does not duplicate it;
4. AlertEvent and OutboxEvent exist;
5. an authorized Site subscriber receives typed `alert.created`;
6. cross-tenant REST access returns not found and Viewer acknowledgement returns forbidden;
7. healthy telemetry auto-resolves; and
8. cooldown blocks immediate retriggering.

The full API unit suite is 41 passing tests and the full API integration suite is 25 passing cases at
Phase 12 completion. Web has 20 passing tests, Three.js has 15, and validation has 10. The finite
accelerated C01 vibration-degradation run published 560 MQTT messages and produced one durable
`CRITICAL` Alert at 9.61 mm/s after the seeded 90-second persistence duration.

## 20. Phase 13 verification baseline

Pure tests cover forward-only Incident transitions, terminal resolution, bounded downsampling,
historical reconstruction at `T`, active-Alert intervals, and source immutability. Three.js tests
cover INCIDENT/REPLAY mode enablement and centralized visual semantics. Web tests independently
exercise the replay reducer, proving Live state is not mutated.

The PostgreSQL Incident integration fixture creates eight Incidents concurrently and proves unique
monotonic references plus initial timeline events. It also proves repository tenant/Site
invisibility and database rejection of a cross-tenant Asset link. RBAC tests cover read/respond/manage
separation. The development seed is the manual E2E fixture: open the resolved C01 Incident, inspect
Alerts and corrective Work Order, enter Replay, scrub across trigger/investigation/mitigation/
resolution, exercise every speed, jump markers, and verify Follow Incident is opt-in.

## 21. Phase 14 verification baseline

Pure tests cover irregular trapezoidal integration, duplicate timestamps, out-of-order input,
UNCERTAIN/BAD samples, long gaps, all four interval mappings, Site-local day boundaries, and 23/25
hour daylight-saving days. Energy service tests cover Zone/Site totals, time-weighted power,
coincident peaks, top consumers, same-weekday baselines, stale/BAD current-demand exclusion, and
cross-tenant denial. RBAC verifies read access without an energy mutation capability.

Simulator tests assert the C01 `ENERGY_SPIKE` starts in the 12–18 kW range and rises into 30–40 kW.
Web/Three tests and type checks cover ENERGY navigation, typed visual fields, metric switches, Asset
selection/deep links, accessible non-canvas detail, and centralized heat presentation. Manual demo
verification must inspect dashboard values, change every filter/metric, open an Asset detail, enter
ENERGY Twin, switch all metrics, select/focus Assets, and confirm quality/stale indicators remain
honest.

## 22. Phase 15 verification baseline

Automated Copilot tests use a deterministic `MockAiProvider`; CI never depends on Ollama. Unit tests
cover all 29 catalog declarations, strict tool inputs, provider-manipulated scope fields,
hallucinated Asset IDs, permission denial, composite-tool domain omission, prompt injection,
untrusted Incident text, grounded reference/action intersection, partial tool failures, provider
outage isolation, structured response/action rejection, and spatial route composition.

Conversation tests deny cross-tenant Organization and unauthorized-Site contexts before repository
reads. Role tests prove `ai.use` remains read-only and each tool still requires its domain read
capability. The optional Ollama contract test is skipped unless `RUN_OLLAMA_TEST=true` with an
explicit configured model. OpenRouter unit coverage verifies configuration and authenticated
availability checks without making CI depend on external inference. Manual verification covers provider-offline UI, a factory brief, C01
health, compliance highlights, maintenance highlights, energy contributors, Incident recap/replay,
reference deep links, and the persistent global/Twin panel.
