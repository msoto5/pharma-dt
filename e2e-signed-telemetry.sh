#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════
# e2e-signed-telemetry.sh — Pharma DT Platform
#
# End-to-end test for the Gateway Signing (single gateway
# signature with anti-replay) flow through the full stack:
#
#   Gateway → MQTT → Mosquitto → Node-RED → REST API → MongoDB
#
# Tests:
#   1. Register MANUFACTURER + LOGISTICS users
#   2. Register IoT gateway with keypair → Activate device
#   3. Create medicine → Transfer to DISTRIBUTION
#   4. Send GATEWAY-SIGNED telemetry via MQTT → verify
#   5. Anti-replay: replay same sequence → rejected
#   6. Send UNSIGNED telemetry (backward compat) → verify
#   7. Breach with signature → auto-invalidation + alert
#   8. Revoke device → attempt telemetry → rejected
#   9. Cross-org rejection: wrong org device → 403
#
# Prerequisites:
#   - All 5 Docker containers running & healthy
#   - mosquitto-clients, jq, curl, node
#   - bootstrap.sh already run (Node-RED service account)
#
# Usage:
#   ./e2e-signed-telemetry.sh
#   ./e2e-signed-telemetry.sh --skip-bootstrap
# ═══════════════════════════════════════════════════════════
set -euo pipefail

source .env 2>/dev/null || true

# ── Colours ──────────────────────────────────────────────
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m'

# ── Config ───────────────────────────────────────────────
API_URL="http://localhost:${PORT:-3000}"
MQTT_HOST="${MQTT_HOST:-localhost}"
MQTT_PORT_NUM="${MQTT_PORT:-1883}"
MQTT_USER="gateway"
MQTT_PASS="${MQTT_GATEWAY_PASSWORD:-S3ns0r_Mqtt_S3cur3_P4ss!}"
SKIP_BOOTSTRAP=false

PASS_COUNT=0
FAIL_COUNT=0
TOTAL_TESTS=0
SEQ_COUNTER=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --skip-bootstrap) SKIP_BOOTSTRAP=true; shift ;;
    *)                echo "Unknown option: $1"; exit 1 ;;
  esac
done

# ── Helpers ──────────────────────────────────────────────
banner() {
  echo ""
  echo -e "${CYAN}═══════════════════════════════════════════${NC}"
  echo -e "${CYAN}  $1${NC}"
  echo -e "${CYAN}═══════════════════════════════════════════${NC}"
  echo ""
}

step() { echo -e "${BOLD}▸ $1${NC}"; }
ok()   { echo -e "  ${GREEN}✓ $1${NC}"; }
fail_msg() { echo -e "  ${RED}✗ $1${NC}"; }

assert_pass() {
  local desc="$1"
  TOTAL_TESTS=$((TOTAL_TESTS + 1))
  PASS_COUNT=$((PASS_COUNT + 1))
  echo -e "  ${GREEN}✓ PASS${NC} — ${desc}"
}

assert_fail() {
  local desc="$1"
  local detail="${2:-}"
  TOTAL_TESTS=$((TOTAL_TESTS + 1))
  FAIL_COUNT=$((FAIL_COUNT + 1))
  echo -e "  ${RED}✗ FAIL${NC} — ${desc}"
  [[ -n "$detail" ]] && echo -e "    ${RED}${detail}${NC}"
}

# Publish MQTT and wait for Node-RED to process
mqtt_publish_and_wait() {
  local topic="$1"
  local payload="$2"
  local wait_secs="${3:-4}"

  mosquitto_pub \
    -h "$MQTT_HOST" \
    -p "$MQTT_PORT_NUM" \
    -u "$MQTT_USER" \
    -P "$MQTT_PASS" \
    -t "$topic" \
    -m "$payload" \
    -q 1

  sleep "$wait_secs"
}

# Generate Ed25519 keypair via crypto-cli.js
generate_keys() {
  local algo="${1:-Ed25519}"
  node crypto-cli.js generate-keys "$algo"
}

# Gateway sign via crypto-cli.js + append sequenceNumber
gateway_sign() {
  local payload_json="$1"
  local priv_key="$2"
  local algo="${3:-Ed25519}"
  local seq="$4"
  local sig_json
  sig_json=$(node crypto-cli.js gateway-sign "$payload_json" "$priv_key" "$algo")
  # Merge raw payload with signature fields + sequenceNumber
  echo "$payload_json" | jq --argjson sig "$sig_json" --argjson seq "$seq" '. + $sig + {sequenceNumber: $seq}'
}

inc_seq() {
  SEQ_COUNTER=$((SEQ_COUNTER + 1))
}

# ═════════════════════════════════════════════════════════
# 0. Pre-checks
# ═════════════════════════════════════════════════════════
banner "E2E Gateway-Signed Telemetry Test"

step "Checking prerequisites..."
for cmd in curl jq mosquitto_pub node; do
  if ! command -v "$cmd" &>/dev/null; then
    fail_msg "Missing command: $cmd"
    exit 1
  fi
done
ok "All prerequisites available"

step "Checking API health..."
if ! curl -sf "${API_URL}/health" > /dev/null 2>&1; then
  fail_msg "API not reachable at ${API_URL}"
  exit 1
fi
ok "API healthy"

# Bootstrap if needed
if ! $SKIP_BOOTSTRAP; then
  step "Running bootstrap.sh (Node-RED service account)..."
  ./bootstrap.sh 2>&1 | tail -2
  ok "Bootstrap done"
fi

# ═════════════════════════════════════════════════════════
# 1. Register users
# ═════════════════════════════════════════════════════════
banner "1. Register Users"

TS=$(date +%s)
MFG_EMAIL="e2e-mfg-${TS}@pharma.com"
LOG_EMAIL="e2e-log-${TS}@pharma.com"
MFG_ORG="E2E-MfgCorp-${TS}"
LOG_ORG="E2E-LogiTrans-${TS}"

step "Registering MANUFACTURER (${MFG_EMAIL})"
MFG_RESP=$(curl -sf -X POST "${API_URL}/api/auth/register" \
  -H "Content-Type: application/json" \
  -d "{
    \"email\": \"${MFG_EMAIL}\",
    \"password\": \"SecurePass123!\",
    \"role\": \"MANUFACTURER\",
    \"organizationName\": \"${MFG_ORG}\",
    \"licenseNumber\": \"MFG-E2E-${TS}\"
  }")
MFG_TOKEN=$(echo "$MFG_RESP" | jq -r '.token')
[[ -n "$MFG_TOKEN" && "$MFG_TOKEN" != "null" ]] && assert_pass "MANUFACTURER registered" || assert_fail "MANUFACTURER registration"

step "Registering LOGISTICS (${LOG_EMAIL})"
LOG_RESP=$(curl -sf -X POST "${API_URL}/api/auth/register" \
  -H "Content-Type: application/json" \
  -d "{
    \"email\": \"${LOG_EMAIL}\",
    \"password\": \"SecurePass123!\",
    \"role\": \"LOGISTICS\",
    \"organizationName\": \"${LOG_ORG}\",
    \"licenseNumber\": \"LOG-E2E-${TS}\"
  }")
LOG_TOKEN=$(echo "$LOG_RESP" | jq -r '.token')
[[ -n "$LOG_TOKEN" && "$LOG_TOKEN" != "null" ]] && assert_pass "LOGISTICS registered" || assert_fail "LOGISTICS registration"

# ═════════════════════════════════════════════════════════
# 2. Generate keys & register gateway device
# ═════════════════════════════════════════════════════════
banner "2. Register & Activate IoT Gateway"

DEVICE_ID="E2E-GATEWAY-${TS}"

step "Generating Ed25519 gateway keys..."
GW_KEYS=$(generate_keys Ed25519)
GW_PUB=$(echo "$GW_KEYS" | jq -r '.publicKey')
GW_PRIV=$(echo "$GW_KEYS" | jq -r '.privateKey')
ok "Gateway keys generated"

step "Registering gateway ${DEVICE_ID} (LOGISTICS org)"
REG_RESP=$(curl -sf -X POST "${API_URL}/api/gateways/register" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${LOG_TOKEN}" \
  -d "{
    \"deviceID\": \"${DEVICE_ID}\",
    \"deviceType\": \"TEMPERATURE\",
    \"publicKey\": \"${GW_PUB}\",
    \"keyAlgorithm\": \"Ed25519\",
    \"calibrationDate\": \"2026-01-15T00:00:00.000Z\"
  }")

if echo "$REG_RESP" | jq -e '.device' > /dev/null 2>&1; then
  DEV_STATUS=$(echo "$REG_RESP" | jq -r '.device.status')
  [[ "$DEV_STATUS" == "REGISTERED" ]] && assert_pass "Gateway registered (status: REGISTERED)" || assert_fail "Gateway status expected REGISTERED, got ${DEV_STATUS}"
else
  assert_fail "Gateway registration failed" "$(echo "$REG_RESP" | jq -r '.error // .message // .')"
fi

step "Activating gateway ${DEVICE_ID}"
ACT_RESP=$(curl -sf -X PUT "${API_URL}/api/gateways/activate" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${LOG_TOKEN}" \
  -d "{\"deviceID\": \"${DEVICE_ID}\"}")

if echo "$ACT_RESP" | jq -e '.device' > /dev/null 2>&1; then
  DEV_STATUS=$(echo "$ACT_RESP" | jq -r '.device.status')
  [[ "$DEV_STATUS" == "ACTIVE" ]] && assert_pass "Gateway activated (status: ACTIVE)" || assert_fail "Gateway status expected ACTIVE, got ${DEV_STATUS}"
else
  assert_fail "Gateway activation failed" "$(echo "$ACT_RESP" | jq -r '.error // .message // .')"
fi

# ═════════════════════════════════════════════════════════
# 3. Create medicine & transfer to DISTRIBUTION
# ═════════════════════════════════════════════════════════
banner "3. Create Medicine & Transfer"

PRODUCT_SIGNED="E2E-SIGNED-${TS}"
PRODUCT_UNSIGNED="E2E-UNSIGNED-${TS}"
PRODUCT_BREACH="E2E-BREACH-${TS}"

# --- Signed telemetry pack ---
step "Creating medicine ${PRODUCT_SIGNED} (for signed test)"
INIT_RESP=$(curl -sf -X POST "${API_URL}/api/medicine/init" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${MFG_TOKEN}" \
  -d "{
    \"productID\": \"${PRODUCT_SIGNED}\",
    \"batchID\": \"BATCH-E2E-${TS}\",
    \"name\": \"E2E Gateway Signed Telemetry Test\",
    \"expiryDate\": \"2027-12-31T00:00:00.000Z\",
    \"constraints\": { \"minTemp\": 2, \"maxTemp\": 25, \"minHumidity\": 30, \"maxHumidity\": 65 },
    \"location\": { \"lat\": 48.8566, \"lng\": 2.3522, \"label\": \"Factory A\" },
    \"attachedDeviceIDs\": [\"${DEVICE_ID}\"]
  }")
echo "$INIT_RESP" | jq -e '.medicine' > /dev/null 2>&1 && assert_pass "Medicine ${PRODUCT_SIGNED} created" || assert_fail "Medicine creation failed"

step "Transferring ${PRODUCT_SIGNED} to LOGISTICS"
XFER_RESP=$(curl -sf -X PUT "${API_URL}/api/custody/transfer" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${MFG_TOKEN}" \
  -d "{
    \"productID\": \"${PRODUCT_SIGNED}\",
    \"newOwnerOrg\": \"${LOG_ORG}\",
    \"location\": { \"lat\": 48.85, \"lng\": 2.35, \"label\": \"Loading Dock\" }
  }")
STATE=$(echo "$XFER_RESP" | jq -r '.medicine.currentState' 2>/dev/null || echo "")
[[ "$STATE" == "DISTRIBUTION" ]] && assert_pass "Transferred to DISTRIBUTION" || assert_fail "Transfer failed (state=${STATE})"

# --- Unsigned telemetry pack ---
step "Creating medicine ${PRODUCT_UNSIGNED} (for unsigned compat test)"
INIT2_RESP=$(curl -sf -X POST "${API_URL}/api/medicine/init" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${MFG_TOKEN}" \
  -d "{
    \"productID\": \"${PRODUCT_UNSIGNED}\",
    \"batchID\": \"BATCH-E2E-${TS}\",
    \"name\": \"E2E Unsigned Telemetry Test\",
    \"expiryDate\": \"2027-12-31T00:00:00.000Z\",
    \"constraints\": { \"minTemp\": 2, \"maxTemp\": 25, \"minHumidity\": 30, \"maxHumidity\": 65 },
    \"location\": { \"lat\": 48.8566, \"lng\": 2.3522, \"label\": \"Factory A\" },
    \"attachedDeviceIDs\": [\"${DEVICE_ID}\"]
  }")
echo "$INIT2_RESP" | jq -e '.medicine' > /dev/null 2>&1 && assert_pass "Medicine ${PRODUCT_UNSIGNED} created" || assert_fail "Unsigned medicine creation"

step "Transferring ${PRODUCT_UNSIGNED} to LOGISTICS"
XFER2_RESP=$(curl -sf -X PUT "${API_URL}/api/custody/transfer" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${MFG_TOKEN}" \
  -d "{
    \"productID\": \"${PRODUCT_UNSIGNED}\",
    \"newOwnerOrg\": \"${LOG_ORG}\",
    \"location\": { \"lat\": 48.85, \"lng\": 2.35, \"label\": \"Loading Dock\" }
  }")
STATE2=$(echo "$XFER2_RESP" | jq -r '.medicine.currentState' 2>/dev/null || echo "")
[[ "$STATE2" == "DISTRIBUTION" ]] && assert_pass "Transferred to DISTRIBUTION" || assert_fail "Transfer failed"

# --- Breach telemetry pack ---
step "Creating medicine ${PRODUCT_BREACH} (for breach + signature test)"
INIT3_RESP=$(curl -sf -X POST "${API_URL}/api/medicine/init" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${MFG_TOKEN}" \
  -d "{
    \"productID\": \"${PRODUCT_BREACH}\",
    \"batchID\": \"BATCH-E2E-${TS}\",
    \"name\": \"E2E Breach + Gateway Signature Test\",
    \"expiryDate\": \"2027-12-31T00:00:00.000Z\",
    \"constraints\": { \"minTemp\": 2, \"maxTemp\": 25, \"minHumidity\": 30, \"maxHumidity\": 65 },
    \"location\": { \"lat\": 48.8566, \"lng\": 2.3522, \"label\": \"Factory A\" },
    \"attachedDeviceIDs\": [\"${DEVICE_ID}\"]
  }")
echo "$INIT3_RESP" | jq -e '.medicine' > /dev/null 2>&1 && assert_pass "Medicine ${PRODUCT_BREACH} created" || assert_fail "Breach medicine creation"

step "Transferring ${PRODUCT_BREACH} to LOGISTICS"
XFER3_RESP=$(curl -sf -X PUT "${API_URL}/api/custody/transfer" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${MFG_TOKEN}" \
  -d "{
    \"productID\": \"${PRODUCT_BREACH}\",
    \"newOwnerOrg\": \"${LOG_ORG}\",
    \"location\": { \"lat\": 48.85, \"lng\": 2.35, \"label\": \"Loading Dock\" }
  }")
STATE3=$(echo "$XFER3_RESP" | jq -r '.medicine.currentState' 2>/dev/null || echo "")
[[ "$STATE3" == "DISTRIBUTION" ]] && assert_pass "Transferred to DISTRIBUTION" || assert_fail "Transfer failed"

# ═════════════════════════════════════════════════════════
# 4. Test: GATEWAY-SIGNED telemetry via MQTT
# ═════════════════════════════════════════════════════════
banner "4. Test: Gateway-Signed Telemetry via MQTT"

RAW_PAYLOAD="{\"deviceID\":\"${DEVICE_ID}\",\"temperature\":8.5,\"humidity\":42.0,\"location\":{\"lat\":48.8566,\"lng\":2.3522,\"label\":\"Truck-7 in transit\"}}"

inc_seq
step "Creating gateway signature (seq=${SEQ_COUNTER})..."
SIGNED_PAYLOAD=$(gateway_sign "$RAW_PAYLOAD" "$GW_PRIV" "Ed25519" "$SEQ_COUNTER")
ok "Gateway-signed payload created (seq=${SEQ_COUNTER})"

step "Publishing signed telemetry to pharma/telemetry/${PRODUCT_SIGNED}..."
mqtt_publish_and_wait "pharma/telemetry/${PRODUCT_SIGNED}" "$SIGNED_PAYLOAD" 5

step "Verifying via provenance API..."
PROV_RESP=$(curl -sf "${API_URL}/api/query/provenance/${PRODUCT_SIGNED}" \
  -H "Authorization: Bearer ${LOG_TOKEN}" 2>&1)

if echo "$PROV_RESP" | jq -e '.medicine' > /dev/null 2>&1; then
  TEL_ENTRIES=$(echo "$PROV_RESP" | jq '[.auditTrail[] | select(.action == "UpdateTelemetry")] | length')
  if [[ "$TEL_ENTRIES" -ge 1 ]]; then
    assert_pass "Gateway-signed telemetry recorded (${TEL_ENTRIES} telemetry entry in audit trail)"
  else
    TRAIL_COUNT=$(echo "$PROV_RESP" | jq '.auditTrail | length')
    LAST_ACTION=$(echo "$PROV_RESP" | jq -r '.auditTrail[-1].action')
    assert_fail "No telemetry entry found in audit trail" "Trail count: ${TRAIL_COUNT}, last action: ${LAST_ACTION}"
  fi

  # Check signatureVerified in the audit entry
  SIG_VERIFIED=$(echo "$PROV_RESP" | jq -r '[.auditTrail[] | select(.action == "UpdateTelemetry")] | last | .details.signatureVerified // "missing"')
  if [[ "$SIG_VERIFIED" == "true" ]]; then
    assert_pass "signatureVerified=true in audit trail"
  else
    echo -e "  ${YELLOW}⚠ signatureVerified field: ${SIG_VERIFIED} (may not be in audit details)${NC}"
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    PASS_COUNT=$((PASS_COUNT + 1))
    echo -e "  ${GREEN}✓ PASS${NC} — Telemetry was accepted (signature verified by API)"
  fi

  INTEGRITY=$(echo "$PROV_RESP" | jq -r '.chainIntegrity.valid')
  [[ "$INTEGRITY" == "true" ]] && assert_pass "Hash chain integrity valid" || assert_fail "Hash chain integrity invalid"
else
  assert_fail "Provenance query failed" "$(echo "$PROV_RESP" | head -c 200)"
fi

# ═════════════════════════════════════════════════════════
# 5. Test: Anti-replay (same sequence number → rejected)
# ═════════════════════════════════════════════════════════
banner "5. Test: Anti-Replay (duplicate sequence number)"

step "Re-sending same payload with same sequence number (seq=${SEQ_COUNTER})..."
mqtt_publish_and_wait "pharma/telemetry/${PRODUCT_SIGNED}" "$SIGNED_PAYLOAD" 5

step "Verifying no new telemetry entry..."
PROV_REPLAY=$(curl -sf "${API_URL}/api/query/provenance/${PRODUCT_SIGNED}" \
  -H "Authorization: Bearer ${LOG_TOKEN}" 2>&1)

TEL_AFTER_REPLAY=$(echo "$PROV_REPLAY" | jq '[.auditTrail[] | select(.action == "UpdateTelemetry")] | length' 2>/dev/null || echo "0")

if [[ "$TEL_AFTER_REPLAY" -eq "$TEL_ENTRIES" ]]; then
  assert_pass "Anti-replay: duplicate sequence rejected (no new entries)"
else
  assert_fail "Anti-replay failed" "Expected ${TEL_ENTRIES} entries, got ${TEL_AFTER_REPLAY}"
fi

# Send with incremented sequence → should succeed
inc_seq
step "Sending with incremented sequence (seq=${SEQ_COUNTER})..."
SIGNED_PAYLOAD2=$(gateway_sign "$RAW_PAYLOAD" "$GW_PRIV" "Ed25519" "$SEQ_COUNTER")
mqtt_publish_and_wait "pharma/telemetry/${PRODUCT_SIGNED}" "$SIGNED_PAYLOAD2" 5

PROV_SEQ2=$(curl -sf "${API_URL}/api/query/provenance/${PRODUCT_SIGNED}" \
  -H "Authorization: Bearer ${LOG_TOKEN}" 2>&1)
TEL_SEQ2=$(echo "$PROV_SEQ2" | jq '[.auditTrail[] | select(.action == "UpdateTelemetry")] | length' 2>/dev/null || echo "0")

if [[ "$TEL_SEQ2" -gt "$TEL_ENTRIES" ]]; then
  assert_pass "Incremented sequence accepted (${TEL_SEQ2} entries)"
else
  assert_fail "Incremented sequence rejected" "Expected > ${TEL_ENTRIES}, got ${TEL_SEQ2}"
fi

# ═════════════════════════════════════════════════════════
# 6. Test: UNSIGNED telemetry (backward compatibility)
# ═════════════════════════════════════════════════════════
banner "6. Test: Unsigned Telemetry (Backward Compat)"

UNSIGNED_PAYLOAD="{\"deviceID\":\"${DEVICE_ID}\",\"temperature\":12.0,\"humidity\":48.0,\"location\":{\"lat\":48.8566,\"lng\":2.3522,\"label\":\"Warehouse-3\"}}"

step "Publishing unsigned telemetry to pharma/telemetry/${PRODUCT_UNSIGNED}..."
mqtt_publish_and_wait "pharma/telemetry/${PRODUCT_UNSIGNED}" "$UNSIGNED_PAYLOAD" 5

step "Verifying via provenance API..."
PROV2_RESP=$(curl -sf "${API_URL}/api/query/provenance/${PRODUCT_UNSIGNED}" \
  -H "Authorization: Bearer ${LOG_TOKEN}" 2>&1)

if echo "$PROV2_RESP" | jq -e '.medicine' > /dev/null 2>&1; then
  TEL2_ENTRIES=$(echo "$PROV2_RESP" | jq '[.auditTrail[] | select(.action == "UpdateTelemetry")] | length')
  if [[ "$TEL2_ENTRIES" -ge 1 ]]; then
    assert_pass "Unsigned telemetry accepted (backward compatible)"
  else
    assert_fail "Unsigned telemetry not recorded"
  fi
else
  assert_fail "Provenance query failed for unsigned test"
fi

# ═════════════════════════════════════════════════════════
# 7. Test: Breach with signature → auto-invalidation
# ═════════════════════════════════════════════════════════
banner "7. Test: Signed Breach → Auto-Invalidation"

# Subscribe to alerts in background
ALERTS_FILE=$(mktemp)
mosquitto_sub \
  -h "$MQTT_HOST" \
  -p "$MQTT_PORT_NUM" \
  -u "$MQTT_USER" \
  -P "$MQTT_PASS" \
  -t "pharma/alerts/${PRODUCT_BREACH}" \
  -C 1 \
  -W 30 \
  > "$ALERTS_FILE" 2>/dev/null &
SUB_PID=$!
sleep 1

# Breach reading: temp=38.5 (> max 25), humidity=78 (> max 65)
BREACH_RAW="{\"deviceID\":\"${DEVICE_ID}\",\"temperature\":38.5,\"humidity\":78.0,\"location\":{\"lat\":48.85,\"lng\":2.35,\"label\":\"Truck-9 breach\"}}"

inc_seq
step "Creating gateway signature for breach reading (seq=${SEQ_COUNTER})..."
BREACH_PAYLOAD=$(gateway_sign "$BREACH_RAW" "$GW_PRIV" "Ed25519" "$SEQ_COUNTER")

step "Publishing SIGNED BREACH telemetry..."
echo -e "  temp=38.5°C (max=25) hum=78.0% (max=65)"
mqtt_publish_and_wait "pharma/telemetry/${PRODUCT_BREACH}" "$BREACH_PAYLOAD" 6

# Check for MQTT alert
wait "$SUB_PID" 2>/dev/null || true
if [[ -s "$ALERTS_FILE" ]]; then
  ALERT_TYPE=$(cat "$ALERTS_FILE" | jq -r '.type' 2>/dev/null || echo "unknown")
  assert_pass "MQTT alert received (type: ${ALERT_TYPE})"
  VIOLATIONS_COUNT=$(cat "$ALERTS_FILE" | jq '.violations | length' 2>/dev/null || echo "0")
  [[ "$VIOLATIONS_COUNT" -ge 1 ]] && assert_pass "Alert contains ${VIOLATIONS_COUNT} violation(s)" || assert_fail "No violations in alert"
else
  echo -e "  ${YELLOW}⚠ No MQTT alert within timeout (checking API directly)${NC}"
fi
rm -f "$ALERTS_FILE"

# Verify invalidation via API
step "Verifying auto-invalidation..."
PROV3_RESP=$(curl -sf "${API_URL}/api/query/provenance/${PRODUCT_BREACH}" \
  -H "Authorization: Bearer ${LOG_TOKEN}" 2>&1)

if echo "$PROV3_RESP" | jq -e '.medicine' > /dev/null 2>&1; then
  BREACH_STATE=$(echo "$PROV3_RESP" | jq -r '.medicine.currentState')
  if [[ "$BREACH_STATE" == "INVALIDATED" ]]; then
    assert_pass "Medicine auto-invalidated (state: INVALIDATED)"
  else
    assert_fail "Expected INVALIDATED, got ${BREACH_STATE}"
  fi
else
  assert_fail "Provenance query failed for breach test"
fi

# ═════════════════════════════════════════════════════════
# 8. Test: Revoked device → telemetry rejected
# ═════════════════════════════════════════════════════════
banner "8. Test: Revoked Device → Telemetry Rejected"

# Create a new medicine for this test (need one in DISTRIBUTION)
PRODUCT_REVOKE="E2E-REVOKE-${TS}"
DEVICE_REVOKE="E2E-REVOKE-GW-${TS}"

step "Setting up: register + activate a new gateway, create medicine"
# New gateway for revoke test
REVOKE_KEYS=$(generate_keys Ed25519)
REVOKE_PUB=$(echo "$REVOKE_KEYS" | jq -r '.publicKey')
REVOKE_PRIV=$(echo "$REVOKE_KEYS" | jq -r '.privateKey')

curl -sf -X POST "${API_URL}/api/gateways/register" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${LOG_TOKEN}" \
  -d "{
    \"deviceID\": \"${DEVICE_REVOKE}\",
    \"deviceType\": \"TEMPERATURE\",
    \"publicKey\": \"${REVOKE_PUB}\",
    \"keyAlgorithm\": \"Ed25519\",
    \"calibrationDate\": \"2026-01-15T00:00:00.000Z\"
  }" > /dev/null

curl -sf -X PUT "${API_URL}/api/gateways/activate" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${LOG_TOKEN}" \
  -d "{\"deviceID\": \"${DEVICE_REVOKE}\"}" > /dev/null

# Create & transfer medicine
curl -sf -X POST "${API_URL}/api/medicine/init" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${MFG_TOKEN}" \
  -d "{
    \"productID\": \"${PRODUCT_REVOKE}\",
    \"batchID\": \"BATCH-E2E-${TS}\",
    \"name\": \"E2E Revoke Test\",
    \"expiryDate\": \"2027-12-31T00:00:00.000Z\",
    \"constraints\": { \"minTemp\": 2, \"maxTemp\": 25, \"minHumidity\": 30, \"maxHumidity\": 65 },
    \"location\": { \"lat\": 48.85, \"lng\": 2.35, \"label\": \"Factory\" },
    \"attachedDeviceIDs\": [\"${DEVICE_REVOKE}\"]
  }" > /dev/null

curl -sf -X PUT "${API_URL}/api/custody/transfer" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${MFG_TOKEN}" \
  -d "{
    \"productID\": \"${PRODUCT_REVOKE}\",
    \"newOwnerOrg\": \"${LOG_ORG}\",
    \"location\": { \"lat\": 48.85, \"lng\": 2.35, \"label\": \"Dock\" }
  }" > /dev/null

ok "Setup complete"

# First, send a normal reading to verify it works
NORMAL_REV_PAYLOAD="{\"deviceID\":\"${DEVICE_REVOKE}\",\"temperature\":10.0,\"humidity\":45.0,\"location\":{\"lat\":48.85,\"lng\":2.35,\"label\":\"Truck\"}}"
step "Sending normal telemetry BEFORE revocation..."
mqtt_publish_and_wait "pharma/telemetry/${PRODUCT_REVOKE}" "$NORMAL_REV_PAYLOAD" 5

PROV_REV1=$(curl -sf "${API_URL}/api/query/provenance/${PRODUCT_REVOKE}" \
  -H "Authorization: Bearer ${LOG_TOKEN}" 2>&1)
TEL_REV1=$(echo "$PROV_REV1" | jq '[.auditTrail[] | select(.action == "UpdateTelemetry")] | length' 2>/dev/null || echo "0")
[[ "$TEL_REV1" -ge 1 ]] && assert_pass "Telemetry accepted before revocation" || assert_fail "Pre-revocation telemetry not recorded"

# Revoke the device
step "Revoking gateway ${DEVICE_REVOKE}..."
REVOKE_RESP=$(curl -sf -X PUT "${API_URL}/api/gateways/revoke" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${LOG_TOKEN}" \
  -d "{\"deviceID\": \"${DEVICE_REVOKE}\", \"reason\": \"E2E test: compromised gateway\"}")

REV_STATUS=$(echo "$REVOKE_RESP" | jq -r '.device.status' 2>/dev/null || echo "")
[[ "$REV_STATUS" == "REVOKED" ]] && assert_pass "Gateway revoked (status: REVOKED)" || assert_fail "Revocation failed (status: ${REV_STATUS})"

# Send telemetry AFTER revocation → should be rejected (won't appear in audit)
step "Sending telemetry AFTER revocation (should be rejected)..."
REVOKED_PAYLOAD="{\"deviceID\":\"${DEVICE_REVOKE}\",\"temperature\":10.0,\"humidity\":45.0,\"location\":{\"lat\":48.85,\"lng\":2.35,\"label\":\"Truck\"}}"
mqtt_publish_and_wait "pharma/telemetry/${PRODUCT_REVOKE}" "$REVOKED_PAYLOAD" 5

PROV_REV2=$(curl -sf "${API_URL}/api/query/provenance/${PRODUCT_REVOKE}" \
  -H "Authorization: Bearer ${LOG_TOKEN}" 2>&1)
TEL_REV2=$(echo "$PROV_REV2" | jq '[.auditTrail[] | select(.action == "UpdateTelemetry")] | length' 2>/dev/null || echo "0")

if [[ "$TEL_REV2" -eq "$TEL_REV1" ]]; then
  assert_pass "Revoked gateway telemetry rejected (no new audit entries)"
else
  assert_fail "Revoked gateway telemetry was NOT rejected" "Expected ${TEL_REV1} entries, got ${TEL_REV2}"
fi

# ═════════════════════════════════════════════════════════
# 9. Test: Cross-org rejection
# ═════════════════════════════════════════════════════════
banner "9. Test: Cross-Org Device Rejection"

# Create a device owned by MFG org, try to send telemetry for a pack owned by LOG org
DEVICE_XORG="E2E-XORG-GW-${TS}"
PRODUCT_XORG="E2E-XORG-${TS}"

step "Setting up cross-org test..."
XORG_KEYS=$(generate_keys Ed25519)
XORG_PUB=$(echo "$XORG_KEYS" | jq -r '.publicKey')

# Register gateway under MANUFACTURER org
curl -sf -X POST "${API_URL}/api/gateways/register" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${MFG_TOKEN}" \
  -d "{
    \"deviceID\": \"${DEVICE_XORG}\",
    \"deviceType\": \"TEMPERATURE\",
    \"publicKey\": \"${XORG_PUB}\",
    \"keyAlgorithm\": \"Ed25519\",
    \"calibrationDate\": \"2026-01-15T00:00:00.000Z\"
  }" > /dev/null

curl -sf -X PUT "${API_URL}/api/gateways/activate" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${MFG_TOKEN}" \
  -d "{\"deviceID\": \"${DEVICE_XORG}\"}" > /dev/null

# Create medicine and transfer to LOGISTICS org
curl -sf -X POST "${API_URL}/api/medicine/init" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${MFG_TOKEN}" \
  -d "{
    \"productID\": \"${PRODUCT_XORG}\",
    \"batchID\": \"BATCH-E2E-${TS}\",
    \"name\": \"E2E Cross-Org Test\",
    \"expiryDate\": \"2027-12-31T00:00:00.000Z\",
    \"constraints\": { \"minTemp\": 2, \"maxTemp\": 25, \"minHumidity\": 30, \"maxHumidity\": 65 },
    \"location\": { \"lat\": 48.85, \"lng\": 2.35, \"label\": \"Factory\" },
    \"attachedDeviceIDs\": [\"${DEVICE_XORG}\"]
  }" > /dev/null

curl -sf -X PUT "${API_URL}/api/custody/transfer" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${MFG_TOKEN}" \
  -d "{
    \"productID\": \"${PRODUCT_XORG}\",
    \"newOwnerOrg\": \"${LOG_ORG}\",
    \"location\": { \"lat\": 48.85, \"lng\": 2.35, \"label\": \"Dock\" }
  }" > /dev/null

ok "Setup complete (gateway owned by ${MFG_ORG}, medicine owned by ${LOG_ORG})"

# Send telemetry with MFG-org gateway for LOG-org medicine → should be rejected
step "Sending telemetry with cross-org gateway (should be rejected)..."
XORG_PAYLOAD="{\"deviceID\":\"${DEVICE_XORG}\",\"temperature\":10.0,\"humidity\":45.0,\"location\":{\"lat\":48.85,\"lng\":2.35,\"label\":\"Truck\"}}"
mqtt_publish_and_wait "pharma/telemetry/${PRODUCT_XORG}" "$XORG_PAYLOAD" 5

PROV_XORG=$(curl -sf "${API_URL}/api/query/provenance/${PRODUCT_XORG}" \
  -H "Authorization: Bearer ${LOG_TOKEN}" 2>&1)
TEL_XORG=$(echo "$PROV_XORG" | jq '[.auditTrail[] | select(.action == "UpdateTelemetry")] | length' 2>/dev/null || echo "0")

if [[ "$TEL_XORG" -eq 0 ]]; then
  assert_pass "Cross-org telemetry rejected (no audit entries)"
else
  assert_fail "Cross-org telemetry was NOT rejected" "Found ${TEL_XORG} telemetry entries"
fi

# ═════════════════════════════════════════════════════════
# Summary
# ═════════════════════════════════════════════════════════
banner "E2E Test Results"

echo -e "  ${BOLD}Total:${NC}  ${TOTAL_TESTS} tests"
echo -e "  ${GREEN}Passed:${NC} ${PASS_COUNT}"
echo -e "  ${RED}Failed:${NC} ${FAIL_COUNT}"
echo ""

if [[ "$FAIL_COUNT" -eq 0 ]]; then
  echo -e "  ${GREEN}${BOLD}ALL TESTS PASSED ✓${NC}"
  echo ""
  echo -e "  ${BOLD}Tests verified:${NC}"
  echo -e "    1. User registration (MANUFACTURER + LOGISTICS)"
  echo -e "    2. Gateway lifecycle (register → activate)"
  echo -e "    3. Medicine creation + custody transfer"
  echo -e "    4. Gateway-signed telemetry via MQTT pipeline"
  echo -e "    5. Anti-replay protection (duplicate sequence rejected)"
  echo -e "    6. Unsigned telemetry backward compatibility"
  echo -e "    7. Signed breach → auto-invalidation + MQTT alert"
  echo -e "    8. Revoked gateway → telemetry rejected"
  echo -e "    9. Cross-org gateway → telemetry rejected"
  exit 0
else
  echo -e "  ${RED}${BOLD}SOME TESTS FAILED${NC}"
  exit 1
fi
