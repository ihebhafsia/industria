# INDUSTRIA Controlled Implementation Roadmap

> Status: Implemented through Phase 12 (v0.3)  
> Next phase: Phase 15 — Industrial AI Copilot  
> Last reviewed: 2026-08-22

This roadmap controls sequencing and scope. It is not a promise of calendar dates. A phase begins only when its required decisions and dependencies are sufficiently stable, and it closes only with recorded acceptance evidence.

## 1. Delivery rules

1. **One primary phase at a time.** Discovery for the next phase may occur, but implementation scope should not drift across several unfinished phases.
2. **Exit criteria are gates.** A feature being visible is not enough; tests, documentation, security, accessibility, and operational evidence appropriate to the phase are part of “done.”
3. **Documentation changes first.** Product/domain changes update `PRODUCT.md` or `DOMAIN.md`; architectural changes add or supersede an ADR in `DECISIONS.md`; delivery state updates `PROGRESS.md`.
4. **MVP scope ends at Phase 12.** Phases 13–15 are V2 product expansion; Phase 16 begins the V3 predictive direction.
5. **Quality is continuous.** Phases 17–20 are formal consolidation phases, but minimum observability, testing, deployment, and demo-quality slices are pulled into every earlier release gate. They are not permission to postpone basic quality.
6. **No premature scale infrastructure.** A new broker, service boundary, datastore, orchestrator, or event architecture requires a measured need and an accepted ADR.
7. **Seeded-demo integrity matters.** Until customer/pilot fixtures replace it, the canonical demo stays at one site, four zones, and eight assets.

## 2. Release gates

The phase numbers describe capability order. Release gates combine those capabilities with the necessary quality slices.

### Gate A — MVP demo/pilot candidate

Requires Phases 0–12 plus MVP-sized outcomes from Phases 17–20:

- structured logs, health checks, minimum metrics, and error correlation;
- automated tests for tenant isolation, permissions, critical domain rules, ingestion, and the demo path;
- a repeatable environment/deployment procedure, backup/restore exercise for pilot data, and security review;
- a polished, resettable 10–15 minute demo that uses only MVP capabilities.

Incident management, energy analytics, AI, and predictive health are not required and must not be implied.

### Gate B — V2 operational release

Adds Phases 13–15 and revisits Phases 17–20 at production depth for incident, energy, and AI risks.

### Gate C — V3 predictive validation

Adds Phase 16 only after sufficient data quality/history and a defined validation protocol. Predictive output remains advisory and explainable.

## 3. Phase plan

### Phase 0 — Product definition

**Objective:** Establish the source of truth before application code exists.

**Deliverables:**

- Product vision, users, workflows, module map, MVP exclusions, later horizons, success criteria, UX principles, and canonical demo.
- Domain vocabulary, ownership, relationships, lifecycle semantics, and five separate asset condition dimensions.
- Controlled roadmap, initial ADRs, progress ledger, and shared glossary.
- Cross-document contradiction review and unresolved-risk register.

**Exit criteria:**

- All six documents exist and agree on MVP, demo inventory, vocabulary, phase boundaries, and technology decisions.
- No production code, application scaffolding, or dependencies have been added.
- Stakeholders approve or explicitly amend the product baseline.

### Phase 1 — Architecture

**Objective:** Turn product intent into an implementable, secure system design without expanding scope.

**Deliverables:**

- System context, container, module, data-flow, realtime, and deployment diagrams.
- Modular-monolith boundaries and dependency rules for identity/access, sites/assets/twin, maintenance, inspections/compliance, telemetry, alerts, documents/notifications/audit, and later modules.
- API style, error model, identity integration, RBAC/tenant enforcement strategy, validation and idempotency conventions.
- PostgreSQL/time-series retention approach, Redis responsibilities, MQTT topic/identity/security model, realtime client transport, and simulator boundary.
- 3D asset-binding/versioning pipeline, reference device/browser target, scene performance budget, and fallback behavior.
- Non-functional requirements, threat model, data classification, backup/recovery objectives, observability plan, and pilot deployment topology.

**Exit criteria:** Architecture review accepts diagrams, boundaries, security assumptions, performance/load envelope, and required ADR additions. All open questions blocking the engineering foundation have owners.

### Phase 2 — Engineering foundation

**Objective:** Create a repeatable, strict, testable development base.

**Deliverables:**

- Monorepo workspaces for the Next.js frontend, NestJS backend, shared contracts/configuration where justified, and documentation.
- Strict TypeScript, formatting/linting, unit/integration test harnesses, environment validation, and consistent error/log foundations.
- Docker-based local dependencies and services, documented developer workflow, seed/reset command design, and CI quality gates.
- Dependency-boundary checks, secret-handling rules, migrations workflow, and basic supply-chain/security scanning.

**Exit criteria:** A clean checkout can be configured, checked, tested, built, and run through documented commands; CI enforces the agreed baseline. No business feature is smuggled into foundation scope.

### Phase 3 — Domain/database

**Objective:** Persist the canonical tenant, spatial, asset, work, inspection, telemetry, and alert concepts safely.

**Deliverables:**

- Prisma schema/migrations for current MVP entities and explicit reservations/interfaces for later entities where needed.
- Organization-scoped constraints, indexes, archive semantics, timestamps, units/provenance conventions, and audit hooks.
- Exact one-site/four-zone/eight-asset demo seed, representative maintenance/inspection records, sensor mappings, and deterministic reset.
- Domain service tests for relationship invariants and separate status projections.

**Exit criteria:** Migration and reset work repeatedly; tenant-crossing relationships fail; seed parity is verified; status dimensions cannot collapse into one field.

### Phase 4 — Authentication/RBAC

**Objective:** Make every product path identity-aware and organization-safe.

**Deliverables:**

- Authentication integration, session/token lifecycle, organization selection, invitation/membership states, and authorization guards.
- Permission matrix for administrator, plant/maintenance/compliance manager responsibilities, technician/operator, and viewer.
- Site restrictions if confirmed necessary, protected object/document access, and audit coverage for security-sensitive actions.
- Negative tests for cross-organization IDs, subscriptions, topics, files, and indirect relationships.

**Exit criteria:** Every protected route and realtime subscription uses a common organization/permission policy; tenant isolation and privilege tests pass.

### Phase 5 — Product shell

**Objective:** Provide the coherent non-3D application structure that every module uses.

**Deliverables:**

- Responsive navigation, organization/site context, overview, task/attention summaries, asset list/search/filter, profile, and administration entry points.
- Design tokens, reusable interaction states, empty/loading/error/stale states, accessible keyboard and screen-reader foundations.
- URL and state patterns that preserve selected site/zone/asset and support deep links.

**Exit criteria:** Users can navigate the full planned information architecture with fixture data, including a complete non-3D route to every asset.

### Phase 6 — 3D Digital Twin

**Objective:** Deliver a performant, usable spatial view of the small demo factory.

**Deliverables:**

- Optimized factory scene, camera controls, zone focus, asset selection, hover/focus treatment, reset, loading/error fallback, and scene version metadata.
- Stable mapping of all eight Assets to selectable scene nodes and an integrity validator.
- Performance instrumentation, adaptive quality, reduced-motion consideration, keyboard/list alternative, and selection synchronization.

**Exit criteria:** All eight mapped assets are selectable and focusable; selection agrees with the non-3D route; the scene meets the Phase 1 budget on reference hardware without hiding accessibility alternatives.

### Phase 7 — Asset/Twin integration

**Objective:** Make the twin an operational entry point rather than an isolated visual.

**Deliverables:**

- Asset detail panel/page connected to the registry, zone/type metadata, sensors, documents, and history summaries.
- Independent operational, maintenance, compliance, telemetry, and reserved predictive indicators with reasons and timestamps.
- Bidirectional selection between lists, URL state, 3D objects, filters, and zone views.
- Overlay framework for later deadlines/alerts without assigning one universal asset color.

**Exit criteria:** Updating an asset record changes the relevant twin presentation; every displayed condition identifies its dimension and source; no workflow depends solely on 3D.

### Phase 8 — Maintenance

**Objective:** Prove the preventive-maintenance loop from plan to traceable completion.

**Deliverables:**

- MaintenancePlan create/read, optimistic versioning, calendar/runtime/manual recurrence, and
  due-soon policy. Plan update/pause/archive commands are deferred until their history semantics are
  specified.
- WorkOrder create/generate, prioritize, assign, start, block, complete, and cancel controls.
  `COMPLETED` and `CANCELLED` are terminal in V1; reopening requires a later explicit workflow.
- MaintenanceEvent timeline, notes/checklist, and permission checks. Document attachments and
  notifications remain owned by their later platform/domain phases.
- Maintenance status projection and overview/asset/twin integration.

**Exit criteria:** The canonical demo work order can be generated/assigned/completed with correct next-due behavior and history; completion affects only maintenance semantics unless another explicit action changes a different dimension.

### Phase 9 — Regulatory inspections

**Objective:** Make inspection obligations and evidence visible, spatial, and auditable.

**Deliverables:**

- InspectionType versioning, inspection scheduling, due/due-soon/overdue calculations, execution, outcome, findings, and reschedule/cancel reasons.
- Document upload/linking and ComplianceDocument metadata/validity.
- Compliance projection, lists/calendar/asset panels, and optional 3D deadline overlay with accessible equivalents.
- Explicit distinction between lifecycle completion, outcome, outstanding findings, and document validity.

**Exit criteria:** The Electrical Cabinet (`E01`) demo deadline is consistent across all views; completed-failed cannot appear compliant; evidence and changes are auditable.

### Phase 10 — IoT simulator

**Objective:** Create safe, deterministic telemetry scenarios before real equipment integration.

**Deliverables:**

- Configurable simulation profiles for selected demo assets and measurement types: temperature, vibration, pressure, runtime, energy/power, and operating state.
- Normal, stale/disconnected, bad-quality, threshold-breach, and recovery scenarios with repeatable clocks/seeds where practical.
- Simulator identity and clear provenance in payloads and UI; start/stop/reset controls restricted to demo/admin use.
- Load profile tied to the Phase 1 reference envelope.

**Exit criteria:** Demo scenarios repeat reliably, cannot be mistaken for field data, use valid units/topics, and generate the expected state transitions without manual database edits.

**Phase 10 completion note (2026-08-14):** Six Assets/28 Sensors publish deterministic MQTT v1
frames with explicit simulator/epoch provenance and all seven product-brief scenarios. Bad quality is
represented by progressive `SENSOR_FAILURE`; broker reconnect and graceful publisher shutdown are
implemented. Silence/staleness, recovery acceptance, deliberate duplicate, and late/out-of-order
fixtures move to Phase 11 because their correct state transitions depend on the durable consumer,
freshness clock, and deduplication/order policy. `R01` and `D01` remain honestly uninstrumented.

### Phase 11 — MQTT/realtime telemetry

**Objective:** Ingest, persist, and display trusted, tenant-safe live readings.

**Deliverables:**

- Secured MQTT namespace/topic convention, client identity mapping, payload validation, idempotency/deduplication, unit normalization, and rejection/quarantine handling.
- Telemetry persistence, latest-value projection, short history queries, freshness evaluation, and authorized realtime delivery to the frontend.
- Backpressure/reconnect behavior, monitoring, retention baseline, and late/out-of-order handling.
- Current values/charts and telemetry-health integration on asset and twin views.

**Exit criteria:** Valid simulator readings meet the MVP latency target in the reference environment; invalid/cross-tenant payloads are rejected; stale and disconnected data never appears healthy.

**Phase 11 completion note (2026-08-20):** All 28 registered fixture Sensors now flow through
Mosquitto into strict tenant/source/unit validation, monthly PostgreSQL history partitions, durable
latest/freshness/independent Asset telemetry projection, environment-scoped Redis fan-out,
authenticated and Site-authorized Socket.IO, the selected Asset drawer, and `LIVE` Twin mode.
Duplicates/conflicts, late ordering, bad quality, staleness, tenant/Site attacks, reconnect cleanup,
and committed fan-out have automated coverage. A live C01 overheating run derived `FAULT` and reset
to `HEALTHY/RUNNING` without a page refresh or 3D-owned policy. The implementation prompt made live
selected-Asset values/Twin response the required UI slice; chart rendering, persistent rejection
quarantine, automated partition retention/rollups, and production backpressure/latency instrumentation
remain explicit pilot hardening rather than falsely completed deliverables.

### Phase 12 — Rules/alerts

**Status:** Complete on 2026-08-22.

**Objective:** Turn deterministic telemetry conditions into accountable attention records.

**Deliverables:**

- Typed threshold AlertRules with unit checks, duration, recovery, cooldown, severity, optimistic version, and enable/disable/archive controls.
- Alert opening/deduplication, acknowledgment, manual/automatic resolution, compact evidence, register/detail UI, Asset linkage, Twin markers, and durable realtime outbox.
- Recovery behavior and audit/history that distinguish source normalization, acknowledgment, and resolution.
- End-to-end compressor-temperature demo scenario.

**Exit criteria:** The canonical breach creates one explainable alert within the target, acknowledgment shows ownership without resolving it, recovery/resolution follows policy, and all views agree. Gate A validation may begin.

### Phase 13 — Incident management

**Release:** V2.

**Objective:** Coordinate significant event response beyond individual alerts.

**Deliverables:** Incident lifecycle, severity/ownership, alert and asset grouping, responder timeline, evidence, containment/resolution/closure, corrective actions, and basic chronological replay of telemetry/alerts/actions.

**Exit criteria:** A multi-alert scenario becomes one traceable incident; system and human events retain effective/recorded times; closure rules and permissions pass. Immersive 3D time travel remains a later enhancement.

### Phase 14 — Energy

**Release:** V2.

**Objective:** Convert qualified power/energy signals into explainable consumption insight.

**Deliverables:** EnergyReading normalization, completeness/quality, interval aggregation, asset/zone/site trends, demand, simple targets, and configurable tariff-based estimates.

**Exit criteria:** Rollups reconcile to qualified source intervals within defined tolerance; gaps/estimates are visible; telemetry values are not mislabeled as billing-grade measurements.

### Phase 15 — AI assistant

**Release:** V2.

**Objective:** Provide permission-aware, grounded assistance and safe spatial commands.

**Deliverables:** Retrieval/tool boundary over authorized product data, citations/provenance, fact-versus-inference labeling, conversation safety, confirmation for mutations, audit trail, and asset/zone filtering or highlighting in 3D.

**Exit criteria:** Evaluation shows no cross-tenant retrieval, supported answers cite inspectable records, unsupported answers abstain, and AI cannot control equipment or silently mutate business state.

### Phase 16 — Predictive maintenance simulation

**Release:** V3 validation.

**Objective:** Validate the predictive-health product contract with controlled data before claiming production prediction.

**Deliverables:** Versioned simulated risk scenarios/features, data-sufficiency state, horizon/confidence/provenance, explainable predictive-health projection, historical backtest/evaluation harness, and feedback capture.

**Exit criteria:** Predictive health stays separate from other dimensions; insufficient data produces no false precision; users can inspect why a risk was raised. Real predictive modeling needs a new evidence-backed plan and ADR.

### Phase 17 — Observability

**Objective:** Consolidate operational visibility across the modular monolith, frontend, database, Redis, MQTT, jobs, simulator, and realtime paths.

**Deliverables:** Structured/redacted logs, correlation IDs, traces where valuable, metrics, service and dependency health, ingestion lag/failure, realtime connection health, dashboards, alerting, runbooks, and audit-access controls.

**Exit criteria:** Operators can detect and diagnose the agreed critical failures without exposing tenant data or secrets. Gate A uses an MVP subset; later gates deepen coverage.

### Phase 18 — Testing/hardening

**Objective:** Demonstrate correctness, isolation, resilience, usability, and performance against the selected release gate.

**Deliverables:** Risk-based unit/integration/contract/E2E suites; tenant/RBAC abuse tests; MQTT and realtime resilience; migration/backup/restore tests; 3D and accessibility checks; load/performance results; dependency/security review; failure-mode exercises.

**Exit criteria:** Release-specific quality thresholds are met, critical defects are closed, accepted residual risks have owners, and evidence is retained. Gate A uses a required MVP slice before any pilot/demo candidate.

### Phase 19 — Deployment

**Objective:** Produce a repeatable, recoverable, secure delivery process.

**Deliverables:** Environment topology, Docker image pipeline, configuration/secrets, migrations, TLS/domain, MQTT/Redis/PostgreSQL provisioning, object storage, health checks, rollback, backup/restore, and deployment/runbook documentation.

**Exit criteria:** A clean target environment can be deployed and rolled back through the documented process; data recovery and migration behavior are exercised. Kubernetes is not assumed.

### Phase 20 — Product/demo polish

**Objective:** Make the selected release coherent, credible, and easy to evaluate.

**Deliverables:** Canonical seed/reset, guided but honest demo narrative, copy/content pass, coherent empty/error/stale states, visual/accessibility polish, onboarding/help, performance polish, and final scope labels.

**Exit criteria:** The 10–15 minute scenario is repeatable; product labels do not imply excluded capabilities; no seeded inconsistency or demo-blocking issue remains; `PROGRESS.md` and all source-of-truth documents reflect the shipped scope.

## 4. Cross-phase dependencies

- Tenant identity and authorization precede exposure of business or realtime data.
- Asset/zone identity and 3D binding precede asset-level overlays.
- Maintenance and inspection source records precede their derived projections.
- Simulator semantics precede telemetry rules; MQTT ingestion precedes realtime rule evaluation.
- Alert evidence precedes incident grouping; trustworthy interval data precedes energy rollups.
- AI retrieval follows mature authorization and audit boundaries.
- Predictive claims follow data quality, history, outcome labeling, and evaluation—not merely model availability.

## 5. Phase-change checklist

Before closing any phase:

- Verify acceptance criteria with recorded evidence.
- Review tenant isolation, permissions, data sensitivity, accessibility, and failure behavior in proportion to the phase.
- Update or add tests and operational notes.
- Reconcile `PRODUCT.md`, `DOMAIN.md`, `GLOSSARY.md`, and relevant ADRs.
- Update `PROGRESS.md`: completed, next, risks, technical debt, and important decisions.
- Refuse unapproved scope growth or record it as a future candidate.
