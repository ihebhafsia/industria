# Incident Digital Twin Replay

## Contract

Replay reconstructs a historical projection at timestamp `T`; it does not persist per-second
snapshots. The API returns a bounded, typed package containing Incident identity, linked Asset
baselines, Alert intervals, Incident events, downsampled telemetry series, and navigable markers.
The default window is 15 minutes before Incident start through 5 minutes after resolution (or now
for an unresolved Incident). Clients may request another ordered window up to seven days and 20–500
points per Sensor series.

For each Sensor, the query includes the most recent point before the requested window as a baseline,
then samples points within the window while preserving first and final evidence. Tenant,
Organization, Site, and linked-Asset predicates are applied before sampling.

## Reconstruction

At `T`, the pure reducer:

1. starts from linked Asset baselines;
2. applies the latest telemetry point at or before `T` per Sensor;
3. applies machine-state telemetry to the replay-only Asset operational projection;
4. applies Incident status-change events effective at or before `T`;
5. selects Alerts whose trigger/resolution interval contains `T`.

The browser creates a fresh `ReplayTwinState`. It never writes into the bounded live telemetry store
(`LiveTwinState`), the registry Asset, Alert, Incident, or Work Order. Leaving Replay discards the
projection.

## User experience and safety

`REPLAY` mode always shows a strong `REPLAY — NOT LIVE` banner. The controls provide play/pause,
restart, continuous scrub, marker jump, and 0.5×/1×/2×/4× speed. The camera remains fully
user-controlled. `Follow Incident` is explicit and off by default; when enabled, the camera follows
the latest effective marker's Asset.

Live mutation surfaces are not rendered in Replay. INCIDENT mode is separate: it highlights the
primary Asset most strongly, emphasizes other linked Assets, and dims unrelated equipment without
altering database status.

## Markers and ordering

Markers originate from real Incident events, Alert triggers, Work Order creation, mitigation,
resolution, and machine-state telemetry. They use `effectiveAt` for the historical position and
retain `recordedAt` in the source event for audit interpretation. Ordering is effective time,
recorded time, then stable ID.

## Limits and hardening

Replay is an operational reconstruction, not forensic proof of every unrecorded physical state.
Retention must preserve evidence referenced by Incidents before raw telemetry partitions expire.
Measured production volume may justify persisted rollups, but not request-time unbounded scans or a
per-second snapshot table.
