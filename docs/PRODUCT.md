# INDUSTRIA Product Definition

> Status: Canonical product baseline (v0.1)  
> Current release target: MVP demonstration  
> Last reviewed: 2026-08-13

This document defines what INDUSTRIA is, who it serves, and what belongs in each product horizon. It is the authority for product scope. `DOMAIN.md` defines the business concepts, `ROADMAP.md` defines delivery order, and `DECISIONS.md` defines technical choices. A scope change must update this document before implementation begins.

## 1. Product vision

INDUSTRIA is an intelligent 3D Digital Twin platform that gives small and medium industrial factories one spatial, operational view of their equipment, maintenance, regulatory obligations, telemetry, alerts, and incidents.

The long-term product turns a factory model into an operational workspace rather than a passive visualization. A user should be able to move through a factory, select a real asset, understand its current condition, act on maintenance or compliance work, and later ask an industrial AI assistant to explain or highlight what needs attention.

The platform is decision support, not a safety controller. It will not directly control machinery in the planned releases.

## 2. Product problem

Small and medium factories commonly manage the same physical equipment across disconnected tools: spreadsheets for asset registers, paper or calendars for inspections, a CMMS for maintenance, dashboards for sensors, and individual knowledge for incidents. This fragmentation causes five recurring problems:

- People cannot quickly connect a record or alarm to its physical location.
- Preventive maintenance and regulatory deadlines are easy to miss.
- Operational, maintenance, compliance, and telemetry conditions are conflated into a vague notion of machine “status.”
- Live data lacks the asset history and work context needed to make it actionable.
- Enterprise Digital Twin products are often too expensive, complex, or infrastructure-heavy for smaller industrial teams.

INDUSTRIA solves the coordination and context problem first. Advanced analytics and prediction only add value after the asset, work, inspection, and telemetry foundations are trustworthy.

## 3. Target market

The initial market is small and medium industrial operators with one or a few sites, a limited engineering/IT staff, and a need to improve equipment visibility without deploying a large enterprise platform.

Initial fit:

- Discrete manufacturing and light process operations.
- Factories with approximately 20–500 maintainable assets.
- Sites that already use spreadsheets, paper, a lightweight CMMS, or isolated sensor dashboards.
- Teams that need demonstrable maintenance and inspection traceability.
- Operators able to start with a curated 3D model and a modest set of sensors.

The first demo deliberately represents one small factory. Multi-site fleet management, very high-frequency historian workloads, hazardous-process control, and industry-specific validated workflows are not initial-market promises.

## 4. Target users

- Plant managers and operations managers who need a site-level view of risk and activity.
- Maintenance managers who plan preventive work and manage work-order backlogs.
- Maintenance technicians who inspect equipment, perform work, and record evidence.
- EHS, quality, and compliance coordinators who manage regulatory inspections and documents.
- Production supervisors and operators who need equipment context and a fast way to report issues.
- Owners and operational leaders who need a concise view of availability, risk, and later energy use.
- System administrators who configure organizations, users, sites, assets, and access.

## 5. User personas

### Nadia — Plant manager

Nadia is accountable for output, safety coordination, and operational continuity. She needs to know what requires attention now and where it is. She values a reliable summary, spatial context, and drill-down without navigating several specialist systems.

### Karim — Maintenance manager

Karim owns the asset register, preventive plans, priorities, and technician workload. He needs due work to be visible before it becomes overdue, with a history tied to each asset. He measures success by fewer surprises and a controlled backlog.

### Leila — Maintenance technician

Leila works on the factory floor. She needs a short, unambiguous work order, the correct asset and location, safety notes, and an easy way to record work, measurements, notes, and completion evidence. Desktop-only, form-heavy workflows slow her down.

### Youssef — Compliance coordinator

Youssef tracks inspections, certificates, findings, and renewal dates. He needs to prove what was inspected, when, by whom, with what result, and which document supports it. He must be able to distinguish a deadline from an actual compliance outcome.

### Amira — Production supervisor

Amira notices abnormal behavior before it becomes a formal maintenance case. She needs live but understandable equipment state, clear alert ownership, and a way to find the affected machine quickly. She does not need raw sensor engineering screens by default.

### Sami — Organization administrator

Sami sets up users, roles, the site, zones, asset types, and assets. He needs secure tenant separation, understandable permissions, and auditable changes without becoming a platform engineer.

## 6. Value proposition

**See the factory, understand the asset, and act in context.**

INDUSTRIA combines five forms of context that are usually separated:

- **Spatial:** where the asset is in the factory.
- **Operational:** whether and how the equipment is operating.
- **Work:** what maintenance is planned, due, or active.
- **Compliance:** which inspections and documents are valid, due, or deficient.
- **Telemetry:** what sensors report now and over time.

For an SME factory, the value is faster orientation, fewer missed obligations, clearer work ownership, and a credible path from digitized records to live monitoring and intelligent assistance without beginning with enterprise-scale infrastructure.

## 7. Main product workflows

### 7.1 Configure a factory twin

1. An administrator creates the organization context and site.
2. The administrator defines zones and the organization’s asset types.
3. Assets and sensors are registered and assigned to zones.
4. Each asset is mapped to a selectable object in the 3D scene.
5. Maintenance plans, inspection requirements, documents, and alert rules are attached to the relevant assets.

### 7.2 Navigate from space to asset context

1. A user opens a site and sees its 3D factory view.
2. The user navigates to or filters for a zone.
3. The user selects an asset in 3D or in an accessible list.
4. The asset panel shows identity, location, separate condition indicators, recent telemetry, upcoming work, inspections, alerts, and documents according to permission.
5. The user opens the relevant operational workflow without losing asset context.

### 7.3 Plan and execute preventive maintenance

1. A maintenance manager defines a recurring plan for an asset.
2. The system calculates the next due occurrence and creates or proposes a work order according to the plan policy.
3. A manager prioritizes and assigns the work order.
4. A technician starts work, records events and evidence, and completes or blocks the order.
5. Completion updates the maintenance history and next due calculation; it does not automatically claim the asset is operationally healthy or compliant.

### 7.4 Manage a regulatory inspection

1. A compliance coordinator defines an inspection type and recurrence rule.
2. An inspection is scheduled for an asset.
3. Due-soon and overdue inspections appear in lists and as an optional 3D overlay.
4. An authorized user records execution, findings, outcome, and supporting compliance document.
5. The compliance projection is recalculated from the inspection outcome, outstanding findings, and relevant document validity.

### 7.5 Monitor telemetry and respond to an alert

1. A simulator in the MVP, and approved gateways later, publish measurements over MQTT.
2. INDUSTRIA validates, stores, and streams readings to authorized clients.
3. The latest values and telemetry freshness appear on the mapped asset.
4. An alert rule evaluates a value or freshness condition.
5. A triggered alert is shown in the alert inbox and on the asset; an authorized user acknowledges and later resolves it.
6. Acknowledgment records ownership but does not mean the underlying condition is resolved.

### 7.6 Investigate an incident (V2)

1. A user promotes or groups relevant alerts into an incident.
2. Responders add timeline events, evidence, decisions, and corrective actions.
3. The team reviews a time-aligned history of telemetry, alerts, and actions.
4. The incident is resolved and closed with a documented conclusion.

### 7.7 Ask the industrial assistant (V2 and later)

1. A user asks a permission-scoped question in natural language.
2. The assistant cites the records used for its response and distinguishes observed facts from inference.
3. With user confirmation where appropriate, the UI filters or highlights relevant assets in 3D.
4. The assistant may propose work or analysis, but it cannot silently control equipment or bypass authorization.

## 8. Main modules

| Module | Responsibility | First target |
|---|---|---|
| Organization and access | Organizations, memberships, roles, permissions, tenant isolation | MVP |
| Site and zone management | Factory site hierarchy, zones, navigation metadata | MVP |
| Asset registry | Asset types, assets, identifiers, criticality, documents, sensor associations | MVP |
| 3D Digital Twin | Scene navigation, selectable assets, zone focus, overlays, asset highlighting | MVP |
| Maintenance | Preventive plans, work orders, assignment, execution history | MVP |
| Inspections and compliance | Inspection types, schedules, outcomes, deadlines, evidence | MVP |
| IoT and telemetry | MQTT ingestion, validation, current values, history, freshness | MVP with simulator |
| Rules and alerts | Threshold/freshness rules, alert lifecycle, asset visualization | MVP |
| Notifications and audit | In-app delivery and traceability of important actions | MVP baseline |
| Incident management | Incident grouping, response timeline, investigation, replay | V2 |
| Energy | Normalized consumption, demand, trends, and allocation | V2 |
| Industrial AI assistant | Permission-aware Q&A, cited answers, filters, 3D highlighting | V2 |
| Predictive health | Feature extraction, health estimates, risk explanations | V3 |
| Administration and integrations | Configuration, imports, connectors, retention and policy controls | Grows by release |

## 9. MVP scope

The MVP is a coherent, demonstrable operational slice, not a miniature version of every long-term feature. It ends functionally at roadmap Phase 12 and must also satisfy the MVP quality gates described in `ROADMAP.md`.

### Demo factory boundary

The seeded demonstration contains the `INDUSTRIA Demo Manufacturing` organization, the `Sousse
Smart Factory` Site, four Zones, and eight Assets:

| Zone | Assets |
|---|---|
| Production | Injection Machine 01 (`M01`), Injection Machine 02 (`M02`), Industrial Robot (`R01`) |
| Utilities | Air Compressor (`C01`), HVAC Unit (`HVAC01`), Electrical Cabinet (`E01`) |
| Storage | Storage Tank (`T01`) |
| Maintenance | Automatic Door (`D01`) |

This inventory is intentionally small. Additional cloned assets are not needed to make the demo look larger.

### Included capabilities

- One organization and one site in the seeded demo, while preserving organization-level tenancy in the domain.
- Basic authentication and role-based access for administrator, manager/coordinator, technician/operator, and viewer responsibilities; the precise permission matrix is finalized in Phase 4.
- A responsive product shell with a site overview, task/attention summaries, asset list, and accessible navigation.
- One optimized 3D factory scene with four navigable zones, click/select behavior for all eight assets, camera reset/focus, and an equivalent non-3D asset list.
- An asset registry with asset type, stable code, zone, criticality, description, documents, sensor list, and separate operational, maintenance, compliance, and telemetry indicators.
- Preventive maintenance plans and a basic work-order lifecycle: create, plan, assign, start, block, complete, and cancel, with history and notes.
- Inspection types, scheduled inspections, due-soon/overdue calculations, outcomes, findings, evidence, and a 3D inspection-deadline overlay.
- An IoT simulator that publishes representative temperature, vibration, pressure, runtime, energy/power, and state readings for selected demo assets.
- MQTT-based ingestion, validation, persistence, latest-value display, short historical charts, freshness detection, and authorized real-time UI updates.
- Deterministic threshold and no-data alert rules, with alert severity, open, acknowledge, resolve, and suppress behavior.
- In-app notifications for selected assignments and important deadlines/alerts; external channels are not required.
- Audit records for access-sensitive and business-critical mutations.
- Seed data and a repeatable 10–15 minute demo scenario.

The MVP may display raw power or cumulative meter telemetry, but it does not include energy accounting, tariffs, allocation, or energy analytics. The MVP also reserves predictive-health concepts in the domain but does not calculate a predictive score.

## 10. Explicitly excluded MVP features

- Incident case management and incident replay.
- Energy dashboards, tariffs, cost allocation, carbon accounting, and optimization recommendations.
- AI chat, natural-language commands, automatic 3D highlighting from AI, and generative work-order creation.
- Machine-learning anomaly detection, remaining-useful-life estimates, failure probability, and predictive maintenance recommendations.
- Automated control of PLCs, robots, doors, HVAC, or any other equipment.
- Production-grade device provisioning, firmware management, edge gateway fleet management, and broad industrial protocol support such as OPC UA or Modbus connectors.
- Full multi-site fleet analytics and cross-organization administration.
- A 3D/CAD/BIM authoring tool, physics simulation, photorealistic scanning, or automatic conversion of arbitrary engineering models.
- Native mobile applications, offline-first operation, and wearable/AR/VR experiences.
- Spare-parts inventory, purchasing, labor costing, ERP integration, or a full enterprise CMMS replacement.
- SMS, voice, or broad external notification integrations.
- Customer-specific validated regulatory packs or claims of legal certification.
- Kubernetes, Kafka, microservices, event sourcing, and other distributed infrastructure without a separately accepted architecture decision.

## 11. V2 features

V2 deepens operational response after the MVP foundations are proven:

- Incident creation from alerts, severity and ownership, response timeline, evidence, corrective actions, and basic time-aligned replay.
- Energy normalization by interval, site/zone/asset rollups, demand and consumption trends, simple targets, and cost estimates.
- A permission-aware industrial AI assistant for cited asset, maintenance, inspection, alert, incident, and energy questions.
- Safe AI-driven navigation, filtering, and 3D highlighting; actions remain confirmable and auditable.
- More capable deterministic and statistical anomaly detection with explicit confidence and explanations.
- Practical onboarding of approved real gateways/devices, stronger data-quality controls, and configurable retention.
- Multi-site navigation and limited portfolio summaries for organizations that operate a few factories.
- External notifications and selected exports/integrations based on validated customer demand.

## 12. V3 vision

V3 moves from connected operations toward decision intelligence:

- Equipment health estimates that keep predictive health distinct from operational, maintenance, compliance, and telemetry states.
- Explainable failure-risk indicators and maintenance-risk forecasts using sufficient historical evidence.
- Scenario comparison and more advanced incident replay across 3D state, telemetry, alerts, and human actions.
- Cross-site benchmarking, energy optimization, and reliability analytics.
- Guided root-cause analysis and AI-assisted planning with citations, confidence, permission checks, and human approval.
- An integration ecosystem for selected CMMS, ERP, historian, gateway, and industrial data sources.

Predictive output is advisory. It must communicate provenance, model/version, uncertainty, and data sufficiency and must never be presented as a guaranteed failure forecast.

## 13. Product success criteria

### MVP demonstration success

- A new observer can understand the factory hierarchy and locate any of the eight assets in under two minutes without instruction.
- Every seeded asset has one canonical registry record and one unambiguous 3D mapping; automated integrity checks report 100% parity.
- A user can move from a 3D selection to the asset record, create or update a work order, and return to the same spatial context.
- An inspection approaching its deadline appears consistently in the inspection list, asset panel, attention summary, and optional 3D overlay.
- In the reference demo environment, at least 95% of valid simulator readings become visible within two seconds, and a deterministic threshold breach creates a visible alert within five seconds.
- At least five representative target users complete the core navigate, maintenance, inspection, and alert tasks with an 80% or higher unassisted task-completion rate during validation.
- No critical accessibility, tenant-isolation, authorization, data-loss, or demo-blocking defects remain at the MVP gate.

### Product outcome signals after pilot use

- Users consult INDUSTRIA as the shared source for in-scope assets, planned work, and inspection deadlines.
- Preventive work and inspections have clear ownership and fewer unplanned overdue items than the pre-pilot baseline.
- Mean time to locate and contextualize an alerted asset decreases from the documented pre-pilot baseline.
- Data freshness and missing sensor data are visible rather than silently treated as healthy.
- Pilot users report that the 3D view improves orientation and action, not merely presentation value.

Performance targets are validated against reference hardware and a documented telemetry load in Phase 1; product success must not rely on undefined hardware or network conditions.

## 14. Demo scenario

The canonical demonstration lasts 10–15 minutes and uses only the defined one-site inventory.

1. **Orient:** Nadia signs in and opens the factory overview. She sees four zones, eight assets, and separate attention counts for maintenance, compliance, telemetry, and alerts.
2. **Navigate:** She enters the 3D twin, focuses the Production Zone, and selects Injection Machine 02 (`M02`). The asset panel shows it is stopped, its telemetry is fresh, preventive maintenance is due soon, and compliance is currently satisfactory.
3. **Act on maintenance:** Karim opens the due plan, creates or reviews the generated work order, assigns it to Leila, and shows the audit/history entry. No operational status is changed merely because the work was assigned.
4. **Review compliance:** Youssef enables the inspection overlay. Electrical Cabinet (`E01`) is highlighted as due soon. He opens the scheduled inspection and its supporting certificate without confusing “due soon” with “non-compliant.”
5. **Observe live data:** The simulator publishes temperature, pressure, vibration, runtime, and equipment-state readings. The user selects Air Compressor (`C01`) and watches its current values and short history update.
6. **Respond to an alert:** The simulator raises compressor temperature above a configured threshold. The compressor receives an alert marker, the alert inbox updates, and Amira acknowledges it. The alert remains distinct from the compressor’s maintenance and compliance indicators.
7. **Close:** Nadia returns to the overview and sees who owns the work and alert, what remains due, and a trace of the important actions.

The demo must not imply that incident management, AI, predictive failure scoring, energy analytics, or real machine control are present in the MVP.

## 15. UX principles

1. **Spatial context should lead to action.** 3D is a navigation and comprehension tool connected to real records, not a decorative landing page.
2. **Never hide critical work in 3D only.** Every asset and task must remain available through accessible lists, search, and keyboard-friendly workflows.
3. **Name the condition.** Always label operational status, maintenance status, compliance status, telemetry health, and predictive health separately. Never present an unexplained universal “asset health” color.
4. **Use redundant cues.** Color is supported by icons, labels, patterns, and text so meaning survives color-vision differences and low-quality displays.
5. **Progressive disclosure over dashboard overload.** Start with what needs attention, then allow users to drill into evidence, readings, and history.
6. **Preserve context.** Moving between the twin and a workflow should retain the selected site, zone, asset, filters, and sensible camera position.
7. **Make time explicit.** Show source time, received time, timezone, freshness, due dates, and last-updated information where interpretation depends on them.
8. **Distinguish fact, calculation, and inference.** Measured telemetry, rule-derived state, and AI/predictive output must look and read differently.
9. **Design for the factory floor.** Favor readable contrast, large targets, concise language, resilient loading states, and workflows that tolerate intermittent connectivity.
10. **Make responsibility visible.** Work orders, alerts, inspections, and incidents should show owner, next action, priority/severity, and lifecycle state.
11. **Keep consequential actions safe.** Confirm destructive or high-impact actions, enforce permissions, and leave an audit trail.
12. **Degrade honestly.** Stale, missing, partial, or simulated data must be labeled; the interface must never manufacture a healthy appearance from absent data.
