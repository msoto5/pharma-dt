#!/bin/sh
# ═══════════════════════════════════════════════════════════
# Generate Mosquitto password file from environment variables.
# Called by the mosquitto container entrypoint override.
# ═══════════════════════════════════════════════════════════
set -e

PASSWD_FILE="/mosquitto/config/passwd"

# Create password entries (plaintext, then hash in-place)
: > "$PASSWD_FILE"

# Add nodered user
echo "nodered:${MQTT_NODERED_PASSWORD}" >> "$PASSWD_FILE"

# Add gateway user
echo "gateway:${MQTT_GATEWAY_PASSWORD}" >> "$PASSWD_FILE"

# Hash the plaintext passwords in-place
mosquitto_passwd -U "$PASSWD_FILE"

echo "[mosquitto-init] Password file generated with $(wc -l < "$PASSWD_FILE") entries"

# Hand off to the real mosquitto entrypoint
exec /usr/sbin/mosquitto -c /mosquitto/config/mosquitto.conf
