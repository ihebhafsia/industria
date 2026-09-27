# AI Industrial Operations Copilot

> Phase 15 V2 contract. The Copilot is a read-only, optional interaction layer over existing
> INDUSTRIA domain services. It is not a generic chatbot or an equipment controller.

## Architecture

```text
authenticated user -> AI controller -> orchestrator -> provider tool selection
                   -> server-owned security context -> typed tool registry
                   -> existing domain service -> structured result
                   -> structured provider response -> server validator
                   -> cited explanation + validated optional UI action
```

The model cannot access Prisma, PostgreSQL, Redis, MQTT, object storage, the shell, or arbitrary
frontend JavaScript. Tools call exported application services and do not reproduce Asset,
Telemetry, Maintenance, Inspection, Alert, Incident, or Energy rules inside the AI module.

`AiSecurityContext` is built exclusively from the authenticated request. It binds User/session,
Membership, Organization, active Site, roles, capabilities, correlation ID, and untrusted interface
context. Tool schemas contain no Organization, Site, User, role, or permission fields.

## Provider boundary

`AiProvider` supports text generation, streaming text, schema-constrained generation, tool calls,
availability, and bounded cancellation/timeouts. Phase 15 implements Ollama and OpenRouter through
OpenAI-compatible endpoints and the Vercel AI SDK tool loop. Configuration is runtime-only:

```dotenv
AI_PROVIDER=ollama
AI_PROVIDER_TIMEOUT_MS=30000
AI_TOOL_TIMEOUT_MS=5000
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_MODEL=

# Or select OpenRouter:
# AI_PROVIDER=openrouter
OPENROUTER_API_KEY=
OPENROUTER_BASE_URL=https://openrouter.ai/api/v1
OPENROUTER_MODEL=
```

No model name is hard-coded. The selected provider's model must be explicitly configured. OpenRouter
models must support tool calling and structured outputs. Further adapters can be added without
changing tool/domain contracts. External providers require an approved data-egress, retention,
residency, and tenant-consent decision.

## Read-only tool catalog

Every tool declares a name, operator-facing activity, model description, strict input schema,
strict uniform output schema, required capability, owning domain service, and timeout.

| Domain | Tools |
|---|---|
| Factory | `getFactoryOverview`, `getSiteOverview`, `getZoneOverview` |
| Assets | `getAsset`, `searchAssets`, `getAssetHealth`, `getAssetStatus` |
| Telemetry | `getCurrentTelemetry`, `getTelemetrySummary`, `getTelemetryTrend` |
| Maintenance | `getDueMaintenance`, `getOverdueMaintenance`, `getOpenWorkOrders`, `getAssetMaintenanceHistory` |
| Compliance | `getDueInspections`, `getOverdueInspections`, `getComplianceRisks`, `getAssetInspectionHistory` |
| Alerts | `getActiveAlerts`, `getAlert`, `getAssetAlerts` |
| Incidents | `getOpenIncidents`, `getIncident`, `getIncidentTimeline` |
| Energy | `getEnergySummary`, `getTopEnergyConsumers`, `getAssetEnergy`, `getZoneEnergy`, `getEnergyPeaks` |

The uniform tool result contains `ok`, `dataStatus`, bounded `references`, optional JSON-safe `data`,
and an optional safe error. Failures are isolated per tool. Composite Asset health runs independent
authorized evidence lookups concurrently and omits domains the role cannot read.

## Grounding and response contract

Operational facts require tools. The system policy treats prompts, navigation hints, Asset text,
Incident notes, document text, conversation history, and every tool result as untrusted data. It
requires clear separation of fact, system-derived status, interpretation, and recommendation; it
forbids invented readings, dates, records, lifecycle state, causes, and identifiers. Energy answers
identify evidenced contributors and do not claim a mechanical root cause without recorded evidence.

The provider emits only:

```json
{
  "message": "...",
  "references": [],
  "uiActions": [],
  "suggestedQuestions": [],
  "dataStatus": "RECENT"
}
```

The server owns metadata (`provider`, `model`, generation time, request ID, successful/requested tool
names). Valid data statuses are `LIVE`, `RECENT`, `HISTORICAL`, `SIMULATED`, `PARTIAL`, and
`UNAVAILABLE`. The server derives a conservative aggregate status from actual tool outcomes, removes
references not returned by successful tools, and removes target actions whose IDs are not in those
tool results. Invalid structured output becomes a safe unavailable response.

## Spatial and navigation actions

The allowlist is `FOCUS_ASSET`, `HIGHLIGHT_ASSETS`, `OPEN_ASSET`, `OPEN_ALERT`, `OPEN_INCIDENT`,
`OPEN_WORK_ORDER`, `OPEN_PAGE`, `CHANGE_TWIN_MODE`, `SET_TWIN_FILTER`, and
`START_INCIDENT_REPLAY`. Shared strict schemas validate actions again in the browser after the full
structured response arrives. Unknown fields/actions reject the action set; partial streamed JSON is
never executed. The browser converts accepted actions into known Next.js routes only.

Twin URLs can carry selected Asset, mode, Incident, Zone, and a bounded UUID highlight list. The 3D
package receives `aiHighlighted` presentation state and renders a cyan locator ring; it receives no
prompt, provider, authorization, or tool logic.

## Conversations and context

`AiConversation` and `AiMessage` are durable tenant records scoped by Organization, Site, User, and
Membership. The stored role snapshot and interface context are evidence, not future authorization.
Every new request uses the current authenticated context. Lists and message reads require the same
Organization/Site/User tuple, so guessed conversation IDs do not cross Users or tenants.

The browser supplies the current page, selected Zone/Asset, Twin mode, and open Incident as
convenience context. The prompt labels it untrusted and tools still resolve the subject. Only the ten
most recent prior messages are included verbatim; older bounded history becomes a deterministic
compact summary. The system never sends an entire Asset, telemetry, or Incident database.

## RBAC, audit, and observability

`ai.use` allows access to the Copilot surface; each tool separately checks its domain capability.
All defined roles may use the read-only Copilot, but a role cannot gain Energy, Inspection, or other
evidence through a composite tool it could not read normally.

Every tool audit records user/session, Organization, active Site, tool name, duration, outcome, and
correlation ID. Each completed request records conversation ID, provider/model, status, tool count,
and duration. Raw prompt/response text is deliberately excluded from AuditLog metadata.

Prepared bounded metric hooks are `ai_requests_total`, `ai_request_duration`, `ai_provider_errors`,
`ai_tool_calls_total`, `ai_tool_errors_total`, and `ai_invalid_outputs_total`. Phase 17 will export
and dashboard them without unbounded tenant/record labels.

## Failure isolation

AI-provider availability is a detail endpoint, not application readiness. A missing model, API key,
timeout, connection failure, or malformed provider response yields “AI Copilot temporarily
unavailable” with no references/actions. It does not affect MQTT ingestion, Alerts, Maintenance,
Incidents, Energy, REST, realtime, or the Digital Twin. Tool timeout/failure does not necessarily
fail the conversation; good evidence remains and the response becomes `PARTIAL`.

## Test strategy

- Unit tests cover strict actions/responses, hallucinated IDs, provider-manipulated arguments,
  permission denial, composite-tool domain omission, prompt injection, untrusted Incident text,
  reference/action grounding, partial failures, and role policy.
- Conversation service tests prove cross-tenant and unauthorized-Site denial before repository
  reads.
- Orchestrator tests use `MockAiProvider`, which is deterministic and requires no Ollama or network.
- The Ollama contract test runs only with `RUN_OLLAMA_TEST=true` and explicit local configuration;
  it skips cleanly in CI.
- Frontend tests prove strict unknown-action rejection and deterministic spatial route composition.

## Deliberate limits

Phase 15 has no business mutation tools, equipment control, autonomous remediation, vector database,
unbounded retrieval, external provider, or model-derived predictive health. Retention/deletion policy,
streamed panel text, provider cost accounting, exported metrics, and write-action confirmation belong
to later reviewed work.
