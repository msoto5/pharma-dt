
# Node.js REST API for Pharmaceutical Digital Twin Platform

**Stateful Digital-Twin Platform for Pharmaceutical Traceability**

A REST API that creates and manages digital twins of pharmaceutical medicine packs throughout their entire supply-chain lifecycle — from manufacturing to patient delivery. Every state transition, custody transfer, and IoT telemetry reading is recorded in a tamper-evident, SHA-256 hash-chained audit trail.

---



## 1. API Reference

All endpoints except `/health`, `/api/auth/register`, and `/api/auth/login` require a Bearer token in the `Authorization` header.

### Health

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/health` | Public | `{ status: "ok", timestamp }` |


### Authentication

| Method | Endpoint | Auth | Body | Description |
|--------|----------|------|------|-------------|
| POST | `/api/auth/register` | Public | `{ email, password, role, organizationName, licenseNumber }` | Register a new participant |
| POST | `/api/auth/login` | Public | `{ email, password }` | Authenticate and receive JWT |
| PUT | `/api/auth/signing-key` | Bearer | `{ publicKey, keyAlgorithm? }` | Set entity signing public key |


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

| Method | Endpoint | Auth | Roles | Body |
|--------|----------|------|-------|------|
| POST | `/api/medicine/init` | Bearer | MFG | `{ productID, batchID, name, expiryDate, constraints, location?, passport? }` |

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
  "passport": {
    "imageHash": "sha256-abc",
    "qualityCertHash": "sha256-def"
  }
}
```

### Custody

| Method | Endpoint | Auth | Roles | Body |
|--------|----------|------|-------|------|
| PUT | `/api/custody/transfer` | Bearer | MFG, LOG | `{ productID, newOwnerOrg, location? }` |
| PUT | `/api/custody/receive-at-pharmacy` | Bearer | PHARM | `{ productID, location? }` |
| PUT | `/api/custody/deliver-to-patient` | Bearer | PHARM | `{ productID }` |

### Telemetry

| Method | Endpoint | Auth | Roles | Body |
|--------|----------|------|-------|------|
| PUT | `/api/telemetry/update` | Bearer | MFG, LOG | `{ productID, deviceID, temperature?, humidity?, location?, signedPayload?, deviceSignature?, entitySignature?, deviceAlgorithm?, entityAlgorithm? }` |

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



---

## API Reference




### Authentication

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/api/auth/register` | None | Register a new participant |
| `POST` | `/api/auth/login` | None | Login and receive a JWT |


--------

### Medicine

| Method | Path | Roles | Description |
|---|---|---|---|
| `POST` | `/api/medicine/init` | `MANUFACTURER` | Create a medicine pack (digital twin) |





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
| `PUT` | `/api/telemetry/update` | `MANUFACTURER`, `LOGISTICS` | Submit IoT sensor reading |

**Body:**

```json
{
  "productID": "GTIN-0001-SN-001",
  "deviceID": "SENSOR-T1",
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
