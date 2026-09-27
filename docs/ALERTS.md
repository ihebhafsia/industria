# INDUSTRIA Rule Engine and Alerts

> Status: Phase 12 V2 implemented (v1)  
> Updated: 2026-08-22

## 1. Purpose

The Alerts module converts committed, normalized telemetry into durable operator attention records.
It remains inside the NestJS modular monolith and does not place rule logic in MQTT, WebSocket,
React, Prisma repositories, or the 3D renderer.

```text
Sensor -> MQTT -> Telemetry transaction -> committed telemetry event
       -> candidate lookup -> condition evaluator -> Redis duration state
       -> Alert + AlertEvent + OutboxEvent transaction
       -> Redis Pub/Sub -> authorized WebSocket room -> UI / ALERTS Twin
```

Telemetry persistence succeeds independently of rule evaluation or Redis fan-out. One malformed or
failing rule is logged with its rule identifier and cannot reject the accepted Sensor reading.

## 2. Rule definition

`AlertRule` is Organization- and Site-owned. It has one exact scope:

- `SITE`: no narrower identifier;
- `ZONE`: one same-Organization/Site Zone;
- `ASSET_TYPE`: one global or same-Organization AssetType;
- `ASSET`: one same-Organization/Site Asset.

The application validates scope through the tenant context, and composite database constraints plus
an AssetType scope trigger prevent cross-tenant links. Archiving is soft and disables evaluation.
Edits use optimistic `version` checks and invalidate all temporary state for that rule.

Conditions are typed JSON, not executable expressions. V1 accepts `GT`, `GTE`, `LT`, `LTE`, `EQ`,
and `NEQ`, joined by `AND` or `OR`. Groups contain 1-10 nodes and have a maximum depth of three.
Arbitrary JavaScript, SQL, regular expressions, and dynamic code are prohibited. Each metric must use
its canonical telemetry unit; only numeric `GOOD` readings can match. Missing, non-numeric,
BAD/UNCERTAIN, or unit-mismatched readings fail closed.

The `/alerts` rule builder deliberately presents a simple multi-row AND/OR editor. Nested groups are
accepted by the API but are read-only in the simple editor rather than being silently flattened.

## 3. Candidate lookup

The engine never scans every rule for a telemetry edge. `alert_rule_metrics` materializes the metrics
referenced by each enabled rule. The repository first narrows by Organization, Site, and metric, then
uses the Asset's ID, Zone, and AssetType to select applicable scopes. PostgreSQL is authoritative.

V1 does not duplicate rule definitions into Redis. This avoids cache-coherency ambiguity at the
current single-API-instance scale. The join index is
`(organization_id, site_id, metric, rule_id)`; rule create/edit/enable/disable/archive changes are
therefore immediately visible without cache invalidation lag.

## 4. Duration and temporary state

Evaluation is driven only by committed telemetry events; there is no one-second rule poller.

When a condition first matches and `durationSeconds > 0`, Redis stores:

```text
industria:{environment}:alerts:evaluation:rule:{ruleId}:asset:{assetId}
{ startedAt, lastMatchingAt }
```

Each matching event compares its source timestamp with `startedAt`. The alert triggers once the
continuous interval is satisfied. A non-match before that point clears the key. TTL is the bounded
sum of duration, recovery, cooldown, and one hour, clamped to 60 seconds through 31 days.

If Redis is unavailable, the process uses the same TTL-bounded in-memory shape and logs degradation.
Because V1 runs one API instance, this preserves demo continuity. A restart or total ephemeral-state
loss restarts an incomplete duration/recovery window; it cannot erase an Alert or fabricate a
completed window. Multi-instance evaluation requires a fenced shared-state owner before scaling.

## 5. Trigger, deduplication, and cooldown

Triggering runs in one PostgreSQL transaction protected by a transaction-scoped advisory lock for
`ruleId + assetId`. The transaction:

1. checks for an unresolved `ACTIVE` or `ACKNOWLEDGED` occurrence;
2. checks the latest resolved occurrence against `cooldownSeconds`;
3. creates the compact Alert trigger snapshot;
4. appends a typed `TRIGGERED` AlertEvent;
5. appends an `alert.created` OutboxEvent.

A partial unique index on `(rule_id, asset_id)` for unresolved statuses is the final duplicate
safeguard. Repeated violating samples update no durable occurrence and do not create alert storms.
Cooldown is derived from durable `resolved_at`, not ephemeral Redis state, so restart does not permit
early retriggering.

## 6. Recovery and lifecycle

Statuses are `ACTIVE`, `ACKNOWLEDGED`, and `RESOLVED`.

```text
ACTIVE -> ACKNOWLEDGED -> RESOLVED
ACTIVE ----------------> RESOLVED
```

`RESOLVED` is terminal. A later post-cooldown violation creates a new Alert.

- Acknowledgement records the User and time but does not claim the condition recovered.
- Manual resolution requires a note and records `MANUAL`, actor, time, event, audit, and outbox row.
- With `autoResolve=false`, a healthy reading clears temporary state but leaves the Alert unresolved.
- With `recoveryDurationSeconds=0`, a healthy event resolves immediately as `AUTO_RECOVERY`.
- With a positive recovery duration, the first healthy event appends
  `RULE_CONDITION_CHANGED` and `RECOVERY_STARTED` and stores `recoveryStartedAt`. A later healthy event
  after the interval resolves. A violation before completion appends another condition-change event
  and cancels recovery.

Rule edits and disabling do not rewrite or resolve existing Alert history.

## 7. Durable records and delivery

PostgreSQL owns `alert_rules`, `alert_rule_metrics`, `alerts`, `alert_events`, and `outbox_events`.
Alerts store the trigger metric/value/unit and compact condition snapshot, not a telemetry blob.
AlertEvent types are `TRIGGERED`, `ACKNOWLEDGED`, `RULE_CONDITION_CHANGED`, `RECOVERY_STARTED`, and
`RESOLVED`.

Alert lifecycle state, timeline event, audit record where applicable, and realtime OutboxEvent commit
atomically. A bounded worker validates the typed envelope, publishes it to the environment-scoped
Redis realtime channel, and records success or exponential retry metadata. Marking an outbox row
published means accepted by ephemeral fan-out, not delivered to every browser; REST remains the
recovery path.

V1's worker is appropriate for the documented single API instance. Before horizontal consumers, it
must add database claiming/lease semantics so two workers cannot publish the same pending row
concurrently.

## 8. API, permissions, and realtime

Rule routes are under `/api/v1/organizations/{organizationId}/alert-rules`; alert routes are under
`/api/v1/organizations/{organizationId}/alerts`. List endpoints are cursor-paginated. Alert filters
cover Site, Zone, Asset, rule, severity, status, and date range. See [API.md](API.md) for the complete
surface.

Capabilities are `alert.read`, `alert.acknowledge`, `alert.resolve`, `alert-rule.read`, and
`alert-rule.manage`. Owner has all access; Plant Manager manages rules and alerts; Maintenance
Manager acknowledges/resolves and reads rules; Technician reads/acknowledges; HSE Compliance and
Viewer are read-only. V1 has no rule-category model, so it does not grant HSE a misleading
"compliance rule" mutation exception.

The typed events are `alert.created`, `alert.updated`, `alert.acknowledged`, and `alert.resolved`.
They use the existing authenticated `/realtime/v1` Site subscription and expose only alert, rule,
Asset, severity/status, version, title, and timestamps. The browser invalidates its authorized alert
queries; it never treats a socket payload as the durable Alert record.

## 9. UI and Digital Twin

`/alerts` provides Active, Acknowledged, Resolved, and Rules tabs; Site/Zone/Asset/severity/date
filters; health KPIs; rule CRUD controls; and an Alert detail drawer with immutable condition
evidence, recent latest telemetry, lifecycle timeline, acknowledgement/resolution commands, and a
Twin deep link.

`/twin?mode=ALERTS&asset={assetId}` obtains the highest unresolved severity per Asset from REST.
Priority is `CRITICAL > HIGH > WARNING > INFO > NORMAL`. `packages/three` receives only the typed
presentation value. It uses restrained material emphasis, a translucent floor halo, a small status
indicator, and a legend—no flashing, particles, or business-rule evaluation. Query invalidation from
alert WebSocket events refreshes this projection.

## 10. Seed and demonstration

The seed contains six rules: C01 temperature, vibration, and pressure (5 bar represented canonically
as 500 kPa); E01 temperature; HVAC01 outlet temperature; and M01 cycle time.

```bash
pnpm simulator scenario C01 vibration-degradation
pnpm simulator start --speed 120 --interval-ms 250 --ticks 20
```

The second command is an optional finite accelerated demonstration. With the default foreground
simulator, set the scenario and observe the gradual rise naturally. Returning C01 to normal starts
the configured recovery window on the next healthy committed samples.

## 11. Verification

Phase 12 adds pure condition/state-machine tests and real-infrastructure integration coverage for
MQTT-compatible telemetry persistence through rule evaluation, alert/outbox persistence,
deduplication, recovery, cooldown, tenant/Site denial, Viewer mutation denial, and typed WebSocket
delivery. The deterministic C01 scenario was verified against PostgreSQL as one `CRITICAL` Alert at
9.61 mm/s after the 90-second persistence rule.

Phase 13 adds an explicit “Create incident from alert” action. It copies a bounded prefill and lets
the operator select multiple same-Site Alerts. A possible existing Incident suggestion is
informational; Alerts are never auto-merged, auto-attached, or converted by the rule evaluator.
