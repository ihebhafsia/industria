# INDUSTRIA Energy Intelligence

Phase 14 turns qualified `POWER` telemetry into explainable demand and consumption insight. It is
analytics only: INDUSTRIA does not claim billing-grade metering, calculate tariffs or carbon, issue
optimization recommendations, or control equipment.

## Measurement semantics

- **Power** is an instantaneous rate in canonical kilowatts (`kW`). Current demand uses only the
  latest non-stale, non-`BAD` value from an active power Sensor.
- **Energy** is a quantity in kilowatt-hours (`kWh`). It is calculated by trapezoidal integration of
  power over source time: `kWh = integral(kW dt) / 3600`.
- Readings are sorted by source timestamp. Duplicate timestamps retain the best-quality point.
  Out-of-order but accepted readings enqueue the affected 15-minute bucket for reconciliation.
- `BAD`, null, non-finite, and negative power cannot contribute. `UNCERTAIN` may contribute but
  remains visible in aggregate quality.
- The maximum bridged interval is five minutes. A longer or invalid span is unknown and contributes
  neither energy nor covered seconds; it is never silently interpolated.

This distinction is preserved in API names, UI labels, charts, tests, and Twin units. A `kW` reading
is never displayed as `kWh`.

## Aggregation

`EnergyAggregate` stores one Asset rollup for `QUARTER_HOUR`, `HOUR`, `DAY`, or `MONTH`. It contains
energy, average and maximum power, sample/quality/gap counts, covered/expected seconds, coverage
ratio, and calculation time. Site, Zone, and Asset totals are derived from these Asset rows.

Quarter-hour and hour boundaries are UTC-aligned. Day and month boundaries use the Site IANA
timezone and therefore preserve 23-hour and 25-hour daylight-saving days. Parent rollups are built
from quarter-hour rows. The aggregation worker coalesces accepted power events, serializes an Asset/
bucket update with a PostgreSQL advisory lock, and periodically reconciles the current and previous
quarter. Historical reads are bounded to 2,000 returned buckets and 366 days.

Quality is:

- `GOOD`: at least 90% covered and no uncertain/BAD samples;
- `PARTIAL`: at least 50% covered, or uncertainty/BAD evidence is present;
- `INSUFFICIENT`: below 50% covered.

Coverage metadata accompanies totals so an operator can distinguish measured quantity from unknown
time. Aggregates are derived and rebuildable; PostgreSQL raw telemetry remains authoritative.

## Baseline

The transparent baseline is the arithmetic mean of up to four previous same-weekday Site-local day
periods with at least 50% coverage. Responses include actual, baseline, difference, percentage, and
comparable-period count. No machine-learning model, weather adjustment, production normalization,
or hidden estimate exists in Phase 14.

## API and authorization

All endpoints are under
`/api/v1/organizations/{organizationId}/sites/{siteId}/energy` and require `energy.read` plus normal
Organization/Site scope. Available resources are `summary`, `current-demand`, `timeline`, `by-zone`,
`by-asset`, `top-consumers`, `peaks`, `baseline`, and `twin-summary`. Range endpoints accept Site,
Zone, Asset, date, and interval filters as appropriate.

Every product role receives read-only energy access. Phase 14 adds no energy mutation or policy
management permission. Composite database foreign keys and service-level scope resolution prevent
cross-tenant or cross-Site reads.

## Realtime and UI

Historical charts always use REST aggregates. Current demand starts from the REST snapshot and may
be replaced by usable `asset.telemetry.updated` power values from the existing authenticated Site
subscription. Disconnect, stale, and invalid states remain visible; WebSocket data never becomes a
second source of historical truth.

The Energy workspace provides Site KPIs, demand and energy trends, Zone allocation, top consumers,
peak periods, coverage warnings, filters, and an Asset detail panel. ENERGY Twin mode supports
`CURRENT_POWER`, `ENERGY_TODAY`, and `ENERGY_MONTH`, colors Zones and Assets by relative Site
intensity, and renders proportional bars, halos, labels, a legend, keyboard Asset browser, focus,
and the normal REST-backed detail drawer. Three.js remains presentation-only.

## Demo and operations

The development seed creates 29 days of deterministic five-minute power history for M01, M02, C01,
HVAC01, and E01, including sparse gaps and uncertain samples. It builds all four rollup levels and a
C01 sustained-power AlertRule at 30 kW for 120 seconds. The seed is idempotent and does not reset
unrelated counters.

The simulator's C01 `ENERGY_SPIKE` scenario rises gradually from roughly 12–18 kW to 30–40 kW. Run:

```bash
pnpm simulator scenario C01 energy-spike
```

The next authorized phase is Phase 15, the Industrial AI Copilot. Phase 14 contains no AI code.
