# Incident Intelligence

## Purpose and boundary

An Incident is the operator-owned response record for an operational disruption. It can reference
one or more Alerts, Assets, and corrective Work Orders without merging their lifecycles. Alerts
remain detection evidence; an Incident adds ownership, investigation, mitigation, root cause, and
resolution. Phase 13 contains no AI classification, automatic merge, energy analysis, or equipment
control.

## Aggregate and reference allocation

`Incident` is the current-state aggregate root. `IncidentEvent` is an append-only operational
timeline; it is not an event-sourced replacement for the root. Typed `IncidentAsset`,
`IncidentAlert`, and `IncidentWorkOrder` links use Organization/Site composite foreign keys.

References use `INC-{UTC year}-{five digit sequence}`. `IncidentCounter` is keyed by Organization
and year. PostgreSQL's atomic counter upsert allocates the next value inside the same transaction as
Incident creation, so concurrent requests cannot receive the same reference. The database retains a
unique Organization/reference constraint and shape check as a second boundary.

## Lifecycle

The only forward status path is:

`OPEN -> INVESTIGATING -> MITIGATED -> RESOLVED`

Resolved is terminal; there is no reopen command. Acknowledgement and assignment are orthogonal
facts. Mitigation start and completion have distinct timestamps/events. Root cause is informational
analysis and does not mutate Asset condition, Alert severity, or compliance status. Supported root
categories are MECHANICAL, ELECTRICAL, PROCESS, SOFTWARE_CONTROL, SENSOR, ENVIRONMENTAL, HUMAN,
UNKNOWN, and OTHER.

Every mutation uses `expectedVersion`, writes actor-attributed audit data, appends real timeline
events, and enqueues a typed realtime invalidation in one transaction. Stale commands fail with
`409 INCIDENT_VERSION_CONFLICT`; invalid jumps fail with `409 INCIDENT_TRANSITION_INVALID`.

## Alert correlation and corrective work

An Alert detail can open an Incident create form prefilled with Site, Asset, time, severity, and
evidence. Operators may select multiple same-Site Alerts. A conservative suggestion finds unresolved
Incidents on the same Asset within four hours; it is visibly informational. The system never merges
or attaches automatically.

Corrective work is created through `MaintenanceService`, not by writing Work Order tables from the
Incident controller. A successful Work Order is then linked and recorded in the Incident timeline.

## Operations and KPIs

The workspace provides status, severity, Asset, owner, root-cause, and date filters; current detail;
affected Assets; linked Alerts/Work Orders; root cause/resolution; and the complete effective-time
and recorded-time timeline. KPIs include open/critical Incidents, mean acknowledgement/resolution
time, incident-prone Assets, and root-cause distribution. Empty KPI samples return `null`, never a
fabricated zero duration.

## Authorization

- `incident.read`: read list, detail, correlation hints, KPIs, assignees, and replay.
- `incident.respond`: acknowledge, investigate, add notes, record mitigation/root cause, and resolve.
- `incident.manage`: create, assign, attach evidence/Assets, and create corrective Work Orders.

All IDs are lookup input only. The tenant context owns Organization and permitted Site scope;
inaccessible objects return `404`. Viewer is read-only, Technician and HSE can respond, and Plant
Manager/Owner can manage.

## Demo

The development seed contains a fully resolved C01 compressor incident with two source Alerts,
temperature/vibration/pressure/machine-state telemetry, acknowledgement, assignment, investigation,
corrective Work Order, mitigation, mechanical root cause, and resolution. Its history supports the
default replay window without relying on live simulation.
