# INDUSTRIA API Architecture

> Status: Phase 12 Rules and Alerts REST/realtime surface implemented (v0.9)  
> API styles: REST, WebSocket events, MQTT ingress  
> Last reviewed: 2026-08-20

This document assigns responsibilities to each interface and defines cross-cutting contract rules. Concrete OpenAPI schemas and endpoint DTOs are produced with implementation phases, but they must conform to this baseline.

## 1. Transport responsibility

| Transport | Responsible for | Not responsible for |
|---|---|---|
| REST over HTTPS | Authentication/session endpoints, commands, resource queries, snapshots, history, search/filter, uploads, configuration, acknowledgement/resolution actions | Raw device ingestion, continuous live fan-out, hidden machine control |
| Authenticated WebSocket | Low-latency server-to-browser updates, subscription lifecycle, connection state, bounded telemetry updates, in-app notification hints | Authoritative CRUD/business commands, guaranteed replay, browser-to-device control |
| MQTT | Simulator/approved gateway telemetry ingress and gateway availability where approved | Browser API, user workflows, general backend event bus, business commands, equipment control |

The same NestJS application services enforce policy regardless of adapter. A WebSocket or MQTT handler cannot bypass domain validation because it uses a different protocol.

## 2. REST design

### 2.1 Base path and media

- Base path: `/api/v1`.
- JSON uses `application/json`; errors use `application/problem+json`.
- Timestamps are ISO 8601 UTC strings. Local schedule input includes/derives the Site timezone explicitly.
- IDs are opaque strings. Clients must not parse meaning from them.
- Enums use stable lowercase wire values unless a generated contract deliberately standardizes otherwise.
- OpenAPI is generated from runtime-validated contracts and checked in CI for breaking changes.

### 2.2 Resource and command responsibilities

Representative paths—not a final exhaustive endpoint list:

```text
/api/v1/auth/login
/api/v1/auth/refresh
/api/v1/auth/logout
/api/v1/me
/api/v1/me/sessions
/api/v1/me/sessions/{sessionId}
/api/v1/organizations/{organizationId}
/api/v1/organizations/{organizationId}/memberships
/api/v1/organizations/{organizationId}/sites
/api/v1/organizations/{organizationId}/sites/{siteId}/zones
/api/v1/organizations/{organizationId}/sites/{siteId}/assets
/api/v1/organizations/{organizationId}/assets/{assetId}
/api/v1/organizations/{organizationId}/assets/{assetId}/sensors
/api/v1/organizations/{organizationId}/sites/{siteId}/twin-manifest
/api/v1/organizations/{organizationId}/maintenance-plans
/api/v1/organizations/{organizationId}/work-orders
/api/v1/organizations/{organizationId}/inspections
/api/v1/organizations/{organizationId}/sites/{siteId}/telemetry/latest
/api/v1/organizations/{organizationId}/sites/{siteId}/telemetry/assets/{assetId}/history
/api/v1/organizations/{organizationId}/alert-rules
/api/v1/organizations/{organizationId}/alerts
/api/v1/organizations/{organizationId}/notifications
/api/v1/organizations/{organizationId}/documents
/api/v1/organizations/{organizationId}/audit-logs
```

Lifecycle actions whose rules are richer than a generic update use explicit command endpoints, for example:

```text
POST /work-orders/{id}/assign
POST /work-orders/{id}/start
POST /work-orders/{id}/block
POST /work-orders/{id}/complete
POST /inspections/{id}/execute
POST /alerts/{id}/acknowledge
POST /alerts/{id}/resolve
POST /alerts/{id}/suppress
```

These commands validate expected entity version, permission, reason/evidence, and state transition. They are not modeled as arbitrary client-written status fields.

### 2.3 Query conventions

- Collection filters use explicit query parameters such as `siteId`, `zoneId`, `assetId`, `state`, `dueBefore`, `severity`, and `updatedAfter`.
- Search is bounded and organization-scoped. The server defines searchable fields; raw SQL/filter languages are not accepted.
- Sparse fieldsets/expansion are not a V1 requirement. Purpose-built summaries avoid huge nested responses.
- Telemetry history requires Sensor/Asset scope plus `from`, `to`, and an approved resolution/limit. It cannot become an unbounded export endpoint.
- The Twin manifest is a composition DTO: scene version/artifact access, explicit bindings/transforms, Asset metadata summary, and initial condition snapshots. It is not a dump of all domain tables.

### 2.4 Phase 3 implemented read surface

The following endpoints are implemented in the NestJS modular monolith:

| Endpoint | Responsibility |
|---|---|
| `GET /api/v1/organizations/{organizationId}` | Read one Organization by UUID |
| `GET /api/v1/organizations/{organizationId}/sites` | List tenant-scoped Sites |
| `GET /api/v1/organizations/{organizationId}/sites/{siteId}/zones` | List Zones after validating the Site belongs to the Organization |
| `GET /api/v1/organizations/{organizationId}/asset-types` | List global and tenant-custom AssetTypes available to that Organization |
| `GET /api/v1/organizations/{organizationId}/sites/{siteId}/assets` | Search/filter Assets in the scoped Site |
| `GET /api/v1/organizations/{organizationId}/assets/{assetId}` | Read one active or archived Asset only through its Organization and authorized Site scope |
| `POST /api/v1/organizations/{organizationId}/sites/{siteId}/assets` | Create an Asset; optional initial Twin binding is persisted in the same transaction |
| `PATCH /api/v1/organizations/{organizationId}/sites/{siteId}/assets/{assetId}` | Update registry fields using `expectedVersion`; Site ownership is immutable through this command |
| `PATCH /api/v1/organizations/{organizationId}/sites/{siteId}/assets/{assetId}/twin-transform` | Atomically update Zone assignment and database-owned placement using `expectedVersion` |
| `POST /api/v1/organizations/{organizationId}/sites/{siteId}/assets/{assetId}/archive` | Archive an active Asset with reason and `expectedVersion`; no routine hard-delete endpoint exists |

Collection query parameters are `limit` (default 50, maximum 200) and an opaque validated `cursor`
bound to its Organization, Site, resource, and active filter scope.
Asset lists accept `search`, `zoneId`, `assetTypeId`, `operationalStatus`, `criticality`, and
`archived=exclude|include|only`. Search matches code, name, type name, and serial number without
escaping Organization/Site scope. Collections are ordered by `(createdAt ASC, id ASC)` and return
`data` plus cursor `page`. Each Asset response includes its AssetType summary, explicitly named
operational status, criticality, lifecycle/version fields, and an optional `twinBinding`. An unbound
Asset is valid and returns `twinBinding: null`.

All resource routes are bearer-token protected. The global access guard validates JWT
signature, issuer, audience, expiry, User state, and the referenced live `AuthSession`. A declared
permission guard then builds a server-owned `TenantContext` from the active Membership, roles,
`allSites`, and explicit Site grants. Repositories retain Organization/Site filters as defense in
depth. Inaccessible Organization, Site, and Asset identifiers return no data, including same-tenant
Assets outside the caller's Site grants.

Phase 3 enum values are generated Prisma contract values (`RUNNING`, `STOPPED`, `WARNING`, `FAULT`,
`MAINTENANCE`, `OFFLINE`; and `LOW`, `MEDIUM`, `HIGH`, `CRITICAL`). This is the deliberate generated
contract exception to the lowercase default in Section 2.1. `MAINTENANCE` is an operational mode only;
maintenance lifecycle remains a separate future projection.

### 2.5 Phase 4 authentication/session surface

| Endpoint | Input and responsibility |
|---|---|
| `POST /api/v1/auth/login` | Validated `{ email, password }`; creates a refresh session and returns an access token plus a safe User summary |
| `POST /api/v1/auth/refresh` | Reads the HttpOnly refresh cookie, atomically rotates it, and returns a new access token; replay revokes the entire session family |
| `POST /api/v1/auth/logout` | Revokes the refresh family represented by the cookie, clears it, and returns `204` |
| `GET /api/v1/me` | Returns the active User, current session ID, active Memberships, roles, effective permissions, and allowed Site summaries |
| `GET /api/v1/me/sessions` | Lists only the authenticated User's sessions and identifies the current one |
| `DELETE /api/v1/me/sessions/{sessionId}` | Revokes only a session owned by the authenticated User and returns `204` |

Login, refresh, and logout require an exact allowlisted `Origin` or valid allowlisted Referer. The
refresh credential is never returned in JSON: it is a 384-bit opaque value in an `HttpOnly`,
`SameSite=Strict`, auth-path cookie (`Secure` is mandatory in production). Access responses use:

```json
{
  "accessToken": "opaque-signed-jwt",
  "expiresIn": 600,
  "tokenType": "Bearer",
  "user": {
    "id": "uuid",
    "email": "user@example.com",
    "displayName": "User Name"
  }
}
```

Access tokens contain only `sub`, `sid`, `jti`, issuer/audience, and standard time claims. Clients
must keep them in memory and send `Authorization: Bearer {token}`. They must not infer roles or tenant
scope from token claims.

### 2.6 Phase 11 telemetry REST and realtime surface

All REST paths below require an authenticated active session and `telemetry.read`; the server derives
Membership/Site scope and verifies the target Asset/Sensor chain.

| Method and path | Responsibility |
|---|---|
| `GET /api/v1/organizations/{organizationId}/sites/{siteId}/telemetry/latest` | Durable latest snapshots and independent projection for all instrumented Site Assets |
| `GET /api/v1/organizations/{organizationId}/sites/{siteId}/telemetry/assets/{assetId}/latest` | Selected Asset Sensor latest values and projection |
| `GET /api/v1/organizations/{organizationId}/sites/{siteId}/telemetry/assets/{assetId}/history` | One Sensor's bounded history using required `sensorId` and optional `from`, `to`, `limit` |

History defaults to the previous hour, permits at most seven days and 500 rows, orders newest first,
and marks late values. It does not query Redis or return an unbounded raw export.

The Socket.IO namespace is `/realtime/v1`. `telemetry.subscribe` accepts strict
`{ organizationId, siteId, assetIds }` with at most eight Asset UUIDs; `telemetry.unsubscribe` removes
semantic rooms. Access tokens are supplied in Socket.IO handshake auth, never a URL. The server
returns an acknowledgement only after tenant, Site, permission, and each Asset are authorized.

Server events use a strict v1 envelope with `eventId`, `correlationId`, `occurredAt`, Organization,
Site, Asset, type, and payload:

- `asset.telemetry.updated` — selected-Asset latest reading;
- `sensor.quality.updated` — Site-visible quality/freshness change;
- `asset.operational-status.updated` — Site-visible independent telemetry/derived operational
  projection. It is a replaceable realtime snapshot event, not permission to mutate the Asset row.

The MQTT ingress remains `industria/v1/{organizationKey}/{siteKey}/{assetKey}/{sensorKey}` and accepts
only the frozen strict ADR-027 scalar/state payload. It has no HTTP response semantics and no command
topic.

## 3. Versioning strategy

### REST

- Major version is in the URI (`/api/v1`).
- Additive optional response fields and new endpoints are compatible within v1.
- Renaming/removing fields, changing semantics/types, or tightening required input in a breaking way requires a deprecation path or `/v2`.
- Server responses may include `contractVersion` for complex manifests/exports where independent evolution is useful.

### WebSocket

- Connection namespace is versioned (`/realtime/v1` or an equivalent negotiated path).
- Every event envelope has `schemaVersion`; event type names are stable.
- Breaking payload changes create a new event type/schema version with an overlap period.

### MQTT

- Protocol contract version is the second topic segment (`industria/v1/...`) and payload `schemaVersion` must agree.
- A breaking device payload/topic change uses `v2`; the ingestion adapter may support both during migration.

### Stored history

Rule, inspection type, maintenance plan, scene, outbox, and AI/tool records retain the relevant definition/contract version so later code can explain historical evidence.

## 4. Standard REST envelopes

Single-resource success returns the resource directly plus stable metadata where needed. Collection responses use:

```json
{
  "data": [],
  "page": {
    "nextCursor": null,
    "hasMore": false,
    "limit": 50
  },
  "meta": {
    "correlationId": "opaque-id"
  }
}
```

Do not wrap every nested object in generic `data` envelopes that obscure typed contracts.

## 5. Error format

Errors follow Problem Details semantics with stable application codes:

```json
{
  "type": "https://industria.example/problems/work-order-transition-invalid",
  "title": "Work order transition is not allowed",
  "status": 409,
  "detail": "A completed work order cannot be started.",
  "instance": "/api/v1/organizations/org-id/work-orders/wo-id/start",
  "code": "WORK_ORDER_TRANSITION_INVALID",
  "correlationId": "opaque-id",
  "errors": [
    {
      "field": "expectedVersion",
      "code": "STALE_VERSION",
      "message": "The record changed; refresh and retry."
    }
  ]
}
```

Rules:

- `code` is stable for client behavior; human text may be localized later.
- Validation errors identify safe field paths and codes, not stack traces or database details.
- Use `400` for malformed input, `401` for missing/invalid authentication, `403` for known-but-forbidden actions when disclosure is safe, `404` to avoid disclosing inaccessible tenant objects, `409` for transition/version/idempotency conflicts, `422` for semantically invalid commands where useful, `429` for rate limits, and `5xx` for server/dependency failures.
- Every server error is correlated in logs; sensitive input and secrets are redacted.

The global exception filter emits `application/problem+json`, hides unexpected exception details,
and includes `code`, `status`, `title`, `detail`, `instance`, and `correlationId`. Validation errors
may include a bounded `errors` array. Middleware creates the correlation ID before guards execute, so
authentication/authorization failures and their audit events are correlated. The response
`X-Correlation-Id` matches the body or collection metadata; externally supplied IDs are not trusted.

Authentication uses stable codes including `INVALID_CREDENTIALS`, `AUTHENTICATION_REQUIRED`,
`ORIGIN_NOT_ALLOWED`, `AUTH_RATE_LIMIT_EXCEEDED`, `PERMISSION_DENIED`, and `SESSION_NOT_FOUND`.
Credential failures do not disclose whether an email exists. Security failures receive a
server-generated correlation ID before guards execute.

## 6. Pagination and history

- Default collection limit: 50; maximum ordinary limit: 200.
- Use opaque cursor pagination for mutable or large collections. A cursor encodes a stable sort value and unique ID, is signed or validated, and remains tenant/filter-bound.
- Default stable order is explicit, for example `(updatedAt DESC, id DESC)` or `(sourceTimestamp DESC, id DESC)`.
- Offset pagination is permitted only for small, stable administration catalogs after review; it is not the telemetry strategy.
- Telemetry history uses a bounded time window and cursor/downsample resolution. The API reports truncation/quality/gaps.
- Realtime does not replace pagination or history endpoints.

## 7. Concurrency and idempotency target

- Mutable resources return `version` and optionally an ETag.
- State-changing commands include `expectedVersion` or `If-Match`; stale writes return `409`.
- Retryable creates/commands accept `Idempotency-Key`. The key is scoped to Organization, actor/session, route/command, and request hash.
- Reusing a key with different input returns a conflict. Reusing it with identical input returns the original committed outcome.
- MQTT and WebSocket event idempotency is defined in their own contracts; clients must tolerate duplicate events.

The current Asset and Maintenance implementations enforce optimistic versions on updates. Create
idempotency-key storage is not implemented yet, so clients must not automatically retry create
requests; this remains platform work before unreliable-network or external-client use. Maintenance
generation is race-safe through a partial unique database constraint and the Site-level generation
command skips plans that already have active work.

## 8. Authorization principles

1. The route Organization is resolved and compared with an active Membership loaded for the authenticated User. A request body cannot select its own tenant.
2. Site scope is checked for the target and all indirect parents before repository access.
3. Permission is checked for action and subject; role names map to permissions but are not scattered as controller conditionals.
4. Repository queries include `organization_id` and allowed Site scope even after controller authorization.
5. Cross-tenant object IDs return no data and create a security audit signal where appropriate.
6. Nested input references are reloaded/validated in the same TenantContext; trusting an ID because the top-level route was authorized is forbidden.
7. Responses and realtime events are filtered to the same permission/site scope. Sensitive document/audit fields have additional permissions.
8. AI tool calls use the same application permissions and cannot use a provider response as authorization.

See `SECURITY.md` for the role matrix and session design.

These rules are implemented for Organization/Site/Zone/Asset reads and Asset/Twin mutations. Create,
update, transform, and archive validate Organization Membership, Site grant, action permission,
target Asset, referenced Zone, and global-or-same-tenant AssetType on the server. A raw frontend
`organizationId`, `siteId`, `zoneId`, or `assetTypeId` is never authorization evidence.

### 8.1 Asset mutation semantics

- `asset.create` is required to create; `asset.update` is required for registry and Twin placement
  edits; `asset.delete` is required for archive.
- Plant Managers and Owners receive these permissions through the central role map. Viewers remain
  read-only; controllers contain no role-name conditionals.
- `expectedVersion` is the Asset aggregate version for both metadata and placement commands. A
  successful mutation increments it and returns the committed representation; a stale command
  returns `409 ASSET_VERSION_CONFLICT`.
- Transform values must be finite: translation is bounded to ±10,000 metres, Euler components to
  ±100,000 radians at the storage boundary, and each scale component to `0.01..100`. PostgreSQL
  repeats the transform bounds as a last-line invariant.
- The transform command updates business Zone assignment and Twin placement in one PostgreSQL
  transaction after proving the Zone belongs to the same Organization and Site.
- Archive preserves identity, binding, and history; active lists and the normal Twin exclude archived
  Assets. Hard deletion is an administrative data-governance operation, not a V1 product API.
- Successful mutations emit audit-ready records (`asset.created`, `asset.updated`,
  `asset.archived`, `digital_twin.asset_transform_updated`) without storing request secrets.

### 8.2 Implemented maintenance REST surface

All paths below are under
`/api/v1/organizations/{organizationId}/sites/{siteId}/maintenance`. The route scope is resolved from
the authenticated Membership; body IDs never select a tenant or Site.

| Method and path | Responsibility | Permission |
|---|---|---|
| `GET /dashboard` | Site metrics plus bounded overdue/upcoming work and due-soon plans | `maintenance.read` |
| `GET /twin-summary` | Application-computed maintenance projection for every active Site Asset | `maintenance.read` |
| `GET /assignees` | Active Site Memberships that hold `maintenance.execute` | `maintenance.read` |
| `GET /plans`, `GET /plans/{planId}` | Bounded plan list/detail with current due classification | `maintenance.read` |
| `POST /plans` | Create a calendar, runtime, or manual plan and calculate its first due basis | `maintenance.manage` |
| `PATCH /plans/{planId}/runtime` | Record a monotonic runtime snapshot and generate work when it enters the lead window | `maintenance.manage` |
| `POST /plans/{planId}/generate` | Explicitly trigger a manual/due plan; reject a duplicate active order | `maintenance.manage` |
| `POST /generate` | Idempotently generate work for all calendar/runtime plans currently due soon or overdue | `maintenance.manage` |
| `GET /work-orders`, `GET /work-orders/{workOrderId}` | Bounded current/history queries | `maintenance.read` |
| `POST /work-orders` | Create a manual WorkOrder | `maintenance.manage` |
| `PATCH /work-orders/{id}/assignment` | Assign/unassign an active Site-authorized Membership | `maintenance.manage` |
| `PATCH /work-orders/{id}/checklist` | Update identified checklist items under optimistic versioning | `maintenance.execute` + object policy |
| `POST /work-orders/{id}/transitions` | Execute one validated lifecycle command | `maintenance.execute` + object policy |
| `POST /work-orders/{id}/notes` | Append a maintenance note event | `maintenance.execute` + object policy |
| `GET /assets/{assetId}/history` | Cursor-ordered immutable MaintenanceEvents for the Asset | `maintenance.read` |

Managers can execute any in-scope WorkOrder. A Technician must be the current assignee and can move
work only through execution states (`IN_PROGRESS`, `BLOCKED`, `COMPLETED`); planning and cancellation
remain management commands. Required checklist items and a completion summary gate `COMPLETED`.
Terminal orders cannot reopen in V1. All mutable WorkOrder and runtime commands use
`expectedVersion`; stale input returns `409 MAINTENANCE_VERSION_CONFLICT`.

Assignment reloads the target Membership, proves current Site access, and requires that its roles
resolve to `maintenance.execute`; otherwise the command returns `400 ASSIGNEE_NOT_ELIGIBLE`.

Calendar plans accept an interval/unit, optional schedule basis, and lead days; the server uses the
Site timezone and returns `nextDueAt`. Runtime plans accept interval/lead/current hours and return
`nextDueRuntimeHours`; runtime cannot decrease. Manual plans have no fabricated date. Generated
WorkOrders retain the source plan version/snapshot and same Asset. PostgreSQL plus the application
enforce one active generated order per plan.

Maintenance-specific safe failures include `MAINTENANCE_PLAN_NOT_FOUND`, `WORK_ORDER_NOT_FOUND`,
`PLAN_NOT_DUE`, `PLAN_HAS_ACTIVE_WORK_ORDER`, `RUNTIME_CANNOT_DECREASE`,
`INVALID_WORK_ORDER_TRANSITION`, `REQUIRED_CHECKLIST_INCOMPLETE`,
`COMPLETION_SUMMARY_REQUIRED`, and `WORK_ORDER_EXECUTION_DENIED`. Inaccessible cross-tenant/Site
objects remain `404`.

### 8.3 Implemented inspection and compliance REST surface

All Site inspection paths start at
`/api/v1/organizations/{organizationId}/sites/{siteId}/inspections`; type configuration is under
`/api/v1/organizations/{organizationId}/inspection-types`. The authenticated Membership selects the
tenant and allowed Sites; route/body identifiers are only lookup input.

| Method and path | Responsibility | Permission |
|---|---|---|
| `GET/POST /inspection-types` | List or create generic configurable obligation types | `inspection.read` / `inspection.manage` |
| `GET /dashboard` | Scheduled, due-soon, overdue, and adverse-result metrics/lists | `inspection.read` |
| `GET /calendar` | Site-timezone ordered scheduled occurrences | `inspection.read` |
| `GET /twin-summary` | Application-derived per-Asset compliance projection | `inspection.read` |
| `GET/POST /inspections` | Cursor list or schedule one occurrence | `inspection.read` / `inspection.manage` |
| `GET /inspections/{id}` | Inspection, type snapshot, checklist, outcome, and evidence | `inspection.read` |
| `POST /inspections/{id}/record` | Complete one scheduled occurrence and atomically create the next | `inspection.execute` |
| `GET /inspections/assets/{assetId}/history` | Asset inspection schedule/history | `inspection.read` |
| `POST /assets/{assetId}/compliance-documents/references` | Add a validated HTTP(S) external evidence reference | `inspection.execute` |
| `POST /assets/{assetId}/compliance-documents/uploads` | Initiate private signed PDF/JPEG/PNG upload, max 25 MiB | `inspection.execute` |
| `POST /compliance-documents/{id}/finalize` | HEAD-check size/hash metadata and mark bytes available | `inspection.execute` |
| `PATCH /compliance-documents/{id}/verification` | Verify or reject available evidence | `inspection.manage` |
| `GET /compliance-documents/{id}/download` | Return a five-minute authorized download/reference URL | `inspection.read` |

Every resource is reloaded with Organization/Site/Asset predicates. Cross-tenant or cross-Site IDs
return `404`; a missing action permission returns `403`. Mutable completion/evidence commands use
optimistic versions. Scheduling duplicates return `409 INSPECTION_UNIQUE_CONFLICT`; stale records
return `409 INSPECTION_VERSION_CONFLICT`.

Completing an Inspection never implies a compliant result. `COMPLIANT`,
`COMPLIANT_WITH_OBSERVATION`, `NON_COMPLIANT`, `TO_SCHEDULE`, and `OUT_OF_SERVICE` remain outcomes;
deadline category is independently derived using Site calendar dates and type thresholds.

The upload implementation's `AVAILABLE` state proves only object presence and initiated size/hash
metadata. `ComplianceDocument.verificationStatus` separately records human evidence acceptance.
Malware scanning/quarantine promotion is not implemented and is a production blocker recorded in
`SECURITY.md` and `PROGRESS.md`.

## 9. WebSocket contract

### Connection

- The browser connects to the versioned realtime endpoint over WSS with a current short-lived access token.
- Origin, token/session, active Membership, and Site scope are verified before any room subscription.
- The server owns room names; clients request semantic subscriptions such as `{ siteId, assetIds, channels }` and cannot join arbitrary `org:*` rooms.
- Token expiry/revocation causes reauthentication or disconnection according to `REALTIME.md`.

### Event envelope

```json
{
  "eventId": "opaque-id",
  "type": "telemetry.latest.updated",
  "schemaVersion": 1,
  "occurredAt": "2026-08-13T10:15:30.123Z",
  "organizationId": "org-id",
  "siteId": "site-id",
  "assetId": "asset-id",
  "entityVersion": null,
  "correlationId": "opaque-id",
  "payload": {}
}
```

Client-visible event families include:

- `telemetry.latest.updated`, `telemetry.health.updated`, `asset.operational-status.updated`;
- `alert.opened`, `alert.updated`, `alert.resolved`;
- `maintenance.work-order.updated`, `maintenance.projection.updated`;
- `inspection.updated`, `compliance.projection.updated`;
- `notification.created`, `notification.updated`;
- later `incident.updated`, `energy.latest.updated`, `twin.command.proposed`.

WebSocket events contain bounded view data or invalidation hints, not large histories/documents. Business mutations continue over REST.

## 10. MQTT contract responsibility

- MQTT publishers are simulators or approved gateways, never browsers.
- Topic: `industria/v1/{organizationKey}/{siteKey}/{assetKey}/{sensorKey}`.
- The ingestion adapter validates broker client identity/ACL, topic mapping, payload schema, Sensor measurement/unit, timestamps, size, sequence/message ID, and provenance.
- Accepted payloads become durable TelemetryReadings. Invalid payloads are rejected/observed and never broadcast as live truth.
- MQTT acknowledgements and broker sessions provide transport behavior, not database acceptance proof to product users.
- V1 exposes no equipment command topic.

See `IOT.md` for the payload schema and delivery policy.

## 11. Upload API responsibility

Uploads use a controlled initiate/upload/finalize flow:

1. REST authorizes intended subject, file category, size/type, and creates a pending DocumentVersion.
2. Client uploads through a short-lived signed URL or controlled streaming endpoint to private object storage.
3. REST finalization verifies object metadata/hash and moves it to pending scan/validation.
4. Only a clean/approved version becomes readable/linkable.

Download uses short-lived signed access after each authorization check. File bytes never inherit permission merely from knowing an object key.

## 12. API review rules

- Every endpoint has an owning module and permission.
- Every DTO is runtime validated and has maximum size/cardinality.
- Every list is bounded, filtered, and deterministically ordered.
- Every mutation defines concurrency, idempotency, audit, and event behavior.
- Every realtime event defines durability/recovery behavior.
- Every MQTT contract defines topic ACL, validation, ordering, and provenance.
- OpenAPI and event/MQTT schema compatibility tests run in CI once implementation begins.

## 13. Phase 12 Rules and Alerts surface

All routes require an active authenticated tenant context. Rule reads require `alert-rule.read`;
rule commands require `alert-rule.manage`; Alert reads, acknowledgement, and resolution require
their corresponding capabilities.

| Method and path | Responsibility |
|---|---|
| `GET /api/v1/organizations/{organizationId}/alert-rules` | Cursor list by Site/enabled state |
| `GET /api/v1/organizations/{organizationId}/alert-rules/{ruleId}` | Read one authorized, non-archived rule |
| `POST /api/v1/organizations/{organizationId}/alert-rules` | Create a validated scoped rule |
| `PATCH /api/v1/organizations/{organizationId}/alert-rules/{ruleId}` | Optimistic rule edit with `expectedVersion` |
| `POST .../alert-rules/{ruleId}/enable` | Enable and audit |
| `POST .../alert-rules/{ruleId}/disable` | Disable, audit, and clear pending state |
| `DELETE .../alert-rules/{ruleId}` | Soft archive and clear pending state |
| `GET /api/v1/organizations/{organizationId}/alerts` | Cursor list with status, severity, Site, Zone, Asset, rule, and date filters |
| `GET .../alerts/health?siteId={siteId}` | Bounded Alert health KPIs and top Assets |
| `GET .../alerts/twin-summary?siteId={siteId}` | Highest unresolved severity/count per Asset |
| `GET .../alerts/{alertId}` | Alert evidence, recent latest telemetry, and timeline |
| `POST .../alerts/{alertId}/acknowledge` | `ACTIVE -> ACKNOWLEDGED` with `expectedVersion` |
| `POST .../alerts/{alertId}/resolve` | Manual terminal resolution with version and required note |

Condition inputs accept only bounded typed comparison/group structures. Scope IDs are resolved
through server-owned tenant/Site authorization. Collections remain deterministically ordered and
bounded; no endpoint exposes Redis evaluation keys or Prisma/outbox internals.

## 14. Phase 13 Incident and replay surface

All paths begin at `/api/v1/organizations/{organizationId}/incidents` and require `incident.read`,
`incident.respond`, or `incident.manage` according to responsibility.

| Method and path | Responsibility |
|---|---|
| `GET /` | Cursor list with Site, status, severity, Asset, owner, root-cause, and date filters |
| `POST /` | Create an Incident with primary/affected Assets and zero to twenty Alerts |
| `GET /health?siteId=` | Incident KPIs, top Assets, and root-cause distribution |
| `GET /assignees?siteId=` | Authorized active Incident responders |
| `GET /correlation?alertId=` | Conservative same-Asset/time suggestion and create prefill |
| `GET /{incidentId}` | Current aggregate, links, and ordered operational timeline |
| `GET /{incidentId}/replay` | Bounded historical replay package; optional `from`, `to`, and point cap |
| `POST /{incidentId}/acknowledge` | Record acknowledgement |
| `POST /{incidentId}/assign` | Assign an authorized responder |
| `POST /{incidentId}/investigate` | `OPEN -> INVESTIGATING` |
| `POST /{incidentId}/assets` / `alerts` | Attach same-Site evidence |
| `POST /{incidentId}/notes` | Append an effective-time operator note |
| `POST /{incidentId}/mitigation/start` / `mitigate` | Start and complete mitigation |
| `POST /{incidentId}/root-cause` | Record informational root-cause analysis |
| `POST /{incidentId}/resolve` | Terminal `MITIGATED -> RESOLVED` |
| `POST /{incidentId}/work-orders` | Create through Maintenance and link corrective work |

All commands are strict/cardinality bounded and use `expectedVersion`. Replay is read-only, defaults
to start minus 15 minutes through resolution plus 5 minutes, and rejects windows over seven days.

## 15. Phase 14 Energy surface

All paths begin at `/api/v1/organizations/{organizationId}/sites/{siteId}/energy`, require
`energy.read`, and apply the authenticated Site scope.

| Path | Result |
|---|---|
| `GET /summary` | Current demand, today/month energy, today peak, baseline, quality |
| `GET /current-demand` | Latest valid Site, Zone, and Asset kW with exclusions |
| `GET /timeline` | 15-minute/hour/day/month kW and kWh series |
| `GET /by-zone` / `by-asset` | Consumption, demand, peak, share, and quality allocation |
| `GET /top-consumers` / `peaks` | Bounded ranked Assets and coincident 15-minute periods |
| `GET /baseline` | Same-weekday statistical comparison with sample count |
| `GET /twin-summary` | Per-Asset current/today/month projection and relative intensity |

Range inputs accept `dateFrom`, `dateTo`, `interval`, optional `zoneId`/`assetId`, and a bounded
ranking `limit` where applicable. Ranges over 366 days or more than 2,000 requested buckets fail
closed. `CURRENT_POWER` values use `kW`; integrated values use `kWh`. Coverage and quality accompany
derived quantities rather than being hidden.

## 16. Phase 15 AI Copilot surface

All paths begin at `/api/v1/organizations/{organizationId}/sites/{siteId}/ai` and require `ai.use`.
The authenticated tenant context owns Organization, Site, User, Membership, roles, and permissions;
none are accepted in the request body.

| Method and path | Result |
|---|---|
| `GET /status` | Current provider/model and optional availability; never core readiness |
| `GET /conversations?limit=` | Current User's bounded conversations in this Organization/Site |
| `GET /conversations/{conversationId}/messages` | Current User's bounded stored message history |
| `POST /messages` | Append a User turn and return one validated assistant message plus safe tool activities |

`POST /messages` accepts a message (1-2,000 characters), optional conversation UUID, and optional
strict interface context: current page, selected Zone/Asset, Twin mode, and open Incident UUID. It
returns `conversationId`, `message`, and `toolExecutions`. The assistant response contains message,
bounded references, typed UI actions, suggested questions, data status, and server-owned metadata.
Tool inputs/outputs and action enums are documented in [AI.md](AI.md). There are no AI mutation or
equipment-control endpoints.
