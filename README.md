# Pharma DT Platform

Stateful Digital-Twin Platform for Pharmaceutical Traceability

A full-stack platform that creates and manages digital twins of pharmaceutical medicine packs throughout their entire supply-chain lifecycle — from manufacturing to patient delivery. Every state transition, custody transfer, and IoT telemetry reading is recorded in a tamper-evident, HMAC-SHA-256 hash-chained audit trail.

- [Pharma DT Platform](#pharma-dt-platform)
  - [1. What This Platform Does](#1-what-this-platform-does)
  - [2. Current Architecture](#2-current-architecture)
  - [3. Tech Stack](#3-tech-stack)
    - [Backend](#backend)
    - [Frontend](#frontend)
    - [Messaging / Integration](#messaging--integration)
  - [4. Authentication and RBAC (As Implemented)](#4-authentication-and-rbac-as-implemented)
  - [5. API Overview](#5-api-overview)
    - [Public endpoints](#public-endpoints)
    - [Protected endpoint groups](#protected-endpoint-groups)
  - [6. Gateway and Telemetry Model](#6-gateway-and-telemetry-model)
    - [Gateway lifecycle](#gateway-lifecycle)
    - [Signature format](#signature-format)
    - [Automated quality enforcement](#automated-quality-enforcement)
  - [7. Audit Trail Integrity](#7-audit-trail-integrity)
  - [8. Security Status](#8-security-status)
  - [9. Environment Configuration](#9-environment-configuration)
  - [10. Running the Platform](#10-running-the-platform)
    - [Docker (recommended)](#docker-recommended)
  - [11. Tests](#11-tests)
  - [12. Frontend Scope (Current)](#12-frontend-scope-current)
  - [13. Known Documentation-Sensitive Caveats](#13-known-documentation-sensitive-caveats)
  - [14. Documentation Files](#14-documentation-files)


## 1. What This Platform Does

The platform tracks medicine packs across a strict lifecycle:

- `MANUFACTURED -> DISTRIBUTION -> WAREHOUSE -> PHARMACY -> PATIENT`
- `INVALIDATED` can be reached from non-terminal states

Each pack is represented as a digital twin in MongoDB. State changes, custody actions, recall operations, and telemetry events are appended to an HMAC-SHA-256 hash chain (`AuditLog`) for tamper evidence.

## 2. Current Architecture

The deployment runs five services on the internal Docker network (`pharma-internal`):

| Service | Container | Purpose |
|---|---|---|
| MongoDB | `pharma-dt-mongo` | Persistent storage (app user + auth) |
| API | `pharma-dt-api` | Express + TypeScript backend |
| Mosquitto | `pharma-dt-mosquitto` | MQTT broker with password auth + ACL |
| Node-RED | `pharma-dt-nodered` | MQTT-to-REST bridge |
| Frontend | `pharma-dt-frontend` | React SPA served by `nginx-unprivileged` |

## 3. Tech Stack

### Backend

- Node.js 20
- TypeScript 5.9
- Express 4.21
- Mongoose 8.7
- Zod 3.23
- JWT (`jsonwebtoken` 9, HS256 pinned)
- `bcryptjs` 3
- `helmet`, `express-rate-limit`, `express-mongo-sanitize`

### Frontend

- React 19
- Vite 7
- Tailwind CSS 4
- TanStack Query 5
- React Router 7
- React Hook Form + Zod
- Leaflet + Recharts

### Messaging / Integration

- Eclipse Mosquitto 2
- Node-RED 4

## 4. Authentication and RBAC (As Implemented)

Roles:

- `MANUFACTURER`
- `LOGISTICS`
- `PHARMACY`
- `REGULATOR`

Auth details:

- JWT bearer tokens (`HS256` algorithm pinned)
- Default expiry: `1h` (`JWT_EXPIRES_IN`)
- Password hashing: `bcryptjs` with 10 rounds
- Registration stores participant `status` (`PENDING|APPROVED|REJECTED`)

Important implementation note:

- Registration status is currently informational in API responses.
- Login currently issues a token regardless of status.
- Auth middleware validates token signature/expiry but does not check participant status in DB.

## 5. API Overview

> [!NOTE]
> Check the API documentation http://localhost:3000/api/docs/#/

### Public endpoints

- `GET /health`
- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/custody/:productID` (public custody status endpoint)

### Protected endpoint groups

- `POST /api/medicine/init` (`MANUFACTURER`)
- `PUT /api/custody/transfer` (`MANUFACTURER`, `LOGISTICS`)
- `PUT /api/custody/receive-at-pharmacy` (`PHARMACY`)
- `PUT /api/custody/deliver-to-patient` (`PHARMACY`)
- `POST /api/custody/dispense` (`PHARMACY`)
- `PUT /api/telemetry/update` (`MANUFACTURER`, `LOGISTICS`)
- `PUT /api/recall/invalidate` (`REGULATOR`, `MANUFACTURER`)
- `PUT /api/recall/batch` (`REGULATOR`, `MANUFACTURER`)
- `GET /api/query/provenance/:productID` (any authenticated role; org-scoped unless regulator)
- `/api/gateways/*` lifecycle endpoints

OpenAPI:

- `GET /api/docs.json`
- `GET /api/docs`

## 6. Gateway and Telemetry Model

Current model is gateway-centric (not dual entity countersigning).

### Gateway lifecycle

- Register: `POST /api/gateways/register`
- Activate: `PUT /api/gateways/activate`
- Suspend: `PUT /api/gateways/suspend`
- Revoke: `PUT /api/gateways/revoke`
- Rotate key: `PUT /api/gateways/rotate-key`
- List/get: `GET /api/gateways`, `GET /api/gateways/:deviceID`

Gateway states:

- `REGISTERED`
- `ACTIVE`
- `SUSPENDED`
- `REVOKED` (terminal)

### Signature format

Optional signature fields on telemetry (`all-or-nothing`):

- `signedPayload`
- `gatewaySignature`
- `gatewayAlgorithm` (`Ed25519` or `ECDSA-P256`)

When signatures are present:

- `sequenceNumber` is required
- must be strictly increasing (`> lastSequenceNumber`)
- algorithm must match gateway registered algorithm
- API verifies signature using registered gateway public key

When signatures are absent:

- telemetry is accepted unless `REQUIRE_TELEMETRY_SIGNATURES=true`

### Automated quality enforcement

On threshold breach:

- violation record appended
- medicine auto-transitions to `INVALIDATED`
- audit event recorded with violation payload
- Node-RED publishes MQTT alert (`pharma/alerts/{productID}`)

## 7. Audit Trail Integrity

Every business action appends an entry to `AuditLog`:

- `previousHash` = prior entry hash (or 64 zeros for genesis)
- `currentHash` = `HMAC-SHA-256(entryData + previousHash + timestamp, AUDIT_HMAC_KEY)`

`GET /api/query/provenance/:productID` returns:

- `medicine`
- `auditTrail`
- `chainIntegrity` (`{ valid: boolean, brokenAt?: number }`)

## 8. Security Status

From `doc/SECURITY-AUDIT.md` (current official audit document):

- 37 findings total
- 35 resolved
- 2 remaining infra-level items:
  - H7: end-to-end TLS deployment
  - M6: MQTTS deployment

Implemented hardening in code/config includes:

- Helmet headers
- CORS allowlist via env
- Mongo operator sanitization
- request size cap (`1mb`)
- rate limits (`general/auth/telemetry`)
- JWT HS256 pinning
- schema-level password hash protection (`select: false`)
- non-root API and unprivileged Nginx frontend image

## 9. Environment Configuration

Use:

```bash
cp .env.example .env
```

Key variables:

- `JWT_SECRET` (required, min 32 chars in non-test)
- `AUDIT_HMAC_KEY` (required in non-test)
- `ALLOWED_ORIGINS`
- `REQUIRE_TELEMETRY_SIGNATURES`
- `MONGO_*`, `MQTT_*`, `NODERED_*`

## 10. Running the Platform

### Docker (recommended)

```bash
docker compose up -d --build
docker compose ps
```

Endpoints:

- Frontend: `http://localhost:8080`
- API: `http://localhost:3000`
- Node-RED: `http://localhost:1880`
- MQTT: `mqtt://localhost:1883`

Reset data:

```bash
docker compose down -v
```

## 11. Tests

Current junit report (`junit.xml`) shows:

- total tests: `119`
- failures: `0`

Suites in report:

- Lifecycle/integration suite: `55`
- Auth suite: `11`
- AuditService suite: `6`
- CryptoService suite: `14`
- StateMachine suite: `33`

Run tests:

```bash
npm test
npm run test:watch
```

## 12. Frontend Scope (Current)

The React app currently includes routes/pages for:

- auth (`/login`, `/register`)
- dashboard
- medicine list/new/detail
- transfer, receive, deliver, dispense
- telemetry
- recall
- provenance detail
- gateways list/register
- public custody status (`/custody-status`)

## 13. Known Documentation-Sensitive Caveats

These are implementation realities to keep in mind when reading older docs:

- Participant approval is stored but not enforced in login/auth middleware.
- `GET /api/custody/:productID` is public in routing.
- Node-RED flow caches JWT for 23h (comment assumes 24h token), while API default token TTL is now 1h.

## 14. Documentation Files

Current docs set in this repository:

- `README-NEW.md` (this file)
- `doc/SPECIFICATIONS.md` (includes more detailed information)
- `doc/SECURITY-AUDIT.md` (includes security related information of the platform)
