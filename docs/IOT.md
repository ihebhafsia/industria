# INDUSTRIA IoT and MQTT Architecture

> Status: Phase 11 ingestion and simulator contract implemented (v1.1)  
> Local broker: Eclipse Mosquitto  
> MVP publisher: IoT Simulator  
> Last reviewed: 2026-08-20

This document defines telemetry ingress. INDUSTRIA observes industrial equipment; it is not a control system. V1 has no command topic and must never imply that an MQTT connection authorizes actuation.

## 1. Scope

The MVP IoT path supports:

- registered logical Sensors attached to Assets;
- one versioned scalar/state reading per MQTT message;
- simulator provenance and deterministic scenarios;
- cycle time, temperature, vibration, pressure, power, runtime, RPM, machine state, fan speed, level,
  voltage, and current categories used by the Phase 10 fixture;
- topic/client/payload validation, canonical units, deduplication, ordering, quality, and freshness;
- durable PostgreSQL history/latest projections;
- deterministic AlertRule evaluation and low-latency browser updates.

The MVP excludes device provisioning UI, firmware management, gateway fleet management, raw vibration waveforms, industrial fieldbus drivers, command/control, and safety-system integration.

## 2. End-to-end topology

```mermaid
sequenceDiagram
    participant Sim as IoT Simulator
    participant M as Eclipse Mosquitto
    participant I as NestJS MQTT Adapter
    participant T as Telemetry Application Service
    participant P as PostgreSQL
    participant R as Redis
    participant A as Alert Evaluator
    participant W as WebSocket Gateway
    participant UI as Next.js and 3D Twin

    Sim->>M: PUBLISH QoS 1 on registered Sensor topic
    M->>I: Deliver MQTT message
    I->>T: Trusted client context plus topic plus raw payload
    T->>T: Resolve mapping, validate, normalize, deduplicate
    T->>P: Batch insert reading and update latest/projections
    P-->>T: Commit accepted reading
    T->>A: Evaluate deterministic rules from committed reading
    A->>P: Commit Alert change/outbox when applicable
    T->>R: Cache latest and publish ephemeral update
    A->>R: Publish committed Alert update
    R->>W: Pub/Sub event
    W->>UI: Authorized, coalesced event
```

Redis/WebSocket publication occurs only after durable acceptance. Broker receipt is not presented to users as proof that PostgreSQL accepted a reading.

## 3. MQTT topic convention

### 3.1 Canonical telemetry topic

```text
industria/v1/{organizationKey}/{siteKey}/{assetKey}/{sensorKey}
```

Example with illustrative immutable keys:

```text
industria/v1/org_7f3/site_a12/asset_cmp01/sensor_temp01
```

Rules:

- `industria` is the product namespace.
- `v1` is the MQTT contract major version.
- Each key is an immutable MQTT-safe identifier registered by INDUSTRIA. It is not a mutable name, user-facing code, database ID exposed accidentally, or free-form publisher choice.
- Topic segments use a restricted ASCII character set and bounded length.
- The full topic resolves to exactly one active Sensor and its Organization/Site/Asset ownership chain.
- Topic identity is cross-checked with authenticated MQTT client ACL/source mapping and Sensor configuration. The topic alone is never trusted as authorization.
- Display names and Asset codes can change without changing the topic.

### 3.2 Reserved namespaces

The Sensor path above is telemetry only. Future gateway availability may use a separately specified namespace such as:

```text
industria/v1/{organizationKey}/{siteKey}/gateways/{gatewayKey}/status
```

No `/commands`, `/control`, or actuator namespace is accepted in V1. Unknown paths are denied by broker ACL or rejected by ingestion.

## 4. MQTT payload contract

### 4.1 Scalar reading

```json
{
  "schemaVersion": 1,
  "messageId": "018f3f5e-6d31-7b2a-a8c2-7ed8778d7832",
  "sequence": 1842,
  "sourceTimestamp": "2026-08-13T10:15:30.123Z",
  "measurement": "temperature",
  "value": 72.4,
  "unit": "Cel",
  "quality": "GOOD",
  "source": {
    "epochId": "018f3f5e-6d31-7b2a-a8c2-7ed8778d7800",
    "kind": "simulator",
    "sourceId": "demo-simulator-01",
    "scenario": "OVERHEATING"
  }
}
```

### 4.2 Machine-state reading

```json
{
  "schemaVersion": 1,
  "messageId": "018f3f5e-6d31-7b2a-a8c2-7ed8778d7833",
  "sequence": 781,
  "sourceTimestamp": "2026-08-13T10:15:30.123Z",
  "measurement": "machine_state",
  "value": "running",
  "unit": "state",
  "quality": "GOOD",
  "source": {
    "epochId": "018f3f5e-6d31-7b2a-a8c2-7ed8778d7800",
    "kind": "simulator",
    "sourceId": "demo-simulator-01",
    "scenario": "NORMAL"
  }
}
```

### 4.3 Field rules

| Field | Rule |
|---|---|
| `schemaVersion` | Required integer; must match topic major contract support |
| `messageId` | Required globally unique opaque/UUID-like ID generated once and reused on retry |
| `sequence` | Non-negative monotonic publisher sequence per Sensor/source epoch where available; wrap/reset behavior is explicit |
| `sourceTimestamp` | Required UTC instant from source; future/past skew policy is configurable and observed |
| `measurement` | Required controlled category and must equal Sensor configuration |
| `value` | Exactly one JSON number, boolean, or allowed state string matching measurement type; NaN/Infinity are invalid |
| `unit` | Required controlled unit and compatible with Sensor configuration; ingestion converts to canonical unit only through registered conversions |
| `quality` | `GOOD`, `UNCERTAIN`, or `BAD`; absent is never assumed `GOOD` |
| `source.kind` | `simulator`, `gateway`, or another explicitly registered value; the authenticated client must be allowed to claim it |
| `source.epochId` | Required bounded source epoch; sequence resets are valid only when this changes |
| `source.sourceId` | Registered source identifier; not accepted as tenant authority |
| `source.scenario` | Optional bounded simulator label; ignored/rejected for sources that cannot claim simulation |

The UTF-8 JSON payload maximum is 4 KiB. Unknown fields are rejected or ignored only according to an explicit forward-compatibility policy; they are never persisted as an unbounded metadata dump. One reading per message keeps idempotency and validation simple in V1. A future batch contract requires a new schema version and independent limits.

## 5. Expected sensor categories

| Category | Wire name | Expected value | Canonical unit candidate | MVP interpretation |
|---|---|---|---|---|
| Cycle time | `cycle_time` | Number | `s` | Production cycle duration |
| Temperature | `temperature`, `inlet_temperature`, `outlet_temperature` | Number | `Cel` | Current equipment/fluid/air temperature at the named location |
| Vibration | `vibration` | Number | `mm/s` RMS | Scalar vibration indicator; no waveform ingestion |
| Pressure | `pressure` | Number | `kPa` | Gauge/absolute semantics are part of Sensor metadata |
| Power | `power` | Number | `kW` | Instantaneous/interval power telemetry, not billing-grade energy |
| Runtime | `runtime` | Number | `s` | Monotonic accumulated runtime; reset/rollover policy is Sensor metadata |
| RPM | `rpm` | Number | `r/min` | Rotational speed |
| Machine state | `machine_state` | String | `state` | One of `unknown`, `offline`, `stopped`, `idle`, `running`, `degraded`, `fault` |
| Fan speed | `fan_speed` | Number | `%` | HVAC commanded/measured fan percentage for the simulator fixture |
| Level | `level` | Number | `%` | Tank fill percentage |
| Voltage | `voltage` | Number | `V` | Electrical line voltage |
| Current | `current` | Number | `A` | Electrical line current |

The final unit catalog is controlled and versioned. A Sensor specifies semantics such as temperature location, pressure reference, vibration metric/axis, power phase/aggregation, and runtime reset behavior; category alone is insufficient engineering context.

Energy consumption is not a separate MVP sensor category unless a cumulative meter is deliberately modeled. Raw power/cumulative telemetry remains TelemetryReading data; normalized interval `EnergyReading` records begin in V2.

## 6. MQTT delivery settings

- Telemetry publishes at QoS 1. Duplicate delivery is expected and handled idempotently.
- Telemetry messages use `retain=false`; a retained old measurement must not appear as a new reading. Retained messages are permitted only for a separately designed gateway availability contract.
- Publishers and the NestJS subscriber use stable client identities. Broker persistent sessions are enabled where supported/configured and bounded by expiry policy.
- Keepalive, reconnect backoff with jitter, offline queue limits, maximum in-flight messages, and message expiry are explicit configuration.
- Broker persistence is enabled for deployed Mosquitto, but it does not replace PostgreSQL.
- MQTT QoS proves protocol delivery to a client implementation, not end-to-end durable database commit. Phase 11 verified the local path, but the simulator still receives only broker acknowledgment. If a pilot requires stronger producer confirmation, define an application-level ingest receipt or durable edge buffer through a new contract.

## 7. Ingestion pipeline

1. **Authenticate transport:** Mosquitto authenticates client/certificate and enforces publish ACL.
2. **Bound input:** Broker and NestJS enforce topic depth, payload size, rate, and connection limits.
3. **Resolve source and Sensor:** Topic keys and client identity resolve to active, same-tenant records.
4. **Parse/validate:** Strict JSON/schema, field types, measurement, unit, quality, timestamp, sequence, provenance, and skew.
5. **Normalize:** Convert only registered compatible units; preserve original value/unit in bounded ingestion metadata if conversion evidence is required.
6. **Deduplicate/order:** Detect retry duplicates and conflicting message IDs. Store late valid readings without replacing newer latest state.
7. **Persist:** Insert each accepted reading and update durable latest/projections in one transaction with transaction-safe ordering rules. Batching is deferred until measurements justify it.
8. **Evaluate:** Run the Phase 11 operational/freshness projection, then emit a committed application event to the Phase 12 rule evaluator. Alert failure is isolated and cannot reject persisted telemetry.
9. **Fan out:** Update bounded Redis latest cache and publish typed events for authorized WebSocket clients.
10. **Observe:** Record accepted/rejected/duplicate/late counts, latency, lag, batch failures, and per-source health without logging raw sensitive payloads by default.

The adapter must not broadcast a reading first and “save later.”

## 8. Deduplication and ordering

- A retry reuses the same `messageId`; a new measurement uses a new ID.
- Phase 11 serializes a Sensor/message-ID pair with a PostgreSQL transaction advisory lock, then compares the indexed durable content hash. This works across modular-monolith instances without depending on Redis; the time-partitioned primary key cannot provide a global message-ID unique constraint by itself.
- Identical duplicates are counted and ignored without re-triggering Alerts.
- A repeated message ID with different core content is a conflicting duplicate: reject, record a security/data-quality signal, and never overwrite the first accepted reading.
- Ordering compares source timestamp, sequence/source epoch where reliable, quality policy, then receive time as a final tie-breaker. The exact rule is versioned/tested.
- A late reading is retained if within policy and marked late, but it does not regress `SensorLatestValue` or Asset operational status.
- Clock skew beyond policy becomes uncertain/rejected; ingestion does not silently replace source time with server time.

Exactly-once delivery is not claimed. The architecture provides at-least-once transport plus idempotent durable effects.

## 9. Freshness, quality, and telemetry health

- Each Sensor has an expected sampling interval and stale/disconnected thresholds.
- Freshness uses source and receive time with a documented policy; it is not based solely on the last browser message.
- Phase 11 explicitly stores a later `BAD` reading as the latest observation, sets Sensor health/Asset telemetry health to `BAD`, and excludes its numeric value from warning/fault threshold evaluation. It never silently treats bad-quality data as a healthy measurement.
- `UNCERTAIN` quality remains visible and cannot be promoted silently to `GOOD`.
- No reading is distinct from a numeric zero.
- Asset telemetry health aggregates Sensor states with an explicit rule and evidence; it remains separate from operational and predictive health.
- The scheduler that detects no-data conditions uses durable latest timestamps and can rebuild after Redis loss.

## 10. Rejection and quarantine policy

Invalid payloads are never sent to normal telemetry or rule processing. The system records bounded diagnostic metadata:

- rejection code, time, broker client/source, safe topic identifiers, payload hash/size, and correlation ID;
- optionally a short-retention encrypted quarantine object for an authorized diagnostic workflow, disabled by default for sensitive deployments.

Never log full payloads, credentials, certificates, or untrusted huge strings by default. Repeated tenant/topic mismatches, malformed payloads, or rate abuse generate security/operational alerts.

## 11. Simulator implementation and responsibilities

The simulator is a first-class test/demo publisher, not a shortcut around architecture.

It must:

- publish only through Mosquitto using registered client identity and the exact v1 topic/payload contract;
- label `source.kind=simulator` and a stable source/scenario ID;
- load Sensor/topic/unit configuration from a controlled fixture or approved read-only configuration, not invent database IDs;
- generate deterministic sequences using named scenario plus seed and controllable clock/speed;
- support the Phase 10 scenarios `NORMAL`, `OVERHEATING`, `VIBRATION_DEGRADATION`,
  `PRESSURE_DROP`, `ENERGY_SPIKE`, `SENSOR_FAILURE`, and `MACHINE_FAILURE`;
- simulate plausible bounded values/transitions without claiming physical fidelity;
- expose its own publish/reconnect/error metrics;
- never connect directly to PostgreSQL, Redis, WebSockets, or 3D state;
- avoid control topics and never present simulator data as measured field data.

Phase 10 implements a foreground Node.js/TypeScript CLI in `apps/simulator`. It owns no database
records and uses the shared `@industria/types` contract plus strict `@industria/validation` schemas.
The runtime publishes 28 logical Sensors for six Assets. `R01` and `D01` remain explicitly
uninstrumented instead of receiving invented readings.

| Asset | Profile | Measurements |
|---|---|---|
| `M01`, `M02` | Production machine | cycle time, temperature, power, runtime, machine state |
| `C01` | Compressor | temperature, pressure, vibration, RPM, power, runtime |
| `HVAC01` | HVAC | inlet/outlet temperature, fan speed, pressure, power |
| `T01` | Tank | level, temperature, pressure |
| `E01` | Electrical cabinet | voltage, current, power, temperature |

Values combine a base point, periodic duty/load behavior, low-amplitude deterministic variation,
and bounded scenario ramps. They are illustrative demo telemetry, not a physical engineering model.
`SENSOR_FAILURE` freezes the affected Asset's values, moves quality from `UNCERTAIN` to `BAD`, and
continues publishing so Phase 11 can distinguish bad quality from disconnection.

The immutable fixture keys are `org_industria_demo`, `site_sousse_factory`, `asset_*`, and
`sensor_*`. They are explicit MQTT identities, not user-facing names or database IDs. Each simulator
start creates a source epoch; per-Sensor sequence starts at zero within that epoch. Deterministic UUID
message IDs derive from seed, epoch, Sensor, and sequence, so a retry can reuse the same frame while a
new epoch makes a sequence reset explicit.

### 11.1 CLI

```bash
pnpm simulator start
pnpm simulator status
pnpm simulator scenario C01 overheating
pnpm simulator scenario C01 vibration-degradation
pnpm simulator scenario C01 normal
```

`start` runs in the foreground and stops cleanly on `Ctrl+C`. It accepts `--speed`,
`--interval-ms`, `--seed`, `--start-time`, and a verification-only `--ticks` bound. The publish
interval cannot be lower than 250 ms, limiting this fixture to at most 112 messages/second. Speed
changes simulated time, not broker publish rate. Scenario commands update ignored local control state
under `.industria/simulator`, allowing a second terminal to change a running process without creating
an API or Redis dependency.

The MQTT.js publisher uses protocol version 5, QoS 1, `retain=false`, a 30-second message expiry,
stable client identity, persistent broker session, bounded one-frame in-flight work, reconnect, and
graceful disconnect. Production environment validation requires `mqtts://` and non-development
credentials.

The Phase 11 consumer now tests malformed and retained messages, bad quality, identical duplicates,
conflicting IDs, late readings, tenant/topic mismatch, broker delivery, and reconnect-safe transport
lifecycle. Silence becomes `STALE` through a durable latest-value freshness monitor. The Phase 10
publisher still does not claim backend acceptance merely because Mosquitto acknowledged a message.

### 11.2 Phase 11 ingestion implementation

- `assets` owns the registered Sensor catalog and exposes a narrow resolution port to `telemetry`.
  The canonical fixture seeds 28 Sensors under their Organization/Site/Asset chain; additional
  `MACHINE_STATE` and `FAN_SPEED` types represent measurements already frozen by ADR-027.
- Assigned Organization, Site, Asset, and Sensor MQTT keys are protected against later changes by
  PostgreSQL triggers. Display names/codes remain independently editable.
- The NestJS MQTT.js adapter uses a persistent v5 client, QoS 1 subscription, bounded 4 KiB payload,
  `retain=false`, strict topic/payload schemas, serial processing, reconnect/resubscribe, and safe
  rejection logging by code plus topic hash.
- The v1 contract accepts only its canonical UCUM-style unit spellings. Because ADR-027 froze this
  wire version before ingestion, incompatible or alternate units are rejected instead of guessed;
  any future conversion registry requires an explicit compatible contract or v2 decision.
- Accepted history commits to monthly PostgreSQL partitions before latest projection, Redis cache,
  Pub/Sub, or WebSocket fan-out. Redis loss never erases or retroactively accepts a reading.
- Persistent rejection/quarantine records, automated partition creation/retention, and telemetry
  rollups remain controlled production work; ordinary rejection never crashes the subscriber.

## 12. MQTT security direction

### Local development

- Mosquitto runs in Docker Compose on a private network.
- Anonymous access is disabled even locally once authentication integration exists.
- Dedicated development credentials are scoped to simulator publish and backend subscribe.
- Configuration and password/ACL files contain no reusable deployment secrets.

### Pilot/production

- TLS is mandatory; prefer per-gateway/client certificates or strong unique credentials with rotation.
- Broker is not exposed to the public internet unless network policy and the pilot topology explicitly require it.
- Publisher ACL permits only its Organization/Site/Sensor prefixes; backend subscriber uses read-only scoped wildcard access required by its deployment.
- Certificate/client revocation, credential rotation, connection/rate quotas, max payload/topic limits, and broker admin separation are documented.
- Topic mapping is still verified against PostgreSQL after broker ACL.
- MQTT traffic is observational only; no actuator permissions exist.

## 13. Observability and capacity signals

Required signals:

- broker connected clients, rejected connections, publish rate, inflight/queued/dropped messages, persistent-session health;
- ingestion accepted, duplicate, conflicting, late, bad-quality, rejected-by-code, and database-failure rates;
- source-to-receive, receive-to-commit, commit-to-WebSocket, and end-to-end visible latency distributions;
- database batch size/duration, partition/index size, retention backlog;
- per-source last seen and gap, without unbounded tenant labels in metrics;
- Alert evaluation delay and number of rules evaluated per reading;
- Redis/WebSocket fan-out drops/coalescing/reconnects.

Load tests use the reference sustained/burst envelope from `ARCHITECTURE.md` and prove the system degrades visibly under overload rather than exhausting memory.

## 14. Later gateway direction

A future edge gateway may translate OPC UA, Modbus, vendor protocols, or local buffering into the same versioned MQTT contract. That gateway owns protocol-specific polling and offline buffering; INDUSTRIA still owns Sensor mapping, tenant authorization, validation, persistence, and provenance. Production gateway provisioning/security needs a dedicated architecture increment before V2 pilot connectivity.
