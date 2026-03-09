#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════
# sensor-simulator.sh — Pharma DT Platform
#
# Simulates an IoT gateway publishing MQTT telemetry for a
# medicine pack. Publishes periodic readings to Mosquitto,
# which Node-RED picks up and forwards to the REST API.
#
# Prerequisites:
#   - mosquitto-clients installed (apt install mosquitto-clients)
#   - Mosquitto container running
#   - A medicine pack created in DISTRIBUTION state with
#     attached device IDs matching DEVICE_ID below
#
# Usage:
#   ./sensor-simulator.sh                          # Normal readings (unsigned)
#   ./sensor-simulator.sh --breach                 # Force a constraint breach
#   ./sensor-simulator.sh --sign                   # Gateway-signed telemetry
#   ./sensor-simulator.sh --sign --breach
#   ./sensor-simulator.sh --product GTIN-0001-SN-001
# ═══════════════════════════════════════════════════════════
set -euo pipefail

source .env 2>/dev/null || true

# ── Defaults ──
MQTT_HOST="${MQTT_HOST:-localhost}"
MQTT_PORT_NUM="${MQTT_PORT:-1883}"
MQTT_USER="gateway"
MQTT_PASS="${MQTT_GATEWAY_PASSWORD:-S3ns0r_Mqtt_S3cur3_P4ss!}"
PRODUCT_ID="${PRODUCT_ID:-GTIN-0001-SN-001}"
DEVICE_ID="${DEVICE_ID:-SENSOR-T1}"
INTERVAL="${SENSOR_INTERVAL:-5}"
BREACH_MODE=false
SIGNED_MODE=false

# Signing key files (generated on first --sign run)
KEYS_DIR="${KEYS_DIR:-./.gateway-keys}"
GATEWAY_PRIV_KEY=""
GATEWAY_ALGORITHM="Ed25519"
SEQUENCE_NUMBER=0

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m'

# ── Parse args ──
while [[ $# -gt 0 ]]; do
  case "$1" in
    --breach)     BREACH_MODE=true; shift ;;
    --sign)       SIGNED_MODE=true; shift ;;
    --signed)     SIGNED_MODE=true; shift ;; # backward compat
    --product)    PRODUCT_ID="$2"; shift 2 ;;
    --device)     DEVICE_ID="$2"; shift 2 ;;
    --interval)   INTERVAL="$2"; shift 2 ;;
    --host)       MQTT_HOST="$2"; shift 2 ;;
    *)            echo "Unknown option: $1"; exit 1 ;;
  esac
done

echo -e "${CYAN}╔══════════════════════════════════════════╗${NC}"
echo -e "${CYAN}║   Pharma DT — IoT Gateway Simulator     ║${NC}"
echo -e "${CYAN}╚══════════════════════════════════════════╝${NC}"
echo ""
echo -e "  Product:  ${GREEN}${PRODUCT_ID}${NC}"
echo -e "  Device:   ${GREEN}${DEVICE_ID}${NC}"
echo -e "  Broker:   ${MQTT_HOST}:${MQTT_PORT_NUM}"
echo -e "  Interval: ${INTERVAL}s"
echo -e "  Mode:     $(if $BREACH_MODE; then echo -e "${RED}BREACH${NC}"; else echo -e "${GREEN}NORMAL${NC}"; fi)"
echo -e "  Signing:  $(if $SIGNED_MODE; then echo -e "${BOLD}GATEWAY (${GATEWAY_ALGORITHM})${NC}"; else echo -e "${YELLOW}UNSIGNED${NC}"; fi)"
echo ""

# ── Signing setup ──
if $SIGNED_MODE; then
  mkdir -p "$KEYS_DIR"
  GATEWAY_KEY_FILE="${KEYS_DIR}/${DEVICE_ID}.json"

  # Generate gateway keys if needed
  if [[ ! -f "$GATEWAY_KEY_FILE" ]]; then
    echo -e "${YELLOW}Generating gateway signing keys (${GATEWAY_ALGORITHM})...${NC}"
    node crypto-cli.js generate-keys "$GATEWAY_ALGORITHM" > "$GATEWAY_KEY_FILE"
    echo -e "  ${GREEN}✓${NC} Gateway keys: $GATEWAY_KEY_FILE"
    echo -e "  ${BOLD}Public key:${NC} $(jq -r .publicKey "$GATEWAY_KEY_FILE")"
    echo -e ""
    echo -e "  ${YELLOW}⚠  Register this public key with: POST /api/gateways/register${NC}"
  fi

  GATEWAY_PRIV_KEY=$(jq -r .privateKey "$GATEWAY_KEY_FILE")
  echo -e "${GREEN}✓ Gateway signing key loaded.${NC}"
  echo ""
fi

# ── Subscribe to alerts in the background ──
echo -e "${YELLOW}Subscribing to alerts on pharma/alerts/${PRODUCT_ID}...${NC}"
mosquitto_sub \
  -h "$MQTT_HOST" \
  -p "$MQTT_PORT_NUM" \
  -u "$MQTT_USER" \
  -P "$MQTT_PASS" \
  -t "pharma/alerts/${PRODUCT_ID}" \
  -v &
SUB_PID=$!
trap "kill $SUB_PID 2>/dev/null; echo ''; echo 'Simulator stopped.'; exit 0" INT TERM

sleep 1
echo ""

# ── Generate readings ──
generate_normal_reading() {
  # Temperature: 2-25°C range, simulate 4-20°C typical cold chain
  local temp=$(LC_NUMERIC=C awk "BEGIN{srand(); printf \"%.1f\", 4 + rand() * 16}")
  # Humidity: 30–65%, simulate 35-55% typical
  local hum=$(LC_NUMERIC=C awk "BEGIN{srand(); printf \"%.1f\", 35 + rand() * 20}")
  echo "{\"deviceID\":\"${DEVICE_ID}\",\"temperature\":${temp},\"humidity\":${hum},\"location\":{\"lat\":48.8566,\"lng\":2.3522,\"label\":\"Truck-7 in transit\"}}"
}

generate_breach_reading() {
  # Temperature above 25°C (breach)
  local temp=$(LC_NUMERIC=C awk "BEGIN{srand(); printf \"%.1f\", 30 + rand() * 15}")
  # Humidity above 65% (breach)
  local hum=$(LC_NUMERIC=C awk "BEGIN{srand(); printf \"%.1f\", 70 + rand() * 20}")
  echo "{\"deviceID\":\"${DEVICE_ID}\",\"temperature\":${temp},\"humidity\":${hum},\"location\":{\"lat\":48.8566,\"lng\":2.3522,\"label\":\"Truck-7 breach\"}}"
}

sign_payload() {
  local raw_payload="$1"
  SEQUENCE_NUMBER=$((SEQUENCE_NUMBER + 1))

  # Use crypto-cli to create gateway signature
  local signed_json
  signed_json=$(node crypto-cli.js gateway-sign "$raw_payload" "$GATEWAY_PRIV_KEY" "$GATEWAY_ALGORITHM")

  # Merge original payload with signature fields + sequenceNumber
  echo "$raw_payload" | jq --argjson sig "$signed_json" --argjson seq "$SEQUENCE_NUMBER" '. + $sig + {sequenceNumber: $seq}'
}

COUNT=0

echo -e "${GREEN}Publishing telemetry every ${INTERVAL}s (Ctrl+C to stop)...${NC}"
echo ""

while true; do
  COUNT=$((COUNT + 1))

  if $BREACH_MODE; then
    RAW_PAYLOAD=$(generate_breach_reading)
    echo -e "  [${RED}BREACH${NC}] #${COUNT} → pharma/telemetry/${PRODUCT_ID}"
  else
    RAW_PAYLOAD=$(generate_normal_reading)
    echo -e "  [${GREEN}NORMAL${NC}] #${COUNT} → pharma/telemetry/${PRODUCT_ID}"
  fi

  if $SIGNED_MODE; then
    PAYLOAD=$(sign_payload "$RAW_PAYLOAD")
    echo -e "         ${BOLD}[SIGNED seq=${SEQUENCE_NUMBER}]${NC} ${RAW_PAYLOAD}"
  else
    PAYLOAD="$RAW_PAYLOAD"
    echo "         ${PAYLOAD}"
  fi

  mosquitto_pub \
    -h "$MQTT_HOST" \
    -p "$MQTT_PORT_NUM" \
    -u "$MQTT_USER" \
    -P "$MQTT_PASS" \
    -t "pharma/telemetry/${PRODUCT_ID}" \
    -m "$PAYLOAD" \
    -q 1

  echo ""
  sleep "$INTERVAL"
done
