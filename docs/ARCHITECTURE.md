# INDUSTRIA Technical Architecture

> Status: Phase 12 modular-monolith event-intelligence path implemented (v0.3)  
> Architecture style: Modular monolith  
> Last reviewed: 2026-08-20

This document is the top-level technical architecture for INDUSTRIA. It must be read with `PRODUCT.md`, `DOMAIN.md`, and the focused architecture documents in `/docs`. It defines boundaries and runtime responsibilities, not application code or a final cloud vendor selection.

## Architecture document map

| Document | Authority |
|---|---|
| `PRODUCT.md` | Product scope, releases, workflows, UX and demo |
| `DOMAIN.md` / `GLOSSARY.md` | Business concepts, ownership, relationships and canonical language |
| `ARCHITECTURE.md` | System/container/modules/dependencies/flows/deployment/scale |
| `DATABASE.md` | Durable data ownership, relationships, tenancy and persistence |
| `API.md` | REST, WebSocket and MQTT interface responsibilities/contracts |
| `IOT.md` | MQTT topics, payloads, Sensor semantics and simulator |
| `REALTIME.md` | Persistence, Redis, WebSocket fan-out and recovery |
| `3D.md` | Scene versions, bindings, rendering, modes and performance |
| `SECURITY.md` | Authentication, authorization, isolation and boundary security |
| `TESTING.md` | Verification strategy and release-quality evidence |
| `DECISIONS.md` | Accepted/superseded architecture choices and reconsideration triggers |
| `ROADMAP.md` / `PROGRESS.md` | Delivery sequence and current handoff state |

## 1. Architecture goals

- Deliver the MVP as a secure, understandable SaaS product for small and medium industrial factories.
- Preserve Organization tenancy and optional Site scope through every REST query, WebSocket subscription, MQTT mapping, database relationship, cache key, file link, and audit entry.
- Keep PostgreSQL and domain records authoritative while using Redis, MQTT, WebSockets, object storage, and 3D files for their appropriate specialized roles.
- Support a responsive 3D twin without coupling the render loop to backend persistence or making a GLB node the identity of an Asset.
- Ingest simulator telemetry with explicit provenance, validation, deduplication, freshness, persistence, rule evaluation, and low-latency fan-out.
- Keep module boundaries strong enough for future extraction while avoiding V1 microservice cost.
- Make loss, staleness, degraded dependencies, and simulated data visible rather than silently manufacturing healthy state.
- Create architecture that can be developed and operated by a small team using Docker, Docker Compose, and GitHub Actions.

## 2. Explicit non-goals

- No PLC, robot, door, HVAC, or safety-system control path.
- No hard real-time or safety-certified behavior.
- No Kubernetes, Kafka, service mesh, event sourcing, or microservice deployment in V1.
- No full industrial historian, arbitrary CAD/BIM authoring, edge gateway fleet manager, or broad OPC UA/Modbus connector suite in the MVP.
- No incident, energy-analytics, AI, or predictive implementation before their roadmap phases; only stable module seams and data reservations are designed now.

## 3. Architecture principles

1. **Modular monolith first.** One NestJS codebase and primary backend deployment, organized by business capabilities with enforceable public interfaces.
2. **Durable before ephemeral.** Business mutations and accepted telemetry are written to PostgreSQL before best-effort Redis Pub/Sub/WebSocket fan-out.
3. **Transport does not own policy.** REST controllers, WebSocket gateways, MQTT consumers, schedulers, and future AI tools call the same application/domain services.
4. **Organization context is mandatory.** Tenant identity is resolved by trusted server code, not copied blindly from request payloads or topics.
5. **Database identity is canonical.** Human codes, MQTT keys, 3D node keys, and external IDs are explicit mappings.
6. **3D composes truth.** The twin renders database metadata, scene bindings, telemetry, and separate business-condition projections. It never becomes a business source of truth.
7. **Independent condition dimensions.** Operational, maintenance, compliance, telemetry, and predictive state remain separate in storage, APIs, realtime events, and visual overlays.
8. **Recover through snapshots.** WebSocket and Redis Pub/Sub messages are low-latency hints. Clients recover from missed events by fetching authoritative REST snapshots/history.
9. **Idempotency at asynchronous boundaries.** MQTT readings, outbox consumers, jobs, and retryable commands tolerate duplicates.
10. **Provider boundaries around replaceable infrastructure.** Object storage, identity source, error monitoring, and AI providers are adapters rather than domain dependencies.

## 4. Reference load and quality envelope

These are Phase 1 engineering targets for design and test sizing, not contractual limits. They must be revalidated with the first pilot.

| Profile | Target |
|---|---|
| Canonical demo | 1 Organization, 1 Site, 4 Zones, 8 Assets, approximately 10–40 Sensors |
| Pilot site sizing | Up to 500 Assets and 2,000 active Sensors at one high-activity Site |
| Telemetry sizing | 250 readings/second sustained, 1,000 readings/second burst for 60 seconds, payload no larger than 4 KiB |
| Interactive users | 100 concurrent authenticated users per deployment, including up to 25 simultaneous twin viewers for one Site |
| Telemetry experience | At least 95% of valid simulator readings visible within 2 seconds in the reference environment |
| Deterministic alert experience | Visible alert within 5 seconds of a qualifying reading/condition |
| REST objective | p95 under 500 ms for ordinary reads and under 800 ms for ordinary writes, excluding file transfer and large telemetry export |
| 3D objective | Interactive target 60 FPS and minimum acceptable 30 FPS on the documented reference device; see `3D.md` |
| Availability posture | Operational decision support; graceful degradation and recovery are required, but no safety-control SLA is claimed |

Aggregate multi-site telemetry capacity is validated after pilot demand is known. The system must expose saturation before it loses data silently.

## 5. System context

```mermaid
flowchart LR
    User[Factory user]
    Admin[Organization owner or administrator]
    Gateway[Approved industrial gateway - later]
    Simulator[IoT simulator]
    IdP[Identity source or local auth adapter]
    Storage[Private object storage]
    AIProvider[AI provider - Ollama or OpenRouter]
    Industria[INDUSTRIA SaaS]

    User -->|HTTPS and WebSocket| Industria
    Admin -->|HTTPS and WebSocket| Industria
    Simulator -->|MQTT telemetry| Industria
    Gateway -.->|MQTT telemetry in later pilot| Industria
    Industria -->|authenticate or exchange identity| IdP
    Industria -->|documents and GLB objects| Storage
    Industria -.->|permission-scoped AI request in V2| AIProvider
```

INDUSTRIA is the decision-support system of record for its own asset, maintenance, inspection, alert, and later incident records. It is not the physical-control authority for factory equipment.

## 6. Container architecture

```mermaid
flowchart TB
    Browser[Browser]
    Web[Next.js web application]
    API[NestJS modular monolith]
    WS[WebSocket gateway inside NestJS]
    Ingest[MQTT ingestion adapter inside NestJS]
    DB[(PostgreSQL)]
    Redis[(Redis)]
    MQTT[Eclipse Mosquitto]
    Simulator[IoT simulator]
    Objects[(S3-compatible object storage)]
    Worker[Background scheduler and workers inside monolith runtime]

    Browser -->|HTTPS| Web
    Browser -->|REST /api/v1| API
    Browser <-->|authenticated WebSocket| WS
    Web -->|server-side calls when required| API
    API --> DB
    API --> Redis
    API --> Objects
    API --- WS
    API --- Ingest
    API --- Worker
    Simulator -->|MQTT QoS 1| MQTT
    MQTT -->|organization-scoped subscription| Ingest
    Ingest -->|validated durable readings| DB
    Ingest -->|latest cache and ephemeral fan-out after persistence| Redis
    Redis -->|Pub/Sub adapter| WS
```

For V1, `API`, `WS`, `Ingest`, and `Worker` are modules/adapters in the same NestJS application and normally one process. A future deployment may run the same image in separate runtime roles for scaling without declaring separate business services.

## 7. Frontend architecture

### 7.1 Technology and boundaries

- Next.js App Router, React, and strict TypeScript.
- Tailwind CSS for tokens/utilities and shadcn/ui as editable accessible component primitives.
- TanStack Query for REST-originated server state, caching, invalidation, mutations, and recovery snapshots.
- A deliberately small Zustand store only for cross-component twin/UI interaction state.
- Three.js, React Three Fiber, and Drei for client-only 3D rendering; GLTF/GLB is the published scene format.
- A single authenticated WebSocket client coordinates subscriptions and event dispatch. It does not replace REST commands or history queries.

### 7.2 Frontend state ownership

| State | Owner | Examples |
|---|---|---|
| Shareable navigation | URL/router | Organization, Site, Zone, selected Asset, list filters, Twin mode where shareable |
| Authoritative server state cache | TanStack Query | Assets, Work Orders, Inspections, Alert records, scene manifest, initial/latest telemetry snapshot |
| Form state | Local form component/library | Draft Work Order, inspection result, rule editor |
| Ephemeral twin UI state | Small Zustand `twin-ui` store | Hovered Asset, active mode, panel visibility, camera intent, temporary layer filters |
| High-frequency latest telemetry | Bounded realtime client store with keyed selectors | Latest value per subscribed Sensor and transient connection/freshness metadata |
| Render-loop state | React Three Fiber refs/frame loop | Animation interpolation, camera damping, material transitions |

Zustand must not duplicate full API resources, authorization truth, Work Order state, Alert lifecycles, or the asset registry. Realtime handlers patch or invalidate TanStack Query for business events. High-frequency telemetry uses narrow keyed selectors so one reading does not rerender the entire application or scene.

### 7.3 Rendering and data access

- Next.js may server-render the stable shell and non-sensitive bootstrap. Authenticated business data is client-fetched after the in-memory access token by default; any later authenticated server rendering requires a narrow server-side session exchange and still calls NestJS rather than the database.
- Browser and server-side Next.js requests reach NestJS through a same-origin reverse-proxy path when deployed. Next.js route handlers must not grow into a second business backend.
- All consequential mutations use REST and return the committed representation/version.
- WebSocket events update visible client caches only after backend persistence. On reconnect, focus change, visibility change, or sequence gap, the frontend refetches snapshots.
- Every 3D-only interaction has a list/search/keyboard equivalent.

### 7.4 Frontend feature organization

Features align with backend/domain capabilities: organization context, sites/zones/assets, twin, maintenance, inspections, telemetry, alerts, documents, notifications, and later incidents/energy/AI. Shared UI packages contain visual primitives and transport-neutral types, not domain policy.

## 8. Backend architecture

### 8.1 Layering inside each module

Each business module uses four conceptual layers without requiring ceremonial folders for trivial code:

- **Domain:** entities/value objects, invariants, state transitions, policies, and domain events.
- **Application:** commands, queries, use cases, transaction boundaries, authorization requirements, and public module ports.
- **Adapters:** REST controllers, WebSocket event producers, MQTT consumers, jobs, storage providers, and Prisma repositories.
- **Infrastructure:** configuration, PostgreSQL/Prisma, Redis, object storage, logging, tracing, clocks, IDs, and transport setup.

Controllers and consumers validate transport contracts, create an `AuthContext` or trusted `SourceContext`, and call application services. They do not contain duplicated business policy.

### 8.2 Shared kernel limits

The shared kernel may contain only stable primitives such as IDs, UTC instants, pagination contracts, measurement/unit types, error codes, `AuthContext`, transaction/outbox interfaces, and observability context. It must not contain mutable business entities or repositories shared by every module.

### 8.3 Module boundaries

| Module | Owns | Allowed direct dependencies | Release |
|---|---|---|---|
| `users` | User profile and lifecycle | Shared infrastructure only | MVP |
| `organizations` | Organization, Membership, roles/permissions, Site-scope grants | `users` public identity query | MVP |
| `auth` | UserIdentity/provider links, credential adapter, login, sessions, token rotation/revocation | `users`, `organizations`, `audit` append port | MVP |
| `sites` | Site and timezone/published-scene pointer | `organizations` | MVP |
| `zones` | Zone metadata and Site containment | `sites` | MVP |
| `assets` | AssetType, Asset, Sensor registration and external/MQTT keys | `organizations`, `sites`, `zones` | MVP |
| `digital-twin` | Scene metadata, immutable scene versions, zone/asset bindings and transforms | Query ports from `sites`, `zones`, `assets`, and condition-owning modules | MVP |
| `maintenance` | MaintenancePlan, WorkOrder, MaintenanceEvent, maintenance projection | `assets`, `organizations`, `documents` public ports | MVP |
| `inspections` | InspectionType/version, Inspection, findings, ComplianceDocument, compliance projection | `assets`, `organizations`, `documents`, optional `maintenance` public command/query port for corrective work | MVP |
| `telemetry` | Ingestion, TelemetryReading, latest values, freshness, operational and telemetry projections | `assets` sensor-resolution port | MVP |
| `alerts` | AlertRule/version, evaluation state, Alert lifecycle/history | `telemetry` event/query port, `assets` query port | MVP |
| `incidents` | Incident, links, IncidentEvent/replay metadata | `alerts`, `assets`, `documents`, optional `maintenance` command port | V2 |
| `energy` | EnergyReading normalization and rollups | `telemetry` durable query/event port, `assets`, `sites` | V2 |
| `documents` | Document metadata/version, upload/scan/storage lifecycle; subject modules own their typed link tables | `organizations`; storage/scanning adapters | MVP |
| `notifications` | In-app Notification and later channel delivery | Consumes committed outbox events; `users`/`organizations` recipient query | MVP baseline |
| `audit` | Append-only AuditLog and protected audit queries | No business-module dependency | MVP |
| `ai` | Provider abstraction, tool policy, citations, conversations where approved | Permission-scoped public query/command ports plus `audit` | V2 |

`realtime`, `database`, `cache`, `jobs`, `storage`, `observability`, and `configuration` are platform adapters, not business modules and not sources of domain truth.

The Phase 8 `maintenance` implementation currently imports the public Asset, Organization/
authorization, Site, and Audit ports. Its query-time Twin projection is consumed by the web
application; `digital-twin` and `packages/three` do not depend on maintenance repositories. The
planned Documents dependency is not activated until typed evidence links exist.

Every mutating module may call the narrow `audit` append port and write an OutboxEvent through shared transaction infrastructure; those cross-cutting edges are omitted from the dependency diagram to keep it readable. They do not permit modules to query or mutate one another’s tables.

### 8.4 Module dependency diagram

Arrows point from a consumer to a dependency.

```mermaid
flowchart LR
    Users[users]
    Orgs[organizations]
    Auth[auth]
    Sites[sites]
    Zones[zones]
    Assets[assets]
    Twin[digital-twin]
    Maint[maintenance]
    Inspect[inspections]
    Telemetry[telemetry]
    Alerts[alerts]
    Incidents[incidents V2]
    Energy[energy V2]
    Docs[documents]
    Notify[notifications]
    Audit[audit]
    AI[ai V2]

    Orgs --> Users
    Auth --> Users
    Auth --> Orgs
    Auth --> Audit
    Sites --> Orgs
    Zones --> Sites
    Assets --> Orgs
    Assets --> Sites
    Assets --> Zones
    Maint --> Assets
    Maint --> Orgs
    Maint --> Docs
    Inspect --> Assets
    Inspect --> Orgs
    Inspect --> Docs
    Inspect -. corrective work port .-> Maint
    Telemetry --> Assets
    Alerts --> Telemetry
    Alerts --> Assets
    Twin --> Sites
    Twin --> Zones
    Twin --> Assets
    Twin -. read projections .-> Maint
    Twin -. read projections .-> Inspect
    Twin -. read projections .-> Telemetry
    Twin -. read projections .-> Alerts
    Incidents --> Alerts
    Incidents --> Assets
    Incidents --> Docs
    Incidents -. corrective work port .-> Maint
    Energy --> Telemetry
    Energy --> Assets
    Energy --> Sites
    Notify -. consumes outbox .-> Orgs
    Notify --> Users
    AI -. permission-scoped ports .-> Twin
    AI -. permission-scoped ports .-> Maint
    AI -. permission-scoped ports .-> Inspect
    AI -. permission-scoped ports .-> Alerts
    AI --> Audit
```

### 8.5 Boundary enforcement

- A module accesses only tables it owns. Cross-module reads use a public query port, a stable read model, or a deliberately owned database view documented in `DATABASE.md`.
- A module may not import another module’s Prisma repository or mutate its tables.
- Synchronous calls are used when the caller needs a result in the same user transaction and the dependency direction is clear.
- Committed outbox events are used for notifications, audit enrichment, cache invalidation, and other retryable side effects that must survive process failure.
- In-process domain events may coordinate logic within a transaction but are not considered durably delivered until represented by committed state/outbox.
- Dependency-cycle tests are part of the Engineering Foundation.

## 9. Primary data flows

### 9.1 Authenticated business command

```mermaid
sequenceDiagram
    participant UI as Next.js client
    participant API as NestJS REST controller
    participant Policy as Auth and permission policy
    participant App as Owning module application service
    participant DB as PostgreSQL
    participant Outbox as Outbox row
    participant RT as Realtime publisher

    UI->>API: Command with access token and organization route
    API->>Policy: Resolve session, Membership, Site scope, permission
    Policy-->>API: AuthContext or denial
    API->>App: Validated command and AuthContext
    App->>DB: Transactional state change and AuditLog
    App->>Outbox: Commit relevant event in same transaction
    DB-->>App: New entity version
    App-->>UI: REST representation and correlation ID
    Outbox->>RT: Idempotent asynchronous publish
    RT-->>UI: WebSocket hint/update for authorized subscribers
```

### 9.2 Telemetry to Digital Twin

```mermaid
flowchart LR
    Sim[IoT Simulator] -->|MQTT QoS 1| Broker[Eclipse Mosquitto]
    Broker --> Consumer[NestJS MQTT ingestion]
    Consumer --> Validate[Topic, client, schema, unit, timestamp, dedupe validation]
    Validate --> Persist[(PostgreSQL readings and latest projection)]
    Persist --> Project[Operational and telemetry-health projection]
    Project --> Rules[Deterministic alert evaluation]
    Rules --> Alerts[(PostgreSQL alerts and outbox)]
    Persist --> Cache[(Redis latest cache)]
    Persist --> PubSub[Redis Pub/Sub after commit]
    Alerts --> PubSub
    PubSub --> Gateway[Authenticated WebSocket gateway]
    Gateway --> Query[TanStack Query and realtime client stores]
    Query --> Twin[React Three Fiber Digital Twin]
```

If Redis or a WebSocket connection is unavailable, PostgreSQL writes continue. The client later recovers using REST snapshots. A database outage stops acceptance of telemetry; the system reports degraded ingestion rather than publishing uncommitted data as successful.

#### Phase 11 implemented topology

The modular monolith now implements this path without extracting a service. `assets` owns registered
Sensors/MQTT identities and exports a resolution port. `telemetry` owns strict normalization,
idempotent append/history, durable latest values, freshness, and the independent Asset telemetry
projection. Platform `realtime` owns Redis cache/Pub/Sub plus the authenticated Socket.IO gateway.
The dependency remains `telemetry -> assets`; neither `assets` nor `packages/three` imports telemetry
repositories or policy.

PostgreSQL commits precede every Redis operation. A Redis outage drops only replaceable immediacy;
Site/Asset REST snapshots rebuild client state. The single V1 API instance uses one environment-scoped
Pub/Sub channel and server-owned tenant/Site/Asset rooms. Redis Streams, a Redis Socket.IO adapter,
Kafka, an outbox for replaceable telemetry edges, and a telemetry microservice were not introduced.

Next.js owns one authenticated realtime provider and a bounded external store. The Digital Twin
receives only an application-computed `TwinLiveVisualState`; MQTT payloads, Prisma rows, and threshold
logic never enter the R3F package. The live C01 smoke path was verified through Mosquitto,
PostgreSQL, Redis/WebSocket integration tests, selected-Asset UI, and the `LIVE` Twin adapter.

## 10. Realtime architecture

- MQTT is the device/simulator ingress protocol only.
- PostgreSQL persists accepted readings, latest durable values, Alerts, work state, inspection state, Notifications, and AuditLogs.
- Redis caches bounded latest values and distributes ephemeral Pub/Sub messages between backend instances/WebSocket gateways.
- WebSockets push low-latency updates to authorized browser rooms. They do not carry authoritative business commands in V1.
- Business event envelopes contain an event ID, schema version, entity version where applicable, occurred time, organization/site scope, correlation ID, and typed payload.
- Telemetry delivery to browsers is coalesced/capped by subscription so render performance is not tied to raw sensor frequency.
- Reconnect and sequence-gap recovery always uses REST/latest snapshots; Redis Pub/Sub is not replayable.
- Redis Streams are not used in the V1 critical path. `REALTIME.md` defines the criteria for introducing them later.

## 11. IoT architecture

- Eclipse Mosquitto is the local MQTT broker and a valid small pilot broker when configured with persistence, TLS, authentication, and ACLs.
- The canonical telemetry topic is `industria/v1/{organizationKey}/{siteKey}/{assetKey}/{sensorKey}`. Keys are immutable MQTT identifiers, not display names.
- Each MQTT client has a unique identity and narrowly scoped publish ACL. Topic and payload identifiers are resolved against Sensor registration; neither is trusted alone.
- The simulator publishes the same versioned payload contract expected from a later approved gateway and never writes directly to PostgreSQL or WebSockets.
- QoS 1, explicit message IDs/sequences, database idempotency, late/out-of-order handling, and provenance address at-least-once delivery realities.
- Telemetry is observational; no command/control topic is enabled in V1.

See `IOT.md` for contracts, categories, rejection policy, and simulator scenarios.

## 12. Deployment architecture

### 12.1 Local development with Docker Compose

```mermaid
flowchart TB
    subgraph Host[Developer workstation]
        Web[Next.js]
        API[NestJS modular monolith]
        Sim[IoT simulator]
    end
    subgraph Compose[Docker Compose dependencies]
        PG[(PostgreSQL)]
        Redis[(Redis)]
        Mosq[Eclipse Mosquitto]
        Minio[(S3-compatible local object storage)]
    end

    Web --> API
    API --> PG
    API --> Redis
    API --> Mosq
    API --> Minio
    Sim --> Mosq
```

The Engineering Foundation decides whether Web/API also run in Compose or on the host for fast reload; both use the same validated environment contract. Local credentials are development-only and never reused in deployed environments.

### 12.2 Pilot deployment

```mermaid
flowchart TB
    Internet[Authorized browsers]
    Edge[TLS reverse proxy or platform ingress]
    Web[Next.js container]
    API[NestJS container]
    DB[(PostgreSQL with backup)]
    Redis[(Redis)]
    MQTT[Eclipse Mosquitto or compatible managed broker]
    Obj[(Private S3-compatible object storage)]
    Sim[Restricted simulator]
    Obs[Logs, metrics and error monitoring]

    Internet -->|HTTPS and WSS| Edge
    Edge --> Web
    Edge --> API
    Web --> API
    API --> DB
    API --> Redis
    API --> MQTT
    API --> Obj
    Sim -->|TLS MQTT| MQTT
    Web -. telemetry .-> Obs
    API -. telemetry .-> Obs
    MQTT -. metrics/logs .-> Obs
```

- PostgreSQL and object storage require automated backups and an exercised restore path before pilot data is trusted.
- Redis may be rebuilt. Mosquitto persistence/session settings reduce delivery gaps but do not replace PostgreSQL telemetry persistence.
- Migrations run as a controlled one-off deployment step, not concurrently from every API instance.
- GitHub Actions checks, tests, builds, scans, and publishes immutable Docker images; environment promotion and secret access use protected environments and short-lived credentials where supported.
- OpenTelemetry, Prometheus, Grafana, and Sentry-compatible error monitoring are introduced progressively, with minimum logs/health/metrics required for the MVP gate.

## 13. Observability architecture

Observability is phased, but the Engineering Foundation must make later instrumentation possible without rewriting every module.

- **Structured logs:** JSON logs with timestamp, level, service/runtime role, correlation ID, safe actor/source and Organization/Site identifiers, module, action, outcome, and redacted error. AuditLog remains a separate durable security/domain record.
- **Correlation:** Generate/propagate W3C trace/correlation context across REST, jobs/outbox, MQTT ingestion, Redis publication, and WebSocket emission. Do not trust an external publisher’s trace ID without validation; link it as source metadata where safe.
- **OpenTelemetry:** Add provider-neutral tracing/metrics hooks early; enable deeper HTTP, database, Redis, MQTT, job, realtime, and frontend instrumentation in Phase 17.
- **Prometheus:** Expose protected service/runtime metrics for request latency/error, pool saturation, event-loop lag, ingestion rate/lag/rejects, outbox backlog, socket counts/drops, and dependency health. Avoid unbounded tenant/Asset/Sensor labels.
- **Grafana:** Dashboards cover API health, telemetry pipeline, database/Redis/MQTT, realtime delivery, jobs/outbox, and later product/SLO views.
- **Sentry-compatible monitoring:** Capture scrubbed frontend/backend exceptions, release/version, traces/breadcrumbs, and source maps under restricted access. It is not an AuditLog or raw telemetry collector.
- **Health:** Separate liveness from readiness. Readiness reports whether the process can safely serve its role; detailed dependency status is protected and must not expose credentials/topology publicly.

Minimum Gate A signals include structured logs, correlation, health, ingestion/database failure metrics, realtime connection/drop metrics, and error capture. Full dashboards, traces, operational alerts, and runbooks consolidate in Phase 17.

## 14. Resilience and failure behavior

| Failure | Required behavior |
|---|---|
| Redis unavailable | REST and PostgreSQL business writes continue where safe; cache is bypassed; realtime fan-out degrades; clients refetch after recovery |
| PostgreSQL unavailable | Mutations and telemetry acceptance fail closed; no “saved” or live event is emitted; MQTT backlog/gap is observed and alerted |
| Mosquitto unavailable | Simulator/gateway reconnect with bounded backoff; UI marks telemetry stale/disconnected from freshness rules |
| WebSocket disconnected | UI shows connection state, continues REST workflows, reconnects with jitter, then refetches authoritative snapshots |
| Object storage unavailable | Business records can remain accessible without file content; new upload/finalization fails safely and is retryable |
| GLB unavailable or WebGL fails | Accessible asset list and business workflows remain usable; 3D view reports a specific degraded state |
| Simulator stopped | No fake replacement readings; telemetry naturally becomes stale according to Sensor policy |
| Background worker retry | Commands are idempotent; durable job/outbox state prevents silent loss or duplicate business effects |

## 15. Future scalability strategy

Scale in this order and only from measurements:

1. Optimize queries, indexes, telemetry batching, GLB assets, client subscriptions, and cache policy.
2. Run stateless REST/WebSocket replicas of the same monolith behind the ingress; use Redis Pub/Sub only for cross-instance fan-out.
3. Run the same monolith image in explicit runtime roles (HTTP/WebSocket, MQTT ingestion, jobs) while keeping one codebase/schema and module contracts.
4. Partition telemetry tables by time and apply retention/aggregation; consider PostgreSQL time-series extensions only with evidence.
5. Separate read replicas/object CDN/background processing if measured workloads require them.
6. Extract a module into a service only when ADR-001 and ADR-013 evidence criteria are satisfied.

Horizontal MQTT consumers must use a broker shared-subscription/leader strategy plus database idempotency so multiple runtime instances do not multiply readings. Scheduled jobs use a database/Redis coordination lock but retain durable job intent in PostgreSQL.

## 16. Likely future extraction points

These are seams, not planned V1 services.

| Candidate | Why it might separate | Extraction trigger | Why not now |
|---|---|---|---|
| Telemetry ingestion/history | Independent throughput, retention, specialized storage/runtime | Sustained load exceeds tuned PostgreSQL/monolith envelope or requires isolated availability | MVP rate and team do not justify distributed delivery guarantees |
| AI inference/tool orchestration | GPU/runtime isolation, provider networking, cost/security policy | AI workload materially affects API latency or needs isolated data-egress controls | AI is V2 and Ollama can sit behind an adapter |
| Document/3D processing | Malware scanning, conversion, compression, CPU-heavy jobs | Upload processing saturates API workers or requires isolated sandboxing | MVP uses curated models and modest documents |
| Notifications | External provider retries and independent channel scaling | Many channels/providers or delivery SLOs create operational isolation needs | MVP is in-app only |
| Energy aggregation | Batch/analytical workload and alternate storage | V2 rollups materially compete with transactional/telemetry workload | No MVP energy analytics |
| Incident replay | Historical joins and replay computation | Replay workloads require isolated compute/read stores | Incident management is V2 and starts with basic replay |

No extraction should share database tables through undocumented access. A future service receives explicit contracts, owns its data, and has a migration/rollback plan.

## 17. Architecture review outcome

The Phase 1 design was reviewed against the product scope, domain invariants, initial ADRs, and roadmap. The following conclusions are binding for Engineering Foundation:

- The backend remains a modular monolith; runtime adapters do not become microservices by naming them separately.
- PostgreSQL is durable truth. Redis Pub/Sub/WebSockets are recoverable delivery layers, and Redis Streams are not required for V1.
- The Digital Twin composes an immutable scene version with explicit database bindings, Asset metadata, telemetry, and independent condition projections.
- REST owns commands, queries, snapshots, and history; WebSockets own authorized live push; MQTT owns device/simulator ingress.
- Site scope is a membership restriction inside an Organization, not a replacement tenant boundary.
- The provisional load, retention, 3D, and session targets are sufficient to begin Engineering Foundation, but pilot validation remains required before production claims.

No architecture decision authorizes application feature implementation in Phase 1.

## 18. Phase 12 event-intelligence topology

The new `AlertsModule` follows the existing modular-monolith layers: controllers own REST DTOs,
`AlertsService` orchestrates scope and lifecycle, pure domain functions evaluate conditions/temporal
decisions, `AlertsRepository` owns Prisma transactions, and `RuleStateStore` owns Redis-only temporary
windows. Assets, Sites, Zones, Telemetry, Audit, and Realtime are consumed through their module
services; MQTT and WebSocket adapters contain no rule logic.

Telemetry emits an in-process committed application event only after PostgreSQL accepts and advances
the latest projection. Alert listeners are failure-isolated, so an evaluator/repository/Redis error
cannot roll back or reject ingestion. Candidate lookup uses the indexed rule-metric projection and
the event Asset's scope rather than an all-rule scan.

Alert business mutations use PostgreSQL transactions for aggregate, timeline, audit, and outbox.
The outbox worker bridges to the shared Redis Pub/Sub realtime bus; the authorized Socket.IO gateway
and REST snapshot remain separate delivery/recovery paths. Redis owns only pending trigger/recovery
state, latest caches, and fan-out. PostgreSQL owns all lifecycle truth and durable cooldown evidence.

This remains a single API instance in V1. Before horizontal evaluation/outbox workers, add explicit
ownership/fencing and row-claim leases; do not solve that by splitting the module into a service.

## 19. Phase 13 operational-response topology

`IncidentsModule` follows the same modular-monolith boundary: controller DTOs, an orchestration
service, pure lifecycle/replay functions, and a Prisma repository that owns aggregate/event/audit/
outbox transactions. It consumes Assets, Sites, Organizations, Telemetry, Maintenance, Audit, and
Realtime only through exported module ports. Work Order creation remains owned by Maintenance.

Replay separates durable source facts from derived presentation. The API supplies bounded history;
the browser creates a disposable `ReplayTwinState`; `packages/three` renders typed visual values.
`LiveTwinState` remains a separate realtime store. No replay reducer, Three.js component, or socket
handler can mutate Incident, Alert, Work Order, or Asset truth.

## 20. Phase 14 energy topology

`EnergyModule` owns integration policy, Site-timezone bucket math, aggregate orchestration,
repository queries, and HTTP contracts. It consumes committed raw power readings from Telemetry and
registry scope from Sites/Zones/Assets. PostgreSQL owns both raw truth and rebuildable aggregates;
the in-process worker only schedules/coalesces work and holds no business truth.

The Next.js Energy feature fetches independent resources in parallel through TanStack Query.
Historical series remain REST-backed. The shared telemetry provider may update current power only.
The 3D package accepts typed value/intensity/unit presentation inputs and cannot query the Energy
module or calculate kWh. This preserves the modular-monolith and presentation-only Twin boundaries.

## 21. Phase 15 AI Copilot topology

`AiModule` is an optional application layer inside the modular monolith. Its controller creates a
server-owned security context, its orchestrator manages bounded conversation/provider flow, and its
tool registry calls exported domain services through strict read-only contracts. The provider has
no Prisma/database/network/shell port. Ollama and OpenRouter are isolated behind `AiProviderRegistry`, and provider
health never participates in core API readiness.

Tool results and provider output are untrusted. A server validator constrains the final schema,
derives data status from actual tool outcomes, and intersects references/actions with IDs returned
by successful authorized tools. The Next.js shell validates the full contract again and maps typed
actions to known routes. `packages/three` receives only an `aiHighlighted` visual flag. See
[AI.md](AI.md).
