# Pharma DT Platform - Specifications

- Version: 2.1.0
- Date: 2026-03-25

---

- [Pharma DT Platform - Specifications](#pharma-dt-platform---specifications)
  - [1. System Goals](#1-system-goals)
  - [2. Architecture](#2-architecture)
    - [2.1 Logical components](#21-logical-components)
    - [2.2 Deployment topology](#22-deployment-topology)
    - [2.3 Network exposure](#23-network-exposure)
  - [3. Domain Model](#3-domain-model)
    - [3.1 MedicinePack](#31-medicinepack)
    - [3.2 Participant](#32-participant)
    - [3.3 IoTDevice (Gateway registry)](#33-iotdevice-gateway-registry)
    - [3.4 AuditLog](#34-auditlog)
    - [3.5 Class Diagram](#35-class-diagram)
  - [4. State Machine](#4-state-machine)
  - [5. Access Control and Auth](#5-access-control-and-auth)
    - [5.1 Authentication](#51-authentication)
    - [5.2 Password policy](#52-password-policy)
    - [5.3 Registration status behavior](#53-registration-status-behavior)
    - [5.4 RBAC matrix (implemented)](#54-rbac-matrix-implemented)
  - [6. API Behavior by Module](#6-api-behavior-by-module)
    - [6.1 Medicine init](#61-medicine-init)
    - [6.2 Custody management](#62-custody-management)
    - [6.3 Telemetry update](#63-telemetry-update)
    - [6.4 Gateway signatures and anti-replay](#64-gateway-signatures-and-anti-replay)
    - [6.5 Recall](#65-recall)
    - [6.6 Provenance query](#66-provenance-query)
  - [7. IoT Pipeline Specification](#7-iot-pipeline-specification)
    - [7.1 MQTT topics and ACL](#71-mqtt-topics-and-acl)
    - [7.2 Node-RED processing](#72-node-red-processing)
  - [8. Security Controls (Implemented)](#8-security-controls-implemented)
  - [9. Security Controls (Open Infrastructure Items)](#9-security-controls-open-infrastructure-items)
  - [10. Testing Baseline](#10-testing-baseline)
  - [11. Configuration Requirements](#11-configuration-requirements)
  - [12. Conformance Notes](#12-conformance-notes)
  - [13. Future Alignment Recommendations](#13-future-alignment-recommendations)

---

## 1. System Goals

- End-to-end traceability of medicine packs via digital twins
- Deterministic lifecycle enforcement via finite-state machine
- Role-based API authorization
- Tamper-evident audit trail via HMAC hash chaining
- IoT telemetry ingestion through MQTT + Node-RED + REST
- Optional cryptographic gateway signatures with anti-replay

---

## 2. Architecture

### 2.1 Logical components

- **API service**: Express + TypeScript
- **Data layer**: MongoDB (Mongoose models)
- **Message broker**: Mosquitto
- **Flow bridge**: Node-RED
- **UI**: React SPA served by Nginx

### 2.2 Deployment topology

Services are deployed in Docker Compose on `pharma-internal`:

- `mongodb`
- `api`
- `mosquitto`
- `nodered`
- `frontend`

```mermaid
---
title: Architecture Overview
---
%%{init: {'theme': 'default'}}%%
flowchart LR
    subgraph Docker["Docker Network"]
        Frontend["**Frontend Container**<br/>Nginx (unprivileged) :8080<br/>Serves React 19/Vite 7 build"]
        API["**REST API**<br/>Express :3000"]
        Mongo["**MongoDB 7**<br/>(*Future blockchain*)"]
        Mosquitto["Eclipse **Mosquitto** 2<br/>**MQTT** :1883"]
        NodeRED["**Node-RED** :1880<br/>MQTT-to-REST bridge<br/>"]

        Frontend --> API
        API --> Mongo
        NodeRED --> API
        NodeRED <--> Mosquitto
    end

    IoTGateways["IoT Gateways / Sensors<br/>MQTT publishers"] --> Mosquitto
    Users["Web Users / Operators"] --> Frontend
``` 

### 2.3 Network exposure

- **MongoDB** is internal-only by default (host port commented)
- **API** exposed on `${PORT:-3000}`
- **Frontend** exposed on `${FRONTEND_PORT:-8080}`
- **Node-RED** exposed on `${NODERED_PORT:-1880}`
- **MQTT** exposed on `${MQTT_PORT:-1883}`

---

## 3. Domain Model

### 3.1 MedicinePack

Required identity and lifecycle fields:

- `productID` (unique)
- `batchID`
- `name`
- `currentOwnerOrg`
- `currentState`
- `custodyChain[]`
- `constraints { minTemp, maxTemp, minHumidity, maxHumidity }`
- `expiryDate`

Operational fields:

- `location` (lat/lng/label)
- `attachedDeviceIDs[]`
- `violations[]`
- `passport { imageHash, qualityCertHash, rawTelemetryHash, gmpCertificateHash }`
- `destinationOrg` (optional, pharmacy destination constraint)

### 3.2 Participant

- `email` (unique)
- `passwordHash` (`select: false`)
- `role`
- `organizationName`
- `licenseNumber`
- `status` (`PENDING|APPROVED|REJECTED`)

### 3.3 IoTDevice (Gateway registry)

The implementation keeps the collection/model name `IoTDevice`, but it represents gateways.

- `deviceID` (unique)
- `deviceType`
- `ownerOrg`
- `status` (`REGISTERED|ACTIVE|SUSPENDED|REVOKED`)
- `publicKey`
- `keyAlgorithm` (`Ed25519|ECDSA-P256`)
- `lastSequenceNumber` (anti-replay)
- optional metadata and optional `sensorManifest[]`

### 3.4 AuditLog

Each entry stores:

- action metadata (`productID`, actor, state transition, payload)
- `previousHash`
- `currentHash`
- `timestamp`

Hashing algorithm:

- `HMAC-SHA-256` keyed by `AUDIT_HMAC_KEY`

### 3.5 Class Diagram

```mermaid
---
title: Pharmaceutical Digital Twin - Asset Schema
---
%%{init: {'theme': 'default'}}%%
classDiagram
    direction TB

    %% Core asset stored in MedicinePack model
    class PharmaDigitalTwin {
        <<Asset>>
        +String productID
        +String batchID
        +String name
        +String currentOwnerOrg
        +CustodyRecord[] custodyChain
        +GeoLocation location
        +State currentState
        +DateTime creationTimestamp
        +DateTime expiryDate
        +String[] attachedDeviceIDs
        +EnvironmentConstraints constraints
        +TelemetryViolation[] violations
        +DigitalPassport passport
        +String destinationOrg
    }

    class GeoLocation {
        <<DataType>>
        +Float lat
        +Float lng
        +String label
    }

    class State {
        <<Enumeration>>
        MANUFACTURED
        DISTRIBUTION
        WAREHOUSE
        PHARMACY
        PATIENT
        INVALIDATED
    }

    class CustodyRecord {
        <<DataType>>
        +String ownerOrg
        +DateTime timestamp
        +Action action
    }

    class Action {
        <<Enumeration>>
        MANUFACTURED
        SHIPPED
        RECEIVED
        PATIENT
    }

    class EnvironmentConstraints {
        <<DataType>>
        +Float minTemp
        +Float maxTemp
        +Float minHumidity
        +Float maxHumidity
    }

    class TelemetryViolation {
        <<DataType>>
        +DateTime timestamp
        +ViolationType type
        +Float value
        +String recordedByDevice
    }

    class ViolationType {
        <<Enumeration>>
        TEMP_BREACH
        HUMIDITY_BREACH
        UNAUTHORIZED_OPENING
    }

    class DigitalPassport {
        <<DataType>>
        +String imageHash
        +String qualityCertHash
        +String rawTelemetryHash
        +String gmpCertificateHash
    }

    %% IoT gateway registry (IoTDevice model)
    class IoTDevice {
        <<Asset>>
        +String deviceID
        +DeviceType deviceType
        +String ownerOrg
        +DeviceStatus status
        +DateTime calibrationDate
        +String publicKey
        +KeyAlgorithm keyAlgorithm
        +String registeredBy
        +SensorManifest[] sensorManifest
        +DateTime lastSeenAt
        +Number lastSequenceNumber
        +Object metadata
        +String suspendedReason
        +String revokedReason
    }

    class SensorManifest {
        <<DataType>>
        +String sensorID
        +String type
        +String interface
    }

    class DeviceType {
        <<Enumeration>>
        TEMPERATURE
        HUMIDITY
        SHOCK
        GPS
    }

    class DeviceStatus {
        <<Enumeration>>
        REGISTERED
        ACTIVE
        SUSPENDED
        REVOKED
    }

    class KeyAlgorithm {
        <<Enumeration>>
        Ed25519
        ECDSA_P256
    }

    %% Telemetry request signature fields (validated in updateTelemetrySchema)
    class GatewaySignatureBundle {
        <<DataType>>
        +String signedPayload
        +String gatewaySignature
        +KeyAlgorithm gatewayAlgorithm
        +Int sequenceNumber
    }

    %% Participant registry (Participant model)
    class Participant {
        <<Asset>>
        +String email
        +String passwordHash
        +Role role
        +String organizationName
        +String licenseNumber
        +ParticipantStatus status
    }

    class Role {
        <<Enumeration>>
        REGULATOR
        MANUFACTURER
        LOGISTICS
        PHARMACY
    }

    class ParticipantStatus {
        <<Enumeration>>
        PENDING
        APPROVED
        REJECTED
    }

    %% Immutable hash-chained audit trail (AuditLog model)
    class AuditLog {
        <<Asset>>
        +String productID
        +String action
        +String performedBy
        +String organizationName
        +String previousState
        +String newState
        +Object payload
        +DateTime timestamp
        +String previousHash
        +String currentHash
    }

    %% Relationships
    PharmaDigitalTwin "1" *-- "1" State : currentState
    PharmaDigitalTwin "1" *-- "0..*" CustodyRecord : custodyChain
    PharmaDigitalTwin "1" *-- "1" EnvironmentConstraints : constraints
    PharmaDigitalTwin "1" *-- "0..*" TelemetryViolation : violations
    PharmaDigitalTwin "1" *-- "1" DigitalPassport : passport
    PharmaDigitalTwin "0..1" *-- "0..1" GeoLocation : location

    CustodyRecord "1" *-- "1" Action : action
    TelemetryViolation "1" *-- "1" ViolationType : type

    IoTDevice "1" *-- "1" DeviceType : deviceType
    IoTDevice "1" *-- "1" DeviceStatus : status
    IoTDevice "1" *-- "1" KeyAlgorithm : keyAlgorithm
    IoTDevice "1" *-- "0..*" SensorManifest : sensorManifest

    GatewaySignatureBundle "1" *-- "1" KeyAlgorithm : gatewayAlgorithm

    Participant "1" *-- "1" Role : role
    Participant "1" *-- "1" ParticipantStatus : status

    %% Associations
    PharmaDigitalTwin "1" o-- "0..*" IoTDevice : monitors
    PharmaDigitalTwin "*" ..> "1" Participant : currentOwnerOrg string
    IoTDevice "*" -- "1" Participant : ownedBy
    IoTDevice "1" ..> "0..*" GatewaySignatureBundle : signs
    AuditLog "*" ..> "1" PharmaDigitalTwin : productID

    %% Notes
    %% note for PharmaDigitalTwin "Maps to src/models/MedicinePack.ts"
    %% note for Participant "passwordHash is stored but excluded from default query output"
    %% note for GatewaySignatureBundle "Current implementation verifies gateway-only signatures (no entity countersignature)"
    %% note for IoTDevice "Anti-replay uses lastSequenceNumber; accepted sequenceNumber must increase"
```

---

## 4. State Machine

Allowed transitions:

| From | To |
|---|---|
| `MANUFACTURED` | `DISTRIBUTION`, `INVALIDATED` |
| `DISTRIBUTION` | `WAREHOUSE`, `DISTRIBUTION`, `INVALIDATED` |
| `WAREHOUSE` | `DISTRIBUTION`, `PHARMACY`, `INVALIDATED` |
| `PHARMACY` | `PATIENT`, `INVALIDATED` |
| `PATIENT` | terminal |
| `INVALIDATED` | terminal |

```mermaid
---
title: Digital Twin States & Transitions
---
%%{init: {'theme': 'default'}}%%
graph TD
    %% Main Horizontal Flow
    M[MANUFACTURED] --> D1[DISTRIBUTION]
    D1 --> W[WAREHOUSE]
    W --> Ph[PHARMACY]
    Ph --> Pa[PATIENT<br/>terminal]

    %% Distribution Sub-flow
    D1 --> D2[DISTRIBUTION]
    D2 --> W

    %% Vertical Flows to Invalidation
    M --> Inv[INVALIDATED<br/>terminal]
    D2 --> Inv
    W --> Inv
    Ph --> Inv
```

The state machine is pure logic (no DB calls) and independently tested.

## 5. Access Control and Auth

### 5.1 Authentication

- JWT bearer tokens
- signing algorithm pinned to `HS256`
- default expiry `1h` (`JWT_EXPIRES_IN`)

### 5.2 Password policy

Registration requires at least:

- 8 characters
- 1 lowercase
- 1 uppercase
- 1 digit
- 1 special character

### 5.3 Registration status behavior

Implemented behavior:

- Participants have status (`PENDING/APPROVED/REJECTED`)
- In dev/test, registration auto-approves
- In production, registration defaults to `PENDING`

Current limitation:

- Login/auth middleware does not currently enforce status checks.

### 5.4 RBAC matrix (implemented)

| Operation | REGULATOR | MANUFACTURER | LOGISTICS | PHARMACY |
|---|:---:|:---:|:---:|:---:|
| Register/Login | - | - | - | - |
| Init medicine | - | yes | - | - |
| Transfer custody | - | yes | yes | - |
| Receive at pharmacy | - | - | - | yes |
| Deliver to patient | - | - | - | yes |
| Dispense product | - | - | - | yes |
| Submit telemetry | - | yes | yes | - |
| Invalidate / batch recall | yes | yes | - | - |
| Query provenance | yes | yes | yes | yes |
| Gateway register/activate/rotate | - | yes | yes | - |
| Gateway suspend/revoke | yes | yes | yes | - |
| Gateway list/get | yes | yes | yes | - |

Note: `GET /api/custody/:productID` is currently public (no auth middleware on route).

## 6. API Behavior by Module

> [!NOTE]
> Check the API documentation http://localhost:3000/api/docs/#/
>


### 6.1 Medicine init

- Only `MANUFACTURER`
- Creates genesis custody entry with owner org
- Rejects duplicate `productID`
- Validates constraints (`min < max` for temp/humidity)

### 6.2 Custody management

- Transfers require current owner
- `newOwnerOrg` must exist in participant collection
- destination pharmacy can be constrained with `destinationOrg`
- Receive at pharmacy enforces destination check when set
- Delivery and dispense both transition to terminal `PATIENT`
- Uses atomic `findOneAndUpdate` patterns to reduce race conditions

### 6.3 Telemetry update

Preconditions:

- medicine must be in `DISTRIBUTION`
- gateway must exist and be `ACTIVE`
- gateway `ownerOrg` must match medicine `currentOwnerOrg`

Effects:

- updates gateway `lastSeenAt`
- auto-attaches gateway ID to medicine
- checks thresholds; if breached, auto-invalidates
- appends audit entries for update or auto-invalidation

### 6.4 Gateway signatures and anti-replay

If signature fields are present, all are required together:

- `signedPayload`
- `gatewaySignature`
- `gatewayAlgorithm`

And:

- `sequenceNumber` is mandatory and must strictly increase
- algorithm mismatch is rejected
- signature verification failure is rejected
- on success, `lastSequenceNumber` is updated

If signatures are absent:

- request is accepted by default
- can be globally forced via `REQUIRE_TELEMETRY_SIGNATURES=true`

### 6.5 Recall

- Single invalidation and batch recall endpoints
- manufacturer recalls are ownership-scoped
- regulator can act globally
- terminal states are protected
- batch update done with `updateMany`

### 6.6 Provenance query

- Auth required
- non-regulator users restricted to custody-chain/current-owner scope
- returns full audit trail plus chain integrity verification

## 7. IoT Pipeline Specification

```mermaid
---
title: Archiecture Overview - Node-RED and MQTT integration
---
%%{init: {'theme': 'default'}}%%
flowchart LR
    %% Professional styling classes
    classDef envBox fill:#fcfcfc,stroke:#555,stroke-width:2px,stroke-dasharray: 5 5
    classDef sensor fill:#f9f9eb,stroke:#b1b165,stroke-width:2px
    classDef gateway fill:#e2f0d9,stroke:#7eb668,stroke-width:2px
    classDef broker fill:#fff2cc,stroke:#d6b656,stroke-width:2px
    classDef bridge fill:#f8cecc,stroke:#b85450,stroke-width:2px
    classDef api fill:#e1d5e7,stroke:#9673a6,stroke-width:2px
    classDef db fill:#dae8fc,stroke:#6c8ebf,stroke-width:2px

    subgraph PW ["PHYSICAL WORLD (Warehouse / Truck)"]
        direction TB
        TS([Temp Sensor]):::sensor
        HS([Hum Sensor]):::sensor
        GPS([GPS Module]):::sensor
        GW["GATEWAY<br/>(Raspberry Pi / PLC)<br/><hr/><i>Has: private key + signs</i>"]:::gateway
        
        TS --> GW
        HS -->|"I2C / BLE / Wire"| GW
        GPS --> GW
    end

    subgraph DS ["DOCKER STACK"]
        direction TB
        MQ["MOSQUITTO<br/>(broker)"]:::broker
        NR["NODE-RED<br/>(bridge)"]:::bridge
        API["REST API<br/>(Express)<br/><hr/><i>Verifies sig</i>"]:::api
        DB[("MongoDB<br/><hr/><i>Future Blockchain</i>")]:::db

        MQ --> NR
        NR -->|"HTTP"| API
        API --> DB
    end

    %% Network Connection
    GW == "MQTT<br/>port 1883" ==> MQ

    %% Apply container styling
    class PW,DS envBox;
```


### 7.1 MQTT topics and ACL

Broker ACL enforces:

- `gateway`: write `pharma/telemetry/#`, read `pharma/alerts/#`
- `nodered`: read `pharma/telemetry/#`, write `pharma/alerts/#`

### 7.2 Node-RED processing

Flow behavior:

1. Subscribe `pharma/telemetry/+`
2. Extract `productID`
3. Validate required payload basics
4. Pass through signature fields if present
5. Authenticate against API with cached JWT
6. Forward to `PUT /api/telemetry/update`
7. Publish alerts on `invalidated=true`

Current implementation caveat:

- Token cache in flow is hard-coded to 23h with comment "JWT is 24h".
- API default JWT expiry is now 1h.
- This mismatch should be treated as a deployment/config risk until flow TTL is aligned.

## 8. Security Controls (Implemented)

- Helmet headers on API
- Nginx security headers on frontend
- CORS allowlist from `ALLOWED_ORIGINS`
- `express-mongo-sanitize`
- JSON body size cap (`1mb`)
- rate limiting (general/auth/telemetry)
- JWT algorithm pinning
- password hash exclusion in model (`select: false`)
- audit chain keyed with server-side HMAC
- non-root runtime users in containers

## 9. Security Controls (Open Infrastructure Items)

Per current security audit:

- H7: HTTPS/TLS not fully deployed end-to-end
- M6: MQTTS not deployed (MQTT currently plaintext)

## 10. Testing Baseline

The current junit report indicates:

- total: 119 tests
- failures: 0

Coverage areas include:

- state transitions and terminal logic
- auth and password policy
- audit chain tamper detection
- crypto/signature verification paths
- lifecycle integration (custody, telemetry, recalls, provenance, gateway flows)

## 11. Configuration Requirements

Critical runtime env vars:

- `JWT_SECRET` (>= 32 chars in non-test)
- `AUDIT_HMAC_KEY`
- `MONGO_APP_USERNAME`, `MONGO_APP_PASSWORD`, `MONGO_DB_NAME`
- `ALLOWED_ORIGINS`
- `REQUIRE_TELEMETRY_SIGNATURES`
- MQTT and Node-RED credentials

## 12. Conformance Notes

This specification intentionally matches implementation reality.

Areas where historical docs often diverged and are now normalized here:

- gateway-only signing model (not dual-sign hybrid)
- HMAC audit chain wording
- public custody status endpoint
- registration status not yet enforced at auth gate
- JWT TTL mismatch risk in Node-RED token cache logic

## 13. Future Alignment Recommendations

To align implementation with stricter production posture:

1. enforce participant status in login/auth middleware
2. protect or intentionally document public custody endpoint as product requirement
3. align Node-RED token cache TTL with API JWT expiry
4. deploy HTTPS + MQTTS with certificate lifecycle management
5. move from optional signatures to required signatures in production (`REQUIRE_TELEMETRY_SIGNATURES=true`)
