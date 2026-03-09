# Pharma DT Platform

**Stateful Digital-Twin Platform for Pharmaceutical Traceability**

A REST API that creates and manages digital twins of pharmaceutical medicine packs throughout their entire supply-chain lifecycle — from manufacturing to patient delivery. Every state transition, custody transfer, and IoT telemetry reading is recorded in a tamper-evident, SHA-256 hash-chained audit trail.

---

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Tech Stack](#tech-stack)
3. [Project Structure](#project-structure)
4. [Prerequisites](#prerequisites)
5. [Environment Setup](#environment-setup)
6. [Running the Platform](#running-the-platform)
7. [API Reference](#api-reference)
8. [State Machine](#state-machine)
9. [Role-Based Access Control (RBAC)](#role-based-access-control-rbac)
10. [Audit Trail & Hash Chain](#audit-trail--hash-chain)
11. [IoT Integration (MQTT + Node-RED)](#iot-integration-mqtt--node-red)
12. [Data Models](#data-models)
13. [Testing](#testing)
14. [Security Considerations](#security-considerations)
15. [Troubleshooting](#troubleshooting)

---

## Architecture Overview

```
┌──────────────┐       ┌──────────────┐       ┌──────────────┐
│   Clients    │       │   Express    │       │   MongoDB 7  │
│  (curl/UI)   │──────▶│   REST API   │──────▶│  (Mongoose)  │
│              │ HTTPS │  Port 3000   │       │  Port 27017  │
└──────────────┘       └──────┬───────┘       └──────────────┘
                              │  ▲
                  ┌───────────┼──┼─────────┐
                  │           │  │         │
            ┌─────▼────┐ ┌────▼──┴─┐ ┌─────▼────┐
            │  State   │ │  Audit  │ │   RBAC   │
            │ Machine  │ │ Service │ │Middleware│
            │(pure fn) │ │ (SHA256)│ │ (JWT)    │
            └──────────┘ └─────────┘ └──────────┘

┌──────────────┐       ┌──────────────┐       ┌──────────────┐
│ IoT Gateways │       │  Mosquitto   │       │   Node-RED   │
│  (gateway)   │──────▶│  MQTT Broker │──────▶│  Flow Engine │
│              │ MQTT  │  Port 1883   │  sub  │  Port 1880   │
└──────────────┘       └──────────────┘       └──────┬───────┘
                                                     │ HTTP
                                                     ▼
                                              REST API :3000
```

The platform runs five Docker containers on an internal bridge network:

| Container | Image | Purpose |
|---|---|---|
| `pharma-dt-mongo` | `mongo:7` | Persistent storage with authentication |
| `pharma-dt-api` | Custom (multi-stage) | Express API, non-root user |
| `pharma-dt-mosquitto` | `eclipse-mosquitto:2` | MQTT broker with auth + ACLs |
| `pharma-dt-nodered` | `nodered/node-red:4` | IoT flow engine (MQTT → REST bridge) |
| `pharma-dt-frontend` | Custom (nginx) | React SPA (Vite + Tailwind) |

---

## Tech Stack

| Layer | Technology | Version |
|---|---|---|
| Runtime | Node.js | 20 (Alpine) |
| Language | TypeScript | 5.6+ |
| Framework | Express | 4.21 |
| Database | MongoDB | 7 |
| ODM | Mongoose | 8.7 |
| Validation | Zod | 3.23 |
| Authentication | JWT + bcryptjs | jsonwebtoken 9, bcryptjs 3 |
| Testing | Jest + Supertest | Jest 30, Supertest 7 |
| Test DB | mongodb-memory-server | 10 |
| Dev Tooling | tsx (watch mode) | 4.21 |
| MQTT Broker | Eclipse Mosquitto | 2 |
| IoT Flow Engine | Node-RED | 4 |
| Containerisation | Docker + Compose | Multi-stage build |

---

## Project Structure

```
pharma-dt-platform/
├── docker-compose.yml          # Container orchestration (5 services)
├── Dockerfile                  # Multi-stage build (builder → production)
├── mongo-init.js               # Creates app-level MongoDB user on first run
├── bootstrap.sh                # Registers Node-RED service account
├── sensor-simulator.sh         # IoT gateway MQTT simulator
├── package.json
├── tsconfig.json
├── jest.config.js
├── .env                        # Environment variables (DO NOT COMMIT)
├── .env.example                # Safe template with placeholders
├── maual-tests.sh              # Interactive manual test script (bash)
│
├── mosquitto/
│   ├── config/
│   │   ├── mosquitto.conf      # Broker configuration (auth, persistence)
│   │   └── acl                 # Topic-level access control rules
│   └── entrypoint.sh           # Generates password file at startup
│
├── nodered/
│   ├── flows.json              # Node-RED flow definition (MQTT→REST pipeline)
│   ├── settings.js             # Node-RED runtime configuration
│   └── entrypoint.sh           # Injects MQTT credentials at startup
│
└── src/
    ├── app.ts                  # Express app setup, routes, error handling
    ├── server.ts               # Entry point: connectDB() → listen()
    │
    ├── config/
    │   ├── index.ts            # Environment config with requireEnv()
    │   └── db.ts               # Mongoose connection with pool settings
    │
    ├── types/
    │   └── index.ts            # Enums (State, Role, Action, etc.) & interfaces
    │
    ├── models/
    │   ├── MedicinePack.ts     # Digital twin schema (core entity)
    │   ├── Participant.ts      # User accounts with roles
    │   ├── IoTDevice.ts        # IoT device registry
    │   ├── AuditLog.ts         # Hash-chained audit entries
    │   └── index.ts            # Re-exports all models
    │
    ├── services/
    │   ├── StateMachine.ts     # Pure-logic state transitions (zero DB)
    │   └── AuditService.ts     # SHA-256 hash chain: append, verify
    │
    ├── middleware/
    │   ├── auth.ts             # JWT Bearer token verification
    │   └── rbac.ts             # Role-based authorization factory
    │
    ├── validators/
    │   ├── authSchemas.ts      # Register/Login Zod schemas
    │   ├── medicineSchemas.ts  # InitMedicine schema
    │   ├── custodySchemas.ts   # Transfer/Receive/Deliver schemas
    │   ├── telemetrySchemas.ts # UpdateTelemetry schema
    │   ├── recallSchemas.ts    # Invalidate/Recall schemas
    │   └── gatewaySchemas.ts   # Gateway lifecycle schemas
    │
    ├── controllers/
    │   ├── authController.ts       # register(), login()
    │   ├── medicineController.ts   # initMedicine()
    │   ├── custodyController.ts    # transferCustody(), receiveAtPharmacy(), deliverToPatient()
    │   ├── telemetryController.ts  # updateTelemetry()
    │   ├── recallController.ts     # invalidate(), issueRecall()
    │   ├── queryController.ts      # queryProvenance()
    │   └── gatewayController.ts    # Gateway CRUD + lifecycle
    │
    ├── routes/
    │   ├── auth.ts             # POST /api/auth/register, /login
    │   ├── medicine.ts         # POST /api/medicine/init
    │   ├── custody.ts          # PUT  /api/custody/transfer, /receive-at-pharmacy, /deliver-to-patient
    │   ├── telemetry.ts        # PUT  /api/telemetry/update
    │   ├── recall.ts           # PUT  /api/recall/invalidate, /batch
    │   ├── query.ts            # GET  /api/query/provenance/:productID
    │   └── gateway.ts          # Gateway lifecycle endpoints (/api/gateways/*)
    │
    └── __tests__/
        ├── stateMachine.test.ts    # 33 tests — transitions, terminals
        ├── auth.test.ts            #  9 tests — register, login, middleware
        ├── auditService.test.ts    #  6 tests — hash chain, tamper detection
        └── lifecycle.test.ts       # 24 tests — full end-to-end lifecycle
```

---

## Prerequisites

- **Node.js** ≥ 18 and **npm** ≥ 9
- **Docker** and **Docker Compose** (v2)
- **jq** (for the manual test script)
- **curl** (for manual API testing)
- **mosquitto-clients** (for the gateway simulator: `sudo apt install mosquitto-clients`)

---

## Environment Setup

1. **Clone the repository** and install dependencies:

```bash
cd pharma-dt-platform
npm install
```

2. **Create your `.env` file** from the template:

```bash
cp .env.example .env
```

3. **Edit `.env`** and set real values for all `CHANGE_ME` placeholders:

```dotenv
# MongoDB root (Docker init only)
MONGO_ROOT_USERNAME=pharma_root
MONGO_ROOT_PASSWORD=<strong-root-password>

# MongoDB app user (used by the API)
MONGO_APP_USERNAME=pharma_app
MONGO_APP_PASSWORD=<strong-app-password>
MONGO_DB_NAME=pharma-dt

# JWT
JWT_SECRET=<minimum-32-character-secret>
JWT_EXPIRES_IN=24h

# Mosquitto MQTT
MQTT_PORT=1883
MQTT_NODERED_PASSWORD=<strong-mqtt-nodered-password>
MQTT_GATEWAY_PASSWORD=<strong-mqtt-gateway-password>

# Node-RED
NODERED_PORT=1880
NODERED_API_EMAIL=nodered-svc@pharma-dt.local
NODERED_API_PASSWORD=<strong-nodered-api-password>
NODERED_ENABLE_EDITOR=true
NODERED_LOG_LEVEL=info
```

> **Important:** The `mongo-init.js` script creates the `pharma_app` user with hardcoded credentials. If you change `MONGO_APP_PASSWORD` in `.env`, you must also update `mongo-init.js` to match.

---

## Running the Platform

### With Docker (recommended)

```bash
# Build images and start containers
docker compose up -d --build

# Check all containers are healthy
docker compose ps

# View logs
docker compose logs -f api
docker compose logs -f mongodb
docker compose logs -f mosquitto
docker compose logs -f nodered
```

After all containers are healthy, **run the bootstrap script once** to register the Node-RED service account:

```bash
./bootstrap.sh
```

The services will be available at:
- **API**: http://localhost:3000
- **Node-RED Editor**: http://localhost:1880 (when `NODERED_ENABLE_EDITOR=true`)
- **Mosquitto**: `mqtt://localhost:1883`

To **tear down** and start fresh:

```bash
docker compose down -v   # -v removes all data volumes (MongoDB, Mosquitto, Node-RED)
```

> MongoDB only runs `mongo-init.js` on a fresh (empty) data directory. If you change authentication settings, you **must** use `-v` to wipe the volume.

### Local Development (without Docker)

Requires a running MongoDB instance on `localhost:27017`.

```bash
# Uncomment the MONGODB_URI line in .env pointing to your local MongoDB

# Start in watch mode (auto-reload on changes)
npm run dev

# Or build and run production
npm run build
npm start
```

---

## API Reference

All endpoints except `/health`, `/api/auth/register`, and `/api/auth/login` require a Bearer token in the `Authorization` header.

### Health Check

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/health` | None | Returns `{ "status": "ok", "timestamp": "..." }` |

### Authentication

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/api/auth/register` | None | Register a new participant |
| `POST` | `/api/auth/login` | None | Login and receive a JWT |

**Register body:**

```json
{
  "email": "user@example.com",
  "password": "minimum8chars",
  "role": "MANUFACTURER",
  "organizationName": "PharmaCorp",
  "licenseNumber": "MFG-001"
}
```

**Login body:**

```json
{
  "email": "user@example.com",
  "password": "minimum8chars"
}
```

**Response (both):** `{ "message": "...", "token": "<jwt>", "participant": { "id", "email", "role", "organizationName" } }`

### Medicine

| Method | Path | Roles | Description |
|---|---|---|---|
| `POST` | `/api/medicine/init` | `MANUFACTURER` | Create a medicine pack (digital twin) |

**Body:**

```json
{
  "productID": "GTIN-0001-SN-001",
  "batchID": "BATCH-2026-A",
  "name": "Amoxicillin 500mg",
  "expiryDate": "2027-06-30T00:00:00.000Z",
  "constraints": {
    "minTemp": 2, "maxTemp": 25,
    "minHumidity": 30, "maxHumidity": 65
  },
  "location": "Factory Floor A",
  "attachedDeviceIDs": ["GW-TEMP-001", "GW-HUM-001"],
  "passport": {
    "imageHash": "sha256-abc",
    "qualityCertHash": "sha256-def"
  }
}
```

### Custody

| Method | Path | Roles | Description |
|---|---|---|---|
| `PUT` | `/api/custody/transfer` | `MANUFACTURER`, `LOGISTICS` | Transfer custody to another organization |
| `PUT` | `/api/custody/receive-at-pharmacy` | `PHARMACY` | Pharmacy receives from warehouse |
| `PUT` | `/api/custody/deliver-to-patient` | `PHARMACY` | Deliver to patient (terminal state) |

**Transfer body:** `{ "productID": "...", "newOwnerOrg": "LogiTrans", "location": "..." }`

**Receive body:** `{ "productID": "...", "location": "..." }`

**Deliver body:** `{ "productID": "..." }`

### Telemetry

| Method | Path | Roles | Description |
|---|---|---|---|
| `PUT` | `/api/telemetry/update` | `MANUFACTURER`, `LOGISTICS` | Submit IoT gateway reading |

**Body:**

```json
{
  "productID": "GTIN-0001-SN-001",
  "deviceID": "GW-TEMP-001",
  "temperature": 8.5,
  "humidity": 45,
  "location": "Truck #7"
}
```

**Response includes:** `{ "invalidated": false, "medicine": {...} }` — if the reading breaches constraints, the pack is auto-invalidated and `invalidated: true` with a `violations` array.

> Telemetry updates are only allowed in the `DISTRIBUTION` state. The `deviceID` must be in the pack's `attachedDeviceIDs`.

### Recall

| Method | Path | Roles | Description |
|---|---|---|---|
| `PUT` | `/api/recall/invalidate` | `REGULATOR`, `MANUFACTURER` | Invalidate a single pack |
| `PUT` | `/api/recall/batch` | `REGULATOR`, `MANUFACTURER` | Recall all active packs in a batch |

**Invalidate body:** `{ "productID": "...", "reason": "Contamination detected" }`

**Batch recall body:** `{ "batchID": "BATCH-2026-A", "reason": "Batch contamination" }`

### Query

| Method | Path | Roles | Description |
|---|---|---|---|
| `GET` | `/api/query/provenance/:productID` | Any authenticated | Full provenance + audit trail |

**Response:**

```json
{
  "medicine": { "currentState": "PATIENT", "...": "..." },
  "auditTrail": [
    { "action": "InitMedicine", "previousState": null, "newState": "MANUFACTURED", "currentHash": "...", "..." : "..." },
    { "action": "TransferCustody", "previousState": "MANUFACTURED", "newState": "DISTRIBUTION", "..." : "..." }
  ],
  "chainIntegrity": { "valid": true }
}
```

---

## State Machine

The platform enforces a strict finite-state automaton. Transitions not listed below are rejected.

```
                    ┌──────────────┐
                    │ MANUFACTURED │
                    └──────┬───────┘
                           │ TransferCustody
                    ┌──────▼───────┐
               ┌───▶│ DISTRIBUTION │◀───┐
               │    └──────┬───────┘    │
               │           │            │
               │    ┌──────▼───────┐    │
               └────│  WAREHOUSE   │────┘
                    └──────┬───────┘
                           │ ReceiveAtPharmacy
                    ┌──────▼───────┐
                    │   PHARMACY   │
                    └──────┬───────┘
                           │ DeliverToPatient
                    ┌──────▼───────┐
                    │   PATIENT    │  ← terminal
                    └──────────────┘

  Any non-terminal ──── Invalidate/Recall ────▶ INVALIDATED (terminal)
```

| From | Allowed To |
|---|---|
| `MANUFACTURED` | `DISTRIBUTION`, `INVALIDATED` |
| `DISTRIBUTION` | `WAREHOUSE`, `DISTRIBUTION`, `INVALIDATED` |
| `WAREHOUSE` | `DISTRIBUTION`, `PHARMACY`, `INVALIDATED` |
| `PHARMACY` | `PATIENT`, `INVALIDATED` |
| `PATIENT` | *(terminal — no transitions)* |
| `INVALIDATED` | *(terminal — no transitions)* |

The state machine is implemented as a **pure function** with zero database dependencies, making it independently testable.

---

## Role-Based Access Control (RBAC)

Four roles with least-privilege access:

| Role | Permissions |
|---|---|
| `MANUFACTURER` | Create medicine packs, transfer custody, update telemetry, invalidate/recall |
| `LOGISTICS` | Transfer custody, update telemetry |
| `PHARMACY` | Receive at pharmacy, deliver to patient |
| `REGULATOR` | Invalidate packs, issue batch recalls |

All authenticated users can query provenance (`GET /api/query/provenance/:productID`).

Authentication uses **JWT Bearer tokens** (default expiry: 24h). Passwords are hashed with **bcryptjs** (10 salt rounds).

---

## Audit Trail & Hash Chain

Every operation on a medicine pack creates an `AuditLog` entry with a **SHA-256 hash chain**:

```
Entry 1:  hash = SHA256(data + "0000...0000" + timestamp)   ← genesis
Entry 2:  hash = SHA256(data + entry1.hash  + timestamp)
Entry 3:  hash = SHA256(data + entry2.hash  + timestamp)
...
```

The chain is **append-only**. Any modification to a past entry breaks the chain, which is detectable via the `verifyChain()` method. The provenance endpoint returns `chainIntegrity: { valid: true/false, brokenAt?: number }`.

Each entry records:
- `productID`, `action`, `performedBy` (user ID), `organizationName`
- `previousState`, `newState`
- `payload` (operation-specific data)
- `previousHash`, `currentHash`
- `timestamp`

---

## IoT Integration (MQTT + Node-RED)

The platform includes a full IoT telemetry pipeline that connects IoT gateways to the digital twin via MQTT.

### Architecture

```
IoT Gateway ──MQTT──▶ Mosquitto ──subscribe──▶ Node-RED ──HTTP──▶ REST API
                        ◀──publish──── Node-RED (alerts)
```

### Mosquitto (MQTT Broker)

- **Image**: `eclipse-mosquitto:2`
- **Authentication**: Username/password (hashed, generated at startup)
- **ACLs**: Topic-level access control per user
- **Persistence**: Messages persisted to Docker volume

**MQTT Topics:**

| Topic Pattern | Publisher | Subscriber | Description |
|---|---|---|---|
| `pharma/telemetry/{productID}` | IoT gateways | Node-RED | Temperature/humidity readings |
| `pharma/alerts/{productID}` | Node-RED | IoT gateways | Constraint violation alerts |

**MQTT Users:**

| User | Permissions |
|---|---|
| `nodered` | Read `pharma/telemetry/#`, Write `pharma/alerts/#` |
| `gateway` | Write `pharma/telemetry/#`, Read `pharma/alerts/#` |

### Node-RED (Flow Engine)

Node-RED acts as the MQTT-to-REST bridge. It subscribes to telemetry topics, validates the payload, authenticates with the REST API (JWT with caching), and forwards the data to `PUT /api/telemetry/update`.

**Flow pipeline:**

1. **MQTT In** — Subscribes to `pharma/telemetry/+` (QoS 1)
2. **Validate & Enrich** — Extracts `productID` from topic, validates `deviceID`, `temperature`/`humidity`
3. **Check Token Cache** — Uses cached JWT or triggers login flow
4. **HTTP PUT** — Sends telemetry to the REST API
5. **Check Response** — If `invalidated: true`, builds and publishes an alert
6. **MQTT Alert Out** — Publishes to `pharma/alerts/{productID}`

**Service account:** Node-RED authenticates as a `LOGISTICS` user registered via `./bootstrap.sh`.

### Gateway Simulator

A bash script that publishes MQTT messages simulating IoT gateways:

```bash
# Normal readings (temperature 4-20°C, humidity 35-55%)
./sensor-simulator.sh

# Force a constraint breach (temperature >30°C, humidity >70%)
./sensor-simulator.sh --breach

# Custom product/gateway
./sensor-simulator.sh --product GTIN-0001-SN-001 --device GW-TEMP-001

# Custom interval (seconds)
./sensor-simulator.sh --interval 10
```

The simulator also subscribes to `pharma/alerts/{productID}` to display any violation alerts in real-time.

**MQTT payload format** (published to `pharma/telemetry/{productID}`):

```json
{
  "deviceID": "GW-TEMP-001",
  "temperature": 8.5,
  "humidity": 45.2,
  "location": "Truck-7 GPS:48.8566,2.3522"
}
```

### End-to-End IoT Test

After bootstrapping:

```bash
# 1. Start all services
docker compose up -d --build

# 2. Register the Node-RED service account (once)
./bootstrap.sh

# 3. Register a MANUFACTURER and create a medicine pack in DISTRIBUTION state
# (use curl — see API Reference above)

# 4. Run the gateway simulator with normal readings
./sensor-simulator.sh --product GTIN-0001-SN-001 --device GW-TEMP-001

# 5. Watch Node-RED logs to see telemetry being forwarded
docker compose logs -f nodered

# 6. Run with a breach to trigger auto-invalidation + MQTT alert
./sensor-simulator.sh --breach --product GTIN-0001-SN-001 --device GW-TEMP-001
```

---

## Data Models

### MedicinePack (Digital Twin)

| Field | Type | Description |
|---|---|---|
| `productID` | `string` (unique) | Global identifier (e.g. GTIN + serial) |
| `batchID` | `string` | Batch/lot number |
| `name` | `string` | Medicine name |
| `currentState` | `State` enum | Current lifecycle state |
| `currentOwnerOrg` | `string` | Organization currently holding custody |
| `custodyChain` | `CustodyRecord[]` | Full ownership history |
| `location` | `string` | Last known physical location |
| `constraints` | `EnvironmentConstraints` | Temperature/humidity limits |
| `attachedDeviceIDs` | `string[]` | IoT gateway IDs attached to this pack |
| `violations` | `TelemetryViolation[]` | Recorded constraint breaches |
| `passport` | `DigitalPassport` | Hashes of certificates, images, etc. |
| `expiryDate` | `Date` | Medicine expiry date |
| `creationTimestamp` | `Date` | When the digital twin was created |

### Participant

| Field | Type | Description |
|---|---|---|
| `email` | `string` (unique) | Login email |
| `passwordHash` | `string` | bcrypt hash |
| `role` | `Role` enum | `MANUFACTURER` / `LOGISTICS` / `PHARMACY` / `REGULATOR` |
| `organizationName` | `string` | Organization this user belongs to |
| `licenseNumber` | `string` | Regulatory license number |

### AuditLog

| Field | Type | Description |
|---|---|---|
| `productID` | `string` | Which pack this entry belongs to |
| `action` | `string` | Operation name (e.g. `InitMedicine`, `TransferCustody`) |
| `performedBy` | `string` | User ID |
| `organizationName` | `string` | User's organization |
| `previousState` | `string?` | State before the operation |
| `newState` | `string` | State after the operation |
| `payload` | `object` | Operation-specific details |
| `previousHash` | `string` | Hash of the previous entry (or `0×64` for genesis) |
| `currentHash` | `string` (unique) | SHA-256 hash of this entry |
| `timestamp` | `Date` | When the operation occurred |

---

## Testing

### Automated Tests (72 tests)

All tests use `mongodb-memory-server` — no external MongoDB required.

```bash
# Run all tests
npm test

# Run in watch mode
npm run test:watch

# Run a specific test file
npx jest src/__tests__/stateMachine.test.ts
```

| Test Suite | Tests | Coverage |
|---|---|---|
| `stateMachine.test.ts` | 33 | All valid/invalid transitions, terminals, allowed transitions |
| `auth.test.ts` | 9 | Register, login, duplicate email, bad password, missing token |
| `auditService.test.ts` | 6 | Hash chain creation, verification, tamper detection |
| `lifecycle.test.ts` | 24 | Full end-to-end: init → transfer → telemetry → pharmacy → patient → recall → provenance |
| **Total** | **72** | |

### Manual Tests (Interactive)

An interactive bash script exercises every endpoint against a real Docker deployment:

```bash
chmod +x maual-tests.sh
./maual-tests.sh
```

The script:
1. Builds and starts containers (`docker compose up -d --build`)
2. Waits for healthchecks (up to 60 seconds)
3. Runs 49 tests across all endpoints with colour-coded PASS/FAIL output
4. Prints a summary with total passed/failed count
5. Cleans up containers on completion

Each test shows:
- **Test label** and description
- **Expected** HTTP status and field values
- **Actual** result with PASS (green) or FAIL (red)
- Full JSON response body

### Manual Testing with curl

```bash
# 1. Health check
curl -s http://localhost:3000/health | jq

# 2. Register a manufacturer
curl -s -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "mfg@pharma.com",
    "password": "SecurePass123!",
    "role": "MANUFACTURER",
    "organizationName": "PharmaCorpMFG",
    "licenseNumber": "MFG-001"
  }' | jq

# Save the token
TOKEN="<paste token from response>"

# 3. Create a medicine pack
curl -s -X POST http://localhost:3000/api/medicine/init \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "productID": "GTIN-0001-SN-001",
    "batchID": "BATCH-2026-A",
    "name": "Amoxicillin 500mg",
    "expiryDate": "2027-06-30T00:00:00.000Z",
    "constraints": { "minTemp": 2, "maxTemp": 25, "minHumidity": 30, "maxHumidity": 65 },
    "attachedDeviceIDs": ["GW-TEMP-001"]
  }' | jq

# 4. Query provenance
curl -s http://localhost:3000/api/query/provenance/GTIN-0001-SN-001 \
  -H "Authorization: Bearer $TOKEN" | jq
```

---

## Security Considerations

### Implemented

- **MongoDB authentication**: Root user (Docker init) + dedicated app user with `readWrite` on application database only
- **No exposed database port**: MongoDB is only reachable within the `pharma-internal` Docker network (port can be uncommented for local debugging)
- **Non-root container**: The API runs as `appuser:appgroup` inside the container
- **Multi-stage Docker build**: Production image contains only compiled JS + production `node_modules`
- **Resource limits**: All containers have CPU/memory limits and reservations
- **Health checks**: All five services have Docker health checks with dependency ordering
- **Password hashing**: bcryptjs with 10 salt rounds
- **Input validation**: All request bodies validated with Zod schemas before processing
- **JWT expiry**: Tokens expire after 24 hours (configurable)
- **0 npm audit vulnerabilities**: All dependency chains verified clean
- **Credential-safe logging**: MongoDB connection logs show host/db name only, never credentials
- **MQTT authentication**: Mosquitto requires username/password; passwords hashed at container startup
- **MQTT ACLs**: Topic-level access control — each user can only read/write their allowed topics
- **Node-RED credential injection**: MQTT credentials injected from env vars at startup, not stored in flow files
- **Node-RED editor disabled by default**: Set `NODERED_ENABLE_EDITOR=true` only for debugging

### Production Recommendations

- Use a proper secrets manager (e.g. Docker Secrets, Vault) instead of `.env` files
- Enable TLS on the API (reverse proxy with nginx/Caddy) and MongoDB
- Set `JWT_EXPIRES_IN` to a shorter duration (e.g. `1h`) and implement refresh tokens
- Add rate limiting (e.g. `express-rate-limit`)
- Enable MongoDB replica set for high availability
- Rotate `JWT_SECRET` periodically
- Add request logging with correlation IDs (e.g. `morgan` or `pino`)
- Set up monitoring and alerting (e.g. Prometheus + Grafana)
- Enable MQTT TLS (port 8883) with client certificate authentication
- Use Mosquitto `max_connections` and `max_queued_messages` for DoS protection

---

## Troubleshooting

### API container is restarting

```bash
docker compose logs api
```

**"Authentication failed"** — The MongoDB app user wasn't created. This happens when:
- The `mongo-init.js` script didn't run (volume already existed from a previous setup)
- The credentials in `mongo-init.js` don't match those in `.env`

**Fix:** Wipe the volume and rebuild:

```bash
docker compose down -v
docker compose up -d --build
```

### "Missing required environment variable"

The `requireEnv()` helper throws this error when a required variable (e.g. `JWT_SECRET`) is not set. Ensure your `.env` file exists and contains all variables from `.env.example`.

### Tests fail with "ECONNREFUSED"

Tests use `mongodb-memory-server` and don't need a running MongoDB. If tests fail, try:

```bash
# Clear any cached mongod binaries
npx mongodb-memory-server --download

# Run tests
npm test
```

### Docker DNS resolution failure

If `docker compose build` fails with `dial tcp: lookup registry-1.docker.io: i/o timeout`:

```bash
# Option 1: Configure Docker DNS
sudo mkdir -p /etc/docker
echo '{"dns": ["8.8.8.8", "8.8.4.4"]}' | sudo tee /etc/docker/daemon.json
sudo systemctl restart docker

# Option 2: Flush systemd-resolved cache
sudo resolvectl flush-caches
```

### Port already in use

```bash
# Check what's using port 3000
lsof -i :3000

# Change the port in .env
PORT=3001
```

### Mosquitto container fails to start

```bash
docker compose logs mosquitto
```

**"Error: Unable to open password file"** — The entrypoint script needs `MQTT_NODERED_PASSWORD` and `MQTT_GATEWAY_PASSWORD` in `.env`. Ensure both are set.

### Node-RED shows "Login failed" errors

```bash
docker compose logs nodered
```

The Node-RED service account must be registered via `./bootstrap.sh` before it can authenticate. Also verify that `NODERED_API_EMAIL` and `NODERED_API_PASSWORD` in `.env` match the bootstrapped credentials.

### Gateway simulator can't connect to Mosquitto

Ensure `mosquitto-clients` is installed:

```bash
sudo apt install mosquitto-clients
```

Verify Mosquitto is running and the port is exposed:

```bash
mosquitto_pub -h localhost -p 1883 -u gateway -P "$MQTT_GATEWAY_PASSWORD" -t test -m "hello"
```

---

## License

This project is part of a cybersecurity research project (M2 Cyber — RP).
