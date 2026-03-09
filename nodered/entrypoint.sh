#!/bin/sh
# ═══════════════════════════════════════════════════════════
# Node-RED entrypoint — Pharma DT Platform
# Generates flows_cred.json with MQTT broker credentials
# from environment variables before starting Node-RED.
#
# Runs as root initially to fix volume permissions, then
# drops to the node-red user (UID 1000) for the runtime.
# ═══════════════════════════════════════════════════════════
set -e

DATA_DIR="/data"
CRED_FILE="${DATA_DIR}/flows_cred.json"

# ── Fix ownership of mounted volume (created as root by Docker) ──
echo "[nodered-init] Ensuring /data ownership for node-red user..."
mkdir -p "${DATA_DIR}/lib/flows"
chown -R node-red:node-red "${DATA_DIR}/lib"
chown node-red:node-red "${DATA_DIR}/flows.json" 2>/dev/null || true

echo "[nodered-init] Generating MQTT credentials file..."

cat > "$CRED_FILE" <<EOF
{
  "mqtt-broker-config": {
    "user": "${MQTT_NODERED_USERNAME:-nodered}",
    "password": "${MQTT_NODERED_PASSWORD}"
  }
}
EOF
chown node-red:node-red "$CRED_FILE"

echo "[nodered-init] Credentials file written to ${CRED_FILE}"

# Drop privileges and start Node-RED as node-red (UID 1000)
exec sh -c "exec su node-red -s /bin/sh -c 'node-red --settings /data/settings.js --userDir /data'"
