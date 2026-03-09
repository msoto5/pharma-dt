#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════
# bootstrap.sh — Pharma DT Platform
#
# Registers the Node-RED service account with the REST API.
# Run ONCE after the first 'docker compose up' when the
# database is freshly initialised.
#
# Usage:  ./bootstrap.sh
# ═══════════════════════════════════════════════════════════
set -euo pipefail

# ── Configuration (from .env or defaults) ──
source .env 2>/dev/null || true

API_URL="http://localhost:${PORT:-3000}"
EMAIL="${NODERED_API_EMAIL:-nodered-svc@pharma-dt.local}"
PASSWORD="${NODERED_API_PASSWORD:-N0d3R3d_Svc_P4ssw0rd!}"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo -e "${YELLOW}╔══════════════════════════════════════════╗${NC}"
echo -e "${YELLOW}║   Pharma DT — Bootstrap Service Account ║${NC}"
echo -e "${YELLOW}╚══════════════════════════════════════════╝${NC}"
echo ""

# ── Wait for API to be ready ──
echo -n "Waiting for API at ${API_URL} "
for i in $(seq 1 30); do
  if curl -sf "${API_URL}/health" > /dev/null 2>&1; then
    echo -e " ${GREEN}OK${NC}"
    break
  fi
  echo -n "."
  sleep 2
done

if ! curl -sf "${API_URL}/health" > /dev/null 2>&1; then
  echo -e " ${RED}FAILED${NC}"
  echo "API is not reachable at ${API_URL}. Is docker compose running?"
  exit 1
fi

# ── Register Node-RED service account (LOGISTICS role) ──
echo ""
echo "Registering Node-RED service account..."
echo "  Email: ${EMAIL}"
echo "  Role:  LOGISTICS"
echo ""

RESPONSE=$(curl -s -X POST "${API_URL}/api/auth/register" \
  -H "Content-Type: application/json" \
  -d "{
    \"email\": \"${EMAIL}\",
    \"password\": \"${PASSWORD}\",
    \"role\": \"LOGISTICS\",
    \"organizationName\": \"NodeRED-IoT-Bridge\",
    \"licenseNumber\": \"SVC-NODERED-001\"
  }" 2>&1) || true

if echo "${RESPONSE}" | grep -q '"token"'; then
  echo -e "${GREEN}✓ Service account registered successfully${NC}"
  echo ""
  echo "Node-RED will auto-login using these credentials."
elif echo "${RESPONSE}" | grep -qi 'already\|duplicate\|exists\|E11000'; then
  echo -e "${YELLOW}⚠ Service account already exists (OK — idempotent)${NC}"
else
  echo -e "${RED}✗ Registration failed${NC}"
  echo "  Response: ${RESPONSE}"
  exit 1
fi

echo ""
echo -e "${GREEN}Bootstrap complete.${NC}"
echo "The Node-RED service account can now authenticate with the API."
