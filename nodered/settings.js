/**
 * Node-RED Settings — Pharma DT Platform
 *
 * This file configures the Node-RED runtime inside the Docker container.
 * Environment variables are injected via docker-compose.
 */
module.exports = {
  // ── Flow file ──
  flowFile: "flows.json",
  flowFilePretty: true,

  // ── User directory (inside container) ──
  userDir: "/data",

  // ── Disable credential encryption (credentials injected at startup) ──
  credentialSecret: false,

  // ── Disable UI editor in production — flows are file-managed ──
  // Set NODERED_ENABLE_EDITOR=true in .env to enable for debugging.
  httpAdminRoot: process.env.NODERED_ENABLE_EDITOR === "true" ? "/" : false,

  // ── HTTP-in nodes root (always enabled for health endpoint) ──
  httpNodeRoot: "/nr",

  // ── Logging ──
  logging: {
    console: {
      level: process.env.NODERED_LOG_LEVEL || "info",
      metrics: false,
      audit: false,
    },
  },

  // ── Function node global context ──
  // Makes env vars available inside Function nodes via env.get()
  functionGlobalContext: {
    apiBaseUrl: process.env.API_BASE_URL || "http://api:3000",
  },

  // ── Disable palette manager (no runtime installs) ──
  editorTheme: {
    palette: {
      editable: false,
    },
  },
};
