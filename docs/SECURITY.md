# INDUSTRIA Security Architecture

> Status: Phase 12 rule/Alert authorization and isolation implemented (v0.4)  
> Security posture: Organization-isolated industrial decision-support SaaS  
> Last reviewed: 2026-08-20

Security is an architectural property of every module and transport. INDUSTRIA is not a safety controller, but unauthorized asset, maintenance, inspection, telemetry, document, or factory-layout disclosure can still create operational and privacy risk.

## 1. Security objectives

- Authenticate human and machine identities strongly enough for the deployment risk.
- Default-deny every action and data subscription.
- Prevent cross-Organization data access, links, cache leakage, WebSocket delivery, MQTT publication, document access, and AI retrieval.
- Constrain users further by Site when their Membership requires it.
- Preserve accountability for privileged and business-critical actions without logging secrets.
- Treat browser, REST, MQTT, WebSocket, files, GLB models, environment, and later AI output as untrusted boundaries.
- Continue safe operation or fail closed when Redis, PostgreSQL, broker, storage, or an identity provider is degraded.
- Never create an equipment-control path accidentally through MQTT, WebSockets, or AI tools.

## 2. Threat model summary

| Threat | Primary controls |
|---|---|
| Cross-tenant IDOR/query | Organization/Site `AuthContext`, permission policies, scoped repositories, composite tenant foreign keys, negative tests |
| Credential/session theft | Argon2id, short access tokens, rotating opaque refresh tokens, HttpOnly/Secure cookies, CSP, revocation/reuse detection, rate limits |
| Privilege escalation | Explicit permissions, server-owned roles/scope, optimistic concurrency, audit, no mass assignment |
| MQTT topic spoofing | TLS, per-client identity/ACL, immutable topic keys, database mapping cross-check, payload validation/rate limits |
| WebSocket room abuse | Authenticated handshake, server-derived rooms, Site/channel permission, subscription limits, revocation disconnect |
| Malicious file/model | Private quarantine, size/type/hash checks, malware scan, safe conversion/validation, short signed URLs, no executable inline rendering |
| Redis/cache leakage | Tenant-prefixed keys, bounded payloads, access controls, no business truth only in cache, invalidation tests |
| SQL/injection/deserialization | Prisma parameterization, reviewed raw SQL, strict runtime schemas, bounded JSON, output encoding |
| Prompt injection/data exfiltration | Permission-scoped tools, no direct model database/network access, citations, provider policy, output treated as untrusted |
| Sensitive logging/observability | Structured allowlisted fields, redaction, access controls, bounded retention, no raw tokens/payloads/signed URLs |
| Supply-chain compromise | Locked dependencies/images, GitHub Actions checks, scanning, minimal containers, protected branch/environments |

## 3. Authentication architecture

### 3.1 Identity source and application session

The NestJS `auth` module is the application session authority. Phase 4 implements a local
email/password identity adapter while keeping `UserIdentity` separate so OIDC can later replace or
supplement it without changing User, Membership, authorization, or session contracts.

- `User` remains a platform profile.
- `UserIdentity` owns provider subject or local credential metadata separately from the User profile.
- Local passwords use Argon2id with 19 MiB memory, two iterations, parallelism one, and the library's
  unique random salt. Passwords are never recoverable or logged.
- Login identities use a normalized lowercase provider subject with a database uniqueness constraint.
  Email verification, registration, password recovery, OAuth/OIDC, and MFA remain deliberately
  unimplemented; no endpoint may imply those capabilities exist.
- Authentication error responses do not reveal whether an email exists.
- OIDC integration validates issuer, audience, signature, nonce/state/PKCE, callback URI, and provider subject; email alone is not a stable provider identity.

The application session/token behavior is the same regardless of identity adapter.

### 3.2 Access token

- Short-lived HS256 JWT with a 10-minute default and a deployment-provided secret of at least 256
  bits. Production environment validation rejects the documented local secret.
- Contains only stable security claims such as `sub` (User), session ID, issuer/audience, issued/expiry times, and token ID.
- Organization roles/Site scope are absent from the token. Every request verifies that the token's
  server-side `AuthSession` is still active; protected tenant routes then reload the active Membership,
  roles, and Site scopes.
- Stored in browser memory, not `localStorage` or `sessionStorage`.
- Sent as `Authorization: Bearer` for REST and through the protected WebSocket authentication mechanism.

### 3.3 Refresh token strategy

- A refresh token is 384 bits of cryptographically random opaque data.
- Browser receives it only in an `HttpOnly`, `Secure` (deployed), appropriately `SameSite` cookie scoped to the refresh endpoint/domain.
- PostgreSQL stores a fast cryptographic hash of the high-entropy token plus session/family metadata, never the raw token.
- Rotate on every successful refresh. The previous token is invalid immediately.
- Detect reuse of a replaced token and revoke the entire token family/session, emit a security AuditLog, and require login.
- Initial expiry target: 14-day idle timeout and 30-day absolute lifetime; riskier deployments can shorten these.
- Logout and explicit self-session revocation revoke the complete family and clear the current cookie
  where applicable. A disabled User invalidates every access/refresh attempt immediately. Membership
  suspension/revocation removes tenant access on the next request without relying on session claims.
  Administrative user-wide revocation is not exposed yet and is required with user-management APIs.
- Exact allowlisted Origin/Referer checks protect login, refresh, and logout cookie flows; the refresh
  cookie is `HttpOnly`, `SameSite=Strict`, scoped to `/api/v1/auth`, and `Secure` is mandatory in
  production. Ordinary API operations use the bearer token and still enforce allowlisted CORS.
- Users can view and revoke their sessions; administrators can revoke under explicit permission/audit policy.

### 3.4 Login defenses

- Per-route/IP limits use NestJS throttling. A separate bounded, keyed per-identity limiter protects
  login attempts; successful login resets that identity window. Both are in-process for the
  single-instance modular-monolith baseline.
- Generic credential failures and an Argon2id dummy verification path reduce account enumeration and
  obvious timing differences.
- Redis-backed distributed counters are required before horizontally scaling the API. Password
  creation strength and breached-password screening belong to the future registration/recovery flow;
  Phase 4 exposes login only.
- MFA/step-up is a planned security enhancement, especially for OWNER and sensitive audit/member actions; it is not claimed in MVP until implemented/tested.

## 4. Authorization model

### 4.1 Policy flow

Every request/tool/socket subscription follows:

```text
authenticated User
→ active auth session
→ active Membership for route Organization
→ allowed Site scope
→ required permission
→ object relationship/ownership check
→ module invariant and current lifecycle check
```

Controllers declare permissions; a central policy layer evaluates them. Modules may add domain-specific checks such as assigned technician, state transition, or document classification. Role-name `if` statements scattered through services are forbidden.

### 4.2 Initial roles

- `OWNER`: Organization governance and all authorized Sites; not a platform-wide superadmin.
- `PLANT_MANAGER`: broad operational/configuration authority within granted Sites, excluding Organization ownership/membership governance unless separately permitted.
- `MAINTENANCE_MANAGER`: preventive plans, Work Orders, maintenance documents, and related response within granted Sites.
- `TECHNICIAN`: operational read access and execution/update of assigned or permitted Work Orders; no plan/rule/site administration.
- `HSE_COMPLIANCE`: inspection/compliance types, schedules, execution/evidence, findings, and relevant documents within granted Sites.
- `VIEWER`: read-only access to permitted non-sensitive operational views.

A Membership may receive multiple roles if product validation requires it; effective permissions are the union, then reduced by Site scope and object policy. Deny rules and Membership suspension override grants.

### 4.3 Initial permission matrix

`Manage` includes create/update/archive within Site scope; every action is still constrained by lifecycle and object policy.

| Capability | OWNER | PLANT_MANAGER | MAINTENANCE_MANAGER | TECHNICIAN | HSE_COMPLIANCE | VIEWER |
|---|---:|---:|---:|---:|---:|---:|
| Organization settings and Memberships | Manage | — | — | — | — | — |
| Sites, Zones, AssetTypes, Assets, Sensors | Manage | Manage | Read | Read | Read | Read |
| 3D Twin and permitted telemetry | Read/use | Read/use | Read/use | Read/use | Read/use | Read/use |
| Maintenance Plans | Manage | Manage | Manage | Read | Read | Read |
| Work Order planning/assignment | Manage | Manage | Manage | — | Read | Read |
| Execute assigned/permitted Work Orders | Manage | Manage | Manage | Execute | — | — |
| Inspection types/schedules/findings | Manage | Manage | Read | Read | Manage | Read |
| Execute/sign inspection outcome | Manage | Policy | — | Only if explicitly assigned | Manage | — |
| Alert Rules | Manage | Manage | Read | Read | Read | Read |
| Acknowledge/resolve Alerts | Manage | Manage | Policy | Policy | Policy | — |
| Documents | Manage | Manage | Maintenance scope | Work evidence scope | Compliance scope | Read allowed classification |
| AuditLog access | Full sensitive permission | Operational subset | Maintenance subset | Own relevant actions | Compliance subset | — |
| Incident management (V2) | Manage | Manage | Participate | Participate | Participate | Read if allowed |
| Energy analytics (V2) | Read/manage policy | Read/use | Read | Read | Read | Read |
| AI assistant (V2) | Use within own permissions | Same | Same | Same | Same | Read-only tools only |

`Policy` means the exact organization workflow must be confirmed before implementation; no implicit permission is granted.

The implemented Phase 4 permission catalog is:

`organization.read`, `organization.manage`, `site.read`, `site.manage`, `asset.read`,
`asset.create`, `asset.update`, `asset.delete`, `maintenance.read`, `maintenance.execute`,
`maintenance.manage`,
`inspection.read`, `inspection.execute`, `inspection.manage`, `telemetry.read`, `incident.read`, `incident.manage`,
`ai.use`, and `users.manage`.

`OWNER` receives the complete catalog. `PLANT_MANAGER` receives Site/Asset and operational-management
permissions but not Organization or user governance. Specialized managers receive their domain
management permission plus the required read surface. `VIEWER` receives read permissions plus
`ai.use`; the Phase 15 Copilot is read-only and every tool still requires its owning domain permission.

Phase 8 separates maintenance execution from management. Owners, Plant Managers, and Maintenance
Managers receive `maintenance.execute` plus `maintenance.manage`. Technicians receive
`maintenance.execute` but not `maintenance.manage`; application policy further limits them to the
WorkOrders assigned to their active Membership and permits only execution transitions. Planning,
assignment, cancellation, plan creation, runtime-basis entry, and generation remain management
actions. Viewers have `maintenance.read` only. Every assignee is reloaded as an active Membership
with access to the target Site and must independently hold `maintenance.execute`; a Viewer or other
read-only Membership cannot be assigned executable work.

Phase 9 likewise separates inspection execution from management. Owners, Plant Managers, and
HSE/Compliance receive `inspection.execute` plus `inspection.manage`; Viewers remain read-only.
Management creates types/schedules and verifies or rejects evidence. Execution records outcomes and
adds evidence. Every command reloads Organization Membership, Site, Asset, Inspection, and Document
link; a caller-provided tenant/Site/subject identifier is never proof of access.

## 5. Tenant isolation

### 5.1 Organization boundary

- `organizationId` comes from the route/subscription/topic mapping and trusted server context, never from a body field used without comparison.
- Tenant repositories require `TenantContext`; they do not expose unscoped generic reads.
- Tenant tables/link tables carry `organization_id`; composite foreign keys prevent cross-Organization parents/links.
- Inaccessible object IDs normally return `404` to limit enumeration.
- Batch operations validate every item; one authorized parent does not bless arbitrary child IDs.
- Background jobs/outbox events carry immutable Organization scope and reauthorize user-dependent actions when executed.
- Support/operations access is a separate audited platform mechanism, not an OWNER Membership and not designed into normal V1 UI.

### 5.2 Cross-system isolation

- **PostgreSQL:** scoped query plus composite constraints. Row-Level Security is not the V1 baseline; see `DATABASE.md`.
- **Redis:** environment/Organization/Site key namespaces, no unbounded tenant data, access only from backend network.
- **WebSockets:** server-derived Organization/Site/Asset rooms and permission-filtered events.
- **MQTT:** unique client identity, Organization/Site ACL, immutable topic-key mapping, backend cross-check.
- **Object storage:** private buckets/prefixes, opaque keys, per-request authorization and short signed URLs.
- **Observability:** tenant identifiers are minimized/pseudonymized where possible; metrics avoid high-cardinality/secret labels.
- **AI:** tool layer injects AuthContext and returns only authorized records; provider cannot select Organization itself.

### 5.3 Phase 11 telemetry transport controls

- Mosquitto rejects anonymous clients. The local simulator identity is write-only for the telemetry
  namespace and the backend identity is read-only; production still requires TLS, unique per-source
  credentials/certificates, rotation, and narrower Organization/Site ACLs.
- MQTT topic segments and the strict 4 KiB payload are treated as untrusted. The backend resolves all
  four immutable registered keys under one active Sensor chain, checks source kind/ID, measurement,
  canonical unit, timestamp policy, and content identity, and logs only a safe rejection code plus
  topic hash on ordinary failure.
- Socket.IO accepts WebSocket transport only, enforces the configured Origin allowlist and 16 KiB
  inbound limit, and authenticates a short-lived access token against the live User/session at every
  handshake. Tokens are never placed in the URL.
- `telemetry.subscribe` is a strict UUID contract capped at eight Assets. The server reloads
  `telemetry.read`, active Membership, Site scope, and each Asset, derives internal rooms, and returns
  no cross-tenant existence detail. Reconnect repeats authentication and authorization.
- The frontend validates every server event envelope and checks active Organization/Site scope before
  applying it. This is defense in depth; the gateway remains responsible for data isolation.
- Redis keys/channels are environment- and tenant-scoped where data is keyed. Redis is backend-only
  and never stores durable authority or permission evidence.

## 6. Site scoping

- `OWNER` normally has all Sites. Other roles may have `allSites=true` or explicit `MembershipSiteScope` rows.
- `allSites=false` with no rows means no Site access.
- Site scope is checked through the target’s parent chain for Asset, Sensor, Work Order, Inspection, Alert, Document link, Incident, telemetry, Twin manifest, and WebSocket subscription.
- Zone is not an authorization boundary in V1.
- Moving an Asset across Sites is a special audited transfer requiring permission in source and target Site and revalidation of bindings/history; normal edit cannot change it casually.

## 7. Input validation and application safety

- Runtime schemas validate every REST body/query/path, MQTT payload/topic, WebSocket message, environment variable, external provider result, and file metadata.
- Reject unknown writable fields for sensitive DTOs to prevent mass assignment.
- Normalize Unicode/case only according to field rules; preserve display text safely and enforce length/cardinality.
- Validate IDs, same-tenant parent relationships, timestamps/timezones, recurrence bounds, unit compatibility, numeric ranges, finite values, enum/state transitions, and optimistic version.
- Escape output by context. Rich text/Markdown, if introduced, uses a restrictive sanitizer and safe renderer.
- Prisma parameterization is default; raw SQL uses parameters/review and never concatenates untrusted identifiers.
- Expensive filters, time windows, exports, and relation expansions are bounded.
- Error responses exclude stacks, SQL, object keys, broker credentials, and other tenants’ existence.

## 8. Rate limiting and abuse controls

The Phase 4 single-instance API uses bounded in-process counters for ordinary route/IP throttling and
normalized login identity throttling. This is safe for one process but is not a distributed quota.
Before horizontal scaling, replace the storage with Redis counters/token buckets using
environment/route/IP/User/Organization scope as appropriate:

- strict login, refresh, password reset, invitation, upload initiation, signed download, and AI limits;
- ordinary REST read/write limits with lower thresholds for expensive telemetry/history/search endpoints;
- WebSocket connection, authentication, subscription count, room/Sensor cardinality, inbound message rate, and outbound queue limits;
- MQTT broker connection, publish rate, topic, payload, retained/inflight/offline queue quotas per client;
- simulator controls restricted to authorized demo/admin contexts.

Sensitive auth/upload/AI operations fail closed or use a conservative local limiter when Redis is unavailable. Ordinary read paths may use a bounded in-process fallback and emit a degradation alert; business correctness never depends only on rate-limit data. Redis-backed limiter storage and degradation alerts remain a pre-horizontal-scaling obligation.

## 9. Audit logging

Audit events are append-only, optionally Organization-scoped for pre-membership authentication events,
access-restricted, correlated, and written with the business transaction where feasible. Phase 4
persists login success/failure, refresh success/failure/reuse, logout, session revocation, and denied
authorization events. IP addresses, user agents, and attempted login identities are HMAC-hashed; raw
passwords and tokens are never recorded.

Required categories:

- login success/failure, refresh reuse, logout/revocation, password/identity recovery, User disable;
- Membership invitation/activation/suspension/revocation, role/Site-scope changes;
- Site/Zone/Asset/Sensor/scene binding and published-version changes;
- Work Order/plan transitions, assignment, completion/reopen/cancel;
- inspection type/schedule/outcome/finding/document-verification changes;
- AlertRule changes and Alert acknowledge/suppress/resolve/manual creation;
- document upload/finalize/link/download of sensitive classifications;
- simulator control, MQTT mapping/security configuration;
- incident, energy policy, AI tool/mutation proposals when later enabled;
- rejected cross-tenant/privileged attempts when recording does not create a denial-of-service vector.

Audit payloads use allowlisted safe before/after summaries and reason codes. Never record passwords, raw tokens, complete MQTT payloads by default, model prompts containing unnecessary sensitive data, signed URLs, or file bytes.

## 10. WebSocket security

- WSS/TLS in deployed environments and strict allowed Origin.
- Access token verified at handshake; session/Membership/Site/channel permission verified before subscription.
- Client requests semantic subscriptions; server creates room names and filters payload.
- Token expiry/revocation and role/Site-scope changes cause reauth/disconnect/resubscribe.
- Limits on connections, rooms, Sensors, message size/rate, and outbound queue.
- Browser mutations remain REST commands with CSRF/origin and idempotency/concurrency policy.
- Reconnect never assumes old room authorization; it starts a new authorization check.
- No sensitive audit/document contents broadcast to broad Site rooms.

## 11. MQTT security

- Local Mosquitto uses dedicated non-reusable development credentials and private Docker network.
- Pilot uses TLS, no anonymous access, unique client credentials/certificates, narrow publish/subscribe ACL, credential rotation/revocation, and network restriction.
- Backend validates authenticated client identity, topic ownership, active Sensor/source, payload schema, size, rate, unit, timestamp, sequence, and provenance.
- Retained telemetry and V1 control topics are denied.
- Topic keys are opaque/immutable mappings, not display slugs or authorization tokens.
- Repeated mapping conflicts/malformed data generate bounded security signals.

See `IOT.md` for the full ingestion contract.

## 12. Upload and 3D-model security

1. Authorize the intended tenant, Site/Asset/work/inspection subject and file category before upload.
2. Generate a random private object key and short-lived constrained upload URL.
3. Enforce maximum size, allowed extension and detected media type; never trust filename or browser MIME alone.
4. Store as pending/quarantined; compute/verify hash and object metadata.
5. Malware scan documents. Validate/convert GLB/GLTF in a restricted worker: resource limits, no external URI fetches, supported extension allowlist, glTF validation, texture/geometry budgets.
6. Publish only a clean/approved immutable DocumentVersion/SceneVersion.
7. Serve through short-lived signed URLs after each authorization check, with safe `Content-Disposition`, `X-Content-Type-Options`, and no public listing.

The Phase 9 local implementation completes steps 1â€“4 for PDF/JPEG/PNG up to 25 MiB, uses opaque
Organization/Site/Asset object keys, S3-compatible private signed PUT/GET URLs, validates persisted
subject scope, and separates byte availability from human evidence verification. It does **not** yet
perform malware/content scanning or quarantine-to-clean promotion, so uploaded-document handling is
not production-ready and cannot satisfy step 6's clean-publication gate.

HTML/SVG and other active content are denied or forced to safe download unless a secure sanitizer/renderer is explicitly designed. File replacement creates a new version; it does not overwrite evidence silently.

## 13. Secrets management

- Local `.env` values are development-only, gitignored, documented by non-secret examples, and validated at startup.
- Deployed secrets come from the hosting platform/secret manager and are injected at runtime, not baked into Docker images or client bundles.
- Separate values per environment and least-privilege credentials per component.
- Rotate database, Redis, MQTT, object-storage, signing, email, monitoring, and AI-provider credentials with documented overlap/revocation.
- JWT signing keys use appropriate asymmetric or protected symmetric management; key IDs/support rotation without accepting arbitrary algorithms.
- GitHub Actions uses protected environments and short-lived OIDC credentials where supported; no long-lived production keys in repository secrets when avoidable.
- Secret scanning and image/dependency scanning run in CI.

## 14. Browser and HTTP security

- TLS/HSTS in deployed environments.
- Strict Content Security Policy covering scripts, workers, connections, images/models, and frame ancestors; avoid unsafe inline/eval exceptions.
- `X-Content-Type-Options: nosniff`, restrictive `Referrer-Policy`, frame protection via CSP, and a deliberate Permissions Policy.
- Same-origin deployment/proxy preferred. CORS allowlist is explicit; wildcard credentials are forbidden.
- Refresh cookies are Secure/HttpOnly/SameSite; access token stays out of persistent web storage.
- Server and React escape output; any user-provided rich content is sanitized.
- Source maps and error monitoring are private and scrubbed.
- Cache headers prevent private API/document responses from being stored publicly.

## 15. AI permissions and provider security

AI is V2. The architecture exists now so it cannot bypass security later.

- `AIProvider` isolates both Ollama and OpenRouter behind the same bounded tool-orchestration port.
- The model has no direct PostgreSQL, Redis, MQTT, object-storage, shell, or unrestricted network access.
- A server tool registry exposes narrow typed operations. Each call receives the initiating User/session/Membership/Site `AuthContext` and reuses normal module authorization.
- Retrieval is tenant/site scoped before prompt construction. Provider output never selects or expands tenant scope.
- Responses cite inspectable records and label observation, calculation, and inference.
- Mutations are proposed, separately authorized, explicitly confirmed by the user, idempotent, and audited. No equipment-control tool exists.
- Treat prompts, retrieved documents, tool output, and model output as untrusted; defend against prompt injection and data-exfiltration instructions.
- Ollama can remain on a private network and receives minimum necessary data. External provider use requires an approved data-egress/retention/residency policy and Organization configuration/consent.
- Log provider/model/version, tool IDs, safe citation IDs, timings/cost, and outcome; avoid retaining sensitive raw prompts unless policy explicitly allows it.

## 16. Data protection and operational controls

- Classify identity/contact, factory layout, telemetry, documents, incident/inspection evidence, audit, and credentials separately.
- Encrypt transport everywhere deployed; use provider volume/object/database encryption at rest.
- Backups are encrypted, access-restricted, retention-controlled, and restore-tested.
- Data retention/deletion/legal hold is Organization policy; raw telemetry default is provisional and must be approved before a real pilot.
- Production access follows least privilege, named identities, and auditable emergency procedures.
- Error/metrics systems receive minimum necessary tenant/user data and have separate access/retention.
- Security incidents have a runbook for token/key revocation, MQTT client disable, tenant containment, evidence preservation, communication, and recovery before pilot release.

## 17. Security verification gate

Before an MVP pilot:

- tenant/Site/RBAC negative tests pass across REST, WebSocket, MQTT, Redis keys, object URLs, exports, and later AI tools;
- token rotation/reuse/revocation, Membership change, disabled User, and socket disconnect behavior are proven;
- MQTT TLS/ACL/mapping and malformed/duplicate/rate tests pass;
- upload quarantine/scan/authorization and GLB validation paths pass;
- secrets/config/image/dependency scans have no unaccepted critical findings;
- audit coverage and redaction are reviewed;
- backup/restore and key/credential rotation are exercised;
- threat model and residual risks have owners.

## 18. Phase 12 Alert security

Phase 12 adds the capabilities `alert.read`, `alert.acknowledge`, `alert.resolve`,
`alert-rule.read`, and `alert-rule.manage`. Owner has every capability. Plant Manager manages rules
and the full Alert lifecycle; Maintenance Manager acknowledges/resolves and reads rules; Technician
reads and acknowledges; HSE Compliance and Viewer are read-only. The application checks capabilities
centrally and never branches on role names inside Alert controllers/services. Because V1 has no rule
category, HSE does not receive an unenforceable compliance-only rule mutation permission.

Every rule scope and Alert lookup begins with the authenticated Organization and allowed Site set.
Asset/Zone relations use composite Organization/Site keys, and AssetType is constrained to global or
same-Organization definitions. Guessed cross-Organization or unauthorized cross-Site identifiers are
not distinguishable as accessible records. WebSocket Alert delivery reuses server-owned authorized
rooms; clients cannot subscribe to raw Redis channels.

Rule JSON is strict, cardinality/depth bounded, canonical-unit checked, and never executed. Mutation
audit covers rule create/edit/enable/disable/archive and Alert acknowledge/manual resolve without
logging every Sensor evaluation. Alert/outbox payloads omit secrets and full telemetry blobs.
Integration tests prove Viewer mutation denial and cross-tenant REST denial; RBAC unit tests prove the
Technician/manager split.

## 19. Phase 13 Incident and replay security

Phase 13 adds `incident.read`, `incident.respond`, and `incident.manage`. Viewer is read-only;
Technician and HSE can execute response commands; Plant Manager and Owner can manage assignment,
evidence links, creation, and corrective Work Orders. Controllers use capabilities, never role-name
branches.

Every Incident, Alert, Asset, assignee, Work Order, KPI, and replay lookup is resolved through the
authenticated Organization and permitted Site set. Composite foreign keys reject cross-tenant or
cross-Site links even if application validation regresses. Replay is read-only and bounded to linked
Assets, seven days, and at most 500 points per Sensor. Its UI omits live mutation surfaces and shows
an unambiguous non-live warning. Realtime events are Site-scoped invalidation hints without notes,
root-cause narrative, full telemetry, or credentials.

## 20. Phase 14 Energy security

Phase 14 adds only `energy.read`; every defined role receives it because all energy surfaces are
read-only. Organization mismatch returns not found, Site access is resolved from Membership scope,
and optional Zone/Asset filters are authorized before aggregate queries. Composite database keys
reject cross-tenant aggregate relationships.

Range, interval, UUID, limit, and metric inputs are strict and bounded. Current demand excludes
stale/BAD observations. Realtime power still uses the existing authenticated Site/Asset subscription
and cannot widen access. The Energy module exposes calculated operational insight only: no tariff,
billing, optimization command, equipment actuation, or AI tool path exists in Phase 14.

## 21. Phase 15 AI Copilot security

Phase 15 activates `ai.use` for every defined role because the Copilot is read-only. That capability
only opens the Copilot surface: every tool checks its owning domain read capability against the
current server session. Organization, Site, User, roles, and permissions are absent from model tool
arguments. Strict schemas reject provider attempts to inject them.

Conversation reads require the same Organization, Site, and User. Every operational lookup begins
with authenticated tenant/Site scope, and unauthorized records return the same not-found boundary.
Composite tools omit evidence domains the caller cannot read. Prompts, history, interface context,
domain text, and tool results are untrusted data; the system policy and post-generation grounding
validator prevent them from expanding authority. Only allowlisted, fully validated read-only routes
can execute in the browser. Audit metadata excludes conversation content. See [AI.md](AI.md).
