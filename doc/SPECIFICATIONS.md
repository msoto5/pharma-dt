# Pharma DT Platform — Specifications v2.0

> **Pharma Digital Twin Platform**: A blockchain-inspired pharmaceutical supply chain platform with IoT-based cold chain monitoring, digital twin lifecycle management, and gateway-based cryptographic telemetry signing.

**Version:** 2.0.0
**Date:** 8 March 2026

---

- [Pharma DT Platform — Specifications v2.0](#pharma-dt-platform--specifications-v20)
  - [1. Platform Overview](#1-platform-overview)
    - [Key Actors](#key-actors)
  - [2. Architecture Overview](#2-architecture-overview)
    - [2.1 Physical Architecture (Gateway Model)](#21-physical-architecture-gateway-model)
  - [3. Implemented Specifications](#3-implemented-specifications)
    - [3.1 Digital Twin Lifecycle](#31-digital-twin-lifecycle)
      - [State Transitions](#state-transitions)
    - [3.2 Digital Twin Data Model](#32-digital-twin-data-model)
    - [3.3 Identity and Access Control](#33-identity-and-access-control)
    - [3.4 Custody Chain Management](#34-custody-chain-management)
    - [3.5 IoT Telemetry Pipeline](#35-iot-telemetry-pipeline)
    - [3.6 Gateway Lifecycle Management](#36-gateway-lifecycle-management)
    - [3.7 Gateway Cryptographic Signing](#37-gateway-cryptographic-signing)
    - [3.8 Tamper-Evident Audit Trail](#38-tamper-evident-audit-trail)
    - [3.9 Automated Quality Enforcement](#39-automated-quality-enforcement)
    - [3.10 Recall and Invalidation](#310-recall-and-invalidation)
    - [3.11 Digital Passport](#311-digital-passport)
    - [3.12 Frontend Application](#312-frontend-application)
    - [3.13 Containerized Deployment](#313-containerized-deployment)
  - [4. API Reference](#4-api-reference)
  - [5. IoT Integration (MQTT + Node-RED)](#5-iot-integration-mqtt--node-red)
    - [Physical Architecture](#physical-architecture)
    - [Mosquitto (MQTT Broker)](#mosquitto-mqtt-broker)
    - [Node-RED (Flow Engine)](#node-red-flow-engine)
    - [Gateway Simulator](#gateway-simulator)
    - [End-to-End IoT Test](#end-to-end-iot-test)
  - [6. Security Considerations](#6-security-considerations)
    - [6.1 Gateway Key Storage](#61-gateway-key-storage)
    - [6.2 Anti-Replay Protection](#62-anti-replay-protection)
    - [6.3 Key Rotation and Revocation](#63-key-rotation-and-revocation)
    - [6.4 The Oracle Problem](#64-the-oracle-problem)
    - [6.5 Transport Security](#65-transport-security)
    - [6.6 Sensor Spoofing Limitations](#66-sensor-spoofing-limitations)
    - [6.7 Clock Synchronization](#67-clock-synchronization)
    - [6.8 Gateway Compromise Blast Radius](#68-gateway-compromise-blast-radius)
    - [6.9 Network and Infrastructure Security](#69-network-and-infrastructure-security)
    - [6.10 Credential Management](#610-credential-management)
  - [7. Implemented Security Measures](#7-implemented-security-measures)
  - [8. Testing Coverage](#8-testing-coverage)
    - [Unit and Integration Tests](#unit-and-integration-tests)
    - [E2E Docker Tests](#e2e-docker-tests)
    - [Manual Test Script](#manual-test-script)
  - [9. Environment Variables](#9-environment-variables)
  - [10. Project Structure](#10-project-structure)
  - [11. Quick Start](#11-quick-start)
    - [Prerequisites](#prerequisites)
    - [1. Clone and configure](#1-clone-and-configure)
    - [2. Start the platform](#2-start-the-platform)
    - [3. Bootstrap the Node-RED service account](#3-bootstrap-the-node-red-service-account)
    - [4. Access the platform](#4-access-the-platform)
    - [5. Run tests](#5-run-tests)
  - [12. Troubleshooting](#12-troubleshooting)
    - [API container is restarting](#api-container-is-restarting)
    - ["Missing required environment variable"](#missing-required-environment-variable)
    - [Tests fail with "ECONNREFUSED"](#tests-fail-with-econnrefused)
    - [Docker DNS resolution failure](#docker-dns-resolution-failure)
    - [Port already in use](#port-already-in-use)
    - [Mosquitto container fails to start](#mosquitto-container-fails-to-start)
    - [Node-RED shows "Login failed" errors](#node-red-shows-login-failed-errors)
    - [Gateway simulator can't connect to Mosquitto](#gateway-simulator-cant-connect-to-mosquitto)
  - [License](#license)

---

## 1. Platform Overview

The Pharma Digital Twin Platform is a full-stack system for tracking pharmaceutical products from manufacturing to patient delivery. It creates a **digital twin** for each medicine pack, records its entire journey through the supply chain, and monitors environmental conditions in real time through IoT gateways and sensors.

The platform enforces pharmaceutical regulatory requirements by:

- Tracking custody transfers between organizations with role-based permissions
- Monitoring cold chain temperature and humidity via authenticated MQTT gateways
- Automatically invalidating products when environmental thresholds are breached
- Maintaining a SHA-256 hash-chained audit trail for tamper-evident provenance
- Supporting **gateway-based cryptographic signatures** where registered gateways sign telemetry on behalf of their attached sensors
- Providing a web frontend for all supply chain participants

### Key Actors

| Role | Organization Example | Responsibilities |
|------|---------------------|-----------------|
| **MANUFACTURER** | PharmaCorp | Creates digital twins, initiates shipments, registers gateways |
| **LOGISTICS** | LogisCorp | Transports medicines, monitors telemetry via gateways |
| **PHARMACY** | HealthPharm | Receives medicines, dispenses to patients |
| **REGULATOR** | GovRegulator | Audits provenance, suspends/revokes gateways, issues recalls |

---

## 2. Architecture Overview

- [Architecture Overview](./diagrams/architecture-overview.mmd)

```mermaid
---
title: Architecture Overview
---
%%{init: {'theme': 'default'}}%%
flowchart LR
    subgraph Docker["Docker Network (pharma-internal)"]
        Frontend["Frontend<br/>React 19<br/>Vite 7<br/>Tailwind"] --> Nginx["Nginx<br/>:80/:8080<br/>reverse proxy"]
        Nginx --> REST["REST API<br/>Express<br/>:3000"]
        REST --> Mongo["MongoDB 7<br/>:27017"]
        
        Mosquitto["Eclipse<br/>Mosquitto 2<br/>MQTT :1883<br/>Auth + ACL"] <--> NodeRED["Node-RED<br/>MQTT-to-REST bridge<br/>Auto-login + token cache<br/>Alert routing"]
        
        REST --- NodeRED
    end

    IoTSensors["IoT Sensors<br/>(sensor_sim)<br/>MQTT publish"] --- Mosquitto
```

**5 containers** compose the platform, all connected via the `pharma-internal` bridge network with health checks, resource limits, and named volumes.

- [Docker Compose file](../docker-compose.yml)
- More information in the [Containerized Deployment](#313-containerized-deployment) section below.

### 2.1 Physical Architecture (Gateway Model)

The platform follows an **Entity-Registered Gateway** model where the gateway is the cryptographic trust boundary:

```
  ┌──────────────────────────── Physical Boundary ────────────────────────┐
  │                                                                       │
  │   ┌─────────┐  wired   ┌────────────────────────────────────────┐     │
  │   │ Sensor  │◄────────►│               GATEWAY                  │     │
  │   │ (dumb)  │  I²C/SPI │  ┌─────────┐  ┌──────────┐  ┌───────┐  │     │
  │   └─────────┘          │  │  Read   │→ │Canonical-│→ │  Sign │  │     │
  │   ┌─────────┐  wired   │  │ Sensors │  │  ize     │  │ (priv │  │     │
  │   │ Sensor  │◄────────►│  └─────────┘  └──────────┘  │  key) │  │     │
  │   │ (dumb)  │  GPIO    │                             └───┬───┘  │     │
  │   └─────────┘          │                                 │      │     │
  │                        │  ┌──────────────────────────────┘      │     │
  │                        │  │  MQTT publish (signed payload)      │     │
  │                        │  └──────┬───────────────────────┘      │     │
  │                        └─────────┼──────────────────────────────┘     │
  │                                  │                                    │
  └──────────────────────────────────┼────────────────────────────────────┘
                                     │ MQTT (network)
                                     ▼
  ┌──────────────────────────── Server Side ─────────────────────────────┐
  │                                                                      │
  │   ┌──────────────┐  subscribe  ┌──────────┐   HTTP   ┌──────────┐    │
  │   │  Mosquitto   │────────────►│ Node-RED │─────────►│ REST API │    │
  │   │  MQTT Broker │             │  Bridge  │          │ (verify  │    │
  │   │  (Auth+ACL)  │◄────────────│          │          │  + store)│    │
  │   └──────────────┘   publish   └──────────┘          └──────────┘    │
  │                      (alerts)                                        │
  └──────────────────────────────────────────────────────────────────────┘
```

**Trust model:**
- **Sensors** are dumb (no cryptographic capability). They are physically wired to the gateway via I²C, SPI, GPIO, or similar protocols.
- **Gateways** are the cryptographic trust anchor. Each gateway holds a private key and is registered by an authorized organization (MANUFACTURER or LOGISTICS).
- **The organization attests the gateway** at registration time (via JWT-authenticated API call), establishing a chain of trust: Organization → Gateway → Sensor readings.
- **Node-RED** is a pass-through bridge. It does not sign or modify telemetry — it forwards the gateway-signed payload to the REST API.
- **The REST API** verifies the gateway signature using the gateway's registered public key.

---

## 3. Implemented Specifications

### 3.1 Digital Twin Lifecycle

Every medicine pack is modeled as a digital twin with a deterministic state machine governing its lifecycle:

- [Digital Twin States](./diagrams/dt-states.mmd)

#### State Transitions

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

### 3.2 Digital Twin Data Model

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
| `attachedDeviceIDs` | String[] | Gateway IDs that have reported telemetry for this pack (auto-populated) |
| `constraints` | Object | Environmental thresholds (`minTemp`, `maxTemp`, `minHumidity`, `maxHumidity`) |
| `violations` | Array | Recorded environmental breaches |
| `passport` | Object | Digital passport with document hashes |


### 3.3 Identity and Access Control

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

> **Change from v1:** The `signingPublicKey` and `signingKeyAlgorithm` fields have been removed from the Participant model. Under the gateway signing model, cryptographic keys are managed exclusively at the gateway level, not at the organization/entity level. Organization trust is established through JWT-authenticated gateway registration.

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
| Register gateway | — | ✓ | ✓ | — |
| Activate gateway | — | ✓ | ✓ | — |
| Suspend gateway | ✓ | ✓ | ✓ | — |
| Revoke gateway | ✓ | ✓ | ✓ | — |
| Rotate gateway key | — | ✓ | ✓ | — |
| List / get gateways | ✓ | ✓ | ✓ | — |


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

![IoT Telemetry Pipeline](./diagrams/iot-telemetry-pipeline.mmd)

**Physical data flow:**

```
Sensors ──wired──▶ Gateway ──MQTT──▶ Mosquitto ──subscribe──▶ Node-RED ──REST──▶ API ──write──▶ MongoDB
                  (sign)             (auth)      (pass-through)          (verify)
                                                                            │
                                                                  breach? ──┤
                                                                  ▼         ▼
                                                          auto-invalidate  audit log
                                                                  │
                                              Node-RED ◀──alert───┘
                                                  │
                                        Mosquitto ◀──publish──┘
```

**Key distinction from v1:** Sensors do NOT connect directly to the MQTT broker. Sensors are physically wired to gateways, which aggregate readings, sign them, and publish to MQTT.

**MQTT Authentication and ACL:**
- No anonymous access
- Two authenticated MQTT users: `nodered` (bridge) and `gateway` (gateways)
- Topic-level ACL restrictions:
  - `gateway`: write `pharma/telemetry/#`, read `pharma/alerts/#`
  - `nodered`: read `pharma/telemetry/#`, write `pharma/alerts/#`

**Node-RED bridge flow:**
1. Subscribes to `pharma/telemetry/+` (QoS 1)
2. Extracts `productID` from topic (`pharma/telemetry/{productID}`)
3. Validates payload structure (requires `deviceID`, at least `temperature` or `humidity`)
4. Auto-authenticates against the API with cached JWT (23h TTL, auto-refresh)
5. Forwards to `PUT /api/telemetry/update` with all fields including signature data
6. On violation response: publishes alert to `pharma/alerts/{productID}`

**Telemetry message format (signed):**
```json
{
  "deviceID": "GW-PHARMA-01",
  "temperature": 8.5,
  "humidity": 45.0,
  "location": { "lat": 48.8566, "lng": 2.3522, "label": "Truck-7 in transit" },
  "signedPayload": "{\"deviceID\":\"GW-PHARMA-01\",\"humidity\":45,\"temperature\":8.5}",
  "gatewaySignature": "base64-encoded-signature...",
  "gatewayAlgorithm": "Ed25519",
  "sequenceNumber": 42
}
```

**Telemetry message format (unsigned):**
```json
{
  "deviceID": "GW-PHARMA-01",
  "temperature": 8.5,
  "humidity": 45.0,
  "location": { "lat": 48.8566, "lng": 2.3522, "label": "Truck-7 in transit" }
}
```

> Signing is optional. The signature fields use an all-or-nothing validation — either all 3 signature fields (`signedPayload`, `gatewaySignature`, `gatewayAlgorithm`) are present together, or none.

**Telemetry submission constraints:**
- Medicine must be in `DISTRIBUTION` state
- Gateway must exist in the gateway registry and have `ACTIVE` status
- Gateway owner organization must match the medicine's current owner organization
- On successful telemetry submission, the gateway is automatically added to the medicine's `attachedDeviceIDs` array (no manual pre-attachment required)
- If signed: the gateway signature is verified against the gateway's registered public key
- If signed: `sequenceNumber` must be strictly greater than the gateway's last recorded sequence number (anti-replay protection)


### 3.6 Gateway Lifecycle Management

Every gateway is registered, tracked, and managed through a dedicated lifecycle:

> **Change from v1:** The former "IoT Device" concept has been renamed to **Gateway**. Gateways are the cryptographic trust boundary — they aggregate sensor readings, sign them, and publish to MQTT. Individual sensors are dumb peripherals managed implicitly by the gateway.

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

**Gateway data model:**

| Field | Type | Description |
|-------|------|-------------|
| `deviceID` | String, unique | Gateway identifier (e.g., `GW-PHARMA-01`) |
| `deviceType` | Enum | TEMPERATURE, HUMIDITY, SHOCK, or GPS |
| `ownerOrg` | String | Organization that registered the gateway |
| `status` | Enum | REGISTERED, ACTIVE, SUSPENDED, or REVOKED |
| `calibrationDate` | Date | Last calibration date |
| `publicKey` | String | Base64 DER public key for signature verification |
| `keyAlgorithm` | Enum | Ed25519 (default) or ECDSA-P256 |
| `registeredBy` | String | User ID of the registrant |
| `metadata` | Object | Optional: `model`, `firmware`, `location` |
| `sensorManifest` | Object[] | Optional: list of attached sensors with `sensorID`, `type`, and `interface` |
| `lastSeenAt` | Date | Last telemetry submission timestamp |
| `lastSequenceNumber` | Number | Last accepted sequence number for anti-replay (default: 0) |
| `suspendedReason` | String | Why the gateway was suspended |
| `revokedReason` | String | Why the gateway was revoked |

**Sensor manifest** (optional, for documentation and audit purposes):
```json
{
  "sensorManifest": [
    { "sensorID": "TMP-01", "type": "TEMPERATURE", "interface": "I2C" },
    { "sensorID": "HUM-01", "type": "HUMIDITY", "interface": "SPI" }
  ]
}
```

The sensor manifest is declarative metadata — the API does not enforce it during telemetry submission. It serves as an auditable record of what sensors are physically attached to the gateway.

**Implemented lifecycle operations:**
- **Register:** Create gateway with public key, metadata, and optional sensor manifest (MFG, LOG). The registering user's JWT provides organization attestation.
- **Activate:** Transition REGISTERED/SUSPENDED → ACTIVE (owner only)
- **Suspend:** Transition ACTIVE → SUSPENDED with reason (owner or REGULATOR)
- **Revoke:** Transition any → REVOKED with reason, terminal (owner or REGULATOR). Resets `lastSequenceNumber` to prevent reuse if a new gateway inherits the ID.
- **Rotate key:** Update public key for non-revoked gateways (owner only). Resets `lastSequenceNumber` to 0 (new key = new sequence).
- **List:** REGULATOR sees all; others see only own organization's gateways
- **Get:** Same visibility rules as list


### 3.7 Gateway Cryptographic Signing

The platform implements a **gateway signing** model where the registered gateway is the sole signer of telemetry data:

> **Change from v1:** The former "hybrid signing" model (device + entity countersign) has been replaced with a single gateway signature. The entity countersigning step was identified as architecturally dishonest — the entity key would reside on the gateway anyway, making it a rubber stamp. The gateway-only model is simpler, more honest, and aligns with real-world IoT deployments.

```
  Sensors              Gateway                         API Server
    │                    │                                  │
    │  raw readings      │                                  │
    │  (wired: I²C/SPI)  │                                  │
    │───────────────────▶│                                  │
    │                    │ 1. aggregate readings             │
    │                    │ 2. canonicalize(payload)          │
    │                    │ 3. sign(canonical, privateKey)    │
    │                    │ 4. MQTT publish ─────────────────▶│ (via Mosquitto + Node-RED)
    │                    │    { payload, signature,          │
    │                    │      algorithm, seqNum }          │
    │                    │                                  │
    │                    │                                  │ 5. lookup gateway public key
    │                    │                                  │ 6. verify signature
    │                    │                                  │ 7. check sequenceNumber > last
    │                    │                                  │ 8. record signatureVerified
    │                    │                                  │ 9. update lastSequenceNumber
```

**Implemented algorithms:**
- **Ed25519** (default): 256-bit elliptic curve, high performance, compact 64-byte signatures
- **ECDSA P-256**: NIST standard curve, widely supported in HSMs and TPMs

**Key format:** Base64-encoded DER (SPKI for public keys, PKCS8 for private keys)

**Signing flow:**
1. **Gateway reads sensors:** Physical sensor data collected via wired interfaces
2. **Gateway canonicalizes:** `canonicalize(payload)` → deterministic JSON with sorted keys → `signedPayload`
3. **Gateway signs:** `sign(signedPayload, privateKey, algorithm)` → `gatewaySignature`
4. **Gateway publishes:** MQTT message with `signedPayload`, `gatewaySignature`, `gatewayAlgorithm`, and `sequenceNumber`
5. **API verifies:** Signature verified against the gateway's registered public key; `sequenceNumber` checked for monotonicity; result stored as `signatureVerified` in audit trail

**Signature fields (all-or-nothing validation):**

| Field | Type | Description |
|-------|------|-------------|
| `signedPayload` | String | Canonical JSON representation of the telemetry payload |
| `gatewaySignature` | String | Base64-encoded signature produced by the gateway's private key |
| `gatewayAlgorithm` | Enum | `Ed25519` or `ECDSA-P256` — must match the gateway's registered `keyAlgorithm` |

**Anti-replay protection:**

| Field | Type | Description |
|-------|------|-------------|
| `sequenceNumber` | Number | Monotonically increasing counter maintained by the gateway. Each telemetry submission must have a `sequenceNumber` strictly greater than the gateway's `lastSequenceNumber`. After successful verification, the API updates `lastSequenceNumber` on the gateway. |

- `sequenceNumber` is **required** when signature fields are present
- `sequenceNumber` is **ignored** when telemetry is unsigned
- Key rotation resets `lastSequenceNumber` to 0
- Gateway revocation resets `lastSequenceNumber` to prevent ID reuse attacks

**Signing is optional:** Telemetry without signature fields is accepted. The `signatureVerified` field in the audit trail will be absent for unsigned telemetry.

**CLI tool (`crypto-cli.js`):**
- `generate-keys [algorithm]` — Generate Ed25519 or ECDSA-P256 key pair
- `gateway-sign <payload> <privateKey> [algorithm]` — Sign payload as gateway
- `verify <signedPayload> <signature> <publicKey> [algorithm]` — Verify a signature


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
| `payload` | Action-specific data (telemetry values, transfer details, `signatureVerified`, `gatewayID`, etc.) |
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
  "recordedByDevice": "GW-PHARMA-01"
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
| Create Medicine | Full form: product details, environmental constraints, passport hashes, geolocation (gateways auto-attached via telemetry) |
| Medicine Detail | Complete view: state badge, custody timeline, telemetry charts, violation table, route map, chain integrity, reporting gateways table (auto-populated from telemetry) |
| Transfer | Custody transfer form with optional geolocation |
| Receive | Pharmacy receive form |
| Deliver | Patient delivery with confirmation dialog |
| Telemetry | Manual telemetry submission form with gateway signature fields, sequence number, and result display |
| Recall | Tabbed view: single invalidation and batch recall with affected packs list |
| Provenance | Full audit timeline with gateway signature badges, chain integrity badge, route map, export button |
| Gateway List | Gateway table with status badges, summary cards, lifecycle action buttons (activate, suspend, revoke), key rotation, sensor manifest display, suspend/revoke reason tooltips |
| Gateway Register | Registration form: ID, type, public key, algorithm, calibration date, metadata, sensor manifest |
| 404 | Not found page with navigation |

**14 reusable components:**
- **Layout:** Navbar (responsive, role-based menu), ProtectedRoute (auth + RBAC guard)
- **UI:** StateBadge, LoadingSpinner, ErrorAlert, ConfirmDialog (Headless UI modal), CopyButton (clipboard), LocationInput (collapsible lat/lng/label)
- **Provenance:** AuditTimeline (expandable entries, hash display, gateway signature badge), ChainIntegrityBadge, StateFlowDiagram (visual state machine)
- **Telemetry:** TelemetryChart (Recharts line chart for temp/humidity with signed/unsigned markers), ViolationTable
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

## 4. API Reference

- See [API Reference](./API_Reference.md) for detailed endpoint documentation, request/response schemas, and example payloads.

---

## 5. IoT Integration (MQTT + Node-RED)

The platform includes a full IoT telemetry pipeline that connects physical gateways to the digital twin via MQTT.

### Physical Architecture

```
Sensors ──wired──▶ Gateway ──MQTT──▶ Mosquitto ──subscribe──▶ Node-RED ──HTTP──▶ REST API
                                        ◀──publish──── Node-RED (alerts)
```

**Important:** Sensors do not have network connectivity. The gateway is the network boundary.

### Mosquitto (MQTT Broker)

- **Image**: `eclipse-mosquitto:2`
- **Authentication**: Username/password (hashed, generated at startup)
- **ACLs**: Topic-level access control per user
- **Persistence**: Messages persisted to Docker volume

**MQTT Topics:**

| Topic Pattern | Publisher | Subscriber | Description |
|---|---|---|---|
| `pharma/telemetry/{productID}` | Gateways | Node-RED | Signed or unsigned telemetry readings |
| `pharma/alerts/{productID}` | Node-RED | Gateways | Constraint violation alerts |

**MQTT Users:**

| User | Permissions |
|---|---|
| `nodered` | Read `pharma/telemetry/#`, Write `pharma/alerts/#` |
| `gateway` | Write `pharma/telemetry/#`, Read `pharma/alerts/#` |

### Node-RED (Flow Engine)

Node-RED acts as the MQTT-to-REST bridge. It subscribes to telemetry topics, validates the payload structure, authenticates with the REST API (JWT with caching), and forwards the data to `PUT /api/telemetry/update`. Node-RED does **not** perform cryptographic operations — it passes through signature fields untouched.

**Flow pipeline:**

1. **MQTT In** — Subscribes to `pharma/telemetry/+` (QoS 1)
2. **Validate & Enrich** — Extracts `productID` from topic, validates basic structure (`deviceID`, `temperature`/`humidity`), passes through `signedPayload`, `gatewaySignature`, `gatewayAlgorithm`, `sequenceNumber`
3. **Check Token Cache** — Uses cached JWT or triggers login flow
4. **HTTP PUT** — Sends telemetry to the REST API (including all signature fields if present)
5. **Check Response** — If `invalidated: true`, builds and publishes an alert
6. **MQTT Alert Out** — Publishes to `pharma/alerts/{productID}`

**Service account:** Node-RED authenticates as a `LOGISTICS` user registered via `./bootstrap.sh`.

### Gateway Simulator

A bash script that publishes MQTT messages simulating a gateway with attached sensors:

```bash
# Normal readings (temperature 4-20°C, humidity 35-55%)
./sensor-simulator.sh

# Force a constraint breach (temperature >30°C, humidity >70%)
./sensor-simulator.sh --breach

# Custom product/gateway
./sensor-simulator.sh --product GTIN-0001-SN-001 --device GW-PHARMA-01

# Custom interval (seconds)
./sensor-simulator.sh --interval 10

# Signed mode (with gateway private key)
./sensor-simulator.sh --sign --key <base64-private-key> --algorithm Ed25519
```

The simulator also subscribes to `pharma/alerts/{productID}` to display any violation alerts in real-time.

**MQTT payload format** (published to `pharma/telemetry/{productID}`):

Signed:
```json
{
  "deviceID": "GW-PHARMA-01",
  "temperature": 8.5,
  "humidity": 45.2,
  "location": { "lat": 48.8566, "lng": 2.3522, "label": "Truck-7 in transit" },
  "signedPayload": "{\"deviceID\":\"GW-PHARMA-01\",\"humidity\":45.2,\"temperature\":8.5}",
  "gatewaySignature": "base64-signature...",
  "gatewayAlgorithm": "Ed25519",
  "sequenceNumber": 1
}
```

Unsigned:
```json
{
  "deviceID": "GW-PHARMA-01",
  "temperature": 8.5,
  "humidity": 45.2,
  "location": { "lat": 48.8566, "lng": 2.3522, "label": "Truck-7 in transit" }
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
# (use curl — see API Reference)

# 4. Register and activate a gateway with a generated keypair
# (use curl — see API Reference)

# 5. Run the gateway simulator with signed readings
./sensor-simulator.sh --product GTIN-0001-SN-001 --device GW-PHARMA-01 --sign --key $PRIVATE_KEY

# 6. Watch Node-RED logs to see telemetry being forwarded
docker compose logs -f nodered

# 7. Run with a breach to trigger auto-invalidation + MQTT alert
./sensor-simulator.sh --breach --product GTIN-0001-SN-001 --device GW-PHARMA-01
```

---

## 6. Security Considerations

This section describes the security properties, assumptions, and limitations of the gateway signing architecture. These considerations are critical for understanding the trust boundaries of the platform.

### 6.1 Gateway Key Storage

**Requirement:** The gateway's private key must be protected against extraction.

**Design considerations:**
- The private key should be stored in a **Trusted Platform Module (TPM)** or **Hardware Security Module (HSM)** on the gateway hardware, preventing software-level extraction
- If hardware key storage is not available, the key should be stored in an encrypted filesystem with restricted access permissions
- The private key **never leaves the gateway** — it is generated on-device and only the public key is transmitted to the server during registration
- Key generation should use a **cryptographically secure random number generator** (CSPRNG) provided by the platform's crypto module

**Current implementation:** The platform uses Node.js `crypto.generateKeyPairSync()` which delegates to OpenSSL's CSPRNG. In production, key generation should occur on the gateway hardware itself.

**Risk if compromised:** An attacker with the private key can forge telemetry for any medicine pack associated with the gateway's organization. Mitigation: key rotation and revocation are immediately available through the gateway lifecycle API.


### 6.2 Anti-Replay Protection

**Requirement:** A captured signed telemetry message must not be re-submittable.

**Design:**
- Each gateway maintains a **monotonically increasing sequence number** (`sequenceNumber`)
- The API stores the `lastSequenceNumber` per gateway and rejects any submission where `sequenceNumber <= lastSequenceNumber`
- The `sequenceNumber` is included in the `signedPayload`, making it part of the signature — an attacker cannot modify it without invalidating the signature

**Edge cases handled:**
- **Key rotation:** Resets `lastSequenceNumber` to 0 (new key = fresh sequence space)
- **Gateway revocation:** Resets `lastSequenceNumber` to prevent ID reuse if the gateway ID is reassigned
- **Concurrent submissions:** MongoDB's atomic update (`$set` with condition) prevents race conditions

**Limitation:** The sequence number protects against replay of previously accepted messages. It does not protect against a gateway submitting duplicate readings with incrementing sequence numbers (that would require rate limiting, covered separately).


### 6.3 Key Rotation and Revocation

**Requirement:** Compromised or expired keys must be replaceable without downtime.

**Key rotation:**
- Only the owning organization can rotate a gateway's key (JWT-authenticated)
- Rotation atomically updates the `publicKey`, `keyAlgorithm`, and resets `lastSequenceNumber`
- In-flight messages signed with the old key and arriving after rotation will fail verification — this is by design (fail-secure)
- The audit trail records the rotation event for forensic purposes

**Revocation:**
- Revocation is **terminal** — a revoked gateway cannot be reactivated
- Revocation blocks all future telemetry from the gateway (status check occurs before signature verification)
- Both the owning organization and REGULATOR roles can revoke a gateway
- Revocation reason is stored for audit purposes

**Revocation window:** There is a small window between key compromise discovery and revocation during which forged telemetry could be accepted. Mitigation:
- Implement monitoring for abnormal telemetry patterns (future enhancement)
- The audit trail preserves all entries, allowing post-hoc forensic analysis
- Consider implementing short-lived key certificates (future enhancement)


### 6.4 The Oracle Problem

**Fundamental limitation:** The gateway signs what its sensors report. If a sensor is faulty or physically tampered with, the gateway will faithfully sign incorrect data.

**What the platform guarantees:**
- The signed data was produced by a **specific, registered gateway** owned by a **specific organization**
- The data has **not been modified in transit** between the gateway and the server
- The data has **not been replayed** from a previous submission
- The **organization attested to the gateway** at registration time (via their authenticated session)

**What the platform does NOT guarantee:**
- The sensor readings are **physically accurate** (sensor calibration is out of scope)
- The gateway's physical environment has not been **tampered with** (e.g., placing a heat source near a temperature sensor)
- The gateway firmware has not been **modified** (firmware attestation is out of scope for this version)

**Mitigation strategies (future enhancements):**
- Cross-reference telemetry from multiple independent gateways on the same shipment
- Statistical anomaly detection on telemetry patterns
- Firmware attestation via Trusted Execution Environment (TEE)
- Physical tamper-evident seals on gateway hardware


### 6.5 Transport Security

**Current implementation:**
- MQTT traffic between the gateway and Mosquitto is **unencrypted** (port 1883)
- HTTP traffic between Node-RED and the API is internal to the Docker network

**Production recommendations:**
- Enable **MQTT over TLS** (port 8883) with server certificate verification
- Consider **client certificate authentication** (mTLS) for gateways as an additional authentication layer
- Enable **HTTPS** on the REST API (terminate TLS at Nginx reverse proxy)
- Use **Docker network encryption** or a service mesh for inter-container traffic

**Note:** Even without transport encryption, the gateway signature ensures telemetry **integrity** (tampering is detectable). However, confidentiality of sensor readings is not protected without TLS.


### 6.6 Sensor Spoofing Limitations

**Threat:** Since sensors are dumb devices connected via physical wires, an attacker with physical access to the gateway's sensor ports could:
- Disconnect the real sensor and connect a substitute
- Inject fake voltage/resistance on the sensor bus
- Splice into the wired connection to modify readings

**Mitigation is physical, not cryptographic:**
- **Tamper-evident enclosures** for the gateway + sensor assembly
- **Seal monitoring** — physical seals that show evidence of opening
- **Calibration certificates** tied to specific sensor serial numbers (recorded in `sensorManifest`)
- The `sensorManifest` field in gateway registration provides an auditable inventory of expected sensors

**Design rationale:** Cryptographic protection of dumb sensors is impractical without prohibitive cost. The gateway model explicitly acknowledges this boundary and focuses cryptographic assurance on the network path (gateway → server).


### 6.7 Clock Synchronization

**Threat:** A gateway with an incorrect clock could submit telemetry with misleading timestamps.

**Current approach:**
- The API uses **server-side timestamps** for all audit log entries (`new Date()` at the time of processing)
- Gateway-provided timestamps in the `location` field are informational but not authoritative
- The `sequenceNumber` provides ordering guarantees independent of clock accuracy

**Recommendation for production:**
- Gateways should synchronize via **NTP** (Network Time Protocol)
- Consider adding a `gatewayTimestamp` field that the API can cross-reference with the server timestamp, rejecting submissions with clock skew exceeding a configurable threshold (e.g., ±5 minutes)


### 6.8 Gateway Compromise Blast Radius

**Scope of damage:** If a single gateway is compromised, the attacker can:
- Submit forged telemetry for **any medicine pack** currently held by the gateway's organization in `DISTRIBUTION` state
- This is limited to the **organization** that owns the gateway — cross-organization forgery is not possible
- The attacker **cannot** modify historical audit entries (hash chain protects integrity)
- The attacker **cannot** access other gateways' keys or data

**Containment:**
- **Immediate:** Revoke the compromised gateway via the API (any org admin or REGULATOR)
- **Forensic:** Review the audit trail for telemetry submitted by the compromised gateway — all entries are tagged with `deviceID`
- **Blast radius limit:** Each gateway is scoped to a single organization; cross-org damage is impossible

**Comparison with v1 hybrid model:** In the previous hybrid model, a compromised entity key would affect **all gateways** in the organization. In the new model, each gateway has an independent key — compromising one gateway does not affect others.


### 6.9 Network and Infrastructure Security

| Layer | Measure | Details |
|-------|---------|---------|
| **Container isolation** | Docker bridge network | All services on `pharma-internal`, only mapped ports exposed |
| **Non-root execution** | API container | Runs as `appuser:appgroup` in production |
| **Database access** | Least-privilege user | `pharma_app` has `readWrite` on single database only |
| **Reverse proxy** | Nginx | API hidden behind single entry point |
| **MQTT isolation** | Auth + ACL | No anonymous access; topic-level restrictions |
| **Node-RED lockdown** | Editor disabled | Web editor off by default; explicit opt-in |
| **Credential injection** | Runtime env vars | Passwords and secrets not baked into images |


### 6.10 Credential Management

| Credential | Storage | Rotation |
|------------|---------|----------|
| JWT secret | Environment variable | Restart API container with new value |
| MongoDB passwords | Environment variable + init script | Recreate volumes and rebuild |
| MQTT passwords | Environment variable → hashed at startup | Restart Mosquitto |
| Gateway private keys | On gateway hardware (ideally TPM/HSM) | Via `PUT /api/gateways/:id/rotate-key` |
| Node-RED service account | Bootstrapped via `bootstrap.sh` | Re-run bootstrap with new credentials |

**Production recommendations:**
- Use a secrets manager (e.g., HashiCorp Vault, Docker Secrets) instead of `.env` files
- Implement JWT refresh tokens with shorter access token lifetimes (e.g., 15 min)
- Enable audit logging for credential access and rotation events
- Implement automated key rotation schedules for gateways

---

## 7. Implemented Security Measures

| Category | Implementation | Details |
|----------|---------------|---------|
| **Authentication** | JWT (jsonwebtoken v9) | HS256, 24h expiry, secret from env var |
| **Password storage** | bcrypt (bcryptjs v3) | 10 salt rounds, plaintext never stored |
| **Authorization** | RBAC middleware | Role checked on every protected endpoint; 403 with descriptive error |
| **Input validation** | Zod schemas on every endpoint | `safeParse()` with `error.flatten()` details on 400 |
| **Cross-field validation** | Zod `.refine()` | Signature fields: all-or-nothing (3 fields together or none) |
| **Cryptographic signing** | Ed25519 + ECDSA P-256 | Gateway-only single signature via Node.js `crypto` module |
| **Anti-replay** | Sequence numbers | Monotonic per-gateway counter; rejected if ≤ last accepted |
| **Audit integrity** | SHA-256 hash chain | Each entry hashes over previous entry; tamper detection via `verifyChain()` |
| **MQTT authentication** | Mosquitto `password_file` | Two users with bcrypt-hashed passwords generated at startup |
| **MQTT authorization** | Mosquitto ACL | Topic-level read/write restrictions per user |
| **Database security** | Least-privilege user | `pharma_app` has `readWrite` on single database only |
| **Container isolation** | Non-root user | API runs as `appuser:appgroup` in production image |
| **Network isolation** | Docker bridge network | All services on `pharma-internal`, only mapped ports exposed |
| **Credential management** | Runtime injection | Passwords and secrets injected via environment variables, not in images |
| **Reverse proxy** | Nginx | API hidden behind single entry point; frontend serves SPA |
| **Owner-only telemetry** | Controller logic | Gateway owner org must match medicine's current custody holder |
| **Gateway lifecycle** | State machine | Revoked gateways blocked from submitting telemetry |
| **Node-RED lockdown** | Editor disabled | Web editor off by default; explicit opt-in via env var |

---

## 8. Testing Coverage

### Unit and Integration Tests

| Test Suite | Cases | Covers |
|------------|-------|--------|
| `stateMachine.test.ts` | ~33 | All valid transitions, all invalid transitions, terminal state detection |
| `auth.test.ts` | 9 | Registration, login, duplicate email, JWT middleware, health check |
| `auditService.test.ts` | 6 | Hash chain creation, sequential chaining, tamper detection |
| `crypto.test.ts` | ~10 | Ed25519 + ECDSA key generation, sign/verify, gateway signing, tamper rejection |
| `lifecycle.test.ts` | ~53 | Full E2E lifecycle, telemetry (normal + breach), gateway management (register/activate/suspend/revoke/rotate), signed telemetry verification with sequence numbers, anti-replay rejection, provenance, invalidation, batch recall |

**Test infrastructure:** Jest 30 + ts-jest + Supertest + mongodb-memory-server (in-memory MongoDB for isolation)

### E2E Docker Tests

`e2e-signed-telemetry.sh` — Tests the full MQTT → Node-RED → API pipeline in a live Docker environment:
1. Register MANUFACTURER + LOGISTICS users
2. Register and activate gateway with generated keypair
3. Create medicine and transfer to DISTRIBUTION
4. Gateway-signed telemetry via MQTT → verify in provenance (`signatureVerified: true`)
5. Unsigned telemetry → accepted without signature verification
6. Signed breach → auto-invalidation + MQTT alert verification
7. Replay attack → rejected (duplicate sequence number)
8. Revoked gateway → telemetry rejected
9. Cross-organization gateway → telemetry rejected

### Manual Test Script

`maual-tests.sh` — Interactive script testing the full platform lifecycle through REST API calls covering:
registration, login, medicine initialization, custody transfers, telemetry, provenance, invalidation, batch recall, breach auto-invalidation, and authentication edge cases.

---

## 9. Environment Variables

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
| `MQTT_GATEWAY_PASSWORD` | Yes | — | MQTT password for gateway simulator user |
| `NODERED_PORT` | No | `1880` | Node-RED port |
| `NODERED_API_EMAIL` | No | `nodered-svc@pharma-dt.local` | Node-RED service account email |
| `NODERED_API_PASSWORD` | Yes | — | Node-RED service account password |
| `NODERED_ENABLE_EDITOR` | No | `false` | Enable Node-RED web editor |
| `NODERED_LOG_LEVEL` | No | `info` | Node-RED log level |
| `FRONTEND_PORT` | No | `8080` | Frontend exposed port |

> **Change from v1:** `MQTT_SENSOR_PASSWORD` renamed to `MQTT_GATEWAY_PASSWORD` to reflect the gateway model.

---

## 10. Project Structure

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
├── sensor-simulator.sh          # Gateway/sensor simulator (MQTT)
├── e2e-signed-telemetry.sh      # E2E gateway signing tests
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
│   │   ├── Participant.ts       # User model
│   │   ├── IoTDevice.ts         # Gateway lifecycle model
│   │   └── AuditLog.ts          # Hash-chained audit entry
│   ├── services/
│   │   ├── StateMachine.ts      # Deterministic state transitions
│   │   ├── AuditService.ts      # SHA-256 hash chain management
│   │   └── CryptoService.ts     # Ed25519/ECDSA gateway signing
│   ├── validators/
│   │   ├── authSchemas.ts       # Auth Zod schemas
│   │   ├── medicineSchemas.ts   # Medicine init schema
│   │   ├── custodySchemas.ts    # Custody transfer schemas
│   │   ├── telemetrySchemas.ts  # Telemetry + gateway signature schemas
│   │   ├── recallSchemas.ts     # Recall/invalidation schemas
│   │   └── gatewaySchemas.ts     # Gateway lifecycle schemas
│   ├── controllers/
│   │   ├── authController.ts    # Register, login
│   │   ├── medicineController.ts # Init medicine
│   │   ├── custodyController.ts # Transfer, receive, deliver
│   │   ├── telemetryController.ts # Telemetry + gateway signature verify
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
│   ├── auth.test.ts
│   ├── lifecycle.test.ts
│   ├── stateMachine.test.ts
│   ├── auditService.test.ts
│   └── crypto.test.ts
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
├── diagrams/                    # Mermaid diagrams
│
└── doc/
    ├── README.md                # Main documentation
    ├── SPECIFICATIONS.md        # This file
    ├── API_Reference.md         # Endpoint documentation
    └── Improvements.md          # Future enhancements
```

---

## 11. Quick Start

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

# E2E gateway signing tests (requires Docker running)
./e2e-signed-telemetry.sh

# Interactive manual tests
./maual-tests.sh
```

---

## 12. Troubleshooting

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

This project is part of a Master's program research project (M2 Cybersécurité).
