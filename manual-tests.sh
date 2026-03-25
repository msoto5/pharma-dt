#!/bin/bash
set -x
set -o pipefail

# pharma-dt manual tests
#
# Requirements:
# - .env file exists with all variables set (copy from .env.example)
# - NODE_ENV=development in .env (auto-approves registrations)
# - Docker Engine + Docker Compose v2
# - jq installed (sudo apt install jq)
# - curl installed

pause() {
  { set +x; } 2>/dev/null
  echo "======================================="
  echo
  read
  echo -e "    $@\n"
  { set -x; }
}

pause "1. Compiling and starting containers..."
docker compose down -v
docker compose ps
docker compose up -d --build
docker compose ps

pause "2. Verify Health"
curl -s http://localhost:3000/health | jq


pause "3. Register Users"
MFG=$(curl -s -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "mfg@pharma.com",
    "password": "SecurePass123!",
    "role": "MANUFACTURER",
    "organizationName": "PharmaCorpMFG",
    "licenseNumber": "MFG-001"
  }' | jq)
MFG_TOKEN=$(echo $MFG | jq -r '.token')

LOG=$(curl -s -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "logistics@transport.com",
    "password": "SecurePass123!",
    "role": "LOGISTICS",
    "organizationName": "LogiTrans",
    "licenseNumber": "LOG-001"
  }' | jq)
LOG_TOKEN=$(echo $LOG | jq -r '.token')

WH=$(curl -s -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "warehouse@storage.com",
    "password": "SecurePass123!",
    "role": "LOGISTICS",
    "organizationName": "WarehouseCo",
    "licenseNumber": "WH-001"
  }' | jq)
WH_TOKEN=$(echo $WH | jq -r '.token')

PHARM=$(curl -s -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "pharmacist@health.com",
    "password": "SecurePass123!",
    "role": "PHARMACY",
    "organizationName": "HealthPharm",
    "licenseNumber": "PH-001"
  }' | jq)
PHARM_TOKEN=$(echo $PHARM | jq -r '.token')

REG=$(curl -s -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "inspector@ema.europa.eu",
    "password": "SecurePass123!",
    "role": "REGULATOR",
    "organizationName": "EMA",
    "licenseNumber": "REG-001"
  }' | jq)
REG_TOKEN=$(echo $REG | jq -r '.token')

{ set +x; } 2>/dev/null
echo
echo "Register MFG Response: $MFG"
echo
echo "Register LOG Response: $LOG"
echo
echo "Register WH Response: $WH"
echo
echo "Register PHARM Response: $PHARM"
echo
echo "Register REG Response: $REG"
echo

echo "MFG_TOKEN=$MFG_TOKEN"
echo "LOG_TOKEN=$LOG_TOKEN"
echo "WH_TOKEN=$WH_TOKEN"
echo "PHARM_TOKEN=$PHARM_TOKEN"
echo "REG_TOKEN=$REG_TOKEN"
{ set -x; }


pause "4. Login"

# ── 4a. Login with valid credentials ──
{ set +x; } 2>/dev/null
echo "4a. Login with valid credentials"
echo "-> Expected: 200 with token"
{ set -x; }
curl -s -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "mfg@pharma.com",
    "password": "SecurePass123!"
  }' | jq

# ── 4b. Login with wrong password ──
{ set +x; } 2>/dev/null
echo "4b. Login with wrong password"
echo "-> Expected: 401"
{ set -x; }
curl -s -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "mfg@pharma.com",
    "password": "WrongPassword!"
  }' | jq

# ── 4c. Login with unknown email ──
{ set +x; } 2>/dev/null
echo "4c. Login with unknown email"
echo "-> Expected: 401"
{ set -x; }
curl -s -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "nobody@test.com",
    "password": "SecurePass123!"
  }' | jq


pause "5. Init Medicine (Create DT)"

# ── 5a. Create a medicine pack (MANUFACTURER only) ──
{ set +x; } 2>/dev/null
echo "5a. Create a medicine pack (MANUFACTURER only)"
echo "-> Expected: 201, state = MANUFACTURED, owner = PharmaCorpMFG"
{ set -x; }
curl -s -X POST http://localhost:3000/api/medicine/init \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $MFG_TOKEN" \
  -d '{
    "productID": "GTIN-0001-SN-001",
    "batchID": "BATCH-2026-A",
    "name": "Amoxicillin 500mg",
    "expiryDate": "2027-06-30T00:00:00.000Z",
    "constraints": { "minTemp": 2, "maxTemp": 25, "minHumidity": 30, "maxHumidity": 65 },
    "location": { "lat": 48.8566, "lng": 2.3522, "label": "Factory Floor A, Line 3" },
    "attachedDeviceIDs": ["SENSOR-TEMP-01", "SENSOR-HUM-01"],
    "passport": { "imageHash": "sha256-img-abc123", "qualityCertHash": "sha256-cert-def456" }
  }' | jq

# ── 5b. Try duplicate (should fail) ──
{ set +x; } 2>/dev/null
echo "5b. Try duplicate productID"
echo "-> Expected: 409 Conflict"
{ set -x; }
curl -s -X POST http://localhost:3000/api/medicine/init \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $MFG_TOKEN" \
  -d '{
    "productID": "GTIN-0001-SN-001",
    "batchID": "BATCH-2026-A",
    "name": "Duplicate",
    "expiryDate": "2027-01-01T00:00:00.000Z",
    "constraints": { "minTemp": 0, "maxTemp": 30, "minHumidity": 20, "maxHumidity": 80 }
  }' | jq

# ── 5c. Non-MANUFACTURER tries to create (should fail) ──
{ set +x; } 2>/dev/null
echo "5c. Non-MANUFACTURER tries to create"
echo "-> Expected: 403 Forbidden"
{ set -x; }
curl -s -X POST http://localhost:3000/api/medicine/init \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $LOG_TOKEN" \
  -d '{
    "productID": "GTIN-0001-SN-002",
    "batchID": "BATCH-X",
    "name": "Unauthorized",
    "expiryDate": "2027-01-01T00:00:00.000Z",
    "constraints": { "minTemp": 0, "maxTemp": 30, "minHumidity": 20, "maxHumidity": 80 }
  }' | jq

# ── 5d. No auth token (should fail) ──
{ set +x; } 2>/dev/null
echo "5d. No auth token"
echo "-> Expected: 401 Unauthorized"
{ set -x; }
curl -s -X POST http://localhost:3000/api/medicine/init \
  -H "Content-Type: application/json" \
  -d '{
    "productID": "GTIN-0001-SN-003",
    "batchID": "BATCH-X",
    "name": "No Auth",
    "expiryDate": "2027-01-01T00:00:00.000Z",
    "constraints": { "minTemp": 0, "maxTemp": 30, "minHumidity": 20, "maxHumidity": 80 }
  }' | jq


pause "6. Transfer Custody. MANUFACTURED -> DISTRIBUTION"

# ── 6a. Manufacturer ships to Logistics ──
{ set +x; } 2>/dev/null
echo "6a. Manufacturer ships to Logistics"
echo "-> Expected: 200, state = DISTRIBUTION, owner = LogiTrans"
{ set -x; }
curl -s -X PUT http://localhost:3000/api/custody/transfer \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $MFG_TOKEN" \
  -d '{
    "productID": "GTIN-0001-SN-001",
    "newOwnerOrg": "LogiTrans",
    "location": { "lat": 48.8490, "lng": 2.3470, "label": "Loading Dock B" }
  }' | jq

# ── 6b. Non-owner tries to transfer (should fail) ──
{ set +x; } 2>/dev/null
echo "6b. Non-owner tries to transfer (MFG is no longer owner)"
echo "-> Expected: 403 Forbidden"
{ set -x; }
curl -s -X PUT http://localhost:3000/api/custody/transfer \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $MFG_TOKEN" \
  -d '{
    "productID": "GTIN-0001-SN-001",
    "newOwnerOrg": "WarehouseCo",
    "location": { "lat": 48.8500, "lng": 2.3480, "label": "Somewhere" }
  }' | jq


pause "6.5. Register & Activate Gateway for Telemetry"

# The telemetry controller requires a registered ACTIVE gateway whose ownerOrg
# matches the medicine's currentOwnerOrg. The medicine is now in DISTRIBUTION
# owned by LogiTrans, so the LOGISTICS user must register the gateway.

# Generate an Ed25519 key pair for the gateway
{ set +x; } 2>/dev/null
echo "6.5a. Generate Ed25519 key pair for SENSOR-TEMP-01"
{ set -x; }
SENSOR_KEYS=$(node crypto-cli.js generate-keys Ed25519)
SENSOR_PUB=$(echo $SENSOR_KEYS | jq -r '.publicKey')
SENSOR_PRIV=$(echo $SENSOR_KEYS | jq -r '.privateKey')
{ set +x; } 2>/dev/null
echo "SENSOR_PUB=$SENSOR_PUB"
{ set -x; }

# ── 6.5b. Register gateway SENSOR-TEMP-01 ──
{ set +x; } 2>/dev/null
echo "6.5b. Register gateway SENSOR-TEMP-01 (owned by LogiTrans)"
echo "-> Expected: 201, status = REGISTERED"
{ set -x; }
curl -s -X POST http://localhost:3000/api/gateways/register \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $LOG_TOKEN" \
  -d "{
    \"deviceID\": \"SENSOR-TEMP-01\",
    \"deviceType\": \"TEMPERATURE\",
    \"publicKey\": \"$SENSOR_PUB\",
    \"keyAlgorithm\": \"Ed25519\",
    \"calibrationDate\": \"2026-01-15T00:00:00.000Z\",
    \"metadata\": { \"model\": \"TempPro-3000\", \"firmware\": \"v2.1.0\", \"location\": \"Truck #7\" }
  }" | jq

# ── 6.5c. Activate gateway SENSOR-TEMP-01 ──
{ set +x; } 2>/dev/null
echo "6.5c. Activate gateway SENSOR-TEMP-01"
echo "-> Expected: 200, status = ACTIVE"
{ set -x; }
curl -s -X PUT http://localhost:3000/api/gateways/activate \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $LOG_TOKEN" \
  -d '{ "deviceID": "SENSOR-TEMP-01" }' | jq


pause "7. Update Telemetry (IoT Sensor Data)"

# ── 7a. Normal reading (within thresholds) ──
{ set +x; } 2>/dev/null
echo "7a. Normal reading (within thresholds)"
echo "-> Expected: 200, invalidated = false"
{ set -x; }
curl -s -X PUT http://localhost:3000/api/telemetry/update \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $LOG_TOKEN" \
  -d '{
    "productID": "GTIN-0001-SN-001",
    "deviceID": "SENSOR-TEMP-01",
    "temperature": 8.5,
    "humidity": 45,
    "location": { "lat": 47.3220, "lng": 5.0415, "label": "Truck #7, Highway A1" }
  }' | jq

# ── 7b. Second normal reading ──
{ set +x; } 2>/dev/null
echo "7b. Second normal reading"
echo "-> Expected: 200, invalidated = false"
{ set -x; }
curl -s -X PUT http://localhost:3000/api/telemetry/update \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $LOG_TOKEN" \
  -d '{
    "productID": "GTIN-0001-SN-001",
    "deviceID": "SENSOR-TEMP-01",
    "temperature": 6.2,
    "humidity": 50,
    "location": { "lat": 46.2044, "lng": 6.1432, "label": "Truck #7, Rest Stop" }
  }' | jq

# ── 7c. Gateway registered by another org (should fail — owner mismatch) ──
{ set +x; } 2>/dev/null
echo "7c. Register a gateway under WarehouseCo and try telemetry on LogiTrans-owned medicine"
echo "-> Expected: 403 (gateway owner ≠ medicine owner)"
{ set -x; }
# Register & activate a gateway owned by WarehouseCo
WH_GW_KEYS=$(node crypto-cli.js generate-keys Ed25519)
WH_GW_PUB=$(echo $WH_GW_KEYS | jq -r '.publicKey')
curl -s -X POST http://localhost:3000/api/gateways/register \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $WH_TOKEN" \
  -d "{
    \"deviceID\": \"SENSOR-WH-01\",
    \"deviceType\": \"TEMPERATURE\",
    \"publicKey\": \"$WH_GW_PUB\",
    \"keyAlgorithm\": \"Ed25519\",
    \"calibrationDate\": \"2026-01-20T00:00:00.000Z\"
  }" | jq
curl -s -X PUT http://localhost:3000/api/gateways/activate \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $WH_TOKEN" \
  -d '{ "deviceID": "SENSOR-WH-01" }' | jq
# Now try telemetry with WarehouseCo's gateway on LogiTrans's medicine
curl -s -X PUT http://localhost:3000/api/telemetry/update \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $LOG_TOKEN" \
  -d '{
    "productID": "GTIN-0001-SN-001",
    "deviceID": "SENSOR-WH-01",
    "temperature": 10
  }' | jq

# ── 7d. Correctly signed telemetry ──
{ set +x; } 2>/dev/null
echo "7d. Correctly signed telemetry (Ed25519)"
echo "-> Expected: 200, invalidated = false, signatureVerified = true"
{ set -x; }
# Build the payload to sign (keys must be sorted — canonical form)
TELEM_PAYLOAD='{"deviceID":"SENSOR-TEMP-01","humidity":48,"productID":"GTIN-0001-SN-001","temperature":7.1}'
SIGNED=$(node crypto-cli.js gateway-sign "$TELEM_PAYLOAD" "$SENSOR_PRIV" Ed25519)
SIGNED_PAYLOAD=$(echo $SIGNED | jq -r '.signedPayload')
GW_SIG=$(echo $SIGNED | jq -r '.gatewaySignature')
# Use jq to build the JSON body safely (signedPayload contains inner quotes)
BODY_7D=$(jq -n \
  --arg sp "$SIGNED_PAYLOAD" \
  --arg gs "$GW_SIG" \
  '{
    productID: "GTIN-0001-SN-001",
    deviceID: "SENSOR-TEMP-01",
    temperature: 7.1,
    humidity: 48,
    location: { lat: 46.0, lng: 5.5, label: "Truck #7, Signed reading" },
    signedPayload: $sp,
    gatewaySignature: $gs,
    gatewayAlgorithm: "Ed25519",
    sequenceNumber: 1
  }')
curl -s -X PUT http://localhost:3000/api/telemetry/update \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $LOG_TOKEN" \
  -d "$BODY_7D" | jq

# ── 7e. Tampered / incorrect signature (should fail) ──
{ set +x; } 2>/dev/null
echo "7e. Incorrect signature (tampered payload)"
echo "-> Expected: 403 Gateway signature verification failed"
{ set -x; }
# Sign a DIFFERENT payload (temperature=99) but send the original signedPayload with the wrong signature
BAD_PAYLOAD='{"deviceID":"SENSOR-TEMP-01","humidity":48,"productID":"GTIN-0001-SN-001","temperature":99}'
BAD_SIGNED=$(node crypto-cli.js gateway-sign "$BAD_PAYLOAD" "$SENSOR_PRIV" Ed25519)
BAD_SIG=$(echo $BAD_SIGNED | jq -r '.gatewaySignature')
# Pair the original signed payload from 7d with the bad signature → mismatch
BODY_7E=$(jq -n \
  --arg sp "$SIGNED_PAYLOAD" \
  --arg gs "$BAD_SIG" \
  '{
    productID: "GTIN-0001-SN-001",
    deviceID: "SENSOR-TEMP-01",
    temperature: 7.1,
    humidity: 48,
    signedPayload: $sp,
    gatewaySignature: $gs,
    gatewayAlgorithm: "Ed25519",
    sequenceNumber: 2
  }')
curl -s -X PUT http://localhost:3000/api/telemetry/update \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $LOG_TOKEN" \
  -d "$BODY_7E" | jq


pause "8. Transfer DISTRIBUTION -> WAREHOUSE"

# ── 8a. Logistics delivers to Warehouse ──
{ set +x; } 2>/dev/null
echo "8a. Logistics delivers to Warehouse"
echo "-> Expected: 200, state = WAREHOUSE, owner = WarehouseCo"
{ set -x; }
curl -s -X PUT http://localhost:3000/api/custody/transfer \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $LOG_TOKEN" \
  -d '{
    "productID": "GTIN-0001-SN-001",
    "newOwnerOrg": "WarehouseCo",
    "location": { "lat": 45.7640, "lng": 4.8357, "label": "Warehouse Bay 3, Shelf R12" }
  }' | jq


pause "9. Transfer WAREHOUSE -> PHARMACY"

# ── 9a. Pharmacy receives from Warehouse ──
{ set +x; } 2>/dev/null
echo "9a. Pharmacy receives from Warehouse"
echo "-> Expected: 200, state = PHARMACY, owner = HealthPharm"
{ set -x; }
curl -s -X PUT http://localhost:3000/api/custody/receive-at-pharmacy \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $PHARM_TOKEN" \
  -d '{
    "productID": "GTIN-0001-SN-001",
    "location": { "lat": 43.2965, "lng": 5.3698, "label": "HealthPharm, Main Counter" }
  }' | jq


pause "9.5. Check Custody by ProductID"

# ── 9.5a. Pharmacy checks custody status ──
{ set +x; } 2>/dev/null
echo "9.5a. Pharmacy checks custody status"
echo "-> Expected: 200 with ONLY {productID,currentOwnerOrg,currentState}"
{ set -x; }
curl -s http://localhost:3000/api/custody/GTIN-0001-SN-001 \
  | jq

# ── 9.5b. Regulator checks custody status ──
{ set +x; } 2>/dev/null
echo "9.5b. Anonymous checks custody status (no identification)"
echo "-> Expected: 200 with ONLY {productID,currentOwnerOrg,currentState}"
{ set -x; }
curl -s http://localhost:3000/api/custody/GTIN-0001-SN-001 \
  | jq


pause "10. Deliver to Patient PHARMACY -> PATIENT"

# ── 10a. Pharmacist delivers to patient ──
{ set +x; } 2>/dev/null
echo "10a. Pharmacist delivers to patient"
echo "-> Expected: 200, state = PATIENT (terminal — no more transitions allowed)"
{ set -x; }
curl -s -X PUT http://localhost:3000/api/custody/deliver-to-patient \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $PHARM_TOKEN" \
  -d '{
    "productID": "GTIN-0001-SN-001"
  }' | jq


pause "10.5. Dispense Product (New Endpoint)"

# ── 10.5a. Create second medicine for dispense flow ──
{ set +x; } 2>/dev/null
echo "10.5a. Create second medicine for dispense endpoint test"
echo "-> Expected: 201"
{ set -x; }
curl -s -X POST http://localhost:3000/api/medicine/init \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $MFG_TOKEN" \
  -d '{
    "productID": "GTIN-0001-SN-002",
    "batchID": "BATCH-2026-A",
    "name": "Amoxicillin 500mg - Dispense Test",
    "expiryDate": "2027-06-30T00:00:00.000Z",
    "constraints": { "minTemp": 2, "maxTemp": 25, "minHumidity": 30, "maxHumidity": 65 }
  }' | jq

# ── 10.5b. Move second medicine to PHARMACY ──
{ set +x; } 2>/dev/null
echo "10.5b. Move GTIN-0001-SN-002 through chain to PHARMACY"
echo "-> Expected: 200 for all three transitions"
{ set -x; }
curl -s -X PUT http://localhost:3000/api/custody/transfer \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $MFG_TOKEN" \
  -d '{
    "productID": "GTIN-0001-SN-002",
    "newOwnerOrg": "LogiTrans"
  }' | jq
curl -s -X PUT http://localhost:3000/api/custody/transfer \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $LOG_TOKEN" \
  -d '{
    "productID": "GTIN-0001-SN-002",
    "newOwnerOrg": "WarehouseCo"
  }' | jq
curl -s -X PUT http://localhost:3000/api/custody/receive-at-pharmacy \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $PHARM_TOKEN" \
  -d '{
    "productID": "GTIN-0001-SN-002"
  }' | jq

# ── 10.5c. Pharmacy dispenses via new endpoint ──
{ set +x; } 2>/dev/null
echo "10.5c. Pharmacy dispenses GTIN-0001-SN-002 via /api/custody/dispense"
echo "-> Expected: 200, state = PATIENT"
{ set -x; }
curl -s -X POST http://localhost:3000/api/custody/dispense \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $PHARM_TOKEN" \
  -d '{
    "productID": "GTIN-0001-SN-002"
  }' | jq

# ── 10.5d. Non-PHARMACY role tries to dispense (should fail) ──
{ set +x; } 2>/dev/null
echo "10.5d. LOGISTICS tries to dispense (wrong role)"
echo "-> Expected: 403 Forbidden"
{ set -x; }
curl -s -X POST http://localhost:3000/api/custody/dispense \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $LOG_TOKEN" \
  -d '{
    "productID": "GTIN-0001-SN-002"
  }' | jq

# ── 10.5e. Verify custody status after dispense ──
{ set +x; } 2>/dev/null
echo "10.5e. Check custody status for dispensed product"
echo "-> Expected: 200 with ONLY {productID,currentOwnerOrg,currentState}; currentState = PATIENT"
{ set -x; }
curl -s http://localhost:3000/api/custody/GTIN-0001-SN-002 \
  | jq


pause "11. Query Provenance"

# ── 11a. Full provenance ──
{ set +x; } 2>/dev/null
echo "11a. Full provenance of GTIN-0001-SN-001"
echo "-> Expected: 200, state = PATIENT, auditTrail with all operations, chainIntegrity.valid = true"
{ set -x; }
curl -s http://localhost:3000/api/query/provenance/GTIN-0001-SN-001 \
  -H "Authorization: Bearer $PHARM_TOKEN" | jq

# ── 11b. Unknown product ──
{ set +x; } 2>/dev/null
echo "11b. Query unknown product"
echo "-> Expected: 404 Not Found"
{ set -x; }
curl -s http://localhost:3000/api/query/provenance/NONEXISTENT-PRODUCT \
  -H "Authorization: Bearer $PHARM_TOKEN" | jq

# ── 11c. Any role can query (regulator) ──
{ set +x; } 2>/dev/null
echo "11c. Regulator queries provenance (any role can query)"
echo "-> Expected: 200 with full provenance"
{ set -x; }
curl -s http://localhost:3000/api/query/provenance/GTIN-0001-SN-001 \
  -H "Authorization: Bearer $REG_TOKEN" | jq


pause "12. Invalidation & Batch Recall"

# ── 12a. Create 3 packs for recall testing ──
{ set +x; } 2>/dev/null
echo "12a. Create 3 packs in BATCH-RECALL-2026 for recall testing"
echo "-> Expected: 201 x3"
{ set -x; }
for i in 1 2 3; do
  curl -s -X POST http://localhost:3000/api/medicine/init \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer $MFG_TOKEN" \
    -d "{
      \"productID\": \"RECALL-PACK-${i}\",
      \"batchID\": \"BATCH-RECALL-2026\",
      \"name\": \"Ibuprofen 200mg Pack ${i}\",
      \"expiryDate\": \"2027-12-31T00:00:00.000Z\",
      \"constraints\": { \"minTemp\": 2, \"maxTemp\": 25, \"minHumidity\": 30, \"maxHumidity\": 65 }
    }" | jq
done

# ── 12b. Single invalidation by regulator ──
{ set +x; } 2>/dev/null
echo "12b. Single invalidation by regulator"
echo "-> Expected: 200, state = INVALIDATED"
{ set -x; }
curl -s -X PUT http://localhost:3000/api/recall/invalidate \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $REG_TOKEN" \
  -d '{
    "productID": "RECALL-PACK-1",
    "reason": "Contamination detected during spot check"
  }' | jq

# ── 12c. Try invalidating again (should fail — already terminal) ──
{ set +x; } 2>/dev/null
echo "12c. Try invalidating already-invalidated pack"
echo "-> Expected: 400 Bad Request (already terminal state)"
{ set -x; }
curl -s -X PUT http://localhost:3000/api/recall/invalidate \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $REG_TOKEN" \
  -d '{
    "productID": "RECALL-PACK-1",
    "reason": "Double invalidate attempt"
  }' | jq

# ── 12d. LOGISTICS cannot invalidate (wrong role) ──
{ set +x; } 2>/dev/null
echo "12d. LOGISTICS tries to invalidate (wrong role)"
echo "-> Expected: 403 Forbidden"
{ set -x; }
curl -s -X PUT http://localhost:3000/api/recall/invalidate \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $LOG_TOKEN" \
  -d '{
    "productID": "RECALL-PACK-2",
    "reason": "Unauthorized attempt"
  }' | jq

# ── 12e. Batch recall ──
{ set +x; } 2>/dev/null
echo "12e. Batch recall of BATCH-RECALL-2026"
echo "-> Expected: 200, RECALL-PACK-2 and RECALL-PACK-3 invalidated, RECALL-PACK-1 skipped (already INVALIDATED)"
{ set -x; }
curl -s -X PUT http://localhost:3000/api/recall/batch \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $REG_TOKEN" \
  -d '{
    "batchID": "BATCH-RECALL-2026",
    "reason": "Full batch contamination confirmed by lab analysis"
  }' | jq


pause "13. Temperature Breach Auto-Invalidation"

# ── 13a. Create a cold-chain medicine ──
{ set +x; } 2>/dev/null
echo "13a. Create a cold-chain vaccine (-25 to -15 C)"
echo "-> Expected: 201, state = MANUFACTURED"
{ set -x; }
curl -s -X POST http://localhost:3000/api/medicine/init \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $MFG_TOKEN" \
  -d '{
    "productID": "VACCINE-COLD-001",
    "batchID": "BATCH-VACCINE-2026",
    "name": "COVID Vaccine Dose",
    "expiryDate": "2026-12-31T00:00:00.000Z",
    "constraints": { "minTemp": -25, "maxTemp": -15, "minHumidity": 30, "maxHumidity": 65 },
    "attachedDeviceIDs": ["CRYO-SENSOR-01"]
  }' | jq

# ── 13b. Ship to Logistics ──
{ set +x; } 2>/dev/null
echo "13b. Ship vaccine to Logistics"
echo "-> Expected: 200, state = DISTRIBUTION, owner = LogiTrans"
{ set -x; }
curl -s -X PUT http://localhost:3000/api/custody/transfer \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $MFG_TOKEN" \
  -d '{
    "productID": "VACCINE-COLD-001",
    "newOwnerOrg": "LogiTrans",
    "location": { "lat": 48.7262, "lng": 2.3652, "label": "Cold Storage Truck #12" }
  }' | jq

# ── 13c. Register & activate CRYO-SENSOR-01 gateway (owned by LogiTrans) ──
{ set +x; } 2>/dev/null
echo "13c. Register & activate CRYO-SENSOR-01 gateway for cold-chain monitoring"
{ set -x; }
CRYO_KEYS=$(node crypto-cli.js generate-keys Ed25519)
CRYO_PUB=$(echo $CRYO_KEYS | jq -r '.publicKey')
curl -s -X POST http://localhost:3000/api/gateways/register \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $LOG_TOKEN" \
  -d "{
    \"deviceID\": \"CRYO-SENSOR-01\",
    \"deviceType\": \"TEMPERATURE\",
    \"publicKey\": \"$CRYO_PUB\",
    \"keyAlgorithm\": \"Ed25519\",
    \"calibrationDate\": \"2026-02-01T00:00:00.000Z\",
    \"metadata\": { \"model\": \"CryoSense-500\", \"firmware\": \"v1.3.0\", \"location\": \"Cold Storage Truck #12\" }
  }" | jq
curl -s -X PUT http://localhost:3000/api/gateways/activate \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $LOG_TOKEN" \
  -d '{ "deviceID": "CRYO-SENSOR-01" }' | jq

# ── 13d. Normal cold reading ──
{ set +x; } 2>/dev/null
echo "13d. Normal cold reading (-20 C)"
echo "-> Expected: 200, invalidated = false"
{ set -x; }
curl -s -X PUT http://localhost:3000/api/telemetry/update \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $LOG_TOKEN" \
  -d '{
    "productID": "VACCINE-COLD-001",
    "deviceID": "CRYO-SENSOR-01",
    "temperature": -20,
    "location": { "lat": 47.9027, "lng": 3.1600, "label": "Highway A1, KM 45" }
  }' | jq

# ── 13e. BREACH: Freezer fails, temp rises to 5C ──
{ set +x; } 2>/dev/null
echo "13e. BREACH: Freezer fails, temp rises to 5 C (above max -15 C)"
echo "-> Expected: 200, invalidated = true, state = INVALIDATED, violations contains TEMP_BREACH"
{ set -x; }
curl -s -X PUT http://localhost:3000/api/telemetry/update \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $LOG_TOKEN" \
  -d '{
    "productID": "VACCINE-COLD-001",
    "deviceID": "CRYO-SENSOR-01",
    "temperature": 5,
    "location": { "lat": 46.5190, "lng": 4.8310, "label": "Highway A1, KM 120" }
  }' | jq

# ── 13f. Verify provenance shows the breach ──
{ set +x; } 2>/dev/null
echo "13f. Verify provenance shows the temperature breach"
echo "-> Expected: 200, full trail showing normal telemetry then auto-invalidation"
{ set -x; }
curl -s http://localhost:3000/api/query/provenance/VACCINE-COLD-001 \
  -H "Authorization: Bearer $REG_TOKEN" | jq


pause "14. Auth Edge Cases"

# ── 14a. No token at all ──
{ set +x; } 2>/dev/null
echo "14a. Request with no auth token"
echo "-> Expected: 401 Unauthorized"
{ set -x; }
curl -s http://localhost:3000/api/query/provenance/GTIN-0001-SN-001 | jq

# ── 14b. Invalid/garbage token ──
{ set +x; } 2>/dev/null
echo "14b. Request with invalid/garbage JWT token"
echo "-> Expected: 401 Unauthorized"
{ set -x; }
curl -s http://localhost:3000/api/query/provenance/GTIN-0001-SN-001 \
  -H "Authorization: Bearer this.is.not.a.real.jwt.token" | jq

# ── 14c. Bad request body (missing required fields) ──
{ set +x; } 2>/dev/null
echo "14c. Bad request body (missing required fields)"
echo "-> Expected: 400 with Zod validation errors"
{ set -x; }
curl -s -X POST http://localhost:3000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email": "incomplete"}' | jq


pause "Starting cleanup..."
docker compose down
docker compose down -v
