# Pharma Digital Twin Platform — Specifications & Requirements

> A blockchain-inspired pharmaceutical supply chain platform with IoT-based cold chain monitoring, digital twin lifecycle management, and gateway cryptographic telemetry signing.

**Version:** 1.0.0  
**Date:** March 2026  
**Stack:** Node.js 20 · TypeScript 5.9 · Express 4 · MongoDB 7 · React 19 · Vite 7 · Tailwind CSS 4 · Mosquitto MQTT · Node-RED · Docker

---

## Table of Contents

1. [Platform Overview](#1-platform-overview)
2. [Architecture](#2-architecture)
3. [Implemented Specifications](#3-implemented-specifications)
   - [3.1 Digital Twin Lifecycle](#31-digital-twin-lifecycle)
   - [3.2 Identity and Access Control](#32-identity-and-access-control)
   - [3.3 Custody Chain Management](#33-custody-chain-management)
   - [3.4 IoT Telemetry Pipeline](#34-iot-telemetry-pipeline)
   - [3.5 IoT Device Lifecycle Management](#35-iot-device-lifecycle-management)
   - [3.6 Gateway Cryptographic Signing](#36-gateway-cryptographic-signing)
   - [3.7 Tamper-Evident Audit Trail](#37-tamper-evident-audit-trail)
   - [3.8 Automated Quality Enforcement](#38-automated-quality-enforcement)
   - [3.9 Recall and Invalidation](#39-recall-and-invalidation)
   - [3.10 Digital Passport](#310-digital-passport)
   - [3.11 Frontend Application](#311-frontend-application)
   - [3.12 Containerized Deployment](#312-containerized-deployment)
4. [Implemented API Reference](#4-implemented-api-reference)
5. [Implemented Security Measures](#5-implemented-security-measures)
6. [Testing Coverage](#6-testing-coverage)
7. [Requirements That Should Be Added](#7-requirements-that-should-be-added)
   - [7.1 Security Hardening](#71-security-hardening)
   - [7.2 Usability Improvements](#72-usability-improvements)
   - [7.3 Operational Requirements](#73-operational-requirements)
8. [Environment Variables](#8-environment-variables)
9. [Project Structure](#9-project-structure)
10. [Quick Start](#10-quick-start)

---

## 1. Platform Overview

The Pharma Digital Twin Platform is a full-stack system for tracking pharmaceutical products from manufacturing to patient delivery. It creates a **digital twin** for each medicine pack, records its entire journey through the supply chain, and monitors environmental conditions in real time through IoT gateways.

The platform enforces pharmaceutical regulatory requirements by:

- Tracking custody transfers between organizations with role-based permissions
- Monitoring cold chain temperature and humidity via authenticated MQTT gateways
- Automatically invalidating products when environmental thresholds are breached
- Maintaining a SHA-256 hash-chained audit trail for tamper-evident provenance
- Supporting gateway cryptographic signatures where gateways sign telemetry with anti-replay protection
- Providing a web frontend for all supply chain participants

### Key Actors

| Role | Organization Example | Responsibilities |
|------|---------------------|-----------------|
| **MANUFACTURER** | PharmaCorp | Creates digital twins, initiates shipments, registers IoT devices |
| **LOGISTICS** | LogisCorp | Transports medicines, submits telemetry, manages devices |
| **PHARMACY** | HealthPharm | Receives medicines, dispenses to patients |
| **REGULATOR** | GovRegulator | Audits provenance, suspends/revokes devices, issues recalls |

---

## 2. Architecture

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
    ┌────────┴────────┐
    │  IoT Gateways  │
    │   (gateway)    │
    │  MQTT publish   │
    └─────────────────┘
```

**5 containers** compose the platform, all connected via the `pharma-internal` bridge network with health checks, resource limits, and named volumes.

---

## 3. Implemented Specifications

### 3.1 Digital Twin Lifecycle

Every medicine pack is modeled as a digital twin with a deterministic state machine governing its lifecycle:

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

**Implemented state transitions:**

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
| PATIENT | — | Terminal state, no transitions |
| INVALIDATED | — | Terminal state, no transitions |

**Digital twin data model (MedicinePack):**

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

### 3.2 Identity and Access Control

**Authentication:**
- JWT-based stateless authentication (jsonwebtoken v9)
- Bcrypt password hashing with 10 salt rounds (bcryptjs v3)
- 24-hour token expiry (configurable via `JWT_EXPIRES_IN`)
- Bearer token scheme in `Authorization` header

**Participant data model:**

| Field | Type | Description |
|-------|------|-------------|
| `email` | String, unique | Login credential |
| `passwordHash` | String | Bcrypt hash |
| `role` | Enum | REGULATOR, MANUFACTURER, LOGISTICS, or PHARMACY |
| `organizationName` | String | Organization the participant belongs to |
| `licenseNumber` | String | Regulatory license number |
| `signingPublicKey` | String, optional | Base64 DER public key for gateway signing verification |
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

### 3.3 Custody Chain Management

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

### 3.4 IoT Telemetry Pipeline

The platform implements a full IoT pipeline for cold chain monitoring:

```
Gateway ──MQTT──▶ Mosquitto ──subscribe──▶ Node-RED ──REST──▶ API ──write──▶ MongoDB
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
- Two authenticated users: `nodered` (bridge) and `gateway` (IoT gateways)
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
  "deviceID": "GW-TEMP-01",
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

### 3.5 IoT Device Lifecycle Management

Every IoT device is registered, tracked, and managed through a dedicated lifecycle:

```
     register
        │
        ▼
   ┌──────────┐     activate     ┌────────┐
   │REGISTERED │───────────────▶│ ACTIVE  │
   └──────────┘                 └────┬───┘
                                     │
                          suspend ◀──┤──▶ revoke
                            │        │       │
                            ▼        │       ▼
                      ┌───────────┐  │  ┌─────────┐
                      │ SUSPENDED │──┘  │ REVOKED  │
                      └───────────┘     └──────────┘
                       (reactivate)      (terminal)
```

**IoT device data model:**

| Field | Type | Description |
|-------|------|-------------|
| `deviceID` | String, unique | Device identifier (e.g., `GW-TEMP-01`) |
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

### 3.6 Gateway Cryptographic Signing

The platform implements a **gateway signing** model where the IoT gateway signs telemetry data with a monotonic sequence number for anti-replay protection:

```
  IoT Gateway                                    API Server
      │                                              │
      │ 1. canonicalize(payload)                     │
      │ 2. sign(canonical) + sequenceNumber ───────▶ │
      │    gatewaySignature                          │
      │                                              │ 3. verify gateway
      │                                              │    signature
      │                                              │ 4. check sequenceNumber
      │                                              │    > lastSequenceNumber
      │                                              │ 5. record
      │                                              │    signatureVerified
```

**Implemented algorithms:**
- **Ed25519** (default): 256-bit elliptic curve, high performance, compact signatures
- **ECDSA P-256**: NIST standard curve, widely supported

**Key format:** Base64-encoded DER (SPKI for public keys, PKCS8 for private keys)

**Signing flow:**
1. **Gateway signs:** `canonicalize(payload)` → deterministic JSON with sorted keys → `gatewaySignature`
2. **Anti-replay:** Each telemetry submission includes a `sequenceNumber` that must be strictly greater than the device's `lastSequenceNumber`
3. **API verifies:** Gateway signature verified against the device's registered public key; sequence number validated; result stored as `signatureVerified` in audit trail

**Backward compatibility:** Telemetry without signature fields is accepted (unsigned mode). The signature fields use an all-or-nothing validation — either all 3 fields (`signedPayload`, `gatewaySignature`, `gatewayAlgorithm`) are present (with `sequenceNumber`) or none.

**CLI tool (`crypto-cli.js`):**
- `generate-keys [algorithm]` — Generate Ed25519 or ECDSA-P256 key pair
- `device-sign <payload> <privateKey> [algorithm]` — Sign payload as gateway
- `full-sign <payload> <gatewayKey> [algorithm]` — Complete gateway signing

### 3.7 Tamper-Evident Audit Trail

Every state change produces a hash-chained audit log entry, forming a blockchain-inspired append-only ledger:

```
┌──────────────┐    ┌──────────────┐    ┌──────────────┐
│  Entry #1    │    │  Entry #2    │    │  Entry #3    │
│              │    │              │    │              │
│ prevHash: 0… │──▶│ prevHash:    │──▶│ prevHash:    │
│ currHash: a… │    │   a…         │    │   b…         │
│              │    │ currHash: b… │    │ currHash: c… │
└──────────────┘    └──────────────┘    └──────────────┘
    genesis               chained             chained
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

### 3.8 Automated Quality Enforcement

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
  "recordedByDevice": "GW-TEMP-01"
}
```

### 3.9 Recall and Invalidation

Two recall mechanisms are implemented:

- **Single pack invalidation:** `PUT /api/recall/invalidate` — Invalidates one medicine pack by `productID` with a mandatory `reason`. Only non-terminal packs can be invalidated.
- **Batch recall:** `PUT /api/recall/batch` — Invalidates all non-terminal packs in a batch by `batchID` with a `reason`. Returns a list of all affected packs.

Both operations:
- Check the state machine (terminal states cannot be re-invalidated)
- Append an audit log entry recording the reason
- Are restricted to REGULATOR and MANUFACTURER roles

### 3.10 Digital Passport

Each medicine pack can carry a **digital passport** with integrity hashes for associated documents:

| Field | Description |
|-------|-------------|
| `imageHash` | SHA-256 of the product image |
| `qualityCertHash` | SHA-256 of the quality certificate |
| `rawTelemetryHash` | SHA-256 of the raw telemetry archive |
| `gmpCertificateHash` | SHA-256 of the GMP (Good Manufacturing Practice) certificate |

These hashes enable off-chain document verification: any party can hash the document they received and compare it against the on-chain passport entry.

### 3.11 Frontend Application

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

### 3.12 Containerized Deployment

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

### Authentication

| Method | Endpoint | Auth | Body | Description |
|--------|----------|------|------|-------------|
| POST | `/api/auth/register` | Public | `{ email, password, role, organizationName, licenseNumber }` | Register a new participant |
| POST | `/api/auth/login` | Public | `{ email, password }` | Authenticate and receive JWT |
| PUT | `/api/auth/signing-key` | Bearer | `{ publicKey, keyAlgorithm? }` | Set entity signing public key |

### Medicine

| Method | Endpoint | Auth | Roles | Body |
|--------|----------|------|-------|------|
| POST | `/api/medicine/init` | Bearer | MFG | `{ productID, batchID, name, expiryDate, constraints, location?, passport? }` |

### Custody

| Method | Endpoint | Auth | Roles | Body |
|--------|----------|------|-------|------|
| PUT | `/api/custody/transfer` | Bearer | MFG, LOG | `{ productID, newOwnerOrg, location? }` |
| PUT | `/api/custody/receive-at-pharmacy` | Bearer | PHARM | `{ productID, location? }` |
| PUT | `/api/custody/deliver-to-patient` | Bearer | PHARM | `{ productID }` |

### Telemetry

| Method | Endpoint | Auth | Roles | Body |
|--------|----------|------|-------|------|
| PUT | `/api/telemetry/update` | Bearer | MFG, LOG | `{ productID, deviceID, temperature?, humidity?, location?, signedPayload?, gatewaySignature?, gatewayAlgorithm?, sequenceNumber? }` |

### Query

| Method | Endpoint | Auth | Roles | Description |
|--------|----------|------|-------|-------------|
| GET | `/api/query/provenance/:productID` | Bearer | All | Full provenance with audit trail and chain integrity |

### Recall

| Method | Endpoint | Auth | Roles | Body |
|--------|----------|------|-------|------|
| PUT | `/api/recall/invalidate` | Bearer | REG, MFG | `{ productID, reason }` |
| PUT | `/api/recall/batch` | Bearer | REG, MFG | `{ batchID, reason }` |

### Gateways

| Method | Endpoint | Auth | Roles | Body |
|--------|----------|------|-------|------|
| POST | `/api/gateways/register` | Bearer | MFG, LOG | `{ deviceID, deviceType, publicKey, keyAlgorithm?, calibrationDate, metadata? }` |
| PUT | `/api/gateways/activate` | Bearer | MFG, LOG | `{ deviceID }` |
| PUT | `/api/gateways/suspend` | Bearer | MFG, LOG, REG | `{ deviceID, reason }` |
| PUT | `/api/gateways/revoke` | Bearer | MFG, LOG, REG | `{ deviceID, reason }` |
| PUT | `/api/gateways/rotate-key` | Bearer | MFG, LOG | `{ deviceID, newPublicKey, keyAlgorithm? }` |
| GET | `/api/gateways` | Bearer | MFG, LOG, REG | — |
| GET | `/api/gateways/:deviceID` | Bearer | MFG, LOG, REG | — |

### Health

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/health` | Public | `{ status: "ok", timestamp }` |

---

## 5. Implemented Security Measures

| Category | Implementation | Details |
|----------|---------------|---------|
| **Authentication** | JWT (jsonwebtoken v9) | HS256, 24h expiry, secret from env var |
| **Password storage** | bcrypt (bcryptjs v3) | 10 salt rounds, plaintext never stored |
| **Authorization** | RBAC middleware | Role checked on every protected endpoint; 403 with descriptive error |
| **Input validation** | Zod schemas on every endpoint | `safeParse()` with `error.flatten()` details on 400 |
| **Cross-field validation** | Zod `.refine()` | Signature fields: all-or-nothing (3 fields together or none) |
| **Cryptographic signing** | Ed25519 + ECDSA P-256 | Gateway single-signature with anti-replay via Node.js `crypto` module |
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

### Unit and Integration Tests (114 test cases)

| Test Suite | Cases | Covers |
|------------|-------|--------|
| `stateMachine.test.ts` | ~33 | All valid transitions, all invalid transitions, terminal state detection |
| `auth.test.ts` | 9 | Registration, login, duplicate email, JWT middleware, health check |
| `auditService.test.ts` | 6 | Hash chain creation, sequential chaining, tamper detection |
| `crypto.test.ts` | 13 | Ed25519 + ECDSA key generation, sign/verify, gateway signing, mixed algorithms, tamper rejection |
| `lifecycle.test.ts` | 53 | Full E2E lifecycle, telemetry (normal + breach), device management (register/activate/suspend/revoke/rotate), signed telemetry verification, provenance, invalidation, batch recall |

**Test infrastructure:** Jest 30 + ts-jest + Supertest + mongodb-memory-server (in-memory MongoDB for isolation)

### E2E Docker Tests (22 assertions)

`e2e-signed-telemetry.sh` — Tests the full MQTT → Node-RED → API pipeline in a live Docker environment:
1. Register MANUFACTURER + LOGISTICS users
2. Register and activate IoT device with generated keypair
3. Setup entity signing key on organization
4. Create medicine and transfer to DISTRIBUTION
5. Gateway-signed telemetry via MQTT → verify in provenance
6. Unsigned telemetry (backward compatibility)
7. Signed breach → auto-invalidation + MQTT alert verification
8. Revoked device → telemetry rejected
9. Cross-organization device → telemetry rejected

### Manual Test Script (14 sections)

`maual-tests.sh` — Interactive script testing the full platform lifecycle through REST API calls covering:
registration, login, medicine initialization, custody transfers, telemetry, provenance, invalidation, batch recall, breach auto-invalidation, and authentication edge cases.

---

## 7. Requirements That Should Be Added

### 7.1 Security Hardening

#### 7.1.1 HTTP Security Headers (Helmet)

**Current state:** The API does not set security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Strict-Transport-Security`, `Content-Security-Policy`, etc.).

**Vulnerability without it:**
- **Clickjacking** — The application can be embedded in a malicious iframe
- **MIME-type sniffing** — Browsers may interpret uploads as executable content
- **Cross-site scripting (XSS)** — No Content-Security-Policy to restrict script sources
- **Protocol downgrade** — Without HSTS, users can be forced onto HTTP

**Recommendation:** Add `helmet` middleware to Express. This sets secure defaults for ~15 HTTP headers in a single line of code.

---

#### 7.1.2 Rate Limiting

**Current state:** No rate limiting is applied to any endpoint.

**Vulnerability without it:**
- **Brute-force login attacks** — Unlimited attempts against `/api/auth/login`
- **Credential stuffing** — Automated tools testing leaked passwords
- **Denial of Service (DoS)** — Flooding any endpoint to exhaust server resources
- **Telemetry flooding** — A compromised device or script could submit unlimited telemetry entries, filling the database and overwhelming the audit chain

**Recommendation:** Apply tiered rate limiting:

| Tier | Endpoints | Limit | Key |
|------|-----------|-------|-----|
| Auth | `/api/auth/*` | 10 req/min | IP |
| Telemetry | `/api/telemetry/*` | 60 req/min | deviceID |
| Write | All PUT/POST | 30 req/min | user ID |
| General | All | 100 req/min | IP |

Use `express-rate-limit` with a Redis store for distributed deployments.

---

#### 7.1.3 CORS Policy Restriction

**Current state:** CORS is configured as `cors()` with no options, accepting requests from any origin.

**Vulnerability without it:** Any website on the internet can make authenticated API requests if the browser has a valid JWT stored, enabling cross-site request forgery from malicious sites.

**Recommendation:** Restrict to the platform's own frontend origin and any trusted integration partners:
```ts
app.use(cors({
  origin: process.env.ALLOWED_ORIGINS?.split(',') || 'http://localhost:8080',
  credentials: true
}));
```

---

#### 7.1.4 Refresh Tokens and Token Revocation

**Current state:** A single 24-hour JWT is issued at login. It cannot be revoked.

**Vulnerability without it:**
- If a token is stolen (e.g., via XSS, log leak, or man-in-the-middle), the attacker has access for up to 24 hours
- There is no way to force-logout a compromised account
- Logout in the frontend only deletes the local token; the token remains valid server-side

**Recommendation:**
- Short-lived access token (15 min) + long-lived refresh token (7 days) in `httpOnly` secure cookie
- Token revocation list (Redis or MongoDB TTL collection)
- Forced logout capability for administrators
- Refresh token rotation (new refresh token on each use, invalidate the old one)

---

#### 7.1.5 Account Lockout and Login Throttling

**Current state:** There is no limit or lockout on failed login attempts.

**Vulnerability without it:** Attackers can make unlimited password guesses per account. Even with bcrypt, slow brute-force attacks over time will succeed on weak passwords.

**Recommendation:**
- Lock accounts after 5 consecutive failed attempts
- Exponential backoff (1 min, 5 min, 15 min, 1 hour)
- Log failed attempts in the audit trail
- Email notification on lockout
- Admin unlock capability

---

#### 7.1.6 Registration Approval Workflow

**Current state:** Anyone can self-register with any role (REGULATOR, MANUFACTURER, etc.) without verification.

**Vulnerability without it:** A malicious actor could:
- Register as REGULATOR and issue fraudulent recalls, invalidating legitimate medicine
- Register as MANUFACTURER and create counterfeit digital twins
- Register as any organization name and submit telemetry on behalf of a legitimate company

**Recommendation:**
- Registration creates a `PENDING` account that cannot authenticate
- A platform administrator (new ADMIN role) reviews and approves/rejects registrations
- Verify organization identity through license numbers against an external registry
- Alternatively: invitation-only registration with organization-scoped invite codes

---

#### 7.1.7 TLS/HTTPS Enforcement

**Current state:** All traffic (HTTP API, MQTT, database connections) is unencrypted.

**Vulnerability without it:**
- **Man-in-the-middle (MITM):** JWT tokens, credentials, and telemetry data can be captured in transit
- **Telemetry tampering:** MQTT messages can be modified between gateway and broker
- **Session hijacking:** Bearer tokens visible on the network
- **Credential theft:** Login passwords transmitted in plaintext

**Recommendation:**
- **HTTPS:** TLS termination at Nginx with Let's Encrypt certificates; HTTP→HTTPS redirect; HSTS header
- **MQTTS:** Mosquitto TLS on port 8883; client certificate authentication for IoT devices for mutual authentication
- **MongoDB TLS:** Enable TLS for MongoDB connections (`ssl: true` in connection string)
- **Internal mTLS:** For highly sensitive deployments, mutual TLS between all containers

---

#### 7.1.8 NoSQL Injection Prevention

**Current state:** Zod validates input types, but there is no explicit MongoDB operator sanitization.

**Vulnerability without it:** An attacker could submit `{ "email": { "$gt": "" } }` in a login request. While Mongoose provides some protection through schema typing, complex queries or aggregation pipelines may be vulnerable to operator injection.

**Recommendation:** Add `express-mongo-sanitize` middleware to strip `$` and `.` prefixes from request bodies and query strings. This provides defense in depth alongside Zod's type validation.

---

#### 7.1.9 JWT Secret Management and Key Rotation

**Current state:** The JWT signing secret is a static symmetric key loaded from an environment variable. If compromised, all tokens (past and future) can be forged.

**Vulnerability without it:** A single key compromise (via log leak, config exposure, container escape) permanently breaks authentication until the key is manually rotated and all users re-authenticate.

**Recommendation:**
- Switch to asymmetric JWT signing (RS256 or EdDSA) — the public key can be distributed without risk
- Implement key rotation using `kid` (Key ID) in JWT headers
- Maintain a key registry: active key for signing, retired keys for verification during rotation window
- Automated rotation schedule (e.g., quarterly)

---

#### 7.1.10 Sensitive Data Exposure Prevention

**Current state:** API error responses may leak internal details (stack traces in development, Mongoose error messages). The Participant model does not explicitly exclude `passwordHash` from query results.

**Vulnerability without it:**
- Stack traces reveal internal file paths, library versions, and logic
- Detailed Mongoose errors reveal field names and validation rules
- Password hashes returned in responses can be attacked offline

**Recommendation:**
- Add `select: false` on the `passwordHash` field in the schema, or always use `.select('-passwordHash')`
- Add `toJSON` transforms on Mongoose models to strip sensitive fields
- Use generic error messages in production; detailed errors only when `NODE_ENV=development`
- Never log JWTs, passwords, or private keys

---

#### 7.1.11 HSM/TPM Integration for Production Key Management

**Current state:** All cryptographic operations are software-based. Private keys are stored as plaintext Base64 strings in environment variables, CLI arguments, and gateway key files.

**Vulnerability without it:** A server or device compromise exposes all signing keys, allowing an attacker to forge gateway signatures — defeating the entire gateway signing security model.

**Recommendation:**
- **Server side:** Integrate entity signing keys with an HSM (AWS CloudHSM, Azure Key Vault, HashiCorp Vault) — keys never leave the secure enclave
- **Device side:** Use TPM (Trusted Platform Module) on IoT devices for device key storage and signing operations
- **Key wrapping:** If HSM is not available, encrypt private keys at rest with a master key and decrypt only in memory

---

#### 7.1.12 Audit Log Immutability Enforcement

**Current state:** The audit trail is hash-chained (tamper-evident via `verifyChain()`), but stored in a standard MongoDB collection. A database administrator could modify entries and recompute all subsequent hashes, making the tampering undetectable.

**Vulnerability without it:** The tamper-detection model relies on the database being honest. An insider with database access could:
- Delete audit entries and recompute the chain
- Modify telemetry values retroactively
- Erase evidence of environmental breaches

**Recommendation:**
- **External anchoring:** Periodically publish hash chain roots (Merkle roots) to an external immutable system (public blockchain, timestamping authority like RFC 3161)
- **Independent verification:** The REGULATOR stores periodic chain snapshots in a separate system — comparing snapshots detects retroactive modifications
- **Write-once storage:** Store audit logs in an append-only medium (AWS QLDB, Azure Immutable Blob Storage)
- **Multi-party verification:** At least two organizations must hold copies of the chain for cross-verification

---

#### 7.1.13 Request Payload Size Limits

**Current state:** `express.json()` is used without a body size limit.

**Vulnerability without it:** An attacker can send a multi-gigabyte JSON payload to exhaust server memory, causing a denial of service. A 1GB JSON body would be parsed into memory before any validation occurs.

**Recommendation:**
```ts
app.use(express.json({ limit: '1mb' }));
```

---

#### 7.1.14 API Versioning

**Current state:** No API versioning. All routes use `/api/` prefix.

**Vulnerability without it:** Breaking changes to endpoints will disrupt all consumers simultaneously (frontend, Node-RED, external integrations). In a pharmaceutical supply chain, API downtime can halt medicine distribution.

**Recommendation:** Version all routes: `/api/v1/auth/login`. Support parallel versions during migration periods with deprecation notices.

---

#### 7.1.15 Dependency Vulnerability Scanning

**Current state:** No automated dependency scanning or security auditing is configured.

**Vulnerability without it:** Known CVEs in transitive dependencies can introduce vulnerabilities that remain undetected until exploited.

**Recommendation:**
- Run `npm audit` in CI/CD pipeline, fail on critical/high vulnerabilities
- Integrate Dependabot or Snyk for automated vulnerability PRs
- Pin all dependency versions (lock files are already committed)
- Periodic review of dependency health and maintenance status

---

#### 7.1.16 CSRF Protection

**Current state:** No CSRF tokens are used. Authentication relies on the `Authorization` header with Bearer tokens.

**Vulnerability without it:** While Bearer tokens in headers are not automatically sent by browsers (unlike cookies), if the platform ever adopts cookie-based auth for refresh tokens, CSRF becomes critical. Additionally, any pre-flight CORS configuration error could expose the API.

**Recommendation:** If cookies are used for refresh tokens, implement CSRF tokens (double-submit cookie pattern or synchronizer token). Even with header-based auth, add CSRF protection as defense in depth.

---

### 7.2 Usability Improvements

#### 7.2.1 Frontend Signature Verification Display

**Current state:** The backend sends `signatureVerified` in telemetry responses and every `UpdateTelemetry` audit entry, but the frontend does not display this information anywhere. Users cannot see whether telemetry data was cryptographically verified.

**Why it matters:** The entire gateway signing system is invisible to users. A REGULATOR auditing provenance cannot distinguish between verified and unverified telemetry, defeating the purpose of cryptographic signing from a trust perspective.

**Recommendation:**
- Signature verification badge (✓ verified / ✗ failed / — unsigned) in telemetry results
- Per-entry signature status in the AuditTimeline component
- Filter audit entries by signature status on the provenance page
- Visual indicator on TelemetryChart data points (e.g., different marker for signed readings)
- Add `signatureVerified` to the `TelemetryResponse` type in the frontend

---

#### 7.2.2 Real-Time Telemetry Dashboard

**Current state:** Telemetry data can only be viewed historically through the provenance page. There is no live view.

**Why it matters:** Logistics managers and warehouse operators need real-time visibility into cold chain conditions. By the time a breach shows up in the audit trail, the medicine is already invalidated.

**Recommendation:**
- WebSocket or Server-Sent Events (SSE) endpoint for real-time telemetry push
- Live dashboard with current temperature/humidity gauges per medicine pack
- Alert feed showing recent violations and auto-invalidations as they happen
- Device health overview (last seen, online/offline status)

---

#### 7.2.3 Search, Filtering, and Pagination

**Current state:** Medicine and device lists have no server-side pagination, filtering, or sorting. All records are returned in a single response.

**Why it matters:** A pharmaceutical company may track tens of thousands of medicine packs and hundreds of devices. Without pagination, list endpoints will become unusably slow and memory-intensive.

**Recommendation:**
- Server-side pagination: `?page=1&limit=20` with total count in response headers
- Filter by: state, organization, batch ID, date range, device type, device status
- Full-text search on productID, batchID, name
- Sortable columns (creation date, state, owner, last seen)
- Frontend table with pagination controls and filter dropdowns

---

#### 7.2.4 Export and Reporting

**Current state:** The provenance page has an Export button, but comprehensive reporting is limited.

**Why it matters:** Regulators require formal compliance reports. Logistics operators need manifests. Manufacturers need batch quality reports. PDF and CSV exports enable integration with existing pharmaceutical compliance workflows.

**Recommendation:**
- PDF export of provenance history with chain integrity attestation (regulatory audit)
- CSV export of telemetry readings for analysis in Lab Information Management Systems
- Batch compliance reports (all packs in a batch with status summary)
- Custody chain reports (per-organization inventory movements)
- Scheduled email reports for organization administrators

---

#### 7.2.5 Multi-Language Support (i18n)

**Current state:** All UI text is hardcoded in English.

**Why it matters:** Pharmaceutical supply chains are international. EU Falsified Medicines Directive applies across 27 member states with 24 official languages. Local regulatory bodies may require interfaces and reports in their official language.

**Recommendation:** Integrate `react-i18next` with JSON translation files. Priority languages: English, Spanish, French, German, Chinese. Use ICU message format for pluralization and date/number formatting.

---

#### 7.2.6 Accessibility (a11y)

**Current state:** No explicit accessibility testing or WCAG compliance verification has been performed.

**Why it matters:** Pharmaceutical platforms must be usable by all personnel. Accessibility is also a legal requirement in many jurisdictions (EU EAA, US ADA/Section 508).

**Recommendation:**
- Audit with `axe-core` and fix critical/serious issues
- WCAG 2.1 AA compliance as minimum target
- `aria-label` attributes on all interactive elements
- Keyboard navigation for all features
- Sufficient color contrast (not relying on color alone for status)
- Screen reader testing (NVDA, VoiceOver)

---

#### 7.2.7 Mobile Responsiveness and PWA

**Current state:** Tailwind CSS provides responsive utilities, but the application has not been specifically optimized or tested for mobile devices.

**Why it matters:** Warehouse and logistics personnel use tablets and phones for scanning and receiving in the field. Pharmacy staff may use tablets at the counter.

**Recommendation:**
- Test and optimize all pages for mobile viewports (320px–768px)
- QR/barcode scanner integration for productID entry (camera-based)
- Progressive Web App (PWA) for offline access during delivery routes
- Touch-friendly buttons (minimum 44×44px target size)
- Pull-to-refresh on list pages

---

#### 7.2.8 Notification System

**Current state:** Users have no way to be notified of critical events except by manually checking the platform.

**Why it matters:** A temperature breach that invalidates medicine during overnight transport will not be noticed until someone logs in. Recalls affecting a pharmacy's inventory require immediate action.

**Recommendation:**
- In-app notification center with unread count badge on the Navbar
- Email notifications for critical events: breach invalidation, recall, device revocation
- Configurable notification preferences (per event type, per delivery channel)
- WebSocket push for real-time browser notifications
- Consider SMS for critical alerts (regulatory recalls)

---

#### 7.2.9 Batch Operations in UI

**Current state:** All write operations are single-record (one form per medicine, one form per device, one transfer per pack).

**Why it matters:** Real logistics involves pallets of hundreds of medicine packs transferred together. Manufacturing lines produce thousands of packs per batch. Single-record operations make the platform impractical at scale.

**Recommendation:**
- Bulk transfer: select multiple packs from a list and transfer in one operation
- CSV upload for batch medicine initialization
- Bulk device registration for fleet provisioning
- Select-all and bulk status changes on the device list
- Progress indicators for long-running batch operations

---

#### 7.2.10 User Profile and Organization Management

**Current state:** Users cannot change their password, update their profile, or manage organization settings. There is no organization-level dashboard.

**Why it matters:** Password changes are essential for security hygiene. Organizations need visibility into their fleet, inventory, and team members.

**Recommendation:**
- Password change endpoint and UI
- User profile page (view/edit email, org info)
- Organization dashboard: device count, active medicines, recent violations, team members
- Team management (invite members, view roles)
- Organization-level settings (default environmental thresholds, notification preferences)

---

### 7.3 Operational Requirements

#### 7.3.1 Centralized Logging and Observability

**Current state:** Logs are scattered across 5 containers with no aggregation or correlation.

**Why it matters:** Debugging production issues requires SSH into each container. In a pharmaceutical supply chain, audit requirements may demand centralized, searchable, and retainable logs.

**Recommendation:**
- ELK stack (Elasticsearch + Logstash + Kibana) or Loki + Grafana for log aggregation
- Structured JSON logging from the API with correlation IDs for request tracing
- Log retention policy aligned with pharmaceutical regulations (often 5+ years)
- Dashboard for log search, filtering, and alerting

---

#### 7.3.2 Monitoring, Metrics, and Alerting

**Current state:** Health checks exist, but there is no metrics collection, performance monitoring, or automated alerting.

**Why it matters:** Without monitoring, performance degradation, error rate spikes, and resource exhaustion go undetected until they cause downtime.

**Recommendation:**
- Prometheus `/metrics` endpoint on the API (request latency, error rates, active connections)
- Grafana dashboards for API performance, MongoDB query times, MQTT throughput
- Alertmanager rules: API errors > 5%, response time > 2s, disk > 80%, container restarts
- Uptime monitoring for all 5 containers with PagerDuty/Opsgenie integration

---

#### 7.3.3 Database Backups and Recovery

**Current state:** MongoDB data is stored in a Docker named volume with no backup strategy.

**Why it matters:** Volume corruption, accidental deletion, or hardware failure results in total data loss — including the entire audit trail which is the core regulatory artifact.

**Recommendation:**
- Automated daily `mongodump` to external storage (S3-compatible, NFS)
- Point-in-time recovery capability with MongoDB oplog backup
- Automated backup verification: periodic restore-and-check
- Retention: 30 days daily, 12 months weekly, 5 years monthly (for regulatory compliance)
- Documented and tested restore procedure

---

#### 7.3.4 CI/CD Pipeline

**Current state:** No continuous integration or deployment pipeline. Tests must be run manually.

**Why it matters:** Manual testing is error-prone. Without CI, broken code can be deployed without running the test suite. Without CD, deployments are manual and inconsistent.

**Recommendation:** GitHub Actions / GitLab CI pipeline:
1. **Lint** — ESLint (backend + frontend)
2. **Type check** — `tsc --noEmit` (backend + frontend)
3. **Unit tests** — Jest (`npm test`)
4. **Docker build** — Build all images
5. **E2E tests** — Docker compose + integration scripts
6. **Security scan** — `npm audit`, container image scan (Trivy)
7. **Deploy** — Staging (automatic on merge to main), production (manual approval)

---

#### 7.3.5 Horizontal Scalability

**Current state:** The API is a single container with no horizontal scaling strategy.

**Why it matters:** Under load (batch operations, multiple logistics companies reporting telemetry simultaneously), a single API container becomes a bottleneck.

**Recommendation:**
- The stateless API design already allows horizontal scaling behind a load balancer
- MongoDB replica set for read scaling and high availability
- Redis for shared rate limiting state and distributed session data
- Mosquitto bridge mode or EMQX cluster for MQTT horizontal scaling
- Container orchestration with Kubernetes for auto-scaling based on load

---

#### 7.3.6 Disaster Recovery Plan

**Current state:** No documented disaster recovery procedure.

**Why it matters:** In a regulated pharmaceutical supply chain, unplanned downtime blocks medicine distribution. Regulatory bodies may require documented recovery procedures and defined SLAs.

**Recommendation:**
- Define RTO (Recovery Time Objective): < 1 hour
- Define RPO (Recovery Point Objective): < 15 minutes
- MongoDB replica set with automated failover
- Infrastructure as Code (Terraform/Pulumi) for reproducible environments
- Documented runbook for each failure scenario
- Regular disaster recovery drills (quarterly)

---

#### 7.3.7 Compliance and Regulatory Documentation

**Current state:** The platform enforces pharmaceutical supply chain rules, but there is no formal compliance mapping to regulatory standards.

**Why it matters:** For the platform to be used in production, it must demonstrate compliance with applicable regulations. Without formal mapping, regulatory auditors cannot verify coverage.

**Recommendation:**
- Map features to **EU Falsified Medicines Directive (FMD)** articles
- Map features to **Drug Supply Chain Security Act (DSCSA)** requirements (US market)
- **Good Distribution Practice (GDP)** compliance checklist
- **GxP** validation documentation (IQ/OQ/PQ)
- On-demand compliance report generation with current system status
- Traceability matrix linking requirements → features → tests

---

#### 7.3.8 Data Retention and Archival Policy

**Current state:** All data is retained indefinitely in MongoDB with no archival strategy.

**Why it matters:** As the platform scales, the database will grow unboundedly. Pharmaceutical regulations require specific retention periods, and old data should be archived to maintain query performance.

**Recommendation:**
- Define retention periods per data type (audit logs: 10+ years, telemetry: 5 years, device metadata: 3 years after revocation)
- Automated archival to cold storage (S3 Glacier, Azure Cool Blob)
- Maintain audit trail accessibility: archived data must remain queryable for regulatory requests
- Database compaction and index optimization for active data

---

## 8. Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `NODE_ENV` | No | `development` | Runtime environment |
| `PORT` | No | `3000` | API server port |
| `MONGO_ROOT_USERNAME` | Yes | — | MongoDB root user (Docker init) |
| `MONGO_ROOT_PASSWORD` | Yes | — | MongoDB root password |
| `MONGO_APP_USERNAME` | No | `pharma_app` | MongoDB application user |
| `MONGO_APP_PASSWORD` | Yes | — | MongoDB application password |
| `MONGO_DB_NAME` | No | `pharma-dt` | MongoDB database name |
| `JWT_SECRET` | Yes | — | JWT signing secret (min 32 chars recommended) |
| `JWT_EXPIRES_IN` | No | `24h` | JWT token time-to-live |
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

## 9. Project Structure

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
├── sensor-simulator.sh          # MQTT IoT gateway simulator
├── e2e-signed-telemetry.sh      # 23 E2E gateway signing tests
├── maual-tests.sh               # Interactive manual test script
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
│   │   ├── AuditService.ts      # SHA-256 hash chain management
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
│   ├── auth.test.ts             # 9 tests
│   ├── lifecycle.test.ts        # 53 tests
│   ├── stateMachine.test.ts     # ~33 tests
│   ├── auditService.test.ts     # 6 tests
│   └── crypto.test.ts           # 13 tests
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
    ├── platform-architecture.mmd
    ├── state-transitions.mmd
    ├── device-lifecycle.mmd
    ├── blockchain.mmd
    ├── entity-vs-device-signing.mmd
    ├── seq-{1-8}-*.mmd          # Sequence diagrams
    └── platform/controller/     # Controller flow diagrams
```

---

## 10. Quick Start

### Prerequisites

- Docker Engine 24+ and Docker Compose v2
- Node.js 20+ (for local development)
- Git

### 1. Clone and configure

```bash
git clone <repository-url>
cd pharma-dt-platform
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
./maual-tests.sh
```

---

## License

This project is part of a Master's program research project (M2 Cybersécurité).
