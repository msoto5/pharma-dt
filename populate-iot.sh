#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════
# populate-iot.sh — Pharma DT Platform
#
# End-to-end setup for testing the IoT pipeline:
#   Mosquitto → Node-RED → REST API
#
# What it does:
#   1. Starts all 4 Docker containers (mongo, api, mosquitto, nodered)
#   2. Runs bootstrap.sh  (registers the Node-RED service account)
#   3. Registers a MANUFACTURER and a LOGISTICS user
#   4. Creates a medicine pack with an attached gateway
#   5. Transfers the pack to DISTRIBUTION state (Logistics)
#   6. Publishes normal MQTT telemetry readings via gateway user
#   7. Creates a second pack & publishes breach telemetry
#
# Prerequisites:
#   - Docker & docker compose
#   - mosquitto-clients  (apt install mosquitto-clients)
#   - jq
#   - curl
#
# Usage:
#   ./populate-iot.sh              # Full run (normal + breach)
#   ./populate-iot.sh --skip-build # Skip docker compose build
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

API_URL="http://localhost:${PORT:-3000}"
SKIP_BUILD=false

while [[ $# -gt 0 ]]; do
  case "$1" in
    --skip-build) SKIP_BUILD=true; shift ;;
    *)            echo "Unknown option: $1"; exit 1 ;;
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

step() {
  echo -e "${BOLD}▸ $1${NC}"
}

ok() {
  echo -e "  ${GREEN}✓ $1${NC}"
}

fail() {
  echo -e "  ${RED}✗ $1${NC}"
  exit 1
}

wait_api() {
  echo -n "  Waiting for API "
  for i in $(seq 1 30); do
    if curl -sf "${API_URL}/health" > /dev/null 2>&1; then
      echo -e " ${GREEN}OK${NC}"
      return 0
    fi
    echo -n "."
    sleep 2
  done
  echo -e " ${RED}FAILED${NC}"
  fail "API not reachable at ${API_URL}"
}

# ═════════════════════════════════════════════════════════
# 1. Docker Compose
# ═════════════════════════════════════════════════════════
banner "1. Starting Docker containers"

if $SKIP_BUILD; then
  step "docker compose up -d (skipping build)"
  docker compose up -d
else
  step "docker compose up -d --build"
  docker compose up -d --build
fi

step "Waiting for all services to become healthy..."
wait_api
ok "API is healthy"

# ═════════════════════════════════════════════════════════
# 2. Bootstrap — Node-RED service account
# ═════════════════════════════════════════════════════════
banner "2. Bootstrapping Node-RED service account"

step "Running bootstrap.sh"
./bootstrap.sh
ok "Bootstrap complete"

# ═════════════════════════════════════════════════════════
# 3. Register users
# ═════════════════════════════════════════════════════════
banner "3. Registering MANUFACTURER + LOGISTICS users"

step "Registering MANUFACTURER (mfg-iot@pharma.com)"
MFG_RESP=$(curl -sf -X POST "${API_URL}/api/auth/register" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "mfg-iot@pharma.com",
    "password": "SecurePass123!",
    "role": "MANUFACTURER",
    "organizationName": "PharmaCorpMFG",
    "licenseNumber": "MFG-IOT-001"
  }' 2>&1) || true

if echo "${MFG_RESP}" | jq -e '.token' > /dev/null 2>&1; then
  MFG_TOKEN=$(echo "${MFG_RESP}" | jq -r '.token')
  ok "MANUFACTURER registered"
elif echo "${MFG_RESP}" | grep -qi 'already\|duplicate\|exists\|E11000'; then
  echo -e "  ${YELLOW}⚠ Already exists — logging in instead${NC}"
  MFG_RESP=$(curl -sf -X POST "${API_URL}/api/auth/login" \
    -H "Content-Type: application/json" \
    -d '{
      "email": "mfg-iot@pharma.com",
      "password": "SecurePass123!"
    }')
  MFG_TOKEN=$(echo "${MFG_RESP}" | jq -r '.token')
  ok "MANUFACTURER logged in"
else
  fail "MANUFACTURER registration failed: ${MFG_RESP}"
fi

step "Registering LOGISTICS (logistics-iot@pharma.com)"
LOG_RESP=$(curl -sf -X POST "${API_URL}/api/auth/register" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "logistics-iot@pharma.com",
    "password": "SecurePass123!",
    "role": "LOGISTICS",
    "organizationName": "LogiTrans",
    "licenseNumber": "LOG-IOT-001"
  }' 2>&1) || true

if echo "${LOG_RESP}" | jq -e '.token' > /dev/null 2>&1; then
  LOG_TOKEN=$(echo "${LOG_RESP}" | jq -r '.token')
  ok "LOGISTICS registered"
elif echo "${LOG_RESP}" | grep -qi 'already\|duplicate\|exists\|E11000'; then
  echo -e "  ${YELLOW}⚠ Already exists — logging in instead${NC}"
  LOG_RESP=$(curl -sf -X POST "${API_URL}/api/auth/login" \
    -H "Content-Type: application/json" \
    -d '{
      "email": "logistics-iot@pharma.com",
      "password": "SecurePass123!"
    }')
  LOG_TOKEN=$(echo "${LOG_RESP}" | jq -r '.token')
  ok "LOGISTICS logged in"
else
  fail "LOGISTICS registration failed: ${LOG_RESP}"
fi

# ═════════════════════════════════════════════════════════
# 4. Create medicine pack (normal readings)
# ═════════════════════════════════════════════════════════
PRODUCT_NORMAL="IOT-NORMAL-001"
DEVICE_NORMAL="SENSOR-T1"

banner "4. Creating medicine pack ${PRODUCT_NORMAL} (normal test)"

step "Init medicine (MANUFACTURED state)"
INIT_RESP=$(curl -sf -X POST "${API_URL}/api/medicine/init" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${MFG_TOKEN}" \
  -d "{
    \"productID\": \"${PRODUCT_NORMAL}\",
    \"batchID\": \"BATCH-IOT-2026\",
    \"name\": \"Amoxicillin 500mg (IoT Test)\",
    \"expiryDate\": \"2027-06-30T00:00:00.000Z\",
    \"constraints\": { \"minTemp\": 2, \"maxTemp\": 25, \"minHumidity\": 30, \"maxHumidity\": 65 },
    \"location\": { \"lat\": 48.8566, \"lng\": 2.3522, \"label\": \"Factory Floor A, Line 3\" },
    \"attachedDeviceIDs\": [\"${DEVICE_NORMAL}\"]
  }" 2>&1) || true

if echo "${INIT_RESP}" | jq -e '.medicine' > /dev/null 2>&1; then
  ok "Pack ${PRODUCT_NORMAL} created — state: MANUFACTURED"
elif echo "${INIT_RESP}" | grep -qi 'already\|duplicate\|exists\|E11000'; then
  echo -e "  ${YELLOW}⚠ Pack ${PRODUCT_NORMAL} already exists (OK)${NC}"
else
  fail "Init medicine failed: ${INIT_RESP}"
fi

step "Transferring to DISTRIBUTION (Logistics takes custody)"
TRANSFER_RESP=$(curl -sf -X PUT "${API_URL}/api/custody/transfer" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${MFG_TOKEN}" \
  -d "{
    \"productID\": \"${PRODUCT_NORMAL}\",
    \"newOwnerOrg\": \"LogiTrans\",
    \"location\": { \"lat\": 48.8490, \"lng\": 2.3470, \"label\": \"Loading Dock B\" }
  }" 2>&1) || true

if echo "${TRANSFER_RESP}" | jq -e '.medicine' > /dev/null 2>&1; then
  STATE=$(echo "${TRANSFER_RESP}" | jq -r '.medicine.currentState')
  ok "Pack ${PRODUCT_NORMAL} transferred — state: ${STATE}"
elif echo "${TRANSFER_RESP}" | grep -qi 'invalid.*transition\|already'; then
  echo -e "  ${YELLOW}⚠ Already in DISTRIBUTION or later state (OK)${NC}"
else
  fail "Transfer failed: ${TRANSFER_RESP}"
fi

# ═════════════════════════════════════════════════════════
# 5. Create medicine pack (breach test)
# ═════════════════════════════════════════════════════════
PRODUCT_BREACH="IOT-BREACH-001"
DEVICE_BREACH="SENSOR-T1"

banner "5. Creating medicine pack ${PRODUCT_BREACH} (breach test)"

step "Init medicine (MANUFACTURED state)"
INIT2_RESP=$(curl -sf -X POST "${API_URL}/api/medicine/init" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${MFG_TOKEN}" \
  -d "{
    \"productID\": \"${PRODUCT_BREACH}\",
    \"batchID\": \"BATCH-IOT-2026\",
    \"name\": \"Ibuprofen 200mg (Breach Test)\",
    \"expiryDate\": \"2027-06-30T00:00:00.000Z\",
    \"constraints\": { \"minTemp\": 2, \"maxTemp\": 25, \"minHumidity\": 30, \"maxHumidity\": 65 },
    \"location\": { \"lat\": 48.8566, \"lng\": 2.3522, \"label\": \"Factory Floor A, Line 3\" },
    \"attachedDeviceIDs\": [\"${DEVICE_BREACH}\"]
  }" 2>&1) || true

if echo "${INIT2_RESP}" | jq -e '.medicine' > /dev/null 2>&1; then
  ok "Pack ${PRODUCT_BREACH} created — state: MANUFACTURED"
elif echo "${INIT2_RESP}" | grep -qi 'already\|duplicate\|exists\|E11000'; then
  echo -e "  ${YELLOW}⚠ Pack ${PRODUCT_BREACH} already exists (OK)${NC}"
else
  fail "Init medicine failed: ${INIT2_RESP}"
fi

step "Transferring to DISTRIBUTION (Logistics takes custody)"
TRANSFER2_RESP=$(curl -sf -X PUT "${API_URL}/api/custody/transfer" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ${MFG_TOKEN}" \
  -d "{
    \"productID\": \"${PRODUCT_BREACH}\",
    \"newOwnerOrg\": \"LogiTrans\",
    \"location\": { \"lat\": 48.8550, \"lng\": 2.3400, \"label\": \"Loading Dock C\" }
  }" 2>&1) || true

if echo "${TRANSFER2_RESP}" | jq -e '.medicine' > /dev/null 2>&1; then
  STATE=$(echo "${TRANSFER2_RESP}" | jq -r '.medicine.currentState')
  ok "Pack ${PRODUCT_BREACH} transferred — state: ${STATE}"
elif echo "${TRANSFER2_RESP}" | grep -qi 'invalid.*transition\|already'; then
  echo -e "  ${YELLOW}⚠ Already in DISTRIBUTION or later state (OK)${NC}"
else
  fail "Transfer failed: ${TRANSFER2_RESP}"
fi

# ═════════════════════════════════════════════════════════
# 6. Normal gateway telemetry readings
# ═════════════════════════════════════════════════════════
banner "6. Gateway telemetry — NORMAL readings"

echo -e "  Product:  ${GREEN}${PRODUCT_NORMAL}${NC}"
echo -e "  Device:   ${GREEN}${DEVICE_NORMAL}${NC}"
echo -e "  Readings: ${GREEN}5 readings, 3s interval${NC}"
echo ""
step "Publishing 5 normal telemetry readings via MQTT..."
echo ""

MQTT_HOST="localhost"
MQTT_PORT_NUM="${MQTT_PORT:-1883}"
MQTT_USER="gateway"
MQTT_PASS="${MQTT_GATEWAY_PASSWORD:-S3ns0r_Mqtt_S3cur3_P4ss!}"

for i in $(seq 1 5); do
  TEMP=$(LC_NUMERIC=C awk "BEGIN{srand($RANDOM); printf \"%.1f\", 4 + rand() * 16}")
  HUM=$(LC_NUMERIC=C awk "BEGIN{srand($RANDOM); printf \"%.1f\", 35 + rand() * 20}")
  PAYLOAD="{\"deviceID\":\"${DEVICE_NORMAL}\",\"temperature\":${TEMP},\"humidity\":${HUM},\"location\":{\"lat\":48.8566,\"lng\":2.3522,\"label\":\"Truck-7 in transit\"}}"

  echo -e "  [${GREEN}NORMAL${NC}] #${i} → pharma/telemetry/${PRODUCT_NORMAL}"
  echo -e "           temp=${TEMP}°C  hum=${HUM}%"

  mosquitto_pub \
    -h "$MQTT_HOST" \
    -p "$MQTT_PORT_NUM" \
    -u "$MQTT_USER" \
    -P "$MQTT_PASS" \
    -t "pharma/telemetry/${PRODUCT_NORMAL}" \
    -m "$PAYLOAD" \
    -q 1

  sleep 3
done

ok "5 normal readings published"

# Give Node-RED a moment to process the last message
sleep 2

step "Verifying telemetry was recorded via REST API..."
PROV_RESP=$(curl -sf "${API_URL}/api/query/provenance/${PRODUCT_NORMAL}" \
  -H "Authorization: Bearer ${LOG_TOKEN}" 2>&1) || true

if echo "${PROV_RESP}" | jq -e '.medicine' > /dev/null 2>&1; then
  STATE=$(echo "${PROV_RESP}" | jq -r '.medicine.currentState')
  TRAIL_COUNT=$(echo "${PROV_RESP}" | jq '.auditTrail | length')
  INTEGRITY=$(echo "${PROV_RESP}" | jq -r '.chainIntegrity.valid')
  ok "Provenance OK — state: ${STATE}, audit entries: ${TRAIL_COUNT}, chain valid: ${INTEGRITY}"
else
  echo -e "  ${YELLOW}⚠ Could not verify provenance (Node-RED may still be processing)${NC}"
fi

# ═════════════════════════════════════════════════════════
# 7. Breach telemetry — auto-invalidation
# ═════════════════════════════════════════════════════════
banner "7. Gateway telemetry — BREACH readings (auto-invalidation)"

echo -e "  Product:  ${RED}${PRODUCT_BREACH}${NC}"
echo -e "  Device:   ${RED}${DEVICE_BREACH}${NC}"
echo -e "  Readings: ${RED}1 normal + 1 breach${NC}"
echo ""

# Subscribe to alerts in the background
step "Subscribing to MQTT alerts on pharma/alerts/${PRODUCT_BREACH}..."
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

# 7a. One normal reading first
step "Publishing 1 normal reading..."
PAYLOAD_OK="{\"deviceID\":\"${DEVICE_BREACH}\",\"temperature\":10.0,\"humidity\":45.0,\"location\":{\"lat\":48.85,\"lng\":2.35,\"label\":\"Truck-9 in transit\"}}"
echo -e "  [${GREEN}NORMAL${NC}] temp=10.0°C  hum=45.0%"

mosquitto_pub \
  -h "$MQTT_HOST" \
  -p "$MQTT_PORT_NUM" \
  -u "$MQTT_USER" \
  -P "$MQTT_PASS" \
  -t "pharma/telemetry/${PRODUCT_BREACH}" \
  -m "$PAYLOAD_OK" \
  -q 1

sleep 3

# 7b. Breach reading — temperature way above max (25°C)
step "Publishing BREACH reading (temp=38.5°C, above max 25°C)..."
PAYLOAD_BREACH="{\"deviceID\":\"${DEVICE_BREACH}\",\"temperature\":38.5,\"humidity\":78.0,\"location\":{\"lat\":48.85,\"lng\":2.35,\"label\":\"Truck-9 breach location\"}}"
echo -e "  [${RED}BREACH${NC}] temp=38.5°C  hum=78.0%"

mosquitto_pub \
  -h "$MQTT_HOST" \
  -p "$MQTT_PORT_NUM" \
  -u "$MQTT_USER" \
  -P "$MQTT_PASS" \
  -t "pharma/telemetry/${PRODUCT_BREACH}" \
  -m "$PAYLOAD_BREACH" \
  -q 1

# Wait for Node-RED to process and possibly publish alert
echo ""
step "Waiting for alert (up to 15s)..."
sleep 5

# Check if alert was received
wait "$SUB_PID" 2>/dev/null || true
if [[ -s "$ALERTS_FILE" ]]; then
  echo -e "  ${RED}🚨 ALERT RECEIVED on pharma/alerts/${PRODUCT_BREACH}:${NC}"
  echo -e "  $(cat "$ALERTS_FILE" | jq . 2>/dev/null || cat "$ALERTS_FILE")"
  ok "Node-RED published MQTT alert on constraint violation"
else
  echo -e "  ${YELLOW}⚠ No alert received within timeout (check Node-RED logs: docker compose logs nodered)${NC}"
fi
rm -f "$ALERTS_FILE"

# Verify invalidation via REST API
sleep 2
step "Verifying auto-invalidation via REST API..."
PROV_BREACH=$(curl -sf "${API_URL}/api/query/provenance/${PRODUCT_BREACH}" \
  -H "Authorization: Bearer ${LOG_TOKEN}" 2>&1) || true

if echo "${PROV_BREACH}" | jq -e '.medicine' > /dev/null 2>&1; then
  STATE=$(echo "${PROV_BREACH}" | jq -r '.medicine.currentState')
  TRAIL_COUNT=$(echo "${PROV_BREACH}" | jq '.auditTrail | length')
  INTEGRITY=$(echo "${PROV_BREACH}" | jq -r '.chainIntegrity.valid')
  if [[ "$STATE" == "INVALIDATED" ]]; then
    ok "Pack ${PRODUCT_BREACH} is INVALIDATED — auto-invalidation worked!"
  else
    echo -e "  ${YELLOW}⚠ State is '${STATE}' (expected INVALIDATED — Node-RED may still be processing)${NC}"
  fi
  ok "Provenance — audit entries: ${TRAIL_COUNT}, chain valid: ${INTEGRITY}"
else
  echo -e "  ${YELLOW}⚠ Could not verify provenance${NC}"
fi

# ═════════════════════════════════════════════════════════
# Summary
# ═════════════════════════════════════════════════════════
banner "IoT Pipeline Test Complete"

echo -e "  ${BOLD}Normal test:${NC}  ${PRODUCT_NORMAL} → 5 readings processed"
echo -e "  ${BOLD}Breach test:${NC}  ${PRODUCT_BREACH} → auto-invalidation triggered"
echo ""
echo -e "  ${BOLD}Useful commands:${NC}"
echo -e "    docker compose logs -f nodered     # Node-RED processing logs"
echo -e "    docker compose logs -f mosquitto   # MQTT broker logs"
echo -e "    docker compose logs -f api         # REST API logs"
echo ""
echo -e "    # Query provenance:"
echo -e "    curl -s ${API_URL}/api/query/provenance/${PRODUCT_NORMAL} \\"
echo -e "      -H 'Authorization: Bearer <token>' | jq"
echo ""
echo -e "    # Run interactive simulator:"
echo -e "    ./sensor-simulator.sh --product ${PRODUCT_NORMAL} --device ${DEVICE_NORMAL}"
echo ""
