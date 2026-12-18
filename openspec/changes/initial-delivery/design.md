# Design

## Context

The repository is empty except for the OpenSpec artifacts: the system is built from scratch (see `proposal.md` - Why). The architecture reference delivered during intake fixes the domain model (an 8-entity relational contract) and the three internal roles, but leaves the implementation stack open, and the estimated complexity is low with a 4-week prototype horizon.

Constraints that shape this design:

- The schema contract entity/field names are non-negotiable; the data model is defined in `specs/reclamo-modelo-datos/spec.md`.
- The delivery environment has **no Docker daemon**: the application and its test suite must run and be verifiable without `docker build` / `docker compose up`.
- The public form is anonymous; the internal application is authenticated with three roles.
- Volume is low (≈50 complaints/day), so the prototype favours a single monolith over distributed services.

## Goals / Non-Goals

**Goals:**

- One deployable monolith (API + server-rendered HTML) that satisfies every requirement in `specs/`.
- A persistence layer that speaks plain SQL against PostgreSQL and can be exercised in tests without a Docker daemon.
- Mail sending isolated behind an interface so the SMTP server is swappable (Amazon SES in production, in-memory capture in tests).
- A scheduled SLA scanner invocable both as a cron job and as a plain function, so the 36-hour alert is testable.
- Explicit role-based sanitization applied at the API serialization boundary, so contact data never leaks to the manager role.

**Non-Goals:**

- Cloud infrastructure provisioning (AWS RDS/SES/S3 accounts, budgets) - out of the prototype's scope; integrations are behind interfaces.
- Shopify order validation: the prototype stores `numero_pedido` as free text, no external order lookup (deferred integration).
- Evidence attachments (up to 3 images per complaint, S3 lifecycle): not requested by the user, deferred.
- Multi-tenant stores, i18n, and advanced reporting (pivot charts, custom fields).
- Native mobile apps: the mobile experience is the responsive web interface.

## Decisions

### D1 - Stack: Node.js + Express + PostgreSQL, server-rendered HTML

**Decision.** The application is a Node.js 20 monolith on Express 4, with PostgreSQL 16 as the database and EJS templates rendered on the server, plus a small vanilla CSS layer.

**Rationale.** The requirement is a "sencilla" web application with a public form, a small internal inbox and a dashboard; server-rendered pages satisfy it with the least moving parts, avoid a separate frontend build chain, and keep the 4-week prototype realistic. Express is a mature, framework-light choice that makes the public/internal endpoint split explicit.

**Alternatives considered.** Django (would require choosing between DRF and server-rendered views, slower to iterate); FastAPI + React SPA (adds a build pipeline and an API/frontend contract to maintain, disproportionate for the volume and timeline); Rails (heavy for this scope).

### D2 - Modular monolith with explicit service and repository layers

**Decision.** `routes/` -> `services/` -> `repositories/` -> `db/`. Routes handle HTTP concerns, services hold the business rules (state machine, SLA math, notification decisions, report metrics), repositories own the SQL.

**Rationale.** The business rules (transitions, SLA windows, sanitization) are exactly what the QA plan verifies; isolating them in pure functions makes them unit-testable without HTTP and keeps the SQL in one place per aggregate. The monolith is modular so a module can be extracted later if volume grows.

**Alternatives considered.** Direct route handlers with inline SQL (fastest to write, but untestable business rules and duplicated query logic); a full ORM (Prisma/TypeORM) - adds a codegen step and hides the exact SQL that must match the fixed schema contract, so plain `pg` with parameterized SQL is used instead.

### D3 - Database access through a single injectable `query` adapter

**Decision.** `src/db/pool.js` exposes a `query(sql, params)` function backed by `pg.Pool` in production; `src/db/adapter-pgmem.js` provides the same interface over the in-memory `pg-mem` engine for tests. The application factory (`createApp({ db, mailer, clock })`) receives those dependencies explicitly.

**Rationale.** This is what makes the suite runnable in an environment without a Docker daemon: the very same repository code runs against `pg-mem` in tests and against PostgreSQL in the container. Depending on the adapter (not on the process) also keeps the repositories free of environment conditionals.

**Alternatives considered.** Running a real PostgreSQL in CI (needs the Docker daemon that the delivery environment does not have); mocking the repositories per test (tests then assert mocks instead of behavior, and the SQL itself is never exercised).

### D4 - Schema and migrations as plain SQL

**Decision.** `src/db/schema.sql` contains the DDL of the 8 contract tables with their exact names, plus the seed rows for `ROL` and `CANAL_ORIGEN`. `src/db/migrate.js` applies it idempotently at startup.

**Rationale.** The schema contract is explicit about names; plain SQL keeps the mapping auditable and lets the same file seed roles/channels in both PostgreSQL and `pg-mem`. For a prototype a single idempotent script is enough; a migration framework (node-pg-migrate) is a later concern.

**Alternatives considered.** ORM-managed schema (hides the contract, adds a toolchain); Liquibase-style XML migrations (heavyweight for 8 tables).

### D5 - Authentication with a JWT cookie and RBAC middleware

**Decision.** `POST /api/auth/login` verifies the password with `bcrypt`, issues a signed JWT in an `httpOnly` cookie with a 30-minute sliding expiry, and `requireAuth` / `requireRole` middleware guard the internal routes. The role name is read from `ROL` on every request.

**Rationale.** The architecture reference asks for JWT plus RBAC and a 30-minute inactivity timeout; a sliding-expiry token in an `httpOnly` cookie delivers both without extra server-side session state. Reading the role from the database on each request keeps permissions authoritative in one place.

**Alternatives considered.** Server-side sessions with `express-session` (stateful, extra store); opaque API tokens without cookies (less convenient for server-rendered pages).

### D6 - Sanitization at the serialization boundary

**Decision.** `src/domain/sanitizacion.js` defines `sanitizeReclamo(reclamo, rol)` which removes `dato_contacto` and `tipo_contacto` unless the role is `Atención al Cliente` or `Jefa de Servicio`. The serializers used by the JSON routes apply it to every complaint they emit.

**Rationale.** Sanitizing on the way out (rather than on the way in) guarantees the rule "the manager never sees contact data in any view" holds for HTML pages, list APIs, detail APIs and the Excel export with a single choke point, which is what TC004/TC023/TC024 verify.

**Alternatives considered.** Column-level SQL exclusion (fragile, must be repeated per query and per view); separate manager-only queries (duplicates logic and is easy to forget in one place).

### D7 - Mail behind a `Mailer` interface with two implementations

**Decision.** `src/services/mailer.js` defines the `Mailer` interface (`send({ to, subject, body })`). `src/services/mailerNodemailer.js` implements it over SMTP; `src/services/mailerMemoria.js` captures messages in memory for tests. The notification decision itself lives in `src/services/notificationService.js`, which returns whether a message must be sent.

**Rationale.** The prototype must not depend on AWS credentials, but production will use Amazon SES; the interface makes the swap a configuration detail. Keeping "should an email be sent?" separate from "how is it delivered?" is what makes TC029 (send only on state change or formal response) directly testable.

**Alternatives considered.** Calling SES directly (unusable in tests and in the prototype); a hosted transactional API (adds an external dependency and its own cost).

### D8 - SLA logic as pure functions plus a scheduled scanner

**Decision.** `src/domain/sla.js` exposes `horasTranscurridas`, `horasRestantes`, `fechaLimite`, `esEscalable` and `generarAlerta` as pure functions over an injectable clock. `src/services/slaScanner.js` uses them to find complaints in `Nuevo`/`En revisión` past 36 hours, persists `ALERTA_PLAZO` rows, sends the internal alert email and serves the in-app notice. `src/server.js` schedules it hourly with `node-cron`.

**Rationale.** SLA behaviour is time-dependent; isolating the clock makes the 36-hour boundary, the 48-hour deadline and the remaining-hours indicator deterministic in tests without sleeping.

**Alternatives considered.** Database-side interval arithmetic (harder to reason about and to test through the API); an external scheduler service (an extra moving part for a prototype).

### D9 - Excel export with `exceljs`, built from a sanitized projection

**Decision.** `src/services/reporteService.js` produces the export rows (code, client name, order number, description, channel, state, dates, assigned executive) with no contact fields, and writes them with `exceljs`.

**Rationale.** Building the export from an explicit projection that simply omits contact columns makes the exclusion structural rather than a deletion step that could be forgotten; it is exactly the guarantee TC004 and TC034 ask for.

**Alternatives considered.** CSV (the requirement names an Excel file); `xlsx`/`sheetjs` (a heavier dependency with a more opaque API).

### D10 - Responsive UI with CSS grid and no JS build chain

**Decision.** `src/public/css/styles.css` implements a single responsive layout (mobile-first, breakpoints for the desktop panel) and `src/views/` holds the EJS templates.

**Rationale.** TC006/TC038 ask for an interface that works on phones and on the desktop panel; a mobile-first stylesheet satisfies it with no frontend toolchain, which matters for the 4-week timeline and for the container image size.

**Alternatives considered.** Tailwind via CDN (no build step but a runtime dependency and less control); a SPA framework (unnecessary complexity for 6 screens).

### D11 - Containerization: root `Dockerfile` + root `docker-compose.yml`

**Decision.** `Dockerfile` (multi-stage: install production dependencies, copy source, run migrations, start `node src/server.js`, expose port 3000) and `docker-compose.yml` (services `app` and `postgres`, `app` built from the root Dockerfile with `DATABASE_URL`/`PG*` variables pointing at `postgres`, port 3000 published).

**Rationale.** The project is delivered containerized (see `specs/aplicacion-contenedor/spec.md`). The compose file includes a development SMTP server (`maildev`) so the notification flow is observable without AWS. Because the delivery environment has no Docker daemon, these files are verified statically (compose YAML parses; every `COPY` source exists) and are never built in this change's verification steps.

**Alternatives considered.** Kubernetes manifests (no value at this volume); rootless Podman compose (same file, but the environment has no container runtime at all).

## Risks / Trade-offs

- **`pg-mem` is not PostgreSQL.** → The adapter implements only the SQL subset used by the repositories (no exotic joins, no `FOR UPDATE` beyond a plain `SELECT ... FOR UPDATE` used in the unique-code allocation). The schema is applied to a real PostgreSQL in the container, and the repository SQL is kept portable; the risk is limited to engine-specific SQL features slipping into the repositories, which the "no exotic SQL" rule prevents.
- **Unique code `RC-0001` under concurrency.** → The code is allocated inside a transaction with `SELECT ... FOR UPDATE` on the last row; a serializable retry is the fallback if two registrations collide.
- **JWT sliding expiry** means the token is refreshed on every request, so a stolen cookie stays valid until 30 minutes of true inactivity. → The cookie is `httpOnly` + `SameSite=Lax`, and the timeout is enforced server-side on every request.
- **Polling-free SLA scanning** means an alert can appear up to one hour late if the hourly cron drifts. → The scanner is also invokable manually, and the in-app remaining-hours indicator is computed live at read time, so the operative information never depends on the cron.
- **Excel export loads the range into memory.** → At ≈50 complaints/day and a default range of one month this is at most a few thousand rows; the query is still bounded by the selected range.
- **EJS templates mean HTML is produced on the server**, so the responsive behaviour cannot be asserted by a headless browser test in this environment. → The views are verified by asserting the rendered markup (viewport meta, presence of the required fields and controls) and by the static responsive CSS; visual validation of the mockups is a stakeholder activity tracked in the tasks.
- **The prototype ships without an order-integration or attachment storage**, so `numero_pedido` is unverified free text. → Recorded as an explicit non-goal so the limitation is visible rather than accidental.

## Migration Plan

The system is new, so there is no data migration. The rollout sequence is: provision the database, apply `src/db/schema.sql` through `npm run migrate` (also run automatically on container start), seed the three roles and the three channels, create the first users of each role, then publish the public form URL. Rollback is a redeploy of the previous image; the schema script is additive and idempotent, and no destructive step runs automatically.

## Open Questions

- Which SMTP relay and sending domain will be used in the hosting environment (Amazon SES verification state)? - deferrable, it only changes environment variables of the `Mailer` implementation.
- Should the hourly SLA scan run inside the app container or as an external scheduler (EventBridge)? - deferrable, `slaScanner` is exposed both as a function and as an HTTP-invocable endpoint.
