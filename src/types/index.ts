// ── Enumerations ──

export enum State {
  MANUFACTURED = 'MANUFACTURED',
  DISTRIBUTION = 'DISTRIBUTION',
  WAREHOUSE = 'WAREHOUSE',
  PHARMACY = 'PHARMACY',
  PATIENT = 'PATIENT',
  INVALIDATED = 'INVALIDATED',
}

export enum Action {
  MANUFACTURED = 'MANUFACTURED',
  SHIPPED = 'SHIPPED',
  RECEIVED = 'RECEIVED',
  PATIENT = 'PATIENT',
}

export enum Role {
  REGULATOR = 'REGULATOR',
  MANUFACTURER = 'MANUFACTURER',
  LOGISTICS = 'LOGISTICS',
  PHARMACY = 'PHARMACY',
}

export enum ViolationType {
  TEMP_BREACH = 'TEMP_BREACH',
  HUMIDITY_BREACH = 'HUMIDITY_BREACH',
  UNAUTHORIZED_OPENING = 'UNAUTHORIZED_OPENING',
}

export enum DeviceType {
  TEMPERATURE = 'TEMPERATURE',
  HUMIDITY = 'HUMIDITY',
  SHOCK = 'SHOCK',
  GPS = 'GPS',
}

export enum DeviceStatus {
  REGISTERED = 'REGISTERED',
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
  REVOKED = 'REVOKED',
}

export enum KeyAlgorithm {
  Ed25519 = 'Ed25519',
  ECDSA_P256 = 'ECDSA-P256',
}

export enum ParticipantStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

// ── Interfaces ──

export interface CustodyRecord {
  ownerOrg: string;
  timestamp: Date;
  action: Action;
}

export interface EnvironmentConstraints {
  minTemp: number;
  maxTemp: number;
  minHumidity: number;
  maxHumidity: number;
}

export interface TelemetryViolation {
  timestamp: Date;
  type: ViolationType;
  value: number;
  recordedByDevice: string;
}

export interface DigitalPassport {
  imageHash?: string;
  qualityCertHash?: string;
  rawTelemetryHash?: string;
  gmpCertificateHash?: string;
}

// ── JWT Payload ──

export interface JwtPayload {
  id: string;
  role: Role;
  organizationName: string;
}

// ── Express Request Extension ──

declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload;
    }
  }
}
