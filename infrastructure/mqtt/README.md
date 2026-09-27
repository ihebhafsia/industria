# Local MQTT

Docker Compose starts Eclipse Mosquitto with anonymous access disabled. At startup it generates two
development-only users from environment values:

- simulator: write-only access to `industria/v1/+/+/+/+`;
- backend: read-only access to the telemetry namespace and broker health information.

The Phase 10 simulator publishes MQTT v5 QoS 1 messages with `retain=false` through the write-only
identity. No command/control namespace exists. Run the real-broker contract check with
`pnpm --filter @industria/simulator test:integration`.

The generated password and ACL files exist only inside the container. Production requires TLS,
unique per-publisher identities, narrower Organization/Site ACLs, and credential rotation as defined
in `docs/SECURITY.md` and `docs/IOT.md`.
