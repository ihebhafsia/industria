# Container images

Application Dockerfiles are deferred until the Deployment phase. The root `compose.yaml` currently
owns development dependencies only so application hot reload remains fast on the host.

Development images are pinned by readable tag and pulled manifest digest. Update them deliberately
after release-note, compatibility, and vulnerability review. Image scanning and minimal application
runtime images remain required before a pilot deployment.

PostgreSQL initializes the main `industria` database from Compose variables and creates a separate
`industria_test` database from `postgres/init-databases.sql` on first volume creation. The integration
suite must never target the development or production database. Initialization scripts do not rerun
for an existing data volume; create the test database once or recreate only a disposable local volume
when upgrading a pre-Phase-3 workspace.
