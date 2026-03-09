# Pharma DT Platform

> **Pharma Digital Twin Platform**: A blockchain-inspired pharmaceutical supply chain platform with IoT-based cold chain monitoring, digital twin lifecycle management, and hybrid cryptographic telemetry signing.
>

**Version:** 1.0.1  
**Date:** 4 March 2026  

> [!NOTE]
> For Mermaid diagram rendering, see the `.mmd` files in the [diagrams/](./diagrams/) folder.
> GitHub renders `.mmd` files natively.

---

- [Pharma DT Platform](#pharma-dt-platform)
  - [1. Platform Overview](#1-platform-overview)
    - [Key Actors](#key-actors)
  - [2. Architecture Overview](#2-architecture-overview)
  - [3. Implemented Specifications](#3-implemented-specifications)
    - [3.1 Digital Twin Lifecycle](#31-digital-twin-lifecycle)
      - [State Transitions:](#state-transitions)
    - [3.2. Digital Twin Data Model](#32-digital-twin-data-model)
    - [3.3 Identity and Access Control](#33-identity-and-access-control)
    - [3.4 Custody Chain Management](#34-custody-chain-management)
    - [3.5 IoT Telemetry Pipeline](#35-iot-telemetry-pipeline)
    - [3.6 IoT Device Lifecycle Management](#36-iot-device-lifecycle-management)
    - [3.7 Hybrid Cryptographic Signing](#37-hybrid-cryptographic-signing)
    - [3.8 Tamper-Evident Audit Trail](#38-tamper-evident-audit-trail)
    - [3.9 Automated Quality Enforcement](#39-automated-quality-enforcement)
    - [3.10 Recall and Invalidation](#310-recall-and-invalidation)
    - [3.11 Digital Passport](#311-digital-passport)
    - [3.12 Frontend Application](#312-frontend-application)
    - [3.13 Containerized Deployment](#313-containerized-deployment)
  - [4. Implemented API Reference](#4-implemented-api-reference)
  - [5. IoT Integration (MQTT + Node-RED)](#5-iot-integration-mqtt--node-red)
    - [Architecture](#architecture)
    - [Mosquitto (MQTT Broker)](#mosquitto-mqtt-broker)
    - [Node-RED (Flow Engine)](#node-red-flow-engine)
    - [Sensor Simulator](#sensor-simulator)
    - [End-to-End IoT Test](#end-to-end-iot-test)
  - [5. Implemented Security Measures](#5-implemented-security-measures)
  - [6. Testing Coverage](#6-testing-coverage)
    - [Unit and Integration Tests (119 test cases)](#unit-and-integration-tests-119-test-cases)
    - [E2E Docker Tests (22 assertions)](#e2e-docker-tests-22-assertions)
    - [Manual Test Script (14 sections)](#manual-test-script-14-sections)
  - [7. Environment Variables](#7-environment-variables)
  - [8. Project Structure](#8-project-structure)
  - [9. Quick Start](#9-quick-start)
    - [Prerequisites](#prerequisites)
    - [1. Clone and configure](#1-clone-and-configure)
    - [2. Start the platform](#2-start-the-platform)
    - [3. Bootstrap the Node-RED service account](#3-bootstrap-the-node-red-service-account)
    - [4. Access the platform](#4-access-the-platform)
    - [5. Run tests](#5-run-tests)
  - [11. Troubleshooting](#11-troubleshooting)
    - [API container is restarting](#api-container-is-restarting)
    - ["Missing required environment variable"](#missing-required-environment-variable)
    - [Tests fail with "ECONNREFUSED"](#tests-fail-with-econnrefused)
    - [Docker DNS resolution failure](#docker-dns-resolution-failure)
    - [Port already in use](#port-already-in-use)
    - [Mosquitto container fails to start](#mosquitto-container-fails-to-start)
    - [Node-RED shows "Login failed" errors](#node-red-shows-login-failed-errors)
    - [Sensor simulator can't connect to Mosquitto](#sensor-simulator-cant-connect-to-mosquitto)
  - [License](#license)

---

## 1. Platform Overview

The Pharma Digital Twin Platform is a full-stack system for tracking pharmaceutical products from manufacturing to patient delivery. It creates a **digital twin** for each medicine pack, records its entire journey through the supply chain, and monitors environmental conditions in real time through IoT sensors.

The platform enforces pharmaceutical regulatory requirements by:

- Tracking custody transfers between organizations with role-based permissions
- Monitoring cold chain temperature and humidity via authenticated MQTT sensors
- Automatically invalidating products when environmental thresholds are breached
- Maintaining a SHA-256 hash-chained audit trail for tamper-evident provenance
- Supporting hybrid cryptographic signatures where both devices and organizations co-sign telemetry
- Providing a web frontend for all supply chain participants

### Key Actors

| Role | Organization Example | Responsibilities |
|------|---------------------|-----------------|
| **MANUFACTURER** | PharmaCorp | Creates digital twins, initiates shipments, registers IoT devices |
| **LOGISTICS** | LogisCorp | Transports medicines, submits telemetry, manages devices |
| **PHARMACY** | HealthPharm | Receives medicines, dispenses to patients |
| **REGULATOR** | GovRegulator | Audits provenance, suspends/revokes devices, issues recalls |

---

## 2. Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                          Docker Network                            │
│                        (pharma-internal)                           │
│                                                                     │
│  ┌──────────┐    ┌───────────┐    ┌──────────┐    ┌─────────────┐ │
│  │ Frontend │───▶│   Nginx   │───▶│  REST    │───▶│  MongoDB 7  │ │
│  │ React 19 │    │ :80/:8080 │    │  API     │    │   :27017    │ │
│  │ Vite 7   │    │  reverse  │    │ Express  │    │             │ │
│  │ Tailwind │    │  proxy    │    │  :3000   │    │             │ │
│  └──────────┘    └───────────┘    └────┬─────┘    └─────────────┘ │
│                                        │                           │
│  ┌──────────────────┐    ┌─────────────┴──────────────┐           │
│  │  Eclipse         │◀──▶│       Node-RED              │           │
│  │  Mosquitto 2     │    │  MQTT-to-REST bridge        │           │
│  │  MQTT :1883      │    │  Auto-login + token cache   │           │
│  │  Auth + ACL      │    │  Alert routing              │           │
│  └────────┬─────────┘    └────────────────────────────┘           │
│           │                                                        │
└───────────┼────────────────────────────────────────────────────────┘
            │
    ┌───────┴────────┐
    │   IoT Sensors  │
    │  (sensor_sim)  │
    │  MQTT publish  │
    └────────────────┘
```

**5 containers** compose the platform, all connected via the `pharma-internal` bridge network with health checks, resource limits, and named volumes.

- [Docker Compose file](./docker-compose.yml)
- More information in the [Containerized Deployment](#313-containerized-deployment) section below.


---

## 3. Implemented Specifications

### 3.1 Digital Twin Lifecycle

Every medicine pack is modeled as a digital twin with a deterministic state machine governing its lifecycle:

- [dt-states.mmd](./diagrams/dt-states.mmd)

***CHANGE THE FOLLOWING FOR AN IMAGE OF THE ./diagrams/dt-states.mmd DIAGRAM***

```
MANUFACTURED ──▶ DISTRIBUTION ──▶ WAREHOUSE ──▶ PHARMACY ──▶ PATIENT
     │               │     ▲          │              │
     │               │     │          │              │
     │               ▼     │          │              │
     │          DISTRIBUTION           │              │
     │               │                │              │
     ▼               ▼                ▼              ▼
                    INVALIDATED (terminal)
```

#### State Transitions:

| From | To | Trigger |
|------|----|---------|
| MANUFACTURED | DISTRIBUTION | `transferCustody` (Manufacturer ships) |
| MANUFACTURED | INVALIDATED | `invalidate` or `issueRecall` |
| DISTRIBUTION | WAREHOUSE | `transferCustody` (Logistics delivers to warehouse) |
| DISTRIBUTION | DISTRIBUTION | `transferCustody` (Logistics-to-logistics handoff) |
| DISTRIBUTION | INVALIDATED | Environmental breach, `invalidate`, or `issueRecall` |
| WAREHOUSE | DISTRIBUTION | `transferCustody` (Re-ship from warehouse) |
| WAREHOUSE | PHARMACY | `receiveAtPharmacy` |
| WAREHOUSE | INVALIDATED | `invalidate` or `issueRecall` |
| PHARMACY | PATIENT | `deliverToPatient` (terminal) |
| PHARMACY | INVALIDATED | `invalidate` or `issueRecall` |
| PATIENT | — | **Terminal state**, no transitions |
| INVALIDATED | — | **Terminal state**, no transitions |

### 3.2. Digital Twin Data Model

| Field | Type | Description |
|-------|------|-------------|
| `productID` | String, unique | Unique identifier for the medicine pack |
| `batchID` | String, indexed | Manufacturing batch identifier |
| `name` | String | Medicine name |
| `currentOwnerOrg` | String | Organization currently holding custody |
| `custodyChain` | Array | Full history of ownership transfers |
| `location` | Object | Current geolocation (`lat`, `lng`, optional `label`) |
| `currentState` | Enum | Current lifecycle state |
| `creationTimestamp` | Date | When the digital twin was created |
| `expiryDate` | Date | Medicine expiry date |
| `attachedDeviceIDs` | String[] | IoT device IDs that have reported telemetry for this pack (auto-populated) |
| `constraints` | Object | Environmental thresholds (`minTemp`, `maxTemp`, `minHumidity`, `maxHumidity`) |
| `violations` | Array | Recorded environmental breaches |
| `passport` | Object | Digital passport with document hashes |


### 3.3 Identity and Access Control

**Authentication:**
- JWT-based stateless authentication (jsonwebtoken v9)
- Bcrypt password hashing with 10 salt rounds (bcryptjs v3)
- 1-hour token expiry (configurable via `JWT_EXPIRES_IN`)
- Bearer token scheme in `Authorization` header

**Participant data model:**

| Field | Type | Description |
|-------|------|-------------|
| `email` | String, unique | Login credential |
| `passwordHash` | String | Bcrypt hash |
| `role` | Enum | REGULATOR, MANUFACTURER, LOGISTICS, or PHARMACY |
| `organizationName` | String | Organization the participant belongs to |
| `licenseNumber` | String | Regulatory license number |
| `signingPublicKey` | String, optional | Base64 DER public key for entity countersigning |
| `signingKeyAlgorithm` | Enum, optional | Ed25519 or ECDSA-P256 |

**Role-Based Access Control (RBAC) matrix:**

| Endpoint | REG | MFG | LOG | PHARM |
|----------|:---:|:---:|:---:|:-----:|
| Initialize medicine | — | ✓ | — | — |
| Transfer custody | — | ✓ | ✓ | — |
| Receive at pharmacy | — | — | — | ✓ |
| Deliver to patient | — | — | — | ✓ |
| Submit telemetry | — | ✓ | ✓ | — |
| Query provenance | ✓ | ✓ | ✓ | ✓ |
| Invalidate / recall | ✓ | ✓ | — | — |
| Register device | — | ✓ | ✓ | — |
| Activate device | — | ✓ | ✓ | — |
| Suspend device | ✓ | ✓ | ✓ | — |
| Revoke device | ✓ | ✓ | ✓ | — |
| Rotate device key | — | ✓ | ✓ | — |
| List / get devices | ✓ | ✓ | ✓ | — |


### 3.4 Custody Chain Management

Each custody transfer is recorded immutably in the digital twin's `custodyChain` array:

```json
{
  "ownerOrg": "LogisCorp",
  "timestamp": "2026-03-02T10:30:00.000Z",
  "action": "SHIPPED"
}
```

**Implemented controls:**
- **Owner-only transfers:** Only the current custody holder can initiate a transfer (403 if mismatch)
- **State machine enforcement:** Invalid transitions are rejected (e.g., PATIENT → DISTRIBUTION)
- **Geolocation tracking:** Optional location recorded at every transfer point
- **Audit logging:** Every transition is appended to the hash-chained audit trail


### 3.5 IoT Telemetry Pipeline

The platform implements a full IoT pipeline for cold chain monitoring:

- [iot-telemetry-pipeline.mmd](./diagrams/iot-telemetry-pipeline.mmd)

```
Sensor ──MQTT──▶ Mosquitto ──subscribe──▶ Node-RED ──REST──▶ API ──write──▶ MongoDB
                   (auth)                (validate)        (verify)
                                                              │
                                                    breach? ──┤
                                                    ▼         ▼
                                            auto-invalidate  audit log
                                                    │
                                Node-RED ◀──alert───┘
                                    │
                          Mosquitto ◀──publish──┘
```

**MQTT Authentication and ACL:**
- No anonymous access
- Two authenticated users: `nodered` (bridge) and `gateway` (devices)
- Topic-level ACL restrictions:
  - `gateway`: write `pharma/telemetry/#`, read `pharma/alerts/#`
  - `nodered`: read `pharma/telemetry/#`, write `pharma/alerts/#`

**Node-RED bridge flow:**
1. Subscribes to `pharma/telemetry/+` (QoS 1)
2. Extracts `productID` from topic (`pharma/telemetry/{productID}`)
3. Validates payload (requires `deviceID`, at least `temperature` or `humidity`)
4. Auto-authenticates against the API with cached JWT (23h TTL, auto-refresh)
5. Forwards to `PUT /api/telemetry/update` with all fields including signature data
6. On violation response: publishes alert to `pharma/alerts/{productID}`

**Telemetry message format (unsigned):**
```json
{
  "deviceID": "SENSOR-TEMP-01",
  "temperature": 8.5,
  "humidity": 45.0,
  "location": { "lat": 48.8566, "lng": 2.3522, "label": "Truck-7 in transit" }
}
```

**Telemetry submission constraints:**
- Medicine must be in `DISTRIBUTION` state
- Device must exist in the device registry and have `ACTIVE` status
- Device owner organization must match the medicine's current owner organization
- On successful telemetry submission, the device is automatically added to the medicine's `attachedDeviceIDs` array (no manual pre-attachment required)


### 3.6 IoT Device Lifecycle Management

Every IoT device is registered, tracked, and managed through a dedicated lifecycle:

```
     register
        │
        ▼
   ┌──────────┐    activate     ┌────────┐
   │REGISTERED│────────────────▶│ ACTIVE │
   └──────────┘                 └────┬───┘
                                     │
                          suspend ◀──┤──▶ revoke
                            │        │       │
                            ▼        │       ▼
                      ┌───────────┐  │  ┌─────────┐
                      │ SUSPENDED │──┘  │ REVOKED │
                      └───────────┘     └─────────┘
                       (reactivate)      (terminal)
```

**IoT device data model:**

| Field | Type | Description |
|-------|------|-------------|
| `deviceID` | String, unique | Device identifier (e.g., `SENSOR-TEMP-01`) |
| `deviceType` | Enum | TEMPERATURE, HUMIDITY, SHOCK, or GPS |
| `ownerOrg` | String | Organization that registered the device |
| `status` | Enum | REGISTERED, ACTIVE, SUSPENDED, or REVOKED |
| `calibrationDate` | Date | Last calibration date |
| `publicKey` | String | Base64 DER public key for signature verification |
| `keyAlgorithm` | Enum | Ed25519 (default) or ECDSA-P256 |
| `registeredBy` | String | User ID of the registrant |
| `metadata` | Object | Optional: `model`, `firmware`, `location` |
| `lastSeenAt` | Date | Last telemetry submission timestamp |
| `suspendedReason` | String | Why the device was suspended |
| `revokedReason` | String | Why the device was revoked |

**Implemented lifecycle operations:**
- **Register:** Create device with public key and metadata (MFG, LOG)
- **Activate:** Transition REGISTERED/SUSPENDED → ACTIVE (owner only)
- **Suspend:** Transition ACTIVE → SUSPENDED with reason (owner or REGULATOR)
- **Revoke:** Transition any → REVOKED with reason, terminal (owner or REGULATOR)
- **Rotate key:** Update public key for non-revoked devices (owner only)
- **List:** REGULATOR sees all; others see only own organization's devices
- **Get:** Same visibility rules as list

### 3.7 Hybrid Cryptographic Signing

The platform implements a **hybrid signing** model where both the IoT device and the owning organization co-sign telemetry data:

```
  IoT Device                    Organization Entity              API Server
      │                                │                              │
      │ 1. canonicalize(payload)       │                              │
      │ 2. sign(canonical) ──────────▶ │                              │
      │    deviceSignature             │                              │
      │                                │ 3. countersign               │
      │                                │    (payload + deviceSig) ──▶ │
      │                                │    entitySignature           │
      │                                │                              │ 4. verify both
      │                                │                              │    signatures
      │                                │                              │ 5. record
      │                                │                              │    signatureVerified
```

**Implemented algorithms:**
- **Ed25519** (default): 256-bit elliptic curve, high performance, compact signatures
- **ECDSA P-256**: NIST standard curve, widely supported

**Key format:** Base64-encoded DER (SPKI for public keys, PKCS8 for private keys)

**Signing flow:**
1. **Device signs:** `canonicalize(payload)` → deterministic JSON with sorted keys → `deviceSignature`
2. **Entity countersigns:** `signedPayload + '|' + deviceSignature` → `entitySignature`
3. **API verifies:** Both signatures verified independently; result stored as `signatureVerified` in audit trail

**Backward compatibility:** Telemetry without signature fields is accepted (unsigned mode). The signature fields use an all-or-nothing validation — either all 5 fields (`signedPayload`, `deviceSignature`, `entitySignature`, `deviceAlgorithm`, `entityAlgorithm`) are present or none.

**Entity key lookup:** When verifying, the API looks up the entity signing key by `device.ownerOrg` (not the API caller), which supports the MQTT pipeline where Node-RED is the API caller but the organization that owns the device holds the signing key.

**CLI tool (`crypto-cli.js`):**
- `generate-keys [algorithm]` — Generate Ed25519 or ECDSA-P256 key pair
- `device-sign <payload> <privateKey> [algorithm]` — Sign payload as device
- `entity-countersign <signedPayload> <deviceSignature> <privateKey> [algorithm]` — Countersign
- `full-sign <payload> <deviceKey> <entityKey> [deviceAlgo] [entityAlgo]` — Complete hybrid signing


### 3.8 Tamper-Evident Audit Trail

Every operation on a medicine pack creates an `AuditLog` entry with a **SHA-256 hash chain**:

The chain is **append-only**. Any modification to a past entry breaks the chain, which is detectable via the `verifyChain()` method. The provenance endpoint returns `chainIntegrity: { valid: true/false, brokenAt?: number }`.

```
┌──────────────┐    ┌──────────────┐    ┌──────────────┐
│  Entry #1    │    │  Entry #2    │    │  Entry #3    │
│              │    │              │    │              │
│ prevHash: 0… │──▶ │ prevHash:    │──▶ │ prevHash:    │
│ currHash: a… │    │   a…         │    │   b…         │
│              │    │ currHash: b… │    │ currHash: c… │
└──────────────┘    └──────────────┘    └──────────────┘
    genesis               chained             chained
```

```
Entry 1:  hash = SHA256(data + "0000...0000" + timestamp)   ← genesis
Entry 2:  hash = SHA256(data + entry1.hash  + timestamp)
Entry 3:  hash = SHA256(data + entry2.hash  + timestamp)
...
```

**Audit log entry structure:**

| Field | Description |
|-------|-------------|
| `productID` | Associated medicine pack |
| `action` | What happened (e.g., `InitMedicine`, `TransferCustody`, `UpdateTelemetry`) |
| `performedBy` | User ID of the actor |
| `organizationName` | Actor's organization |
| `previousState` | State before the action |
| `newState` | State after the action |
| `payload` | Action-specific data (telemetry values, transfer details, `signatureVerified`, etc.) |
| `timestamp` | When the action occurred |
| `previousHash` | SHA-256 hash of the preceding entry (genesis: `'0' × 64`) |
| `currentHash` | SHA-256 of this entry's fields + `previousHash` |

**Chain integrity verification:** `GET /api/query/provenance/:productID` returns a `chainIntegrity` object (`{ valid: boolean, brokenAt?: number }`) computed by revalidating every hash in the chain.


### 3.9 Automated Quality Enforcement

The telemetry controller automatically enforces environmental constraints:

- **Temperature breach:** If `temperature` falls outside `[minTemp, maxTemp]`, a `TEMP_BREACH` violation is recorded
- **Humidity breach:** If `humidity` falls outside `[minHumidity, maxHumidity]`, a `HUMIDITY_BREACH` violation is recorded
- **Auto-invalidation:** On any breach, the medicine pack transitions to `INVALIDATED` via the state machine
- **Alert routing:** Node-RED publishes invalidation alerts to `pharma/alerts/{productID}` for downstream consumers

Each violation record contains:
```json
{
  "timestamp": "2026-03-02T10:45:00.000Z",
  "type": "TEMP_BREACH",
  "value": 35.2,
  "recordedByDevice": "SENSOR-TEMP-01"
}
```

### 3.10 Recall and Invalidation

Two recall mechanisms are implemented:

- **Single pack invalidation:** `PUT /api/recall/invalidate` — Invalidates one medicine pack by `productID` with a mandatory `reason`. Only non-terminal packs can be invalidated.
- **Batch recall:** `PUT /api/recall/batch` — Invalidates all non-terminal packs in a batch by `batchID` with a `reason`. Returns a list of all affected packs.

Both operations:
- Check the state machine (terminal states cannot be re-invalidated)
- Append an audit log entry recording the reason
- Are restricted to REGULATOR and MANUFACTURER roles

### 3.11 Digital Passport

Each medicine pack can carry a **digital passport** with integrity hashes for associated documents:

| Field | Description |
|-------|-------------|
| `imageHash` | SHA-256 of the product image |
| `qualityCertHash` | SHA-256 of the quality certificate |
| `rawTelemetryHash` | SHA-256 of the raw telemetry archive |
| `gmpCertificateHash` | SHA-256 of the GMP (Good Manufacturing Practice) certificate |

These hashes enable off-chain document verification: any party can hash the document they received and compare it against the on-chain passport entry.

### 3.12 Frontend Application

A single-page application built with React 19, Vite 7, and Tailwind CSS 4:

**15 pages:**

| Page | Description |
|------|-------------|
| Login | Email/password login with Zod validation |
| Register | Registration with role selection, organization, license number |
| Dashboard | Role-based quick actions, provenance search with recent history |
| Medicine List | Search medicines by productID with localStorage history |
| Create Medicine | Full form: product details, environmental constraints, passport hashes, geolocation (devices auto-attached via telemetry) |
| Medicine Detail | Complete view: state badge, custody timeline, telemetry charts, violation table, route map, chain integrity, reporting devices table (auto-populated from telemetry) |
| Transfer | Custody transfer form with optional geolocation |
| Receive | Pharmacy receive form |
| Deliver | Patient delivery with confirmation dialog |
| Telemetry | Manual telemetry submission form with result display |
| Recall | Tabbed view: single invalidation and batch recall with affected packs list |
| Provenance | Full audit timeline, chain integrity badge, route map, export button |
| Device List | Device table with status badges, summary cards, lifecycle action buttons (activate, suspend, revoke), key rotation, suspend/revoke reason tooltips |
| Device Register | Registration form: ID, type, public key, algorithm, calibration date, metadata |
| 404 | Not found page with navigation |

**14 reusable components:**
- **Layout:** Navbar (responsive, role-based menu), ProtectedRoute (auth + RBAC guard)
- **UI:** StateBadge, LoadingSpinner, ErrorAlert, ConfirmDialog (Headless UI modal), CopyButton (clipboard), LocationInput (collapsible lat/lng/label)
- **Provenance:** AuditTimeline (expandable entries, hash display), ChainIntegrityBadge, StateFlowDiagram (visual state machine)
- **Telemetry:** TelemetryChart (Recharts line chart for temp/humidity), ViolationTable
- **Custody:** CustodyTimeline
- **Map:** RouteMap (Leaflet map with polyline route and markers)
- **Error:** ErrorBoundary

**Frontend architecture:**
- **State management:** React Context for auth, TanStack Query for server state
- **Routing:** react-router v7 with role-based `ProtectedRoute` wrappers
- **Forms:** react-hook-form + Zod 4 validation + zodResolver
- **API layer:** Axios with JWT interceptor (auto-attaches token) and 401 interceptor (auto-logout)
- **Styling:** Tailwind CSS 4 utility classes


### 3.13 Containerized Deployment

**5 Docker containers** with health checks, resource limits, and dependency ordering:

| Container | Image | Port | Resources | Health Check |
|-----------|-------|------|-----------|-------------|
| `pharma-dt-mongo` | mongo:7 | 27017 | 0.25–1 CPU, 128–512 MB | `mongosh --eval "db.adminCommand('ping')"` |
| `pharma-dt-api` | Custom (Node.js 20 Alpine) | 3000 | 0.25–1 CPU, 128–512 MB | `wget http://localhost:3000/health` |
| `pharma-dt-mosquitto` | eclipse-mosquitto:2 | 1883 | 0.1–0.5 CPU, 32–128 MB | `mosquitto_sub -t '$SYS/...' -C 1` |
| `pharma-dt-nodered` | nodered/node-red:latest | 1880 | 0.25–1 CPU, 128–512 MB | `wget http://localhost:1880/nr/health` |
| `pharma-dt-frontend` | Custom (Nginx 1.27 Alpine) | 8080→80 | 0.1–0.5 CPU, 32–128 MB | `wget http://localhost:80` |

**Infrastructure features:**
- Multi-stage Docker builds (builder + production) for minimal image size
- Non-root user in API container (`appuser:appgroup`)
- Nginx reverse proxy: `/api/` → API, `/` → SPA with `try_files` fallback, 30-day static asset cache
- MongoDB initialization script creates a least-privilege application user (`readWrite` on single DB)
- Mosquitto passwords generated at runtime from environment variables (not baked into images)
- Node-RED editor disabled by default (toggle with `NODERED_ENABLE_EDITOR`)
- Named volumes for data persistence: `mongo_data`, `mosquitto_data`, `mosquitto_log`, `nodered_data`

---

## 4. Implemented API Reference

- See [API Reference](./API_Reference.md) for detailed endpoint documentation, request/response schemas, and example payloads.

---

## 5. IoT Integration (MQTT + Node-RED)

The platform includes a full IoT telemetry pipeline that connects physical sensors to the digital twin via MQTT.

### Architecture

```
IoT Sensor ──MQTT──▶ Mosquitto ──subscribe──▶ Node-RED ──HTTP──▶ REST API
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
| `pharma/telemetry/{productID}` | IoT sensors | Node-RED | Temperature/humidity readings |
| `pharma/alerts/{productID}` | Node-RED | IoT sensors | Constraint violation alerts |

**MQTT Users:**

| User | Permissions |
|---|---|
| `nodered` | Read `pharma/telemetry/#`, Write `pharma/alerts/#` |
| `sensor_sim` | Write `pharma/telemetry/#`, Read `pharma/alerts/#` |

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

### Sensor Simulator

A bash script that publishes MQTT messages simulating IoT sensors:

```bash
# Normal readings (temperature 4-20°C, humidity 35-55%)
./sensor-simulator.sh

# Force a constraint breach (temperature >30°C, humidity >70%)
./sensor-simulator.sh --breach

# Custom product/device
./sensor-simulator.sh --product GTIN-0001-SN-001 --device SENSOR-T1

# Custom interval (seconds)
./sensor-simulator.sh --interval 10
```

The simulator also subscribes to `pharma/alerts/{productID}` to display any violation alerts in real-time.

**MQTT payload format** (published to `pharma/telemetry/{productID}`):

```json
{
  "deviceID": "SENSOR-T1",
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

# 4. Run the sensor simulator with normal readings
./sensor-simulator.sh --product GTIN-0001-SN-001 --device SENSOR-T1

# 5. Watch Node-RED logs to see telemetry being forwarded
docker compose logs -f nodered

# 6. Run with a breach to trigger auto-invalidation + MQTT alert
./sensor-simulator.sh --breach --product GTIN-0001-SN-001 --device SENSOR-T1
```

---

## 5. Implemented Security Measures

| Category | Implementation | Details |
|----------|---------------|---------|
| **Authentication** | JWT (jsonwebtoken v9) | HS256, 24h expiry, secret from env var |
| **Password storage** | bcrypt (bcryptjs v3) | 10 salt rounds, plaintext never stored |
| **Authorization** | RBAC middleware | Role checked on every protected endpoint; 403 with descriptive error |
| **Input validation** | Zod schemas on every endpoint | `safeParse()` with `error.flatten()` details on 400 |
| **Cross-field validation** | Zod `.refine()` | Signature fields: all-or-nothing (5 fields together or none) |
| **Cryptographic signing** | Ed25519 + ECDSA P-256 | Hybrid device+entity dual signatures via Node.js `crypto` module |
| **Audit integrity** | SHA-256 hash chain | Each entry hashes over previous entry; tamper detection via `verifyChain()` |
| **MQTT authentication** | Mosquitto `password_file` | Two users with bcrypt-hashed passwords generated at startup |
| **MQTT authorization** | Mosquitto ACL | Topic-level read/write restrictions per user |
| **Database security** | Least-privilege user | `pharma_app` has `readWrite` on single database only |
| **Container isolation** | Non-root user | API runs as `appuser:appgroup` in production image |
| **Network isolation** | Docker bridge network | All services on `pharma-internal`, only mapped ports exposed |
| **Credential management** | Runtime injection | Passwords and secrets injected via environment variables, not in images |
| **Reverse proxy** | Nginx | API hidden behind single entry point; frontend serves SPA |
| **Owner-only telemetry** | Controller logic | Device owner org must match medicine's current custody holder |
| **Device lifecycle** | State machine | Revoked devices blocked from submitting telemetry |
| **Node-RED lockdown** | Editor disabled | Web editor off by default; explicit opt-in via env var |

---

## 6. Testing Coverage

### Unit and Integration Tests (119 test cases)

| Test Suite | Cases | Covers |
|------------|-------|--------|
| `stateMachine.test.ts` | 33 | All valid transitions, all invalid transitions, terminal state detection |
| `auth.test.ts` | 11 | Registration, login, password complexity, duplicate email, JWT middleware, health check |
| `auditService.test.ts` | 6 | HMAC hash chain creation, sequential chaining, tamper detection |
| `crypto.test.ts` | 14 | Ed25519 + ECDSA key generation, sign/verify, gateway signing flows, tamper rejection |
| `lifecycle.test.ts` | 55 | Full E2E lifecycle, telemetry (normal + breach), device management, gateway-signed telemetry, org-scoped provenance, invalidation, batch recall |

**Test infrastructure:** Jest 30 + ts-jest + Supertest + mongodb-memory-server (in-memory MongoDB for isolation)

### E2E Docker Tests (22 assertions)

`e2e-signed-telemetry.sh` — Tests the full MQTT → Node-RED → API pipeline in a live Docker environment:
1. Register MANUFACTURER + LOGISTICS users
2. Register and activate IoT device with generated keypair
3. Setup entity signing key on organization
4. Create medicine and transfer to DISTRIBUTION
5. Hybrid-signed telemetry via MQTT → verify in provenance
6. Unsigned telemetry (backward compatibility)
7. Signed breach → auto-invalidation + MQTT alert verification
8. Revoked device → telemetry rejected
9. Cross-organization device → telemetry rejected

### Manual Test Script (14 sections)

`manual-tests.sh` — Interactive script testing the full platform lifecycle through REST API calls covering:
registration, login, medicine initialization, custody transfers, gateway registration & signing, telemetry (signed + unsigned), provenance, invalidation, batch recall, breach auto-invalidation, and authentication edge cases.

---

## 7. Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `NODE_ENV` | No | `development` | Runtime environment |
| `PORT` | No | `3000` | API server port |
| `MONGO_ROOT_USERNAME` | Yes | — | MongoDB root user (Docker init) |
| `MONGO_ROOT_PASSWORD` | Yes | — | MongoDB root password |
| `MONGO_APP_USERNAME` | No | `pharma_app` | MongoDB application user |
| `MONGO_APP_PASSWORD` | Yes | — | MongoDB application password |
| `MONGO_DB_NAME` | No | `pharma-dt` | MongoDB database name |
| `JWT_SECRET` | Yes | — | JWT signing secret (min 32 chars enforced in production) |
| `JWT_EXPIRES_IN` | No | `1h` | JWT token time-to-live |
| `ALLOWED_ORIGINS` | No | `http://localhost:8080,http://localhost:3000` | CORS allowed origins (comma-separated) |
| `AUDIT_HMAC_KEY` | Yes | — | HMAC key for audit trail hash chain (64 hex chars) |
| `REQUIRE_TELEMETRY_SIGNATURES` | No | `false` | Require gateway cryptographic signatures on telemetry |
| `MQTT_PORT` | No | `1883` | Mosquitto MQTT port |
| `MQTT_NODERED_PASSWORD` | Yes | — | MQTT password for Node-RED bridge user |
| `MQTT_GATEWAY_PASSWORD` | Yes | — | MQTT password for gateway user |
| `NODERED_PORT` | No | `1880` | Node-RED port |
| `NODERED_API_EMAIL` | No | `nodered-svc@pharma-dt.local` | Node-RED service account email |
| `NODERED_API_PASSWORD` | Yes | — | Node-RED service account password |
| `NODERED_ENABLE_EDITOR` | No | `false` | Enable Node-RED web editor |
| `NODERED_LOG_LEVEL` | No | `info` | Node-RED log level |
| `FRONTEND_PORT` | No | `8080` | Frontend exposed port |

---

## 8. Project Structure

```
pharma-dt-platform/
├── docker-compose.yml           # 5-container orchestration
├── Dockerfile                   # API multi-stage build
├── package.json                 # Backend dependencies
├── tsconfig.json                # TypeScript configuration
├── jest.config.js               # Test configuration
├── .env.example                 # Environment variable template
├── mongo-init.js                # MongoDB user initialization
├── bootstrap.sh                 # Node-RED service account setup
├── sensor-simulator.sh          # MQTT IoT sensor simulator
├── e2e-signed-telemetry.sh      # 22 E2E hybrid signing tests
├── manual-tests.sh              # Interactive manual test script
├── populate-iot.sh              # Full IoT pipeline setup
├── crypto-cli.js                # Cryptographic key/signing CLI
│
├── src/
│   ├── app.ts                   # Express app configuration
│   ├── server.ts                # Server entry point
│   ├── types/index.ts           # Enums, interfaces, type extensions
│   ├── config/
│   │   ├── index.ts             # Environment configuration
│   │   └── db.ts                # MongoDB connection (pool, timeouts)
│   ├── middleware/
│   │   ├── auth.ts              # JWT authentication middleware
│   │   └── rbac.ts              # Role-based authorization middleware
│   ├── models/
│   │   ├── MedicinePack.ts      # Digital twin model
│   │   ├── Participant.ts       # User model (with signing key)
│   │   ├── IoTDevice.ts         # IoT device lifecycle model
│   │   └── AuditLog.ts          # Hash-chained audit entry
│   ├── services/
│   │   ├── StateMachine.ts      # Deterministic state transitions
│   │   ├── AuditService.ts      # HMAC-SHA-256 hash chain management
│   │   └── CryptoService.ts     # Ed25519/ECDSA gateway signing
│   ├── validators/
│   │   ├── authSchemas.ts       # Auth Zod schemas
│   │   ├── medicineSchemas.ts   # Medicine init schema
│   │   ├── custodySchemas.ts    # Custody transfer schemas
│   │   ├── telemetrySchemas.ts  # Telemetry + signature schemas
│   │   ├── recallSchemas.ts     # Recall/invalidation schemas
│   │   └── gatewaySchemas.ts     # Gateway lifecycle schemas
│   ├── controllers/
│   │   ├── authController.ts    # Register, login, signing key
│   │   ├── medicineController.ts # Init medicine
│   │   ├── custodyController.ts # Transfer, receive, deliver
│   │   ├── telemetryController.ts # Telemetry + signature verify
│   │   ├── queryController.ts   # Provenance query
│   │   ├── recallController.ts  # Invalidation + batch recall
│   │   └── gatewayController.ts  # Gateway CRUD + lifecycle
│   └── routes/
│       ├── auth.ts
│       ├── medicine.ts
│       ├── custody.ts
│       ├── telemetry.ts
│       ├── query.ts
│       ├── recall.ts
│       └── gateway.ts
│
├── tests/
│   ├── auth.test.ts             # 11 tests
│   ├── lifecycle.test.ts        # 55 tests
│   ├── stateMachine.test.ts     # 33 tests
│   ├── auditService.test.ts     # 6 tests
│   └── crypto.test.ts           # 14 tests
│
├── frontend/
│   ├── Dockerfile               # Nginx multi-stage build
│   ├── nginx.conf               # Reverse proxy + SPA fallback
│   ├── package.json             # Frontend dependencies
│   ├── tsconfig.json            # Frontend TypeScript config
│   ├── vite.config.ts           # Vite build configuration
│   └── src/
│       ├── App.tsx              # Router + role-based routes
│       ├── main.tsx             # React entry point
│       ├── types/index.ts       # Frontend type definitions
│       ├── context/
│       │   └── AuthContext.tsx   # Auth state + Axios interceptors
│       ├── hooks/
│       │   ├── useAuth.ts       # Auth context hook
│       │   └── useProvenance.ts # TanStack Query hook
│       ├── api/
│       │   ├── client.ts        # Axios instance + interceptors
│       │   ├── authService.ts
│       │   ├── medicineService.ts
│       │   ├── custodyService.ts
│       │   ├── telemetryService.ts
│       │   ├── queryService.ts
│       │   ├── recallService.ts
│       │   └── gatewayService.ts
│       ├── pages/               # 15 pages
│       ├── components/          # 14 reusable components
│       └── utils/
│           ├── formatters.ts    # Date, temp, hash formatting
│           └── roles.ts         # Nav items + role visibility
│
├── mosquitto/
│   ├── mosquitto.conf           # Broker config (auth + ACL)
│   ├── acl                      # Topic-level access control
│   └── entrypoint.sh            # Password generation at startup
│
├── nodered/
│   ├── flows.json               # MQTT→REST bridge flow
│   ├── settings.js              # Node-RED configuration
│   └── entrypoint.sh            # Credential injection
│
└── diagrams/                    # 17+ Mermaid diagrams
```

---

## 9. Quick Start

### Prerequisites

- Docker Engine 24+ and Docker Compose v2
- Node.js 20+ (for local development)
- Git

### 1. Clone and configure

```bash
git clone git@github.com:Telecom-Sud-Paris/pharma-dt.git
cd pharma-dt
cp .env.example .env
# Edit .env with your secrets (JWT_SECRET, passwords, etc.)
```

### 2. Start the platform

```bash
docker compose up -d --build
```

Wait for all 5 containers to become healthy (~30 seconds):

```bash
docker compose ps   # All should show "healthy"
```

### 3. Bootstrap the Node-RED service account

```bash
./bootstrap.sh
```

### 4. Access the platform

| Service | URL |
|---------|-----|
| Frontend | http://localhost:8080 |
| API | http://localhost:8080/api (via Nginx proxy) |
| API direct | http://localhost:3000 |
| Node-RED | http://localhost:1880 (editor disabled by default) |
| MongoDB | mongodb://localhost:27017 |

### 5. Run tests

```bash
# Unit + integration tests
npm test

# E2E signed telemetry tests (requires Docker running)
./e2e-signed-telemetry.sh

# Interactive manual tests
./manual-tests.sh
```

## 11. Troubleshooting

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

**"Error: Unable to open password file"** — The entrypoint script needs `MQTT_NODERED_PASSWORD` and `MQTT_SENSOR_PASSWORD` in `.env`. Ensure both are set.

### Node-RED shows "Login failed" errors

```bash
docker compose logs nodered
```

The Node-RED service account must be registered via `./bootstrap.sh` before it can authenticate. Also verify that `NODERED_API_EMAIL` and `NODERED_API_PASSWORD` in `.env` match the bootstrapped credentials.

### Sensor simulator can't connect to Mosquitto

Ensure `mosquitto-clients` is installed:

```bash
sudo apt install mosquitto-clients
```

Verify Mosquitto is running and the port is exposed:

```bash
mosquitto_pub -h localhost -p 1883 -u sensor_sim -P "$MQTT_SENSOR_PASSWORD" -t test -m "hello"
```

---

## License

This project is part of a Master's program research project (M2 Cybersécurité).
