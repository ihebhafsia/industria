# INDUSTRIA Architecture Decisions

> Format: Lightweight Architecture Decision Records (ADRs)  
> Baseline date: 2026-08-13  
> Status: Initial, Phase 1, and Engineering Foundation constraints for V1

## ADR process

- IDs are sequential and never reused.
- Status is `Proposed`, `Accepted`, `Superseded`, or `Rejected`.
- A material change is recorded in a new ADR that supersedes the old one; accepted history is not silently edited.
- Each decision states context, decision, consequences, and reconsideration triggers.
- Product/domain decisions remain anchored in `PRODUCT.md` and `DOMAIN.md`; ADRs explain how the system will honor them.
- “V1” means the MVP and the first operational release built from it, unless a record narrows the meaning.

---

## ADR-001 — Use a modular monolith for V1

**Status:** Accepted  
**Date:** 2026-08-13

**Context:** INDUSTRIA spans several business capabilities, but the initial team, traffic, tenancy, and scaling profile do not justify independently deployed services. Strong module boundaries are still needed so telemetry, maintenance, compliance, and identity concerns do not become tangled.

**Decision:** Build one deployable NestJS backend as a modular monolith. Define explicit modules, public interfaces, dependency direction, transaction ownership, and background-job boundaries. The frontend remains a separate deployable web application, not a backend microservice.

**Consequences:**

- Local development, transactions, testing, deployment, and operational diagnosis remain simpler.
- Modules must not bypass boundaries through arbitrary cross-module database access.
- Internal domain events or an outbox may decouple side effects where needed, but do not make the system event-sourced.
- A module can be extracted later only with measured scaling, security, availability, ownership, or deployment evidence and a new ADR.

**Reconsider when:** A bounded capability has sustained independent scaling or reliability needs, separate team ownership, incompatible runtime requirements, or a release cadence that demonstrably harms the whole system.

---

## ADR-002 — Use a monorepo

**Status:** Accepted  
**Date:** 2026-08-13

**Context:** Frontend, backend, shared contracts/configuration, simulator, tests, infrastructure definitions, and documentation will change together during early product development.

**Decision:** Keep deployable applications and deliberately shared packages in one version-controlled repository with workspace-aware tooling.

**Consequences:**

- Cross-cutting changes can be atomic and CI/conventions can be consistent.
- Shared packages must remain small and purposeful; they must not become a dumping ground for backend domain logic or force frontend/backend runtime coupling.
- Dependency boundaries and affected-project checks should be automated as the repository grows.

**Reconsider when:** Repository scale or team/security boundaries make independent access, versioning, or delivery materially safer and cheaper.

---

## ADR-003 — Use Next.js for the frontend

**Status:** Accepted  
**Date:** 2026-08-13

**Context:** INDUSTRIA needs an accessible application shell, server-aware authentication, data-heavy operational screens, and a client-side 3D experience in one web product.

**Decision:** Use Next.js with React and its current supported App Router architecture at implementation time. 3D and other browser-only capabilities use explicit client boundaries; server capabilities must not create a second, competing business backend.

**Consequences:**

- The product can combine server-rendered shell/content with interactive client views.
- Business rules and organization authorization remain authoritative in NestJS; frontend/server helpers do not bypass the backend.
- Framework version, rendering strategy, caching, and deployment adapter are pinned in Phase 2 after Phase 1 design.

**Reconsider when:** A validated client/runtime requirement cannot be met reliably or the framework creates measured operational costs disproportionate to its benefits.

---

## ADR-004 — Use NestJS for the backend

**Status:** Accepted  
**Date:** 2026-08-13

**Context:** The backend needs clear modules, validation, authorization, HTTP/realtime endpoints, background processing, MQTT integration, and testability in TypeScript.

**Decision:** Use NestJS as the backend application framework and organize it by domain capability rather than by generic technical layer alone.

**Consequences:**

- Dependency injection, guards, modules, validation, and transport adapters provide a consistent structure.
- Framework decorators/controllers stay at boundaries; core domain policies should remain testable without a running server.
- Transport choices (HTTP, WebSocket/SSE, MQTT adapter, jobs) are adapters around domain/application services, not duplicated business logic.

**Reconsider when:** Profiling shows a critical workload cannot meet its defined envelope or a separate runtime is justified under ADR-001’s extraction criteria.

---

## ADR-005 — Use PostgreSQL as the system of record

**Status:** Accepted  
**Date:** 2026-08-13

**Context:** INDUSTRIA has relational ownership, schedules, work lifecycles, inspections, auditability, and time-oriented telemetry. Consistency and tenant-safe joins matter more initially than specialized database proliferation.

**Decision:** Use PostgreSQL as the authoritative datastore for transactional/domain records and the initial telemetry history. Establish indexing, partitioning/retention, and aggregation based on the Phase 1 load envelope before considering a separate time-series store.

**Consequences:**

- Domain transactions, constraints, and reporting share a mature relational base.
- Telemetry growth must be actively bounded and measured; naive unpartitioned storage is unacceptable.
- Object file content belongs in object storage; PostgreSQL keeps document metadata and references.
- A time-series extension or separate store requires evidence from volume, query, retention, or cost measurements and a new ADR.

**Reconsider when:** Validated ingestion/query/retention needs exceed the defined PostgreSQL design despite appropriate partitioning, batching, and aggregation.

---

## ADR-006 — Use Prisma for relational data access and migrations

**Status:** Accepted  
**Date:** 2026-08-13

**Context:** The TypeScript backend benefits from type-safe queries, an explicit schema, and a repeatable migration workflow. Database integrity and performance cannot be delegated entirely to an ORM.

**Decision:** Use Prisma for the PostgreSQL schema, migrations, and primary application data access. Use reviewed SQL migrations or narrowly contained raw queries when PostgreSQL features, constraints, or high-volume telemetry paths require them.

**Consequences:**

- Type-safe development and schema review become straightforward.
- Tenant scoping still needs explicit repository/service conventions and tests; Prisma alone is not an authorization boundary.
- Migrations are reviewed, applied through deployment procedures, and tested for forward/rollback recovery strategy.
- Database-specific indexes, partitions, checks, or locks may require SQL and must be documented rather than avoided.

**Reconsider when:** Prisma cannot safely express critical schema/performance behavior or creates measured throughput/operational limitations that contained SQL cannot resolve.

---

## ADR-007 — Use Redis only for ephemeral coordination and acceleration

**Status:** Accepted  
**Date:** 2026-08-13

**Context:** Realtime fan-out, short-lived caching, rate limits, locks, and background job coordination may need low-latency shared state. Redis must not become an undocumented second source of business truth.

**Decision:** Use Redis for explicitly bounded ephemeral concerns such as cache entries, rate limiting, distributed coordination, job queues, presence/realtime fan-out, or short-lived latest-value acceleration where Phase 1 confirms the need. PostgreSQL remains authoritative.

**Consequences:**

- Every Redis use defines TTL, key namespace including tenant scope, failure behavior, and reconstruction strategy.
- Loss or flush of Redis may reduce performance or delay work but must not corrupt authoritative business state.
- Sensitive data is minimized and access is secured.

**Reconsider when:** A proposed use cannot tolerate Redis loss or needs durable query semantics; it belongs in PostgreSQL or requires its own ADR.

---

## ADR-008 — Use MQTT for device and simulator telemetry ingress

**Status:** Accepted  
**Date:** 2026-08-13

**Context:** Industrial telemetry publishers and the MVP simulator need a lightweight publish/subscribe protocol with intermittent-connection support. MQTT fits device-to-platform ingress but is not automatically the right bus for every application event.

**Decision:** Use a secured MQTT broker for simulator and approved gateway telemetry ingress. Define organization-scoped topic namespaces, client identities/ACLs, versioned payload contracts, QoS/retained-message policy, and explicit Sensor mapping in Phase 1.

**Consequences:**

- Simulator and later gateway sources can share a stable ingestion boundary.
- Topic names are routing hints, not authorization by themselves; payload, client, and tenant mapping are validated.
- Duplicate, retained, late, and out-of-order messages are expected and handled deliberately.
- MQTT is not the general-purpose backend event bus. Internal application work uses in-process calls/events and durable database/outbox/job patterns as justified.

**Reconsider when:** Required industrial protocols demand gateway translation, or measured delivery/replay/routing needs exceed the selected broker and ingestion design.

---

## ADR-009 — Use React Three Fiber for the 3D Digital Twin

**Status:** Accepted  
**Date:** 2026-08-13

**Context:** The twin must integrate scene navigation and asset selection tightly with React application state, routes, permissions, and operational panels.

**Decision:** Use React Three Fiber on top of Three.js for the browser 3D experience. Treat model optimization, stable node naming/binding, scene versioning, disposal, adaptive quality, and non-3D access as first-class design concerns.

**Consequences:**

- 3D components can participate in the React UI model.
- Careless React re-rendering or unoptimized models can harm performance; budgets and profiling are mandatory.
- The 3D scene is a view over Assets, not the asset database. Lists/routes remain authoritative alternatives.
- Model authoring/conversion remains an external pipeline for V1; INDUSTRIA is not a CAD editor.

**Reconsider when:** Reference-device testing proves the approach cannot meet the agreed scene/interaction budget after proper optimization.

---

## ADR-010 — Use Docker for reproducible environments and packaging

**Status:** Accepted  
**Date:** 2026-08-13

**Context:** Developers and deployment environments need consistent PostgreSQL, Redis, MQTT, application, and simulator versions/configuration without assuming a complex orchestrator.

**Decision:** Use Docker images and Compose-style local orchestration for reproducible development/test dependencies and deployable packaging where appropriate.

**Consequences:**

- Environment setup and CI/pilot parity improve.
- Images should be minimal, non-root where practical, scanned, pinned, and configured by validated environment values/secrets.
- Docker is a packaging/runtime decision, not a decision to adopt Kubernetes.

**Reconsider when:** A target environment imposes a different packaging model or operational evidence justifies another orchestrator through a new ADR.

---

## ADR-011 — Enforce strict TypeScript

**Status:** Accepted  
**Date:** 2026-08-13

**Context:** INDUSTRIA’s tenant, lifecycle, measurement, and status distinctions are easy to blur with weak types, particularly across frontend/backend and AI-assisted changes.

**Decision:** Enable strict TypeScript for application and shared packages. Validate all untrusted runtime boundaries—HTTP, MQTT, environment, files, database raw results, and AI/tool output—even when compile-time types exist.

**Consequences:**

- Nullability, discriminated state, units/contracts, and refactors are safer.
- `any`, unchecked casts, and suppression comments require narrow justification and review; `unknown` plus validation is preferred.
- Shared types do not replace runtime schemas or independent authorization.

**Reconsider when:** Not as a whole. Narrow interop exceptions may be documented, contained, and tested.

---

## ADR-012 — Use documentation-first AI-assisted development

**Status:** Accepted  
**Date:** 2026-08-13

**Context:** Future Codex sessions and human contributors need durable product intent. Without a source of truth, AI-assisted implementation can optimize locally while changing scope, vocabulary, or architectural boundaries unintentionally.

**Decision:** Treat the files in `/docs` as mandatory pre-implementation context. Change product/domain/architecture documentation before or with a material change, keep `PROGRESS.md` current, and require generated code to cite/trace to the relevant decision or acceptance criterion during review.

**Consequences:**

- New sessions can orient consistently and contradictions are reviewed early.
- Documentation is part of completion, not retrospective commentary.
- Documents do not overrule verified runtime evidence; when reality and docs differ, stop, investigate, and reconcile explicitly.
- AI output remains subject to tests, review, security controls, and stakeholder decisions.

**Reconsider when:** The workflow creates measurable overhead without preventing drift; even then, replace it with an equally durable traceability mechanism through an ADR.

---

## ADR-013 — Defer distributed infrastructure and event sourcing in V1

**Status:** Accepted  
**Date:** 2026-08-13

**Context:** Kubernetes, Kafka, microservices, and event sourcing add deployment, schema/versioning, observability, failure-mode, security, and staffing costs. None is required by the defined one-site MVP or the present load envelope.

**Decision:** Explicitly reject for V1 unless a new ADR demonstrates a clear, measured need:

- **Kubernetes:** deploy Docker-packaged applications through the simplest secure target appropriate to the pilot.
- **Kafka:** use MQTT for telemetry ingress, PostgreSQL for durable state/outbox where needed, and Redis for bounded ephemeral/job concerns.
- **Microservices:** use the modular monolith from ADR-001.
- **Event sourcing:** use conventional current-state aggregates plus explicit domain timelines, audit logs, and telemetry history.
- **Other unnecessary distributed infrastructure:** do not add independent datastores, brokers, service meshes, workflow clusters, or orchestration layers for speculative future scale.

**Consequences:**

- The team spends early capacity on product/domain correctness, security, and observability.
- Module/API/data boundaries must still be designed so later extraction is possible without pretending it is free.
- Domain event records such as MaintenanceEvent and IncidentEvent do not constitute event sourcing; they are histories alongside authoritative current state.

**Reconsideration evidence:** A proposal must include the measured bottleneck or regulatory/availability constraint, options tried, expected volume/SLO, team ownership, migration/rollback path, operational cost, security impact, and why the current architecture cannot reasonably satisfy it.

---

## ADR-014 — Keep asset condition dimensions independent

**Status:** Accepted  
**Date:** 2026-08-13

**Context:** “Asset status” is ambiguous. A machine may be running while maintenance is overdue, compliance is due soon, telemetry is stale, and predictive health is not assessed. Collapsing these facts produces unsafe and misleading behavior.

**Decision:** Model operational status, maintenance status, compliance status, telemetry health, and predictive health as distinct projections with separate sources, timestamps, explanations, and override policies. Do not create an authoritative catch-all asset status.

**Consequences:**

- APIs, database schema, alerts, UI badges, filters, and 3D overlays name the dimension they represent.
- An optional attention summary may rank assets but must be derived, non-authoritative, and explainable.
- Predictive health remains `not_assessed`/`insufficient_data` until a versioned process provides evidence; it cannot be inferred from a simple threshold alert.

**Reconsider when:** The terminology within a dimension needs refinement. The separation principle itself is a product safety invariant and should not be removed without explicit stakeholder and domain review.

---

## ADR-015 — Use Tailwind, shadcn/ui, TanStack Query, and narrowly scoped Zustand

**Status:** Accepted  
**Date:** 2026-08-13

**Context:** The Next.js frontend needs consistent accessible UI primitives, explicit server-state ownership, and smooth cross-component Twin interaction without duplicating the backend in a global client store.

**Decision:** Use Tailwind CSS for design tokens/utilities, shadcn/ui as editable accessible component primitives, TanStack Query for REST-originated server state and mutation/invalidation, and Zustand only for small ephemeral cross-component Twin/UI state. High-frequency telemetry uses a bounded keyed realtime store/selectors; it remains a disposable cache.

**Consequences:**

- URL owns shareable navigation; TanStack Query owns resource snapshots; forms own drafts; R3F refs own frame-loop interpolation.
- Zustand must not hold the canonical Asset registry, Work Order/Inspection/Alert lifecycles, permissions, or unbounded telemetry history.
- Realtime business events patch/invalidate the server-state cache; reconnect restores from REST.

**Reconsider when:** Profiling or accessibility testing shows a selected frontend mechanism cannot meet its specific responsibility. Replacing one tool must preserve state ownership boundaries.

---

## ADR-016 — Separate REST, WebSocket, and MQTT responsibilities

**Status:** Accepted  
**Date:** 2026-08-13

**Context:** INDUSTRIA has user workflows, browser live updates, and industrial telemetry. Allowing each transport to mutate the same concerns arbitrarily would duplicate policy and weaken authorization/durability.

**Decision:** REST is authoritative for user commands, queries, snapshots, history, configuration, and uploads. Authenticated WebSockets provide low-latency server-to-browser updates and subscription control, not business CRUD. MQTT provides simulator/approved-gateway telemetry ingress through Eclipse Mosquitto locally; it is not a browser API or general application bus. V1 exposes no equipment-control path.

**Consequences:**

- All adapters call the same NestJS application services and validators.
- Missed WebSocket updates recover through REST/PostgreSQL snapshots.
- MQTT client/topic/payload identity is validated and mapped to registered Sensors.
- Browser business mutations remain auditable HTTP commands with concurrency/idempotency semantics.

**Reconsider when:** A validated workflow requires bidirectional realtime commands and can preserve the same authorization, audit, idempotency, and recovery guarantees through a new ADR. Machine control remains out of scope.

---

## ADR-017 — Use server-owned tenant context, composite constraints, and rotating application sessions

**Status:** Accepted  
**Date:** 2026-08-13

**Phase 4 implementation note (2026-08-13):** Local Argon2id authentication, short JWTs backed by
live PostgreSQL sessions, rotating hashed opaque refresh tokens, replay-family revocation,
server-resolved Membership/permission/Site context, and scoped core repositories now implement this
decision. Rate-limit storage remains process-local for the single API instance and must move to Redis
before horizontal scaling; this does not affect business/session truth.

**Context:** SaaS isolation must survive guessed IDs, indirect links, realtime subscriptions, jobs, files, and role changes. Authentication may begin locally but should not permanently couple domain identity to one provider.

**Decision:**

- NestJS owns an application-session contract behind a replaceable identity adapter; local email/password may be the first V1 adapter and OIDC may be added later.
- Use short-lived access JWTs and high-entropy opaque refresh tokens stored only as rotating hashes in PostgreSQL, with reuse detection and session-family revocation.
- Resolve active Membership, permission, and Site scope server-side into a mandatory `TenantContext` for every request/source.
- Require tenant-scoped repositories and `organization_id` on tenant tables/links, with composite same-tenant foreign keys. PostgreSQL RLS is not the V1 baseline because safe Prisma pool/session context would need separate proof; it may be added as defense in depth later.

**Consequences:**

- Token claims cannot keep revoked roles/Site scope alive for a long period.
- Cross-tenant links fail in application policy and database structure.
- Access tokens stay out of persistent browser storage; refresh cookies require CSRF/Origin controls.
- Security tests must span REST, WebSocket, MQTT mapping, Redis, object storage, jobs/outbox, and later AI.

**Reconsider when:** A selected identity provider can own application sessions with equal rotation/revocation and tenant semantics, or a proven Prisma/RLS design adds useful defense without unsafe connection-context leakage.

---

## ADR-018 — Persist accepted telemetry before ephemeral fan-out; do not use Redis Streams in V1

**Status:** Accepted  
**Date:** 2026-08-13

**Context:** Redis is useful for low-latency fan-out, but telemetry, Alerts, Notifications, and workflow effects must survive Redis/socket loss. Adding another durable log without independent consumers would create operational ambiguity.

**Decision:** Validate and persist accepted TelemetryReadings and durable latest projections in PostgreSQL before updating Redis cache or Pub/Sub. Persist Alert/business changes and a transactional PostgreSQL outbox before side effects. Use Redis Pub/Sub for replaceable cross-instance WebSocket fan-out and Redis caches/locks/rate limits for bounded purposes. Do not use Redis Streams in the V1 ingestion/business critical path.

**Consequences:**

- Redis/WebSocket outages degrade immediacy but not authoritative data.
- Clients resynchronize via REST and entity/latest snapshots.
- PostgreSQL ingestion batching/partitioning and outbox workers must meet the reference envelope.
- Redis-backed jobs are acceptable only when durable intent/result can be reconstructed from PostgreSQL.

**Reconsider when:** Measured backlog, throughput, or independent consumer-group needs cannot be met cleanly by committed tables/outbox. A Stream remains non-authoritative unless a new ADR defines backup, replay, idempotency, and ownership.

---

## ADR-019 — Use immutable GLB scene versions with explicit database-owned Asset bindings

**Status:** Accepted  
**Date:** 2026-08-13

**Context:** A 3D node name is fragile and lacks tenancy, lifecycle, maintenance, inspection, and telemetry meaning. Treating model metadata as the Asset registry would violate the product/domain model.

**Decision:** Publish validated immutable GLTF/GLB scene versions to private object storage. Store scene metadata, Site/Zone mapping, Asset-to-node binding, transform override, focus bounds, and active published version in PostgreSQL. Compose the Twin at runtime with Asset metadata, telemetry, and independent business projections. 3D files never become business truth.

**Consequences:**

- An Asset may exist without a binding and remains accessible outside 3D; an unbound node is visual only.
- Updating geometry creates a new scene version and binding validation/publish action.
- Human names can change without breaking identity.
- All eight demo Assets require one unambiguous binding in the published scene.

**Reconsider when:** A validated use case needs deliberate one-to-many or dynamic procedural representation; it still requires explicit database mapping and cannot transfer business ownership to the model.

---

## ADR-020 — Use S3-compatible private object storage with MinIO-compatible local development

**Status:** Accepted  
**Date:** 2026-08-13

**Context:** Documents and GLB artifacts are unsuitable as PostgreSQL blobs and need private, versioned, signed access. The deployment provider is not yet selected.

**Decision:** Use an S3-compatible object-storage adapter. Use MinIO or a compatible local service under Docker Compose for development/tests, while keeping provider-specific code behind the adapter. PostgreSQL owns metadata, version, classification, hash, scan/publish state, and typed links.

**Consequences:**

- Object keys never grant authorization; downloads/uploads use short-lived constrained signed URLs after policy checks.
- Uploads/models remain quarantined until validation/scanning/publishing succeeds.
- Database and object backup/restore policies must be coordinated.

**Reconsider when:** A hosting target’s object service cannot support required private/versioned/signed behavior or a regulated deployment requires a different storage boundary.

---

## ADR-021 — Use Docker Compose locally and GitHub Actions for CI

**Status:** Accepted  
**Date:** 2026-08-13

**Context:** The team needs reproducible PostgreSQL, Redis, Mosquitto, and object-storage dependencies plus consistent checks/builds without a production orchestrator.

**Decision:** Define a Docker Compose local/test topology and use GitHub Actions for documentation, strict TypeScript, lint, unit/integration/E2E, migration, contract, security, build, and Docker-image checks. Deploy immutable Docker images through the simplest approved pilot hosting target.

**Consequences:**

- Action versions, permissions, artifacts, caches, and environments are pinned/protected.
- CI uses isolated real service containers for high-risk integration paths.
- Short-lived OIDC deployment credentials are preferred; production secrets do not enter untrusted pull requests.
- This decision does not introduce Kubernetes.

**Reconsider when:** Repository hosting or deployment policy changes; equivalent reproducibility, security, and evidence are required.

---

## ADR-022 — Use a provider-neutral AI boundary with Ollama first

**Status:** Accepted  
**Date:** 2026-08-13

**Context:** AI is a later capability, and model/provider availability, cost, privacy, and residency will change. Direct model access to domain infrastructure would bypass authorization and make provider replacement unsafe.

**Decision:** Define an `AIProvider` port with Ollama as the initial local/private implementation. External providers are replaceable adapters. Models receive only the minimum data exposed through permission-scoped typed tools; they have no direct PostgreSQL, Redis, MQTT, object-storage, shell, or equipment-control access.

**Consequences:**

- Provider/model/version and citations/provenance are recorded.
- External provider use requires approved data-egress/retention/residency policy.
- Model output is untrusted; mutations require normal authorization, explicit user confirmation, idempotency, and audit.
- No AI code or empty feature surface is required before Phase 15.

**Reconsider when:** A validated provider capability requires a different interface; tenant isolation, auditability, replaceability, and no-control rules remain invariant.

---

## ADR-023 — Pin the Engineering Foundation toolchain and host-run development topology

**Status:** Accepted  
**Date:** 2026-08-13

**Context:** Phase 2 must produce a reproducible monorepo on the verified developer runtime without
pulling product features or speculative dependencies forward. The newest available releases are not
automatically compatible: the workstation baseline is Node.js 22.11, while ESLint 10, Vite 8, and a
transitive dependency in the newest TypeScript ESLint release require later Node 22 patch versions.
Prisma domain access is not permitted until the Phase 3 schema is designed, but API readiness still
needs to prove actual PostgreSQL connectivity.

**Decision:**

- Use Node.js `22.11.x`, pnpm `10.28.2`, and Turborepo `2.10.9` as the Phase 2 runtime/workspace
  baseline. Enforce Node `>=22.11.0 <23`, pnpm `>=10 <11`, exact direct dependency versions, one
  workspace lockfile, and strict engine/peer checks.
- Pin Next.js `16.3.0`, React `19.2.8`, Tailwind CSS `4.3.3`, NestJS `11.1.29`, Zod `4.4.3`, strict
  TypeScript `5.9.3`, ESLint `9.39.5`, TypeScript ESLint `8.55.0`, Vitest `3.2.4`, and Vite `6.4.3`.
  Vite is a pnpm override so compatible Vitest installs cannot drift to a Node-incompatible major.
- Keep application runtimes on the host for fast reload. Docker Compose runs PostgreSQL, Redis,
  authenticated Eclipse Mosquitto, and MinIO only. Bind dependency ports to loopback, allow explicit
  host-port overrides, persist all dependency data in named volumes, and pin images by tag plus
  manifest digest.
- Use one direct `pg` connection pool only inside the API infrastructure health adapter for `SELECT
  1`. It may not serve business repositories or domain queries. Prisma remains the primary
  application data-access choice and begins with the Phase 3 schema.
- Separate API liveness (`/health/live`) from readiness (`/health` with PostgreSQL), and expose a
  non-cached Next.js `/health` liveness route. Detailed production health disclosure remains subject
  to the security baseline.
- Keep shared packages narrow: `ui` owns editable shadcn-style primitives, `types` owns safe
  transport contracts, `validation` owns boundary/environment schemas, `config` owns compile-time
  configuration, and `three` is presentation-only. ESLint prevents shared packages from importing
  apps and prevents backend runtimes from importing UI/3D packages.
- Do not install Three.js/R3F/Drei, TanStack Query, Zustand, Prisma, MQTT clients, authentication, AI,
  or product-domain dependencies until their owning roadmap phase requires them.

**Consequences:**

- `pnpm install --frozen-lockfile`, formatting, lint, typecheck, tests, and production builds run on
  the verified Node 22.11 environment and in initial GitHub Actions CI.
- TypeScript 7, ESLint 10, Vitest 4, and Vite 8 are intentionally deferred compatibility upgrades,
  not rejected technologies. They require a coordinated Node/toolchain update and a green full CI
  run.
- The `pg` readiness adapter is a documented narrow exception to normal Prisma access, not a second
  persistence strategy or permission for raw SQL in domain modules.
- Shared-package watch tasks make `pnpm dev` responsive to cross-workspace edits after the initial
  dependency-aware build.
- Local example credentials are non-reusable development values. Mosquitto generates separate
  write-only simulator and read-only backend users; deployed MQTT still requires TLS and per-source
  credentials/ACLs.

**Architecture deviations recorded:** No V1 architecture principle is changed. The only
implementation-level exception is direct `pg` use for the readiness probe until Prisma is introduced
in Phase 3. Application containers are deferred because Phase 2 deliberately optimizes host hot
reload; Docker remains the packaging/deployment direction for Phase 19.

**Reconsider when:** The supported Node LTS baseline is raised, a dependency has a material security
advisory, Phase 3 introduces Prisma lifecycle/health integration, or measured local/CI behavior shows
the host-run topology is no longer the simplest reproducible development experience.

---

## ADR-024 — Implement the Phase 3 tenant-safe Prisma core and canonical Sousse fixture

**Status:** Accepted  
**Date:** 2026-08-13

**Context:** Phase 3 requires the first durable User, Organization, Membership, Site, Zone, AssetType,
and Asset model on the repository's verified Node 22.11 baseline. The requested seed changes the
earlier illustrative demo names to a concrete Sousse factory. It also requires platform AssetTypes
with `organizationId` only when custom and provisional 3D transform fields directly on Asset.

**Decision:**

- Pin Prisma CLI/Client `6.19.3`. Prisma 7 requires Node 22.12 or later and is therefore incompatible
  with ADR-023's current Node 22.11 baseline.
- Use PostgreSQL UUID primary keys with database `gen_random_uuid()` defaults, `timestamptz(3)`
  timestamps, snake-case storage names, restrictive foreign keys, and no speculative soft deletion.
- Carry `organization_id` on every tenant-owned Phase 3 row. Use composite Site and Zone foreign keys
  so an Asset cannot cross Organization or Site boundaries even if application validation fails.
- Permit curated global AssetTypes with null `organization_id` and tenant-custom types with a required
  owner. Reviewed partial unique indexes separate the global and tenant code namespaces. PostgreSQL
  triggers allow a global type or a same-tenant custom type and make ownership immutable after
  creation.
- Replace the temporary direct `pg` health pool with one application-wide Prisma client. Feature
  repositories expose only scoped queries; cross-module parent checks use public Nest services.
- Treat `operational_status` as one explicitly named condition dimension. Its `MAINTENANCE` value means
  the equipment is operationally unavailable for maintenance; it is not the maintenance-plan/work
  lifecycle. No maintenance, compliance, telemetry-health, or predictive-health column is added.
- Store the requested `model_3d_id` and transform values on Asset as provisional demo placement data.
  They are neither identity nor business truth. The original Phase 6 move/version target was
  transitioned to Phase 7 by the implementation note below, preserving ADR-019.
- Make `INDUSTRIA Demo Manufacturing` / `Sousse Smart Factory`, its Production, Utilities, Storage,
  and Maintenance Zones, and Assets `M01`, `M02`, `R01`, `C01`, `HVAC01`, `E01`, `T01`, and `D01` the
  canonical fixture. `D01` is physically located in Maintenance while its AssetType category is
  `FACILITY`; Zone and AssetType category are intentionally different concepts.

**Consequences:**

- Database constraints and real-PostgreSQL integration tests provided defense beneath the then-future
  Phase 4 authorization; at Phase 3 acceptance the unauthenticated reads remained local/demo-only.
- Raw reviewed SQL is required for conditional AssetType ownership enforcement that Prisma's normal
  relation model cannot express; ordinary reads and lifecycle/health use Prisma.
- Phase 3 seed execution was deterministic and idempotent by stable UUID and did not create
  credentials or roles; Phase 4 was the designated owner for those additions.
- Product, domain, testing, 3D, roadmap, and glossary references are updated with the canonical Sousse
  fixture so future sessions do not mix two demo factories.

**Phase 4 fulfillment note (2026-08-13):** The previously deferred access controls are now complete:
core reads require an active session, Membership, permission, and Site scope. The seed now creates four
development-only local identities and roles outside production. The original Phase 3 constraints and
fixture remain unchanged.

**Phase 6 transition note (2026-08-13):** The first R3F scene now consumes these columns only through
a strict presentation adapter, rejects invalid transforms, and never loads or claims a published GLB.
The phase brief prioritized a maintainable primitive scene and database-fed selection/focus. Creating
editable/versioned SceneVersion and AssetBinding persistence is therefore moved one controlled phase
to **Asset Management + Twin Editing**, where authorization, validation, audit, and publish semantics
can be implemented together. The ADR-019 target architecture is unchanged; direct Asset transforms
remain non-editable, provisional technical debt until that migration.

**Phase 7 fulfillment note (2026-08-13):** Migration
`20260814090000_asset_management_twin_bindings` copied every provisional placement into an optional
tenant/Site-scoped `TwinAssetBinding`, added the versioned procedural `TwinScene` aggregate, and
dropped `model_3d_id` plus all transform columns from `assets`. Asset aggregate versions now protect
metadata, Zone, archive, and placement commands. The current procedural scene revision is explicitly
not an immutable published GLB SceneVersion; artifact ingest/validation/publish remains under ADR-019.

**Architecture deviations recorded:** The optional global AssetType catalog supersedes the Phase 1
assumption that every seeded type is copied into each Organization. The former direct Asset-transform
deviation was resolved in Phase 7. The versioned procedural scene remains a deliberately narrower
implementation than ADR-019's immutable GLB publishing model and makes no artifact/publish claim.

**Reconsider when:** Node is raised sufficiently for a coordinated Prisma 7 migration; tenant-specific
AssetType customization needs override/version semantics; or a later 3D phase introduces immutable
GLB scene versions and migrates procedural bindings into a publish/rollback lifecycle. Phase 4
role/Site grants and Phase 7 binding migration are already complete.

---

## ADR-025 — Use current-state maintenance aggregates with completion-based recurrence

**Status:** Accepted  
**Date:** 2026-08-13

**Context:** Phase 8 needs useful calendar-, runtime-, and manually triggered maintenance without
introducing event sourcing, a job cluster, telemetry ownership before its phase, or a stored status
that becomes stale merely because time passes. Work execution also needs stronger separation between
planning authority and an assigned Technician.

**Decision:**

- Keep `MaintenancePlan` and `WorkOrder` as conventional versioned current-state aggregates and
  append `MaintenanceEvent` rows for immutable domain history. Events do not rebuild current state.
- Support `CALENDAR`, `RUNTIME`, and `MANUAL` plan types. Calendar recurrence is completion-based in
  the Site IANA timezone with month-end clamping. Runtime recurrence advances from the runtime
  captured at successful completion. Cancellation never advances either basis.
- Treat the Phase 8 runtime value as a permissioned, monotonic, audited maintenance input. The later
  Telemetry module will replace manual entry through a public runtime-projection port without moving
  recurrence rules into telemetry or 3D.
- Allocate WorkOrder numbers transactionally per Organization/Site/year and permit only one active
  WorkOrder per source plan. Generated orders snapshot the plan version/configuration used.
- Add `maintenance.execute` separately from `maintenance.manage`. Managers can plan, assign, and
  execute. A Technician can execute only work assigned to that Membership and cannot plan, assign,
  cancel, or enter runtime through this permission. Assignment targets must themselves resolve to
  `maintenance.execute`; read-only Memberships are not valid assignees.
- Compute maintenance condition at query time from authoritative plans and WorkOrders. The Twin
  receives a typed presentation value from the web application; `packages/three` contains no due,
  recurrence, priority, or lifecycle logic.
- Expose deterministic explicit generation commands now. Do not mutate on dashboard reads and do not
  add a speculative cron/queue dependency. A production scheduler may invoke the same idempotent
  application command when durable job/outbox infrastructure exists.

**Consequences:**

- Calendar/runtime behavior, terminal transitions, checklist completion, tenant isolation, and Twin
  mapping remain pure/testable and do not alter `Asset.operationalStatus`.
- Query-time projections are always clock-current for the small MVP Site but are not a realtime push
  mechanism. Materialization is deferred until refresh/rebuild semantics and measured scale justify
  it.
- WorkOrder/checklist transition, event append, and source-plan advancement are atomic. AuditLog is
  still best-effort after commit and there is no outbox; this inherited debt remains a pilot blocker.
- Manual runtime entry is explicitly provisional and must not be mislabeled as measured telemetry.

**Architecture deviations recorded:** The Phase 1 candidate `asset_maintenance_projections` table is
not created in Phase 8 because, without a clock/job refresh contract, it would provide stale truth.
The public projection contract remains and can later be materialized without changing Twin inputs.
Automatic scheduled invocation is also deferred; generation itself is implemented and idempotent.

**Reconsider when:** Telemetry runtime projections arrive; scheduled generation needs a production
SLO; query-time projection cost exceeds the reference envelope; fixed-cadence rather than
completion-based plans are validated; or regulated evidence requires atomic AuditLog/outbox writes.

---

## ADR-026 — Configure inspection obligations and derive compliance independently

**Status:** Accepted  
**Date:** 2026-08-14

**Context:** Phase 9 needs useful regulatory control without encoding one jurisdiction's law,
flattening operational and compliance state, or letting uploaded files imply compliance. Recurrence,
outcomes, deadlines, and evidence also change for different factory policies.

**Decision:**

- Make `InspectionType` Organization-owned configuration. It carries a category, integer frequency
  in days/months/years, completion-date or previous-due-date cadence, configurable warning/due-soon
  thresholds, checklist, evidence requirement, and optional tenant-authored regulatory basis.
- Snapshot the applied type/version onto every `Inspection`. Recording a scheduled occurrence and
  creating its next occurrence is atomic. The completed occurrence keeps its historical snapshot;
  the next occurrence uses the current active type version.
- Keep lifecycle (`SCHEDULED`/`COMPLETED`/`CANCELLED`), result, deadline category, and evidence
  validity separate. Completion never implies success. `OUT_OF_SERVICE` is a compliance outcome and
  does not mutate operational status.
- Derive `SAFE`, `WARNING`, `DUE_SOON`, and `OVERDUE` from Site-local calendar days at query time.
  These categories have no domain colors. Aggregate per-type projections into an Asset view without
  storing a clock-stale universal status.
- Add `inspection.execute` separately from `inspection.manage`. Plant Managers and HSE/Compliance
  can execute/manage; Viewers can read. All subject IDs are reloaded under tenant/Site scope.
- Use generic `Document`/immutable `DocumentVersion` storage with an explicit scoped
  `ComplianceDocument` link. Byte availability, manual verification, expiry, and inspection outcome
  remain independent. S3-compatible MinIO is local; private signed URLs keep object keys non-public.
- Feed Compliance mode only an application-computed presentation enum. The 3D layer receives no
  dates, legal text, recurrence, document validity, or database records.

**Consequences:**

- Monthly, quarterly, semiannual, annual, multi-year, and custom frequencies share one engine;
  jurisdiction-specific policy remains tenant data.
- An Asset can truthfully remain `RUNNING` while `OVERDUE`, `NON_COMPLIANT`, or `OUT_OF_SERVICE` from
  the compliance perspective.
- Query-time projection is appropriate for the eight-Asset demo but requires REST refresh until
  realtime invalidation exists.
- New uploads are checked against initiated type/size/hash metadata, then require explicit evidence
  verification. No malware scanner exists, so this path is not production-ready.

**Architecture deviations recorded:** Findings/observations are currently bounded Inspection text
and checklist results rather than a separately assigned Finding aggregate. ComplianceDocument links
one Inspection and its Asset instead of the broader future multi-subject typed-link family.
Cancellation/rescheduling states exist in persistence but are not exposed as Phase 9 commands. These
are deliberate narrow V1 surfaces, not generic polymorphic shortcuts.

**Reconsider when:** A pilot supplies jurisdiction/applicability/version-retention rules; findings
need ownership/corrective-action workflows; requirements apply at Site or AssetType level; automated
scan/retention/legal hold is commissioned; signed approval needs identity assurance; or projection
volume/realtime SLOs justify materialization.

---

## ADR-027 — Freeze the simulator wire contract and use deterministic profile composition

**Status:** Accepted  
**Date:** 2026-08-14

**Context:** Phase 10 needs credible telemetry without hardware, database coupling, uncontrolled
randomness, or a simulator-only contract that later gateway ingestion cannot share. The earlier IoT
baseline left exact quality casing, source sequence epochs, expanded demo measurements, and process
control unresolved.

**Decision:**

- Put transport-safe MQTT constants/types in `@industria/types` and strict topic/payload builders and
  schemas in `@industria/validation`. Pin MQTT.js `5.15.2` only in `apps/simulator`.
- Freeze the v1 simulator wire values as uppercase `GOOD`, `UNCERTAIN`, and `BAD`. Keep
  `sourceTimestamp`, measurement-specific canonical units, one value per message, and strict unknown
  field rejection. Add required `source.epochId` so a per-Sensor sequence reset is explicit.
- Use immutable fixture routing keys rather than database UUIDs or mutable Asset names/codes. The
  Phase 11 Sensor seed/mapping must explicitly bind those keys under the same tenant/Site/Asset chain.
- Compose each value from a profile base, periodic operating behavior, stateless seeded variation,
  and a bounded scenario ramp. Generate message IDs deterministically from seed, epoch, Sensor, and
  sequence. Fixed seed, clock, epoch, and scenario sequence produce identical frames.
- Instrument `M01`, `M02`, `C01`, `HVAC01`, `T01`, and `E01` with 28 logical Sensors. Keep `R01` and
  `D01` honestly uninstrumented until a validated profile is requested.
- Run as a foreground host process. A small ignored file-backed control/runtime channel supports
  cross-terminal scenario and status commands; it is local operator state, not product or telemetry
  truth. The simulator connects only to Mosquitto and exposes no command/control topic.
- Use MQTT v5, QoS 1, `retain=false`, message expiry, one bounded frame in flight, reconnect, and
  graceful shutdown. Broker acknowledgment proves MQTT delivery only, not backend persistence.

**Consequences:**

- The Phase 1 lowercase quality examples are superseded before backend ingestion exists; Phase 11
  must consume the uppercase v1 schema rather than recreate it.
- Simulation speed advances the synthetic clock/patterns without increasing publish frequency. A
  250 ms minimum interval caps the 28-Sensor fixture at 112 messages/second.
- `SENSOR_FAILURE` means flatlined values with `UNCERTAIN` then `BAD` quality. Silence/staleness,
  duplicates, out-of-order, and late readings remain Phase 11 consumer acceptance fixtures.
- These values are realistic bounded demo signals, not validated physical models or certified field
  observations. Provenance remains explicit in every payload.

**Architecture deviations recorded:** The initial IoT document proposed lowercase quality values;
the implemented contract uses the product brief's uppercase values. Robot/door profiles are not
invented merely to cover every Asset. Scenario control uses an ignored local file rather than Redis,
REST, or PostgreSQL because this process is a development/demo publisher and no product workflow is
authorized in Phase 10.

**Reconsider when:** A gateway contract is piloted; quality/unit interoperability requires a new
version; more Assets/Sensors approach the reference rate; simulator orchestration needs a protected
product API; or physical-model validation justifies a higher-fidelity profile engine.

## ADR-028 — Persist idempotent telemetry before bounded realtime fan-out

**Status:** Accepted  
**Date:** 2026-08-20

**Context:** Phase 11 must connect the frozen simulator contract to durable, tenant-safe latest and
historical state, then update the selected Asset and Digital Twin without making MQTT, Redis,
WebSockets, the browser, or Three.js authoritative. Time partitioning complicates a global database
unique constraint on message ID, and a bad-quality or stale reading must remain distinct from Asset
operational, maintenance, compliance, and predictive truth.

**Decision:**

- Keep ingestion inside the NestJS modular monolith. `assets` owns the registered Sensor catalog and
  immutable Organization/Site/Asset/Sensor MQTT keys; `telemetry` depends on its narrow Sensor
  resolution port and owns readings/latest/freshness/projection policy.
- Seed the 28 ADR-027 Sensor mappings with composite tenant/Site/Asset foreign keys. Permit an MQTT
  key to be assigned once and enforce later immutability with a forward PostgreSQL trigger migration.
- Accept only the frozen v1 canonical measurement/unit pairs. Reject incompatible units instead of
  guessing conversion; a broader conversion registry requires a reviewed compatible contract or v2.
- Append accepted readings to monthly PostgreSQL partitions. Serialize `(Sensor, messageId)` through
  a transaction advisory lock, compare the indexed durable content hash, ignore identical retries,
  reject conflicting retries, and retain late readings without regressing latest state.
- Store `SensorLatestValue` and versioned `AssetTelemetryState` in PostgreSQL. A later `BAD` value is
  visible as latest evidence and drives telemetry health, but is excluded from numeric threshold
  evaluation. The simple derived operational projection never overwrites
  `Asset.operationalStatus`.
- Publish only after commit to an environment-scoped Redis Pub/Sub channel and bounded latest-value
  keys with TTL. Use Socket.IO `4.8.1` with authenticated, permission/Site/Asset-authorized semantic
  subscriptions. Raw edges go only to selected-Asset rooms; projection/quality changes go to the Site.
- Recover every subscription/reconnect through a PostgreSQL-backed REST snapshot. The Next.js client
  uses one socket and a bounded external latest store; `packages/three` receives only a typed LIVE
  presentation value.
- Do not add Redis Streams, Kafka, a telemetry microservice, a durable browser event log, or a
  transactional outbox for replaceable latest telemetry. Alert lifecycle events in Phase 12 retain
  ADR-018's durable-outbox requirement.

**Consequences:**

- PostgreSQL/Redis/WebSocket outages have explicit semantics: database failure means no acceptance;
  Redis/socket failure means delayed visibility recoverable from REST.
- Monthly partitions and latest tables prevent normal Site/Twin reads from scanning raw history.
  History is limited to one Sensor, seven days, and 500 rows.
- Socket event `asset.operational-status.updated` is retained because it is the requested public
  contract, but its payload is documented as an independent derived realtime projection rather than
  a write to the Asset registry status.
- `MACHINE_STATE` and `FAN_SPEED` extend the initial Sensor type list only because ADR-027 already
  froze those simulator measurements; this is not an expansion into future Energy, Alert, or
  predictive domains.
- Automated future partition creation, 30-day retention/preservation, measured rollups, persistent
  rejection diagnostics, visibility-wake reconciliation, and explicit outbound socket coalescing
  remain production-hardening obligations.

**Architecture deviations recorded:** The design candidate described partition-local uniqueness and
possible Redis dedupe; the implementation uses a PostgreSQL advisory lock plus durable hash lookup so
correctness does not depend on Redis. The early Socket.IO room sketch used separate Site room text;
the implementation embeds Organization and Site in one internal room key. The initial v1 path performs
canonical-unit enforcement rather than supporting unversioned alternate-unit conversion.

**Reconsider when:** Sustained measured ingest volume requires batching/rollups; more than one API
instance requires a Socket.IO Redis adapter and an elected/shared MQTT consumer strategy; gateway
interoperability requires unit conversion; or durable independent consumers justify a new queue/log
ADR.

## ADR-029 — Drive bounded rule evaluation from committed telemetry and use a durable Alert outbox

**Status:** Accepted for Phase 12 on 2026-08-22.

**Context:** Industrial thresholds need continuous-duration and recovery semantics without polling,
running code from rule definitions, scanning all rules, or allowing rule failure to reject accepted
telemetry. Alert lifecycle events are business events and cannot use the replaceable direct fan-out
semantics of latest telemetry.

**Decision:** Telemetry emits an in-process application event after commit. The Alerts module narrows
enabled rules through an indexed Organization/Site/metric projection, evaluates bounded typed
conditions, and stores incomplete trigger/recovery windows in TTL-bounded Redis state with a
single-process fallback. PostgreSQL transactions protect unresolved deduplication and cooldown and
commit Alert, timeline, audit, and OutboxEvent together. The outbox publishes typed lifecycle events
through the shared Redis realtime bus. Rule state loss restarts an incomplete window; it cannot lose
or reopen durable Alerts.

**Consequences:** Evaluation has no timer scan and ingestion remains failure-isolated. PostgreSQL is
the business source of truth while Redis remains rebuildable. V1's one-instance worker must gain
fenced evaluation ownership and database outbox claiming before horizontal scale. A dedicated
immutable AlertRuleVersion table is deferred; Alert trigger snapshots and lifecycle history provide
the current explainability boundary.

**Reconsider when:** Multi-instance evaluation is required, rules exceed indexed relational lookup
capacity, restart-safe completion of partially elapsed windows becomes a safety requirement, or an
independent durable stream has more than one justified consumer.

## ADR-030 — Use a current-state Incident aggregate and reconstruct replay from bounded history

**Status:** Accepted for Phase 13 on 2026-08-22.

**Context:** Operators need one durable response record that correlates Alerts, Assets, work, and
human analysis, while Digital Twin replay must show historical state without confusing it with LIVE
or writing one snapshot per second.

**Decision:** Store current Incident lifecycle state plus an append-only typed IncidentEvent timeline
and integrity-enforced links. Allocate references with an atomic Organization/year counter. Create
corrective work through Maintenance. Build replay packages from a pre-window Sensor baseline,
bounded/downsampled telemetry, Alert intervals, and effective-time Incident events. Reconstruct a
disposable browser ReplayTwinState that is isolated from LiveTwinState and render only typed visual
states in Three.js.

**Consequences:** Current queries remain straightforward, audit time and effective time remain
visible, and replay storage grows with source facts rather than elapsed seconds. A replay depends on
retained telemetry evidence and can only reconstruct recorded facts. Multi-instance outbox claiming
and automated Incident evidence retention remain platform hardening.

**Reconsider when:** Measured replay volume needs persisted rollups, legal evidence requires an
immutable preservation tier, or multi-Asset state history requires a dedicated recorded status
timeline beyond Sensor machine-state and Incident events.

## ADR-031 — Integrate qualified power into rebuildable Site-timezone energy rollups

**Status:** Accepted for Phase 14 on 2026-08-22.

**Context:** Operators need kWh consumption and kW demand without treating irregular, missing, bad,
or simulated observations as a billing meter. Dashboard and spatial views must reconcile to one
backend calculation and remain explainable.

**Decision:** Keep raw POWER telemetry authoritative. Integrate it with trapezoids over source time,
never bridge more than five minutes, retain coverage/quality counts, and persist idempotent per-Asset
15-minute/hour/day/month rollups. Use Site IANA timezone for day/month boundaries. Build the baseline
from covered previous same-weekday periods. Reuse existing telemetry realtime only for current kW;
historical kWh stays REST/PostgreSQL-backed. Pass presentation-only intensity fields to Three.js.

**Consequences:** Gaps reduce coverage instead of fabricating consumption, DST calendar days remain
correct, and all views share one calculation. Aggregates are operational estimates, not billing
records. The in-process worker needs fenced ownership if the API scales horizontally.

**Reconsider when:** A certified cumulative meter becomes authoritative, aggregation volume needs a
dedicated analytical store, tariff/carbon policy enters scope, or calibrated production/weather
normalization is justified by evidence.

## ADR-032 â€” Keep AI optional, tool-grounded, read-only, and spatially typed

**Status:** Accepted for Phase 15 on 2026-08-22.

**Context:** Operators need a natural-language interaction layer over multiple industrial domains,
but a model must not gain database access, widen tenant scope, invent operational facts, execute
arbitrary browser code, or make provider availability part of factory availability.

**Decision:** Keep orchestration inside the modular monolith behind a replaceable `AiProvider` and
start with explicitly configured local Ollama. Expose 29 strict read-only tools that call existing
application services with server-owned User/Membership/Organization/Site/capability context and
per-tool timeouts. Treat every prompt, history/context hint, domain text, tool result, and provider
response as untrusted. Schema-constrain generation, then intersect references and target actions
with IDs from successful tools. Persist conversations by Organization/Site/User and map only ten
allowlisted actions to known frontend routes after a second browser validation. Keep Three.js a
presentation consumer of typed highlight state.

**Consequences:** Provider outage yields a safe unavailable assistant response while MQTT, REST,
Alerts, Maintenance, Incidents, Energy, realtime, and Twin remain healthy. Tool failures can produce
partial answers. `ai.use` does not grant domain data; tools independently enforce domain reads.
Audit captures safe scope/tool/provider/timing metadata without raw conversation content. Phase 15
has no business mutation, equipment control, external provider, vector store, or predictive model.

**Reconsider when:** A reviewed external-provider data policy is approved; measured load justifies
separate inference runtime; write actions gain explicit confirmation/idempotency/audit design; or
predictive health introduces a separately validated model/evidence contract.
