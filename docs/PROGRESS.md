# INDUSTRIA Progress

> Updated: 2026-08-22  
> Repository phase boundary: Phase 15 V2 complete; Phase 16 not started

## Current phase

**AI Industrial Operations Copilot (Phase 15 V2) — Complete**

INDUSTRIA now has an optional, read-only industrial Copilot over the existing Factory, Asset,
Telemetry, Maintenance, Compliance, Alert, Incident, and Energy services. Ollama and OpenRouter are isolated behind
a provider port; 29 typed tools enforce current tenant/Site/RBAC scope; structured outputs are
grounded to successful tool references; and the persistent global/Twin panel applies only validated
spatial/navigation actions.

Provider outage leaves every core module healthy. Phase 16 Predictive Equipment Health & Anomaly
Intelligence has not begun.

## Completed

### Phase 15 AI Industrial Operations Copilot

- Added shared data-status, reference, action, context, conversation, provider-status, and tool-
  activity contracts plus strict runtime validation on both server and browser boundaries.
- Added tenant/Site/User-scoped `AiConversation` and `AiMessage` persistence with role/context
  snapshots, bounded history, deterministic older-history compaction, and migration
  `20260822220000_ai_industrial_copilot`.
- Added replaceable `AiProvider` generation/streaming/structured/tool-call port plus Ollama and OpenRouter adapters
  using the AI SDK tool loop, explicit model configuration, provider/tool timeouts, health isolation,
  and safe unavailable fallback. No model is hard-coded and CI uses a deterministic mock provider.
- Added all 29 requested read-only tools over exported domain services with strict schemas,
  per-tool domain capability checks, authenticated server scope, bounded results, parallel composite
  evidence, failure isolation, AuditLog coverage, and prepared metrics.
- Added the injection-resistant system policy and final response validator that conservatively
  derives data status and removes hallucinated references/actions not grounded in successful tools.
- Added persistent global and full-page Copilot UX with message history, context indicator, meaningful
  tool activity, citations, contextual questions, provider-outage state, read-only warning, and
  strict complete-response action execution.
- Added Twin focus/mode/Zone/replay/multi-highlight routing and presentation-only cyan locator rings;
  Alert, Incident, Work Order, Inspection, Asset, and Energy references deep-link to existing UI.
- Added security/provider/action tests covering tenant/Site denial, roles, permissions, manipulated
  arguments, malicious prompt/domain text, hallucinated IDs, partial tools, provider outage, optional
  Ollama, and arbitrary frontend-action rejection. Added [AI.md](AI.md).

### Phase 14 Energy Intelligence and 3D visualization

- Added the dedicated Energy module, typed shared contracts/runtime validation, `energy.read` RBAC,
  strict tenant/Site/Zone/Asset scope, nine read endpoints, query limits, and Site timezone handling.
- Added irregular-interval trapezoidal integration, duplicate/out-of-order handling, a five-minute
  maximum gap, BAD/stale exclusion, visible UNCERTAIN/coverage metadata, and 15-minute/hour/day/month
  aggregate persistence with query indexes and reconciliation worker.
- Added Site KPIs, demand/energy charts, Zone allocation, top consumers, peaks, transparent
  same-weekday baseline, filters, warnings, Asset detail/history, and REST plus existing WebSocket
  current-demand behavior.
- Added ENERGY Twin mode with current/today/month metric switcher, relative Asset and Zone heat
  colors, proportional vertical bars, halos, numeric units, legend, focus/deep links, accessible
  Asset browser, and the standard detail drawer. Three.js still owns presentation only.
- Added a 29-day idempotent power seed, C01 30 kW/120-second AlertRule, and a deterministic C01
  scenario that rises from roughly 12–18 kW to 30–40 kW.
- Added [ENERGY.md](ENERGY.md) plus aggregation, timezone/DST, quality, service arithmetic,
  baseline, stale/BAD exclusion, RBAC, tenant-denial, simulator, navigation, and visual tests.

### Phase 13 Incident Intelligence and Replay

- Added current-state Incident, typed append-only IncidentEvent timeline, affected Asset, Alert,
  corrective Work Order, and concurrency-safe yearly reference counter persistence with scoped
  composite integrity.
- Added strict forward-only lifecycle commands, optimistic concurrency, assignment, notes,
  mitigation, root cause, terminal resolution, audit, realtime outbox, and Incident health KPIs.
- Added explicit alert-to-Incident creation with multi-Alert selection and a conservative,
  informational same-Asset/time suggestion; no automatic merge or AI classification exists.
- Added a bounded replay API with pre-window Sensor baselines, downsampling, effective-time markers,
  and pure state reconstruction rather than per-second snapshots.
- Added the professional Incident workspace/detail response surface plus `INCIDENT` and isolated
  `REPLAY` Twin modes with play/pause/restart/scrub/marker/speed controls, opt-in camera following,
  strong non-live labeling, and no replay mutations.
- Seeded a fully resolved C01 scenario with two Alerts, telemetry, corrective work, mitigation,
  mechanical root cause, and resolution. Added lifecycle/replay/RBAC/browser-state tests and a
  PostgreSQL concurrent-reference/tenant-integrity fixture. The seed preserves existing yearly
  Work Order counter progress and uses a reserved demo Work Order number.

### Rule domain and evaluation

- Added tenant-safe `AlertRule` with Site/Zone/AssetType/Asset scopes, severity, enable/archive,
  canonical metric, typed AND/OR condition tree, persistence, recovery, cooldown, auto-resolution,
  creator, timestamps, and optimistic version.
- Added strict GT/GTE/LT/LTE/EQ/NEQ runtime validation, maximum 10 nodes per group, maximum depth 3,
  canonical-unit enforcement, and fail-closed data-quality behavior.
- Added `alert_rule_metrics` and its Organization/Site/metric lookup index so telemetry never scans
  every rule.
- Added an in-process committed telemetry event boundary; evaluator failures are isolated from MQTT
  ingestion and logged per rule/candidate lookup.
- Added a pure temporal decision state machine and Redis `startedAt`, `lastMatchingAt`, and
  `recoveryStartedAt` state with bounded TTL and process-local degraded fallback.
- Seeded C01 temperature/vibration/pressure, E01 temperature, HVAC01 outlet-temperature, and M01
  cycle-time rules. C01 pressure uses canonical 500 kPa for 5 bar.

### Alert lifecycle and durability

- Added durable `Alert` and compact typed `AlertEvent` records for triggered, acknowledged,
  condition-changed, recovery-started, and resolved history.
- Enforced `ACTIVE -> ACKNOWLEDGED -> RESOLVED` / direct resolve transitions with terminal RESOLVED,
  optimistic commands, actor attribution, manual notes, and automatic recovery.
- Prevented alert storms with an application check, PostgreSQL advisory lock, and partial unique
  unresolved rule/Asset index.
- Enforced restart-safe cooldown from the latest durable resolved occurrence.
- Added generic durable `OutboxEvent`; Alert lifecycle state, event, audit, and outbox commit in one
  transaction. The bounded publisher validates envelopes and records Redis delivery/retry state.
- Added audit actions for rule create/edit/enable/disable/archive, acknowledgement, and manual
  resolution without auditing every evaluation.

### API, RBAC, realtime, and UI

- Added cursor-paginated rule CRUD/enable/disable/archive endpoints and Alert list/detail,
  acknowledge, resolve, health, and Twin-summary endpoints with all requested filters.
- Added capability-based `alert.read`, `alert.acknowledge`, `alert.resolve`, `alert-rule.read`, and
  `alert-rule.manage` policy across Owner, Plant Manager, Maintenance Manager, Technician, HSE, and
  Viewer.
- Added typed `alert.created`, `alert.updated`, `alert.acknowledged`, and `alert.resolved` envelopes
  over the existing tenant/Site-authorized `/realtime/v1` subscription.
- Added Active, Acknowledged, Resolved, and Rules tabs; Site/Zone/Asset/severity/date filters; Alert
  health KPIs and top Assets; full alert table; detail/timeline drawer; acknowledge/resolve actions;
  Twin deep link; rule create/edit/enable/disable/archive controls; and simple multi-condition AND/OR
  builder.
- Added `ALERTS` Twin mode with highest unresolved severity projection, restrained material emphasis,
  translucent halo/status indicator, timestamped legend, accessible Asset-browser summary, and live
  query invalidation. Three.js remains presentation-only.

### Database and documentation

- Applied migration `20260822120000_industrial_rule_engine` successfully to local development and
  integration databases; Prisma schema validation passes.
- Added [ALERTS.md](ALERTS.md) and updated Domain, Database, API, Realtime, 3D, Security, Testing,
  Architecture, Decisions, and this progress record.
- Recorded explicit implementation differences from earlier conceptual AlertRuleVersion,
  suppression/reopen, manual Alert, and durable evaluation-state sketches.

## Verification completed

- `pnpm lint`
- `pnpm typecheck`
- `pnpm test`
- `pnpm build`
- `pnpm format:check`
- Prisma schema validation and the Phase 15 AI conversation migration against both local PostgreSQL
  databases
- Development seed completed twice successfully to verify idempotency
- API unit suite: 73 passing tests; optional Ollama contract skipped unless explicitly enabled
- API real-infrastructure integration suite: 27 passing tests
- Simulator unit/integration suites: 18 + 1 passing tests
- Web suite: 25 passing tests
- Three.js suite: 18 passing tests
- Validation suite: 13 passing tests
- UI suite: 1 passing test
- Built CommonJS Nest runtime booted successfully through the ESM-only AI SDK bridge. Authenticated
  outage smoke returned core health `ok`, Ollama `available=false`, and a valid Energy summary while
  no model was configured; the temporary API was then stopped.
- Live authenticated Energy API verification completed manager login, Site/tenant authorization,
  summary, hourly timeline, Zone allocation, and Twin summary. The 24-hour timeline and two Zone
  totals matched at 1,111.058 kWh across 24 hourly buckets; the Twin response projected five Assets.
- The live current-demand value was correctly excluded as stale after the seeded latest samples aged
  beyond the freshness window while the simulator was stopped; historical day/month totals remained
  available.
- Live HTTP lifecycle verification completed create from Alert -> acknowledge -> investigate ->
  attach second Alert -> create corrective Work Order -> start/complete mitigation -> identify root
  cause -> resolve -> replay. The resulting terminal Incident had two Alerts, one Work Order, 17
  durable replay events, and 18 markers.
- The seeded resolved C01 replay returned contract version 1, seven telemetry series, 38 points, and
  25 effective-time markers without downsampling.
- Focused telemetry-to-Alert integration verifies BAD-quality rejection, indexed rule/scope match,
  durable Alert/Event/Outbox, unresolved deduplication, typed WebSocket delivery, cross-tenant denial,
  Viewer mutation denial, automatic recovery, and cooldown.
- `pnpm simulator scenario C01 vibration-degradation` plus a finite 20-tick accelerated run published
  560 MQTT messages. PostgreSQL recorded exactly one ACTIVE CRITICAL C01 vibration Alert at 9.61 mm/s
  after the configured 90-second duration.

## Known issues and unresolved risks

| Risk | Owner / trigger |
|---|---|
| V1 assumes one rule evaluator/outbox publisher; multi-instance workers need fenced ownership and database row claiming | Platform hardening before horizontal API scale |
| Redis/process restart resets an incomplete duration or recovery window; durable Alerts/cooldown are unaffected | Reconsider if safety policy requires elapsed-window survival |
| Nested condition groups are API-supported but intentionally read-only in the simple UI builder | Extend the simple structured editor if operator demand justifies it |
| Alert categories do not exist, so HSE remains read-only rather than receiving an unenforceable compliance-only mutation exception | Revisit with a real categorized-rule requirement |
| Alert KPI "today" currently uses the UTC boundary and top Assets are historical | Product decision if Site-local/reporting windows become required |
| Automated outbox pruning, telemetry partition retention/preservation, and production metrics/export remain hardening work | Observability/data platform phases |
| AI metrics are bounded in-process hooks, conversation retention/deletion is not automated, and Ollama model suitability is deployment-owned | Phase 17 observability and data-governance review |
| Ollama is intentionally unconfigured by default; a local model must be selected and tested before the Copilot becomes available | Local/pilot deployment runbook |
| Browser/WebGL Incident/Replay and Energy E2E is not yet automated; the in-app browser exposed no controllable tab in this environment, while authenticated HTTP contracts, realtime behavior, and pure visual mappings are covered | Release gate/browser suite |
| An already-running Windows API process can lock Prisma's query-engine DLL during `prisma generate`; generated declarations still update, but stopping the API avoids the rename warning | Local developer workflow |
| This workspace is not exposed as a Git worktree, so repository diff/status evidence is unavailable | Workspace/host setup |

## Next

**Predictive Equipment Health & Anomaly Intelligence (Phase 16)**

Expected scope begins only after explicit authorization. Phase 15 did not add predictive models,
anomaly scores, failure probabilities, remaining-useful-life estimates, autonomous remediation, or
equipment control.

## Stop boundary

Phase 15 is closed. Do not begin Phase 16 in this phase.
