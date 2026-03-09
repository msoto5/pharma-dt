import dotenv from "dotenv";

dotenv.config();

const isTest = process.env.NODE_ENV === 'test';
const isDev = process.env.NODE_ENV === 'development';

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value && !isTest) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value || '';
}

// H13 — Enforce minimum JWT_SECRET length in non-test environments
const jwtSecret = isTest
  ? (process.env.JWT_SECRET || 'test-jwt-secret-min-32-chars-long!!')
  : requireEnv('JWT_SECRET');

if (!isTest && jwtSecret.length < 32) {
  throw new Error('JWT_SECRET must be at least 32 characters long');
}

export const config = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: parseInt(process.env.PORT || "3000", 10),

  // MongoDB — accept full URI or build from parts
  mongodbUri:
    process.env.MONGODB_URI ||
    `mongodb://${process.env.MONGO_APP_USERNAME}:${process.env.MONGO_APP_PASSWORD}@localhost:27017/${process.env.MONGO_DB_NAME || "pharma-dt"}?authSource=${process.env.MONGO_DB_NAME || "pharma-dt"}`,

  // JWT
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "1h", // H5 — reduced from 24h

  // C1 — CORS allowed origins (comma-separated)
  allowedOrigins: (process.env.ALLOWED_ORIGINS || 'http://localhost:8080').split(',').map(s => s.trim()),

  // M12 — HMAC key for audit chain integrity
  auditHmacKey: process.env.AUDIT_HMAC_KEY || (isTest ? 'test-hmac-key-for-audit-chain-integrity' : requireEnv('AUDIT_HMAC_KEY')),

  // M3 — Require telemetry signatures
  requireTelemetrySignatures: process.env.REQUIRE_TELEMETRY_SIGNATURES === 'true',

  // C4 — Auto-approve registrations in dev/test
  autoApproveRegistration: isTest || isDev,
};