# INDUSTRIA

INDUSTRIA is an intelligent 3D Digital Twin platform for small and medium industrial factories. This
repository currently contains the foundation through Phase 14 Energy Intelligence: secure
tenancy/RBAC, Asset/Twin editing, maintenance, compliance, Rules/Alerts, Incidents/Replay,
deterministic telemetry, authenticated realtime delivery, and qualified energy rollups. Product scope and architecture are defined in
[`docs/PRODUCT.md`](docs/PRODUCT.md) and [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

The canonical one-Site/four-Zone/eight-Asset demo is database-owned and rendered by the
presentation-only 3D package. Sensor observations flow from the simulator through Mosquitto,
PostgreSQL, Redis/Socket.IO, operational workspaces, and the Digital Twin. Energy demand and
consumption are explicitly separated as kW and kWh. AI and predictive maintenance remain later
controlled phases.

## Prerequisites

- Node.js 22 (the exact baseline is in `.nvmrc`)
- pnpm 10 through Corepack
- Docker Desktop or Docker Engine with Compose v2

## Quick start

```bash
git clone <repository-url> industria
cd industria
corepack enable
pnpm install
docker compose up -d
pnpm db:migrate:deploy
pnpm db:seed
pnpm dev
```

The checked-in development defaults make copying `.env.example` optional. Copy it to `.env` only
when you need local overrides. Every value in the example is development-only and must be replaced
outside a local workstation.

If a standard dependency port is already occupied, set the corresponding `*_HOST_PORT` value in
`.env` and update the matching application URL. Compose still uses the standard container ports.

## Local services

| Service       | Address                             | Purpose                                     |
| ------------- | ----------------------------------- | ------------------------------------------- |
| Web           | `http://localhost:3000`             | Authenticated industrial product shell      |
| Web health    | `http://localhost:3000/health`      | Web-process liveness                        |
| API           | `http://localhost:3001`             | NestJS modular monolith and scoped read API |
| API health    | `http://localhost:3001/health`      | Readiness through Prisma/PostgreSQL         |
| API liveness  | `http://localhost:3001/health/live` | Process-only liveness                       |
| PostgreSQL    | `127.0.0.1:5432`                    | Durable application datastore               |
| Redis         | `127.0.0.1:6379`                    | Future distributed limits/realtime fan-out  |
| Mosquitto     | `127.0.0.1:1883`                    | Simulator MQTT telemetry broker             |
| MinIO         | `http://127.0.0.1:9000`             | Local S3-compatible object storage          |
| MinIO console | `http://127.0.0.1:9001`             | Development object-store console            |

The API readiness endpoint returns `503` when PostgreSQL is unavailable. Liveness remains available
so an orchestrator can distinguish a running process from a ready service. Readiness and application
repositories share one Prisma client; there is no second general database access path.

## Workspace

```text
apps/
  web/         Next.js application
  api/         NestJS modular monolith
  simulator/   Deterministic industrial MQTT simulator
packages/
  ui/          owned shadcn-style UI primitives
  types/       transport-neutral shared contracts
  validation/  runtime boundary and environment schemas
  config/      shared TypeScript configuration
  three/       presentation-only 3D scene, interaction, camera, and instrumentation package
infrastructure/
  docker/      containerization guidance
  mqtt/        local Mosquitto configuration
  monitoring/  later observability boundary
```

Shared packages may not import application code. Backend runtimes may not import UI or 3D packages.
Business entities, repositories, authorization, and domain policy stay in the owning NestJS module;
they must not be moved into shared packages.

## Commands

| Command                                   | Action                                                                  |
| ----------------------------------------- | ----------------------------------------------------------------------- |
| `pnpm dev`                                | Build shared dependencies, then run all three app development processes |
| `pnpm build`                              | Run dependency-aware production builds                                  |
| `pnpm lint`                               | Run ESLint across each code workspace                                   |
| `pnpm typecheck`                          | Run strict TypeScript checks                                            |
| `pnpm test`                               | Run the Vitest suites                                                   |
| `pnpm test:integration`                   | Run real PostgreSQL and local-Mosquitto integration tests               |
| `pnpm db:generate`                        | Generate Prisma Client                                                  |
| `pnpm db:validate`                        | Validate the Prisma schema                                              |
| `pnpm db:migrate`                         | Create/apply a development migration                                    |
| `pnpm db:migrate:deploy`                  | Apply checked-in migrations without generating changes                  |
| `pnpm db:seed`                            | Idempotently seed the canonical Sousse demo factory                     |
| `pnpm db:reset`                           | Destructively reset and reseed the selected development database        |
| `pnpm format`                             | Format repository files                                                 |
| `pnpm format:check`                       | Verify formatting without changes                                       |
| `pnpm infra:up`                           | Start local infrastructure                                              |
| `pnpm infra:down`                         | Stop containers while preserving named volumes                          |
| `pnpm infra:check`                        | Validate the Compose model                                              |
| `pnpm simulator status`                   | Show simulator profiles, scenarios, configuration, and runtime state    |
| `pnpm simulator start`                    | Run the MQTT simulator in the foreground                                |
| `pnpm simulator scenario C01 overheating` | Change an instrumented Asset scenario safely                            |

To remove persistent local data intentionally, use `docker compose down --volumes`. This deletes
PostgreSQL, Redis, Mosquitto, and MinIO development volumes and is not part of normal shutdown.

On first PostgreSQL volume initialization, Compose creates both `industria` and the isolated
`industria_test` database. Existing pre-Phase-3 volumes may need `industria_test` created once before
running integration tests. Never point `TEST_DATABASE_URL` at a database containing data to preserve.

## Implemented authenticated platform

The API exposes secure session routes plus tenant/Site-scoped Asset, Twin placement, maintenance,
inspection/compliance, telemetry latest/history, and supporting read/command endpoints under
`/api/v1`. Every route requires its declared permission and server-resolved Membership/Site scope.
Authenticated Socket.IO telemetry subscriptions use the same live session and scope boundary. See
`docs/API.md` for exact contracts.

`pnpm db:seed` creates these development-only users when `NODE_ENV` is not `production`:

- `owner@industria.local`
- `manager@industria.local`
- `technician@industria.local`
- `viewer@industria.local`

Their default local password is `IndustriaDemo!2026` and can be overridden with
`DEMO_USER_PASSWORD`. These credentials are forbidden in production; production seeding creates no
demo identity. Login/refresh/logout requests must send an allowlisted `Origin` header (the local value
is `http://localhost:3000`).

## Environment contracts

Environment values are runtime-validated with Zod. Examples are available at the repository root and
inside each application. Do not commit `.env` files, tokens, production connection strings, private
keys, or reusable broker credentials.

## Development boundaries

- Asset/Twin, maintenance, and inspection commands use optimistic versions, scoped authorization,
  validated transitions, and PostgreSQL-owned truth.
- The web stores access tokens in memory, bootstraps through the rotating HttpOnly refresh cookie,
  and uses TanStack Query for authorized server-state snapshots.
- Overview and Assets use the real scoped API. Unimplemented module routes show honest planned-phase
  empty states rather than synthetic business data.
- The simulator publishes deterministic, explicitly simulated QoS 1 telemetry through Mosquitto.
  The NestJS telemetry module resolves registered Sensors, persists history/latest/projections, then
  performs replaceable Redis/Socket.IO fan-out; the simulator still has no direct data-store access.
- The Twin route renders the small Sousse factory through the presentation-only `@industria/three`
  package using pinned Three.js, React Three Fiber, and Drei dependencies. It consumes authorized
  database Asset transforms, supports selection/focus/deep links, and keeps an accessible Asset
  browser plus REST-backed detail drawer outside the canvas.
- The web health Route Handler does not become a second business backend.
- Docker Compose is for local dependencies; application images and deployment are deferred.

The next phase is **Industrial AI Copilot (Phase 15)**. Read the product/domain/architecture,
Energy, IoT/realtime, security,
database, API, decisions, roadmap, and progress documents before implementation.
