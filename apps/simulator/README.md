# INDUSTRIA IoT Simulator

Deterministic, observational MQTT telemetry for the canonical Sousse demo factory. The simulator
publishes only through Mosquitto and never accesses the API, PostgreSQL, Redis, WebSockets, or 3D
state.

From the repository root:

```bash
pnpm simulator status
pnpm simulator start
pnpm simulator scenario C01 overheating
pnpm simulator scenario C01 vibration-degradation
pnpm simulator scenario C01 energy-spike
pnpm simulator scenario C01 normal
```

Run `pnpm simulator help` for clock, speed, seed, interval, and bounded-tick options. Start remains in
the foreground; use a second terminal for `status` or `scenario` and use `Ctrl+C` to stop cleanly.

The six instrumented Assets are `M01`, `M02`, `C01`, `HVAC01`, `T01`, and `E01`. `R01` and `D01`
remain deliberately uninstrumented. Local scenario/runtime state is stored under ignored
`.industria/simulator`; deleting that recoverable directory resets CLI control metadata only.

Normal unit tests do not require a broker. The real-broker test requires the healthy Compose
Mosquitto service and both development identities:

```bash
pnpm --filter @industria/simulator test:integration
```

See `docs/IOT.md` for the authoritative topic/payload contract, profile table, security boundary,
and telemetry handoff. Phase 14's C01 energy spike rises gradually from roughly 12–18 kW to
30–40 kW; qualified integration and rollups are documented in `docs/ENERGY.md`.
