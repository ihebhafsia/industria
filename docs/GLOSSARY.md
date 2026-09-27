# INDUSTRIA Glossary

> Status: Canonical vocabulary (v0.1)  
> Last reviewed: 2026-08-13

Use these terms consistently in product copy, domain models, APIs, tests, documentation, analytics, and AI prompts. When a customer uses a different term, map it to this vocabulary explicitly rather than creating an accidental synonym in the model.

## Vocabulary rules

- **Asset** is the canonical domain term. **Equipment** and **machine** may be user-facing descriptions but are not separate root concepts unless the domain changes deliberately.
- **Site** is the canonical record for a physical factory location. “Factory” is acceptable product language for the initial Site.
- Never use **status** or **health** alone for an Asset. Say operational status, maintenance status, compliance status, telemetry health, or predictive health.
- **Acknowledged** never means resolved. **Completed** never automatically means passed, compliant, operational, or healthy.
- **Real-time** in INDUSTRIA means low-latency monitoring for human awareness; it does not mean deterministic hard real-time control.
- Use **deadline** for the due point, **schedule** for planned timing, **outcome** for an inspection result, and **state** for lifecycle position.
- Label simulated, measured, manually entered, imported, derived, and AI/model-inferred data by provenance.

## Terms

### Acknowledgment

A recorded statement that an authorized person has seen and taken ownership of an Alert. It does not prove the triggering condition ended and does not resolve the Alert.

### Alert

A lifecycle record that a rule or authorized manual process detected a condition requiring attention. Alerts can be open, acknowledged, resolved, or suppressed and carry evidence, severity, and an affected subject.

### Alert Rule

A versioned, configurable condition that evaluates telemetry or freshness and produces/updates Alerts. The MVP supports deterministic threshold and no-data rules; it does not call them predictive models.

### Anomaly

An observation that differs from an expected pattern or range. In the MVP an anomaly is rule-based and deterministic. Later statistical/model anomalies must state method, confidence, baseline, and evidence.

### Asset

The canonical record for one maintainable, inspectable, monitorable physical item in a Site and Zone. Examples are a production machine, robot, compressor, HVAC unit, tank, electrical cabinet, and automatic door.

### Asset Code

A stable, human-readable identifier unique within its defined scope, normally a Site, such as `C01`. It is not the database primary key, serial number, MQTT topic, or 3D node name.

### Asset Criticality

A business classification of the impact an Asset’s loss or failure could have. It is relatively stable and distinct from current operational status, Alert severity, and predictive risk.

### Asset Type

An Organization-owned classification describing a family of Assets and expected characteristics. It does not represent a physical Asset instance.

### Audit Log

An immutable security/accountability record of who or what attempted an important action, on which target, when, and with what outcome. It supplements domain history and must not contain secrets.

### Automatic Door

An Asset Type in the canonical demo. It remains an Asset even if it is infrastructure rather than production machinery.

### Compliance

The condition of satisfying applicable inspection, finding, and document obligations as configured for an Organization and jurisdiction. INDUSTRIA supports evidence and tracking; it does not itself certify legal compliance.

### Compliance Document

Structured compliance metadata attached to a stored Document, such as issuer, reference, issue/effective/expiry dates, verification, and supersession. The mere presence of a file does not prove validity.

### Compliance Status

The Asset condition dimension answering whether applicable inspection/document obligations are satisfied. It is derived independently from operational, maintenance, telemetry, and predictive states.

### Condition Dimension

One of the five separate ways INDUSTRIA describes an Asset: operational status, maintenance status, compliance status, telemetry health, or predictive health.

### Corrective Action

An action intended to address a finding, alert cause, or incident cause and reduce recurrence. It may be represented by a Work Order or tracked within an Incident in V2.

### Digital Twin

The linked digital representation of a physical Site and its Assets, combining spatial mapping, records, current observations, and history. A 3D model alone is not the Digital Twin, and the Digital Twin is not a machine controller.

### Document

The metadata, version, storage identity, classification, and links for a file or controlled external reference. A Compliance Document is a specialized metadata record over a Document.

### Due Soon

A derived scheduling state meaning a deadline falls within a configured lead-time window and the obligation is not yet overdue. Due soon does not mean non-compliant unless the governing rule explicitly says so.

### Energy Reading

A normalized, interval-aware energy-domain record used in V2 analytics. It is derived from qualified source readings and includes quality/completeness and derivation provenance.

### Equipment

A natural-language synonym for physical industrial Assets. Use **Asset** in canonical schema/API language; use equipment in UI text when it is clearer to factory users.

### Event Timeline

A chronological history of meaningful domain actions or observations, such as Maintenance Events or Incident Events. A timeline does not imply event sourcing.

### Factory

Product language for a physical industrial Site. The canonical domain entity is Site so the model can support other industrial facility types later.

### Finding

A condition observed during an Inspection that may require clarification or corrective action. A completed Inspection can still have an open Finding or a failed/conditional outcome.

### Freshness

How recently expected telemetry has been received relative to a Sensor’s policy. Freshness is based on timestamps and expectation; missing data is not a zero value.

### Gateway

A physical or software integration component that gathers device data and publishes it to INDUSTRIA. A Gateway is not a Sensor and is outside detailed MVP device-fleet management.

### Health

An incomplete term unless qualified. Use **telemetry health** for data trust/connectivity and **predictive health** for estimated future equipment risk. Do not use a universal Asset health score in V1.

### HVAC

Heating, ventilation, and air-conditioning equipment; one HVAC Asset is included in the canonical demo Utilities Zone.

### Incident

A V2 managed case for a significant operational event requiring coordinated investigation, ownership, timeline, evidence, containment, resolution, and closure. An Alert does not automatically become an Incident.

### Incident Event

An immutable timeline entry for an Incident, with effective/source time and recorded time. It can be human-entered or system-derived and supports investigation and replay.

### Incident Replay

A time-aligned review of telemetry, Alerts, Incident Events, and actions. V2 targets basic chronological replay; advanced 3D state replay is a later vision.

### Inspection

One scheduled or executed occurrence of an Inspection Type for an Asset. Its lifecycle state, execution outcome, findings, and evidence are distinct fields.

### Inspection Deadline

The due date/time by which a particular Inspection occurrence should be completed. INDUSTRIA may visualize due-soon and overdue deadlines in 3D and non-3D views.

### Inspection Outcome

The evaluation result of an executed Inspection, such as pass, conditional, fail, or not assessed. Outcome is different from the lifecycle state `completed`.

### Inspection Type

A versioned definition of what is inspected, its checklist/evidence, recurrence, basis, and applicable Asset Types.

### Maintenance Event

An immutable timeline entry describing a meaningful Work Order action such as assignment, start, pause, measurement, note, or completion. It does not make the Work Order event-sourced.

### Maintenance Plan

A recurring preventive-work definition for one Asset. It specifies task content, timing/generation policy, priority, and how the next due occurrence is calculated.

### Maintenance Status

The Asset condition dimension answering whether planned or active maintenance is under control, such as up to date, due soon, overdue, or in maintenance.

### Membership

The Organization-scoped relationship that grants a User roles/permissions and optionally Site restrictions. A User has no tenant access without an active Membership.

### MQTT

The publish/subscribe protocol selected for simulator and approved gateway telemetry ingress. It is not the general business event bus and its topic name alone never authorizes data access.

### Notification

A delivery record informing an authorized user about a work assignment, deadline, Alert, Incident, or other actionable event. The underlying business record remains the source of truth.

### Operational Status

The Asset condition dimension answering what equipment is doing now, for example unknown, offline, stopped, idle, running, degraded, or fault. Its source and last-update time must be visible.

### Organization

The customer tenant and top-level ownership/security boundary. Sites, business records, configuration, and memberships are isolated by Organization.

### Overdue

A scheduling state meaning a deadline has passed without the obligation being satisfied under its policy. It is not a synonym for failed, faulted, or high risk.

### Predictive Health

The separate Asset condition dimension representing an explainable estimate of future failure risk over a stated horizon. It requires model/version, provenance, confidence, and sufficient data and is not calculated in the MVP.

### Predictive Maintenance

Maintenance decision support informed by evidence about future failure risk or degradation. It supplements rather than silently replaces preventive plans and always communicates uncertainty.

### Preventive Maintenance

Planned work performed at calendar, runtime, or condition-based intervals to reduce the likelihood or impact of failure. Calendar recurrence is the MVP starting point.

### Provenance

Information describing where data came from and how it was produced: simulated, measured, manually entered, imported, derived by a rule, or inferred by a model/AI process.

### Reading Quality

A classification such as `GOOD`, `UNCERTAIN`, or `BAD` in the MQTT v1 wire contract that describes
whether a Telemetry Reading should be trusted. It is distinct from whether its numeric value is
within a normal range.

### Real-Time

Low-latency delivery suitable for human monitoring and alerting under a defined target. INDUSTRIA is not a deterministic hard real-time or safety-control system.

### Resolution

A recorded end to an Alert or Incident lifecycle according to policy, including who resolved it, when, and why. It is distinct from acknowledgment and may be distinct from automatic source recovery.

### Runtime

Accumulated or interval operating time for an Asset, obtained from telemetry or a controlled meter. Runtime may later drive maintenance scheduling, but calendar-based plans are the MVP baseline.

### Sensor

A logical measurement source belonging to one Asset in V1. It defines measurement type, unit, topic/device mapping, sampling/freshness expectations, and calibration context.

### Severity

The assessed impact/urgency of an Alert or Incident. It is different from lifecycle state, Work Order priority, and Asset criticality.

### Site

The canonical domain record for one physical industrial location owned by an Organization. It owns Zones and defines the timezone and active 3D scene context.

### Status

A lifecycle or condition term that must always be qualified. For Assets, use one of the five condition dimensions; for Work Orders, Alerts, and Incidents, use the entity’s own lifecycle state.

### Suppression

A controlled Alert state/policy that temporarily prevents presentation or repeated notification under explicit reason and duration. Suppression does not prove the source condition is safe.

### Telemetry

Time-stamped observations received from Sensors, simulators, or approved gateways, including value, unit, source/receive times, quality, and provenance.

### Telemetry Health

The Asset condition dimension describing data availability, freshness, connectivity, quality, and simple anomaly state. It does not describe future mechanical failure risk.

### Telemetry Reading

One immutable raw or minimally normalized Sensor observation. It preserves both source time and receive time and may feed projections, Alerts, energy intervals, and later models.

### Tenant Isolation

The security property that data and actions from one Organization cannot be read, changed, linked, subscribed to, or inferred by another Organization.

### User

A platform-level human identity. Organization access and responsibility are granted through Memberships.

### Work Order

A controlled unit of maintenance work with identity, Asset, priority, owner/assignee, schedule, lifecycle, task/evidence, and history. Completing it does not automatically assert that the Asset is operationally healthy or compliant.

### Zone

A named, navigable spatial area inside one Site. A Zone contains Assets and may map to scene bounds/nodes; it is not automatically an authorization boundary.

## Canonical demo names

Use these names unless a deliberate fixture change is recorded across all source-of-truth documents:

- **Organization:** INDUSTRIA Demo Manufacturing
- **Site:** Sousse Smart Factory (one Site)
- **Zones:** Production; Utilities; Storage; Maintenance
- **Assets:** Injection Machine 01 (`M01`); Injection Machine 02 (`M02`); Industrial Robot (`R01`); Air Compressor (`C01`); HVAC Unit (`HVAC01`); Electrical Cabinet (`E01`); Storage Tank (`T01`); Automatic Door (`D01`)
