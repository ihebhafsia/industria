# INDUSTRIA Realtime Architecture

> Status: Phase 12 durable Alert realtime delivery implemented (v0.3)  
> Browser transport: Authenticated WebSockets  
> Fan-out/cache: Redis  
> Durable authority: PostgreSQL  
> Last reviewed: 2026-08-20

This document defines how MQTT observations and business changes reach browser clients and the Digital Twin. “Realtime” means low-latency human monitoring, not hard real-time control or guaranteed WebSocket delivery.

## 1. Core rule

```text
MQTT → backend validation → PostgreSQL commit → Redis/cache and Pub/Sub → WebSocket → frontend cache → 3D view
```

No user-visible update is authoritative merely because it appeared on a socket. PostgreSQL records and REST snapshots/history resolve conflicts and recover gaps.

## 2. Data-path overview

```mermaid
flowchart LR
    Publisher[Simulator or approved gateway]
    MQTT[Eclipse Mosquitto]
    Ingest[NestJS telemetry adapter]
    Durable[(PostgreSQL)]
    Rules[Projection and alert evaluation]
    Cache[(Redis latest cache)]
    PubSub[Redis Pub/Sub]
    Gateway[NestJS WebSocket gateway]
    Client[Authenticated browser realtime client]
    Query[TanStack Query and bounded live store]
    Twin[React Three Fiber Twin]

    Publisher -->|QoS 1| MQTT
    MQTT --> Ingest
    Ingest --> Durable
    Durable --> Rules
    Rules --> Durable
    Durable --> Cache
    Durable --> PubSub
    Rules --> PubSub
    PubSub --> Gateway
    Gateway --> Client
    Client --> Query
    Query --> Twin
    Client -. sequence gap or reconnect .-> Durable
```

The dotted recovery path is an HTTPS REST snapshot/history request through NestJS, not direct browser database access.

## 3. Durability classification

| Data/event | Durable location | Redis role | WebSocket loss behavior |
|---|---|---|---|
| TelemetryReading | PostgreSQL partition | Optional latest cache and Pub/Sub | Raw event may be missed; fetch latest/history |
| Sensor latest value | PostgreSQL `sensor_latest_values` | Fast bounded cache | Refetch latest snapshot |
| Operational/telemetry projection | PostgreSQL rebuildable projection | Cache and Pub/Sub | Refetch Asset/Twin snapshot |
| Work Order/Inspection/Alert state | Owning PostgreSQL tables | Invalidation/update Pub/Sub | Refetch entity/list by version |
| Notification | PostgreSQL | New-notification hint | Fetch unread Notifications |
| AuditLog | PostgreSQL | No normal browser fan-out | Query through authorized REST only |
| Presence/typing/subscription counters | None required | Ephemeral only | May disappear safely |
| Rate-limit counters/locks | Redis with TTL | Authoritative only for the bounded control purpose | Reset/fail policy is explicit; no business history lost |

Redis flush or Pub/Sub loss must not erase business work, inspection outcomes, Alerts, accepted readings, or unread Notifications.

## 4. MQTT to backend ingestion

1. Mosquitto authenticates publisher and enforces topic ACL.
2. The NestJS MQTT adapter receives topic, payload, broker client context, and receive time.
3. The telemetry module resolves the registered Sensor/Tenant, validates and normalizes payload, and checks idempotency/order.
4. Accepted readings are batched into PostgreSQL; durable latest/projection changes are transactionally ordered.
5. Deterministic rules evaluate committed readings/projections. Alert transitions persist with audit/outbox.
6. Only committed results create Redis cache/Pub/Sub events.

If PostgreSQL is unavailable, the backend does not announce the reading as accepted/live. Broker/session/edge buffering may reduce gaps, but the UI ultimately shows staleness and operators see ingestion-failure metrics.

## 5. Backend to Redis

### Acceptable Redis uses

- Pub/Sub for ephemeral cross-instance WebSocket fan-out after durable commit.
- Socket.IO/selected WebSocket adapter coordination when there is more than one gateway instance.
- Bounded latest Sensor/Asset projection cache with TTL and rebuild from PostgreSQL.
- Short-lived membership/permission cache with explicit invalidation/version and database fallback.
- Rate limits, reconnect controls, presence, distributed locks, and job-execution coordination with TTL/fencing where appropriate.

### Prohibited Redis uses

- The only copy of a TelemetryReading, Alert, Work Order, Inspection, Notification, AuditLog, uploaded Document, or refresh session.
- Publishing before database commit and later assuming persistence will succeed.
- An unbounded telemetry time series.
- Permission state without database verification/invalidation.
- A business workflow that becomes unrecoverable after Redis restart.

### Key/channel convention

Keys and channels are environment- and tenant-scoped, for example:

```text
industria:{environment}:org:{organizationId}:site:{siteId}:telemetry:latest:{sensorId}
industria:{environment}:telemetry:events
industria:{environment}:session:{sessionId}:rate:{action}
```

IDs are server-generated and logs/metrics avoid exposing keys unnecessarily. TTL, maximum cardinality, invalidation source, and rebuild behavior are documented for every key family.

The first two conventions are implemented in Phase 11. Latest values use a configurable TTL
(120 seconds locally); REST intentionally reads the durable PostgreSQL projection instead of treating
the cache as authoritative. One environment-scoped Pub/Sub channel carries tenant-scoped typed
envelopes, and gateways route them only to server-authorized rooms.

## 6. Redis Pub/Sub decision

Redis Pub/Sub is acceptable for:

- low-latency notification that committed data changed;
- high-frequency latest-value updates where only the newest value matters;
- cross-instance Socket/WebSocket broadcast;
- transient presence/subscription coordination.

It is deliberately non-durable. Subscribers can miss events during disconnect, deployment, or Redis failure. Therefore:

- business events carry entity version and clients invalidate/refetch on gaps;
- telemetry clients receive/obtain a latest snapshot when subscribing/reconnecting;
- unread Notifications and Alert state come from REST/PostgreSQL;
- no correctness rule depends on every browser seeing every Pub/Sub message.

## 7. Redis Streams decision

**Redis Streams are not used in the V1 ingestion or business-event critical path.**

Reasons:

- PostgreSQL already owns accepted readings and business state.
- A transactional PostgreSQL outbox provides durable side-effect intent without adding a second durable log to operate.
- The MVP has one modular-monolith backend and does not yet need independent consumer groups/replay.
- Treating a Stream as durable authority would conflict with ADR-007 and complicate backup/recovery.

For V1 asynchronous work:

- write domain state, audit, and `outbox_events` in one PostgreSQL transaction;
- an idempotent worker drains the outbox and publishes notifications/cache/realtime side effects;
- scheduled maintenance/inspection/freshness intent is derived from durable rows and can be rescheduled after worker/Redis loss;
- Redis-backed queues may execute rebuildable jobs, but job intent/result needed for correctness is durable in PostgreSQL.

Redis Streams may be reconsidered only if measured throughput/backlog and multiple independent consumers need consumer-group semantics. Even then, PostgreSQL remains accepted business/telemetry truth, consumers are idempotent, retention/monitoring/recovery are defined, and a new ADR is required. Kafka remains rejected unless its much higher operational cost is separately justified.

## 8. Backend to WebSocket

### Protocol choice

Phase 11 uses NestJS WebSocket support with Socket.IO `4.8.1` on `/realtime/v1`. It provides handshake authentication, server-owned rooms, acknowledgments, bounded input, and reconnect behavior. The application event envelopes remain transport-neutral; the Redis Socket.IO adapter is not enabled while V1 runs one API instance.

### Connection lifecycle

1. Browser obtains a short-lived access token through the REST auth flow.
2. Browser connects over WSS to the versioned realtime namespace and presents the token during handshake/auth.
3. Gateway verifies signature/session/revocation, active Membership, Organization, Site scope, Origin, and rate limits.
4. Client requests semantic subscriptions for an authorized Site, selected Assets, and channels.
5. Server resolves and assigns internal rooms; client-provided room strings are never trusted.
6. Server returns a subscription acknowledgment containing current server time, subscription ID, and snapshot/recovery instructions.
7. When token nears expiry, client refreshes over REST and reauthenticates/reconnects. Revocation or scope changes disconnect affected sessions promptly.

### Suggested server rooms

Internal only:

```text
org:{organizationId}:site:{siteId}
asset:{assetId}
```

Most users subscribe to a Site summary plus a bounded selected-Asset/Sensor set. `VIEWER` and Site-scoped roles cannot join rooms outside their authorized scope. Room membership is recomputed after permission changes.

### Browser-to-server socket messages

Allowed messages are transport operations such as subscribe, unsubscribe, heartbeat, and optional delivery acknowledgment. Work Order transitions, inspection execution, Alert acknowledgment/resolution, configuration changes, and file operations stay on REST in V1.

Phase 11 implements `telemetry.subscribe` and `telemetry.unsubscribe`. A strict subscription contains
one Organization UUID, one Site UUID, and at most eight selected Asset UUIDs. The server reloads the
active session, `telemetry.read` permission, Membership Site scope, and every selected Asset before it
joins rooms. It returns `subscriptionId`, `serverTime`, authorized Site, and Asset IDs; client room
names are never accepted.

## 9. Event envelope and semantics

Every event includes:

- unique `eventId` for deduplication;
- stable event `type` and `schemaVersion`;
- `occurredAt` and optional source time for telemetry;
- Organization and optional Site/Asset scope used by server authorization;
- entity ID/version where a durable aggregate changed;
- correlation ID linking REST/MQTT, database, logs, and audit;
- bounded typed payload and optional `snapshotRequired` hint.

No global total ordering is promised. Ordering is meaningful only within the defined entity/Sensor stream. Clients:

- ignore an event ID already applied;
- apply only newer entity versions;
- treat telemetry by source timestamp/sequence and never regress latest state with a late reading;
- refetch when a version jumps, a subscription changes, the tab resumes after sleep, or the connection reconnects.

## 10. Frontend to Digital Twin updates

The browser realtime layer is independent of Three.js:

1. Decode/validate the event envelope.
2. Confirm it matches an active authorized subscription.
3. For business events, patch a small known TanStack Query item or invalidate the affected query.
4. For telemetry, write the latest value into a bounded keyed live store and update freshness timers.
5. Derive a typed presentation model for the selected Twin mode.
6. React Three Fiber components subscribe only to the relevant Asset/Sensor keys and interpolate visual transitions in the frame loop.

The live store is a disposable browser cache. A reload initializes from REST and the current WebSocket subscription. It does not create or persist Asset status.

Phase 11 emits exactly:

- `asset.telemetry.updated` to a selected-Asset room for the latest scalar/state edge;
- `sensor.quality.updated` to the authorized Site room for quality/freshness changes;
- `asset.operational-status.updated` to the Site room for the independent derived operational and
  telemetry-health projection. Despite the transport name required by the contract, this event does
  not overwrite `Asset.operationalStatus`.

The Next.js provider owns one socket, validates all three envelopes at runtime, and keeps at most 500
Site snapshots plus selected-Asset listeners in a `useSyncExternalStore`-compatible cache. Subscribe,
reconnect, and token reauthentication all finish with a PostgreSQL-backed REST snapshot before the UI
returns to `LIVE`. Raw readings notify only selected-Asset consumers; Site/Twin rerenders follow the
smaller semantic projection events.

## 11. Backpressure and fan-out control

- The backend stores valid raw readings at the accepted rate but does not push every sample to every browser.
- Default browser telemetry is latest-value coalescing, capped per Sensor/channel (initial target no more than 2–5 updates/second per subscribed Sensor; lower when the source is slower).
- Charts obtain bounded history via REST; WebSocket supplies the moving current edge.
- Site subscriptions carry summaries; fine-grained Sensor events require selected Asset subscriptions.
- Per-connection maximum rooms, Sensors, message rate, outbound queue bytes, and event payload size are enforced.
- A slow client drops/coalesces replaceable telemetry updates. Durable business invalidations are retained through state/version and recovered by snapshot rather than growing an unbounded socket queue.
- Overload emits metrics and a `realtime.resync-required` signal or closes the connection cleanly; memory exhaustion is not an acceptable queue policy.

## 12. Reconnect and resynchronization

Implemented browser state machine:

```text
OFFLINE → CONNECTING → RESYNCING → LIVE → DEGRADED → RESYNCING → LIVE
```

- Reconnect uses exponential backoff with jitter and respects server retry hints.
- The UI shows live/degraded/offline state without relabeling stale telemetry as current.
- After reconnect, the client fetches latest Site/Asset condition and Sensor snapshots before considering the Twin synchronized.
- If event version continuity can be proven for a durable entity, only affected resources refetch; otherwise favor correctness over clever replay.
- Browser visibility/sleep changes trigger freshness reconciliation.

The current client reconnects with bounded Socket.IO backoff, refreshes a rejected access token over
the existing HttpOnly refresh-session flow, resubscribes the active scope, and disconnects/cleans all
listeners on provider teardown. Visibility-triggered reconciliation and explicit outbound
coalescing/backpressure metrics remain hardening work; the Phase 11 demo is bounded by the simulator
rate, an eight-Asset subscription cap, selected-Asset raw fan-out, and a 16 KiB inbound socket limit.

## 13. Business events and outbox

Business mutation flow:

1. Owning module commits aggregate, domain timeline/AuditLog, and OutboxEvent in PostgreSQL.
2. Worker claims outbox rows with safe locking and idempotency.
3. Worker publishes a bounded realtime/notification event to Redis Pub/Sub and marks delivery attempt.
4. WebSocket gateways authorize/filter and emit.
5. Client updates/refetches by aggregate version.

Marking an outbox row published means handed to the ephemeral fan-out/side-effect adapter, not that every browser received it. Durable client recovery remains the resource itself.

Telemetry latest events may publish directly after the telemetry transaction commits because a missed update is replaceable by a newer latest value/snapshot; Alert lifecycle events use durable outbox semantics.

## 14. Horizontal scaling

V1 begins with one backend instance. When measurements require more:

- HTTP/WebSocket replicas remain stateless apart from authorized connection state and use the Redis adapter for rooms/fan-out.
- Sticky sessions are optional if the selected WebSocket adapter/ingress supports cross-instance rooms correctly; connection upgrade behavior is tested.
- MQTT ingestion runs as one elected runtime or broker shared-subscription consumers with database idempotency.
- Jobs/outbox consumers use database claims/locks and idempotent handlers.
- Membership/session revocation publishes invalidation/disconnect events across instances.

This is runtime scaling of one modular-monolith codebase, not microservices.

## 15. Security and observability

- WSS/TLS in deployed environments; strict allowed Origin; no token in URL logs where avoidable.
- Short-lived token, active session, Membership, Site scope, and channel permission validated server-side.
- Message schemas and subscription cardinality validated; per-IP/session/user limits enforced.
- Sensitive document/audit content is never pushed to broad Site rooms.
- Metrics cover connection counts, auth failures, subscriptions, publish/drop/coalesce rates, queue bytes, Redis latency/failures, reconnects, resyncs, and commit-to-client latency.
- Traces/correlation link MQTT message or REST command through commit, outbox/PubSub, gateway, and safe client error reporting.

## 16. Acceptance scenarios

- A valid compressor reading commits, updates latest state, and reaches an authorized Site/Asset viewer within the product target.
- An invalid/cross-tenant MQTT message creates no PostgreSQL reading and no WebSocket event.
- A Redis restart loses no durable data; connected clients show degraded state and recover snapshots afterward.
- A WebSocket client cannot subscribe to a Site outside its Membership scope, even with a guessed ID/room.
- A late reading appears in history but does not roll back the Twin latest value.
- Alert acknowledgment over REST persists and is reflected to other clients; missed socket delivery is recovered by refetch.
- A slow client does not create unbounded server memory; it is coalesced or told to resync.

## 17. Phase 12 Alert events

The internal environment channel is now `industria:{environment}:realtime:events` and accepts the
validated union of Phase 11 telemetry envelopes and Phase 12 Alert envelopes. The authenticated
`telemetry.subscribe` Site/Asset contract remains the single subscription boundary; Alert events are
Site-visible only after the same tenant/Site authorization succeeds.

Phase 12 emits `alert.created`, `alert.updated`, `alert.acknowledged`, and `alert.resolved`. Payloads
contain only event/correlation scope, Alert/rule/Asset IDs, severity, status, title, timestamps, and
version. They do not expose database rows or rule JSON.

Alert lifecycle mutations write an OutboxEvent with the business transaction. A bounded worker
validates and retries Redis publication; missed browser delivery is recovered from REST. Telemetry
latest events still publish directly after their durable transaction because they are replaceable.
The browser validates Alert envelopes, confirms active scope, and invalidates authorized TanStack
Alert queries including health and Twin summary. The real-infrastructure suite proves a committed
critical rule occurrence reaches an authorized Socket.IO client as `alert.created`.

## 18. Phase 13 Incident events

The validated realtime union now also accepts `incident.created`, `incident.updated`,
`incident.assigned`, `incident.mitigated`, `incident.resolved`, and `incident.event.created`.
Payloads are bounded invalidation hints containing Incident ID/reference, primary Asset, severity,
status, assignee, version, and update time. They use the same authenticated Organization/Site room.

Incident mutations commit their outbox entry with aggregate, timeline, and audit state. The bounded
publisher validates and retries delivery. Browsers invalidate authorized Incident queries and
recover missed events from REST. Replay never subscribes to or consumes live telemetry/Incident
events; entering Replay disconnects its live scope and reconstructs only from the REST package.

## 19. Phase 14 Energy freshness

Energy history and kWh always come from REST-backed PostgreSQL aggregates. The dashboard and ENERGY
Twin reuse the authenticated `telemetry.subscribe` scope and existing `asset.telemetry.updated`
envelope for current power only. A usable realtime power reading can replace the current REST kW
snapshot; BAD, stale, missing, or non-numeric values cannot contribute.

Accepted power telemetry also emits an internal committed event after persistence. The Energy worker
coalesces affected Asset/quarter keys, recalculates after a short debounce, and periodically
reconciles the current and previous quarter. Out-of-order accepted points therefore update history
without rolling back Sensor latest state. There is no separate energy WebSocket truth or fabricated
historical interpolation.
