// ── Enums (mirror backend exactly) ──

export enum State {
  MANUFACTURED = 'MANUFACTURED',
  DISTRIBUTION = 'DISTRIBUTION',
  WAREHOUSE    = 'WAREHOUSE',
  PHARMACY     = 'PHARMACY',
  PATIENT      = 'PATIENT',
  INVALIDATED  = 'INVALIDATED',
}

export enum Action {
  MANUFACTURED = 'MANUFACTURED',
  SHIPPED      = 'SHIPPED',
  RECEIVED     = 'RECEIVED',
  PATIENT      = 'PATIENT',
}

export enum Role {
  REGULATOR    = 'REGULATOR',
  MANUFACTURER = 'MANUFACTURER',
  LOGISTICS    = 'LOGISTICS',
  PHARMACY     = 'PHARMACY',
}

export enum ViolationType {
  TEMP_BREACH          = 'TEMP_BREACH',
  HUMIDITY_BREACH      = 'HUMIDITY_BREACH',
  UNAUTHORIZED_OPENING = 'UNAUTHORIZED_OPENING',
}

export enum DeviceType {
  TEMPERATURE = 'TEMPERATURE',
  HUMIDITY    = 'HUMIDITY',
  SHOCK       = 'SHOCK',
  GPS         = 'GPS',
}

export enum DeviceStatus {
  REGISTERED  = 'REGISTERED',
  ACTIVE      = 'ACTIVE',
  SUSPENDED   = 'SUSPENDED',
  REVOKED     = 'REVOKED',
}

export enum KeyAlgorithm {
  Ed25519    = 'Ed25519',
  ECDSA_P256 = 'ECDSA-P256',
}

// ── Interfaces ──

export interface GeoLocation {
  lat: number;
  lng: number;
  label?: string;
}

export interface CustodyRecord {
  ownerOrg: string;
  timestamp: string;
  action: Action;
}

export interface EnvironmentConstraints {
  minTemp: number;
  maxTemp: number;
  minHumidity: number;
  maxHumidity: number;
}

export interface TelemetryViolation {
  timestamp: string;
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

export interface MedicinePack {
  _id: string;
  productID: string;
  batchID: string;
  name: string;
  currentOwnerOrg: string;
  custodyChain: CustodyRecord[];
  location: GeoLocation | null;
  currentState: State;
  creationTimestamp: string;
  expiryDate: string;
  attachedDeviceIDs: string[];
  constraints: EnvironmentConstraints;
  violations: TelemetryViolation[];
  passport: DigitalPassport;
  createdAt?: string;
  updatedAt?: string;
}

export interface Participant {
  id: string;
  email: string;
  role: Role;
  organizationName: string;
  status?: 'PENDING' | 'APPROVED' | 'REJECTED';
}

export interface AuditEntry {
  _id: string;
  productID: string;
  action: string;
  performedBy: string;
  organizationName: string;
  previousState: string;
  newState: string;
  payload: Record<string, unknown>;
  timestamp: string;
  previousHash: string;
  currentHash: string;
}

export interface ChainIntegrity {
  valid: boolean;
  brokenAt?: number;
}

// ── API Response Types ──

export interface AuthResponse {
  message: string;
  token: string;
  participant: Participant;
}

export interface MedicineResponse {
  message: string;
  medicine: MedicinePack;
}

export interface CustodyStatusResponse {
  productID: string;
  currentOwnerOrg: string;
  currentState: State;
}

export interface TelemetryResponse {
  message: string;
  invalidated: boolean;
  violations?: { type: string; value: number }[];
  signatureVerified?: boolean;
  medicine: MedicinePack;
}

export interface RecallResponse {
  message: string;
  reason: string;
  medicine: MedicinePack;
}

export interface BatchRecallResponse {
  message: string;
  batchID: string;
  reason: string;
  affectedPacks: { productID: string; previousState: string }[];
}

export interface ProvenanceResponse {
  medicine: MedicinePack;
  auditTrail: AuditEntry[];
  chainIntegrity: ChainIntegrity;
}

export interface ApiError {
  error: string;
  details?: Record<string, unknown>;
  requiredRoles?: string[];
  yourRole?: string;
}

// ── Device Types ──

export interface IoTDevice {
  _id: string;
  deviceID: string;
  deviceType: DeviceType;
  ownerOrg: string;
  status: DeviceStatus;
  calibrationDate: string;
  publicKey: string;
  keyAlgorithm: KeyAlgorithm;
  registeredBy: string;
  lastSequenceNumber: number;
  metadata?: {
    model?: string;
    firmware?: string;
    location?: string;
  };
  sensorManifest?: Array<{
    sensorID: string;
    type: string;
    interface: string;
  }>;
  lastSeenAt?: string;
  suspendedReason?: string;
  revokedReason?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface GatewayResponse {
  message?: string;
  device: IoTDevice;
}

export interface GatewayListResponse {
  devices: IoTDevice[];
}

// ── JWT Payload ──

export interface JwtPayload {
  id: string;
  role: Role;
  organizationName: string;
  iat: number;
  exp: number;
}
