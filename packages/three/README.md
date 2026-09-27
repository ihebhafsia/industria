# @industria/three

Presentation-only Three.js, React Three Fiber, and Drei components for the INDUSTRIA Digital Twin.

The package owns scene rendering, procedural demo geometry, camera behavior, visual-state mapping,
labels, interaction helpers, and renderer instrumentation. It receives plain authorized Asset and
Zone presentation contracts. It does not fetch data, authorize users, own business lifecycles, or
write business state.

The Phase 6 demo uses optimized procedural primitives. Asset position, rotation, and scale arrive
from PostgreSQL through the NestJS REST API and the web adapter. The Zone floor layout is a temporary
procedural scene concern until versioned Zone bindings are implemented. Future GLB assets must use
immutable scene versions and explicit database-owned bindings described in `docs/3D.md`.
