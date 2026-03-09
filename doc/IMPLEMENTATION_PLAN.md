# Implementation Plan: Model C Gateway Signing Migration

> **Migration from Hybrid Signing (v1) to Gateway Signing (v2)**
>
> This document provides a step-by-step plan to update the entire platform from the hybrid signing model (device + entity countersign) to the gateway signing model (single gateway signature with anti-replay). Each step includes the changes required, affected files, and testing instructions to verify correctness before proceeding.

**Date:** 8 March 2026

---

## Summary of Changes

| Area | v1 (Hybrid Signing) | v2 (Gateway Signing) |
|------|---------------------|---------------------|
| **Signing model** | Device signs + Entity countersigns (5 fields) | Gateway signs (3 fields) + sequenceNumber |
| **Entity keys** | `signingPublicKey` + `signingKeyAlgorithm` on Participant | Removed — keys live only on gateways |
| **Signature fields** | `signedPayload`, `deviceSignature`, `entitySignature`, `deviceAlgorithm`, `entityAlgorithm` | `signedPayload`, `gatewaySignature`, `gatewayAlgorithm` |
| **Anti-replay** | None | `sequenceNumber` (monotonic per gateway) |
| **Backward compat** | Unsigned telemetry accepted (all-or-nothing 5-field check) | Unsigned telemetry accepted (all-or-nothing 3-field check) |
| **Terminology** | "IoT Device" / "device" | "Gateway" (model internally, API routes unchanged for backward compat) |
| **Sensor manifest** | Not present | Optional `sensorManifest` on gateway registration |
| **MQTT user** | `sensor_sim` | `gateway` |

---

## Step-by-Step Plan

### Step 1: Update CryptoService

**Goal:** Replace hybrid signing functions with gateway-only signing functions.

**Files to modify:**
- `src/services/CryptoService.ts`

**Changes:**
1. Remove `entityCountersign()` function
2. Remove `verifyHybridSignature()` function
3. Rename `deviceSign()` → `gatewaySign()` (same logic: canonicalize + sign)
4. Add `verifyGatewaySignature(signedPayload, signature, publicKey, algorithm)` function
5. Keep `generateKeyPair()`, `canonicalize()`, `sign()`, `verify()` unchanged

**Testing:**
```bash
npm test -- --testPathPattern=crypto
```
- All existing sign/verify tests should still pass (core crypto unchanged)
- Add test: `gatewaySign()` produces verifiable signature
- Add test: `verifyGatewaySignature()` rejects tampered payload
- Remove tests for `entityCountersign()` and `verifyHybridSignature()`

---

### Step 2: Update Telemetry Zod Schema

**Goal:** Change signature validation from 5 fields to 3 fields + sequenceNumber.

**Files to modify:**
- `src/validators/telemetrySchemas.ts`

**Changes:**
1. Remove fields: `deviceSignature`, `entitySignature`, `deviceAlgorithm`, `entityAlgorithm`
2. Add fields: `gatewaySignature` (string, optional), `gatewayAlgorithm` (enum Ed25519|ECDSA-P256, optional)
3. Keep field: `signedPayload` (string, optional)
4. Add field: `sequenceNumber` (number, optional, integer, min 1)
5. Update `.refine()`: all-or-nothing check for 3 signature fields (`signedPayload`, `gatewaySignature`, `gatewayAlgorithm`)
6. Add `.refine()`: if signature fields are present, `sequenceNumber` must also be present

**Testing:**
```bash
npm test -- --testPathPattern=lifecycle
```
- Temporarily expect some lifecycle tests to fail (they'll be fixed in Step 4)
- Manual validation: submit telemetry with only 1 of 3 signature fields → should get 400 error

---

### Step 3: Update IoTDevice Model (Add Gateway Fields)

**Goal:** Add `lastSequenceNumber` and `sensorManifest` to the gateway model.

**Files to modify:**
- `src/models/IoTDevice.ts`

**Changes:**
1. Add field: `lastSequenceNumber` (Number, default: 0)
2. Add field: `sensorManifest` (Array of `{ sensorID: String, type: String, interface: String }`, optional)
3. Keep all existing fields unchanged (deviceID, deviceType, ownerOrg, status, publicKey, etc.)

**Testing:**
```bash
npm test -- --testPathPattern=lifecycle
```
- Gateway registration tests should still pass (new fields have defaults/are optional)
- Verify: newly registered gateway has `lastSequenceNumber: 0`

---

### Step 4: Update Telemetry Controller

**Goal:** Replace hybrid signature verification with gateway-only verification + anti-replay.

**Files to modify:**
- `src/controllers/telemetryController.ts`

**Changes:**
1. Remove the entity countersignature verification block:
   - Remove participant lookup for `device.ownerOrg`
   - Remove `entitySignature` verification
   - Remove `verifyHybridSignature()` call
2. Add gateway signature verification:
   - If `gatewaySignature` is present:
     - Call `verifyGatewaySignature(signedPayload, gatewaySignature, device.publicKey, gatewayAlgorithm)`
     - Verify `gatewayAlgorithm` matches `device.keyAlgorithm`
     - Verify `sequenceNumber > device.lastSequenceNumber`
     - On success: update `device.lastSequenceNumber = sequenceNumber`
     - Store `signatureVerified: true` in audit payload
   - If `gatewaySignature` is NOT present:
     - Skip verification, proceed with unsigned telemetry
     - `signatureVerified` is absent from audit payload
3. Remove import of `verifyHybridSignature`; add import of `verifyGatewaySignature`

**Testing:**
```bash
npm test -- --testPathPattern=lifecycle
```
- Test: signed telemetry with valid gateway signature → accepted, `signatureVerified: true`
- Test: signed telemetry with invalid signature → rejected 400
- Test: signed telemetry with incorrect algorithm → rejected 400
- Test: signed telemetry with `sequenceNumber <= lastSequenceNumber` → rejected 400 (anti-replay)
- Test: unsigned telemetry → accepted (no signature check)
- Test: revoked gateway → rejected 403

---

### Step 5: Update Participant Model (Remove Entity Keys)

**Goal:** Remove entity signing fields from the Participant model.

**Files to modify:**
- `src/models/Participant.ts`

**Changes:**
1. Remove field: `signingPublicKey`
2. Remove field: `signingKeyAlgorithm`

**Files to also check/update:**
- `src/controllers/authController.ts` — Remove the `PUT /api/auth/signing-key` endpoint handler (or the logic within it)
- `src/routes/auth.ts` — Remove the signing-key route
- `src/validators/authSchemas.ts` — Remove the signing-key validation schema

**Testing:**
```bash
npm test -- --testPathPattern=auth
```
- Existing auth tests should pass (they don't test signing-key setup if those tests exist, they should be removed)
- Verify: registration no longer includes signing key fields
- Verify: no 500 errors due to missing schema

---

### Step 6: Update Device Controller (Key Rotation + Revocation Reset)

**Goal:** Reset `lastSequenceNumber` on key rotation and revocation.

**Files to modify:**
- `src/controllers/deviceController.ts`

**Changes:**
1. In the key rotation handler: set `device.lastSequenceNumber = 0` alongside updating `publicKey` and `keyAlgorithm`
2. In the revocation handler: set `device.lastSequenceNumber = 0`
3. In the registration handler: accept optional `sensorManifest` field
4. Update the registration schema in `src/validators/deviceSchemas.ts` to include `sensorManifest`

**Testing:**
```bash
npm test -- --testPathPattern=lifecycle
```
- Test: rotate key → `lastSequenceNumber` resets to 0
- Test: revoke gateway → `lastSequenceNumber` resets to 0
- Test: register gateway with `sensorManifest` → manifest stored correctly
- Test: register gateway without `sensorManifest` → no error

---

### Step 7: Update Backend Unit Tests

**Goal:** Align all test suites with the new gateway signing model.

**Files to modify:**
- `src/__tests__/crypto.test.ts`
- `src/__tests__/lifecycle.test.ts`

**Changes to `crypto.test.ts`:**
1. Remove tests for `entityCountersign()` and `verifyHybridSignature()`
2. Add tests for `gatewaySign()` and `verifyGatewaySignature()`
3. Keep all Ed25519/ECDSA basic sign/verify tests

**Changes to `lifecycle.test.ts`:**
1. Update "signed telemetry" tests:
   - Use 3 signature fields instead of 5
   - Add `sequenceNumber` to signed telemetry payloads
   - Remove entity key setup step
2. Add new tests:
   - "should reject replayed sequence number" (same seqNum → 400)
   - "should accept incrementing sequence number" (seqNum + 1 → 200)
   - "should reset sequence on key rotation" (rotate → seqNum 1 works)
3. Remove tests that reference entity signing or hybrid verification

**Testing:**
```bash
npm test
```
- All tests should pass with 0 failures
- Expected total: ~110+ tests (some removed, some added)

---

### Step 8: Update Node-RED Flows

**Goal:** Update the Node-RED Validate & Enrich node to pass through gateway signature fields.

**Files to modify:**
- `nodered/flows.json`

**Changes:**
1. In the "Validate & Enrich" function node, update the field pass-through:
   - Remove: `deviceSignature`, `entitySignature`, `deviceAlgorithm`, `entityAlgorithm`
   - Add: `gatewaySignature`, `gatewayAlgorithm`, `sequenceNumber`
   - Keep: `signedPayload`
2. Update debug/log messages to reference "gateway" instead of "device"

**Testing:**
```bash
# Rebuild and restart Node-RED
docker compose up -d --build nodered

# Verify Node-RED starts without errors
docker compose logs nodered | tail -20

# Test with unsigned telemetry via MQTT
mosquitto_pub -h localhost -p 1883 -u gateway -P "$MQTT_GATEWAY_PASSWORD" \
  -t "pharma/telemetry/TEST-001" \
  -m '{"deviceID":"GW-01","temperature":8.5}'

# Check Node-RED logs show it was forwarded
docker compose logs nodered | tail -5
```

---

### Step 9: Update Mosquitto Configuration

**Goal:** Rename MQTT user from `sensor_sim` to `gateway`.

**Files to modify:**
- `mosquitto/acl`
- `mosquitto/entrypoint.sh`
- `docker-compose.yml` (environment variable)
- `.env.example`

**Changes:**
1. `mosquitto/acl`: Replace `user sensor_sim` with `user gateway`
2. `mosquitto/entrypoint.sh`: Replace `sensor_sim` user creation with `gateway`
3. `docker-compose.yml`: Rename `MQTT_SENSOR_PASSWORD` to `MQTT_GATEWAY_PASSWORD` in Mosquitto environment
4. `.env.example`: Rename `MQTT_SENSOR_PASSWORD` to `MQTT_GATEWAY_PASSWORD`
5. `.env`: Update the actual variable name

**Testing:**
```bash
# Rebuild Mosquitto
docker compose up -d --build mosquitto

# Test gateway user can publish
mosquitto_pub -h localhost -p 1883 -u gateway -P "$MQTT_GATEWAY_PASSWORD" \
  -t "pharma/telemetry/test" -m '{"test":true}'

# Test old user is rejected
mosquitto_pub -h localhost -p 1883 -u sensor_sim -P "anypassword" \
  -t "pharma/telemetry/test" -m '{"test":true}'
# Should get "Connection Refused: not authorised"
```

---

### Step 10: Update Sensor Simulator

**Goal:** Update the bash script to work as a gateway simulator with optional signing.

**Files to modify:**
- `sensor-simulator.sh`

**Changes:**
1. Rename MQTT user from `sensor_sim` to `gateway` and password variable from `MQTT_SENSOR_PASSWORD` to `MQTT_GATEWAY_PASSWORD`
2. Add `--sign` flag for gateway signing mode
3. Add `--key <base64-private-key>` flag for private key
4. Add `--algorithm <Ed25519|ECDSA-P256>` flag (default: Ed25519)
5. When `--sign` is active:
   - Canonicalize the payload (sorted JSON keys)
   - Sign with the provided private key using `crypto-cli.js gateway-sign`
   - Include `signedPayload`, `gatewaySignature`, `gatewayAlgorithm`, and auto-incrementing `sequenceNumber`
6. Update help text and comments

**Testing:**
```bash
# Unsigned mode (should work as before)
./sensor-simulator.sh --product TEST-001 --device GW-01

# Signed mode
KEYS=$(node crypto-cli.js generate-keys Ed25519)
PRIVATE_KEY=$(echo "$KEYS" | grep "Private" | awk '{print $3}')
./sensor-simulator.sh --product TEST-001 --device GW-01 --sign --key "$PRIVATE_KEY"
```

---

### Step 11: Update crypto-cli.js

**Goal:** Replace hybrid signing CLI commands with gateway signing commands.

**Files to modify:**
- `crypto-cli.js`

**Changes:**
1. Remove command: `entity-countersign`
2. Remove command: `full-sign` (hybrid)
3. Rename command: `device-sign` → `gateway-sign`
4. Add command: `verify <signedPayload> <signature> <publicKey> [algorithm]`
5. Update help text

**Testing:**
```bash
# Generate keys
node crypto-cli.js generate-keys Ed25519

# Sign a payload
node crypto-cli.js gateway-sign '{"temperature":8.5}' <privateKey> Ed25519

# Verify a signature
node crypto-cli.js verify '{"temperature":8.5}' <signature> <publicKey> Ed25519
```

---

### Step 12: Update Frontend Types

**Goal:** Replace hybrid signature types with gateway signature types.

**Files to modify:**
- `frontend/src/types/index.ts`

**Changes:**
1. In `TelemetryResponse` (or equivalent):
   - Remove: `deviceSignature`, `entitySignature`, `deviceAlgorithm`, `entityAlgorithm`
   - Add: `gatewaySignature`, `gatewayAlgorithm`, `sequenceNumber`
   - Keep: `signedPayload`, `signatureVerified`
2. In device/gateway types:
   - Add: `sensorManifest?: { sensorID: string; type: string; interface: string }[]`
   - Add: `lastSequenceNumber?: number`
3. Update any type that references entity signing keys (remove them)

**Testing:**
```bash
cd frontend && npx tsc --noEmit
```
- Fix any TypeScript errors before proceeding

---

### Step 13: Update Frontend Telemetry Service

**Goal:** Update the telemetry API service layer for gateway signing fields.

**Files to modify:**
- `frontend/src/api/telemetryService.ts`

**Changes:**
1. In `TelemetryData` (submission type):
   - Remove: `deviceSignature`, `entitySignature`, `deviceAlgorithm`, `entityAlgorithm`
   - Add: `gatewaySignature`, `gatewayAlgorithm`, `sequenceNumber`
   - Keep: `signedPayload`

**Testing:**
```bash
cd frontend && npx tsc --noEmit
```

---

### Step 14: Update Frontend Pages

**Goal:** Update all frontend pages that display or submit signature data.

**Files to modify:**
- `frontend/src/pages/TelemetryPage.tsx`
- `frontend/src/pages/DeviceListPage.tsx` (→ rename display to "Gateways")
- `frontend/src/pages/DeviceRegisterPage.tsx` (add sensor manifest section)
- `frontend/src/pages/MedicineDetailPage.tsx` (update "Reporting Devices" → "Reporting Gateways")

**Changes to TelemetryPage:**
1. Replace "Hybrid Signature" section with "Gateway Signature" section
2. Show 3 fields instead of 5: `signedPayload`, `gatewaySignature`, `gatewayAlgorithm`
3. Add `sequenceNumber` display
4. Update form fields for manual submission (if applicable)

**Changes to DeviceListPage (→ Gateway List):**
1. Update page title and labels from "Devices" to "Gateways"
2. Add `sensorManifest` display (expandable row or tooltip)
3. Add `lastSequenceNumber` column

**Changes to DeviceRegisterPage (→ Gateway Register):**
1. Update labels from "Device" to "Gateway"
2. Add optional `sensorManifest` dynamic form fields (add/remove sensors)

**Changes to MedicineDetailPage:**
1. Rename "Reporting Devices" section to "Reporting Gateways"

**Testing:**
```bash
cd frontend && npx tsc --noEmit
```
- Build succeeds with 0 errors
- Visual check: open the browser and verify page layouts

---

### Step 15: Update Frontend Components

**Goal:** Update reusable components that display signature information.

**Files to modify:**
- `frontend/src/components/provenance/AuditTimeline.tsx`
- `frontend/src/components/telemetry/TelemetryChart.tsx`

**Changes to AuditTimeline:**
1. Replace `TelemetrySignatureBadge` from "Device ✓ + Entity ✓" to "Gateway ✓" or "Unsigned"
2. Update any references to hybrid signature fields

**Changes to TelemetryChart:**
1. Keep SignedDot renderer (green = signed, grey = unsigned)
2. Update tooltip text from "Device + Entity signed" to "Gateway signed"

**Testing:**
```bash
cd frontend && npx tsc --noEmit
```
- Verify chart and timeline render correctly with sample data

---

### Step 16: Update E2E Test Script

**Goal:** Update the E2E Docker test script for gateway signing model.

**Files to modify:**
- `e2e-signed-telemetry.sh`

**Changes:**
1. Remove entity key setup steps (no more `PUT /api/auth/signing-key`)
2. Update signed telemetry payload: 3 fields + sequenceNumber instead of 5
3. Use `gateway-sign` command from `crypto-cli.js` instead of `full-sign`
4. Add anti-replay test: submit same sequence number twice → second rejected
5. Rename MQTT user from `sensor_sim` to `gateway` and password variable
6. Remove "unsigned backward compatibility" section label (unsigned is just normal mode)
7. Update assertion messages

**Testing:**
```bash
# Full Docker E2E test
./e2e-signed-telemetry.sh
```
- All assertions should pass
- Expected test count: ~20 assertions (adjusted for removed/added tests)

---

### Step 17: Full Integration Verification

**Goal:** Verify the entire platform works end-to-end after all changes.

**Verification checklist:**

1. **TypeScript compilation (backend):**
   ```bash
   npx tsc --noEmit
   ```
   - 0 errors

2. **TypeScript compilation (frontend):**
   ```bash
   cd frontend && npx tsc --noEmit
   ```
   - 0 errors

3. **Unit + integration tests:**
   ```bash
   npm test
   ```
   - All tests pass (~110+ tests)

4. **Docker build:**
   ```bash
   docker compose down -v
   docker compose up -d --build
   docker compose ps
   ```
   - All 5 containers healthy

5. **E2E tests:**
   ```bash
   ./bootstrap.sh
   ./e2e-signed-telemetry.sh
   ```
   - All assertions pass

6. **Manual smoke test:**
   ```bash
   # 1. Open http://localhost:8080
   # 2. Register a MANUFACTURER user
   # 3. Create a medicine
   # 4. Register a gateway (with optional sensor manifest)
   # 5. Activate the gateway
   # 6. Transfer medicine to DISTRIBUTION
   # 7. Submit telemetry (unsigned) via the frontend
   # 8. Submit signed telemetry via MQTT simulator
   # 9. View provenance → verify gateway signature badge
   # 10. View gateway list → verify sensor manifest and sequence number
   ```

7. **Security validation:**
   ```bash
   # Replay attack: submit same signed payload with same sequence number
   # → Should be rejected

   # Revoked gateway: revoke a gateway, then try submitting telemetry
   # → Should be rejected

   # Cross-org: register gateway under OrgA, try submitting for OrgB's medicine
   # → Should be rejected

   # Invalid signature: submit with garbled signature
   # → Should be rejected
   ```

---

## Migration Notes

### Breaking Changes

1. **API request format:** Telemetry submissions using the old 5-field signature format will be rejected. Clients must update to the 3-field format.
2. **Entity signing key endpoint removed:** `PUT /api/auth/signing-key` no longer exists.
3. **MQTT user renamed:** `sensor_sim` → `gateway`. Update any external MQTT clients.
4. **Environment variable renamed:** `MQTT_SENSOR_PASSWORD` → `MQTT_GATEWAY_PASSWORD`.

### Data Migration

- Existing telemetry audit entries with `deviceSignature`/`entitySignature` in the payload remain valid and readable — they are historical records
- No database schema migration is needed for existing documents (MongoDB is schemaless)
- New telemetry entries will have `gatewaySignature` instead of `deviceSignature`/`entitySignature`
- The `lastSequenceNumber` field will default to 0 for existing gateways (no migration required)

### Rollback Plan

If issues are discovered after deployment:
1. Revert code to the previous commit
2. `docker compose down -v && docker compose up -d --build`
3. Existing audit trail data is preserved (append-only chain is not affected by code changes)
