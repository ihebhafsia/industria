# @industria/types

Transport-neutral contracts that are safe to share across runtimes. Backend entities, repositories,
authorization policy, and mutable domain models do not belong here.

The MQTT v1 telemetry constants and structural contracts are shared by the simulator and future
backend consumer. Runtime trust still requires `@industria/validation` and source authorization.
