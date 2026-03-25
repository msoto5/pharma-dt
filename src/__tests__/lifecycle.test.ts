import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import app from '../app';
import { MedicinePack, AuditLog, IoTDevice } from '../models';

let mongoServer: MongoMemoryServer;

// Tokens for each role
let mfgToken: string;
let logToken: string;
let pharmaToken: string;
let regToken: string;
let warehouseToken: string;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());

  // Register users for each role
  const users = [
    {
      email: 'mfg@test.com',
      password: 'Password#123',
      role: 'MANUFACTURER',
      organizationName: 'PharmaCorp',
      licenseNumber: 'MFG-001',
    },
    {
      email: 'log@test.com',
      password: 'Password#123',
      role: 'LOGISTICS',
      organizationName: 'LogiCorp',
      licenseNumber: 'LOG-001',
    },
    {
      email: 'pharma@test.com',
      password: 'Password#123',
      role: 'PHARMACY',
      organizationName: 'PharmacyOne',
      licenseNumber: 'PH-001',
    },
    {
      email: 'reg@test.com',
      password: 'Password#123',
      role: 'REGULATOR',
      organizationName: 'EMA',
      licenseNumber: 'REG-001',
    },
  ];

  for (const u of users) {
    const res = await request(app).post('/api/auth/register').send(u);
    if (u.role === 'MANUFACTURER') mfgToken = res.body.token;
    if (u.role === 'LOGISTICS') logToken = res.body.token;
    if (u.role === 'PHARMACY') pharmaToken = res.body.token;
    if (u.role === 'REGULATOR') regToken = res.body.token;
  }

  // Register WarehouseCo (LOGISTICS role) for custody transfer tests (H9)
  const whRes = await request(app).post('/api/auth/register').send({
    email: 'wh@test.com',
    password: 'Password#123',
    role: 'LOGISTICS',
    organizationName: 'WarehouseCo',
    licenseNumber: 'WH-001',
  });
  warehouseToken = whRes.body.token;
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

afterEach(async () => {
  await MedicinePack.deleteMany({});
  await AuditLog.deleteMany({});
  await IoTDevice.deleteMany({});
});

// ─── Helper: create a medicine pack ───
async function createMedicine(productID = 'GTIN-001-SN-001') {
  return request(app)
    .post('/api/medicine/init')
    .set('Authorization', `Bearer ${mfgToken}`)
    .send({
      productID,
      batchID: 'BATCH-001',
      name: 'Vaccine-X',
      expiryDate: '2027-12-31T00:00:00.000Z',
      constraints: { minTemp: 2, maxTemp: 8, minHumidity: 30, maxHumidity: 60 },
      attachedDeviceIDs: ['DEV-TEMP-001'],
    });
}

// ─── Helper: move medicine to PHARMACY state ───
async function moveToPharmacy(productID = 'GTIN-001-SN-001') {
  await createMedicine(productID);
  await request(app)
    .put('/api/custody/transfer')
    .set('Authorization', `Bearer ${mfgToken}`)
    .send({ productID, newOwnerOrg: 'LogiCorp' });
  await request(app)
    .put('/api/custody/transfer')
    .set('Authorization', `Bearer ${logToken}`)
    .send({ productID, newOwnerOrg: 'WarehouseCo' });
  await request(app)
    .put('/api/custody/receive-at-pharmacy')
    .set('Authorization', `Bearer ${pharmaToken}`)
    .send({ productID });
}

// ─── Helper: register & activate a device ───
async function registerAndActivateDevice(
  token: string,
  deviceID = 'DEV-TEMP-001',
) {
  await request(app)
    .post('/api/gateways/register')
    .set('Authorization', `Bearer ${token}`)
    .send({
      deviceID,
      deviceType: 'TEMPERATURE',
      publicKey: 'MCowBQYDK2VwAyEATestPublicKeyForTelemetryTests1234567890',
      keyAlgorithm: 'Ed25519',
      calibrationDate: '2026-01-15T00:00:00.000Z',
    });
  await request(app)
    .put('/api/gateways/activate')
    .set('Authorization', `Bearer ${token}`)
    .send({ deviceID });
}

// ════════════════════════════════════════════
// STEP 6: InitMedicine
// ════════════════════════════════════════════
describe('POST /api/medicine/init', () => {
  it('should create a medicine pack (MANUFACTURER)', async () => {
    const res = await createMedicine();
    expect(res.status).toBe(201);
    expect(res.body.medicine.currentState).toBe('MANUFACTURED');
    expect(res.body.medicine.currentOwnerOrg).toBe('PharmaCorp');
    expect(res.body.medicine.custodyChain).toHaveLength(1);
  });

  it('should reject duplicate productID', async () => {
    await createMedicine();
    const res = await createMedicine();
    expect(res.status).toBe(409);
  });

  it('should reject non-MANUFACTURER role', async () => {
    const res = await request(app)
      .post('/api/medicine/init')
      .set('Authorization', `Bearer ${logToken}`)
      .send({
        productID: 'GTIN-002',
        batchID: 'B2',
        name: 'X',
        expiryDate: '2027-01-01T00:00:00.000Z',
        constraints: { minTemp: 2, maxTemp: 8, minHumidity: 30, maxHumidity: 60 },
      });
    expect(res.status).toBe(403);
  });

  it('should reject missing auth', async () => {
    const res = await request(app).post('/api/medicine/init').send({});
    expect(res.status).toBe(401);
  });
});

// ════════════════════════════════════════════
// STEP 7: TransferCustody
// ════════════════════════════════════════════
describe('PUT /api/custody/transfer', () => {
  it('MANUFACTURED → DISTRIBUTION (MFG transfers to Logistics)', async () => {
    await createMedicine();

    const res = await request(app)
      .put('/api/custody/transfer')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({
        productID: 'GTIN-001-SN-001',
        newOwnerOrg: 'LogiCorp',
        location: { lat: 48.8566, lng: 2.3522, label: 'Warehouse-A' },
      });

    expect(res.status).toBe(200);
    expect(res.body.medicine.currentState).toBe('DISTRIBUTION');
    expect(res.body.medicine.currentOwnerOrg).toBe('LogiCorp');
  });

  it('DISTRIBUTION → WAREHOUSE (Logistics transfers to Warehouse)', async () => {
    await createMedicine();
    // MFG → DISTRIBUTION
    await request(app)
      .put('/api/custody/transfer')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ productID: 'GTIN-001-SN-001', newOwnerOrg: 'LogiCorp' });

    // DISTRIBUTION → WAREHOUSE
    const res = await request(app)
      .put('/api/custody/transfer')
      .set('Authorization', `Bearer ${logToken}`)
      .send({ productID: 'GTIN-001-SN-001', newOwnerOrg: 'WarehouseCo' });

    expect(res.status).toBe(200);
    expect(res.body.medicine.currentState).toBe('WAREHOUSE');
  });

  it('should reject transfer by non-owner', async () => {
    await createMedicine();
    const res = await request(app)
      .put('/api/custody/transfer')
      .set('Authorization', `Bearer ${logToken}`)
      .send({ productID: 'GTIN-001-SN-001', newOwnerOrg: 'SomeOrg' });

    expect(res.status).toBe(403);
  });

  it('should reject transfer from PHARMACY state', async () => {
    await createMedicine();
    // Move through lifecycle to PHARMACY
    await request(app)
      .put('/api/custody/transfer')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ productID: 'GTIN-001-SN-001', newOwnerOrg: 'LogiCorp' });
    await request(app)
      .put('/api/custody/transfer')
      .set('Authorization', `Bearer ${logToken}`)
      .send({ productID: 'GTIN-001-SN-001', newOwnerOrg: 'WarehouseCo' });

    // Need to set owner to PharmacyOne for receive-at-pharmacy
    // but first, need to transfer from warehouse → back to logistics → but owner is WarehouseCo
    // Actually, receiveAtPharmacy doesn't check current owner, just state
    await request(app)
      .put('/api/custody/receive-at-pharmacy')
      .set('Authorization', `Bearer ${pharmaToken}`)
      .send({ productID: 'GTIN-001-SN-001' });

    // Now try to transfer from PHARMACY — should fail
    const res = await request(app)
      .put('/api/custody/transfer')
      .set('Authorization', `Bearer ${pharmaToken}`)
      .send({ productID: 'GTIN-001-SN-001', newOwnerOrg: 'SomeOrg' });

    // PHARMACY role can't access this route (RBAC: MANUFACTURER, LOGISTICS only)
    expect(res.status).toBe(403);
  });
});

// ════════════════════════════════════════════
// STEP 8: UpdateTelemetry
// ════════════════════════════════════════════
describe('PUT /api/telemetry/update', () => {
  it('should update telemetry within limits (no violation)', async () => {
    await registerAndActivateDevice(logToken, 'DEV-TEMP-001');
    await createMedicine();
    await request(app)
      .put('/api/custody/transfer')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ productID: 'GTIN-001-SN-001', newOwnerOrg: 'LogiCorp' });

    const res = await request(app)
      .put('/api/telemetry/update')
      .set('Authorization', `Bearer ${logToken}`)
      .send({
        productID: 'GTIN-001-SN-001',
        deviceID: 'DEV-TEMP-001',
        temperature: 5,
        humidity: 45,
      });

    expect(res.status).toBe(200);
    expect(res.body.invalidated).toBe(false);
    expect(res.body.medicine.currentState).toBe('DISTRIBUTION');
  });

  it('should auto-invalidate on temperature breach', async () => {
    await registerAndActivateDevice(logToken, 'DEV-TEMP-001');
    await createMedicine();
    await request(app)
      .put('/api/custody/transfer')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ productID: 'GTIN-001-SN-001', newOwnerOrg: 'LogiCorp' });

    const res = await request(app)
      .put('/api/telemetry/update')
      .set('Authorization', `Bearer ${logToken}`)
      .send({
        productID: 'GTIN-001-SN-001',
        deviceID: 'DEV-TEMP-001',
        temperature: 25, // way above maxTemp=8
      });

    expect(res.status).toBe(200);
    expect(res.body.invalidated).toBe(true);
    expect(res.body.medicine.currentState).toBe('INVALIDATED');
    expect(res.body.violations).toHaveLength(1);
    expect(res.body.violations[0].type).toBe('TEMP_BREACH');
  });

  it('should reject unknown device (not in registry)', async () => {
    await createMedicine();
    await request(app)
      .put('/api/custody/transfer')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ productID: 'GTIN-001-SN-001', newOwnerOrg: 'LogiCorp' });

    const res = await request(app)
      .put('/api/telemetry/update')
      .set('Authorization', `Bearer ${logToken}`)
      .send({
        productID: 'GTIN-001-SN-001',
        deviceID: 'UNKNOWN-DEV',
        temperature: 5,
      });

    expect(res.status).toBe(404);
    expect(res.body.error).toContain('not found in gateway registry');
  });

  it('should reject telemetry update in non-DISTRIBUTION state', async () => {
    await createMedicine(); // MANUFACTURED state

    const res = await request(app)
      .put('/api/telemetry/update')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({
        productID: 'GTIN-001-SN-001',
        deviceID: 'DEV-TEMP-001',
        temperature: 5,
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('DISTRIBUTION');
  });

  it('should reject telemetry from SUSPENDED device', async () => {
    await registerAndActivateDevice(logToken, 'DEV-TEMP-001');
    await createMedicine();
    await request(app)
      .put('/api/custody/transfer')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ productID: 'GTIN-001-SN-001', newOwnerOrg: 'LogiCorp' });

    // Suspend the device
    await request(app)
      .put('/api/gateways/suspend')
      .set('Authorization', `Bearer ${logToken}`)
      .send({ deviceID: 'DEV-TEMP-001', reason: 'Maintenance' });

    const res = await request(app)
      .put('/api/telemetry/update')
      .set('Authorization', `Bearer ${logToken}`)
      .send({
        productID: 'GTIN-001-SN-001',
        deviceID: 'DEV-TEMP-001',
        temperature: 5,
      });

    expect(res.status).toBe(403);
    expect(res.body.error).toContain('not ACTIVE');
  });

  it('should reject telemetry from device with wrong ownerOrg', async () => {
    // Register device under PharmaCorp, but medicine transferred to LogiCorp
    await registerAndActivateDevice(mfgToken, 'DEV-TEMP-001');
    await createMedicine();
    await request(app)
      .put('/api/custody/transfer')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ productID: 'GTIN-001-SN-001', newOwnerOrg: 'LogiCorp' });

    const res = await request(app)
      .put('/api/telemetry/update')
      .set('Authorization', `Bearer ${logToken}`)
      .send({
        productID: 'GTIN-001-SN-001',
        deviceID: 'DEV-TEMP-001',
        temperature: 5,
      });

    expect(res.status).toBe(403);
    expect(res.body.error).toContain('does not match');
  });

  it('should reject telemetry from unregistered device', async () => {
    await createMedicine();
    await request(app)
      .put('/api/custody/transfer')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ productID: 'GTIN-001-SN-001', newOwnerOrg: 'LogiCorp' });

    // DEV-TEMP-001 is attached but not registered in device registry
    const res = await request(app)
      .put('/api/telemetry/update')
      .set('Authorization', `Bearer ${logToken}`)
      .send({
        productID: 'GTIN-001-SN-001',
        deviceID: 'DEV-TEMP-001',
        temperature: 5,
      });

    expect(res.status).toBe(404);
    expect(res.body.error).toContain('not found in gateway registry');
  });
});

// ════════════════════════════════════════════
// STEP 8b: Gateway Signature Verification on Telemetry
// ════════════════════════════════════════════
import {
  generateKeyPair,
  gatewaySign,
} from '../services/CryptoService';
import { KeyAlgorithm } from '../types';

describe('Gateway-signed telemetry', () => {
  let gatewayKP: ReturnType<typeof generateKeyPair>;

  async function setupGatewaySignedEnv() {
    // Generate gateway key pair
    gatewayKP = generateKeyPair(KeyAlgorithm.Ed25519);

    // Register gateway device with generated public key
    await request(app)
      .post('/api/gateways/register')
      .set('Authorization', `Bearer ${logToken}`)
      .send({
        deviceID: 'DEV-TEMP-001',
        deviceType: 'TEMPERATURE',
        publicKey: gatewayKP.publicKey,
        keyAlgorithm: 'Ed25519',
        calibrationDate: '2026-01-15T00:00:00.000Z',
      });
    await request(app)
      .put('/api/gateways/activate')
      .set('Authorization', `Bearer ${logToken}`)
      .send({ deviceID: 'DEV-TEMP-001' });

    // Create medicine and transfer to LogiCorp
    await createMedicine();
    await request(app)
      .put('/api/custody/transfer')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ productID: 'GTIN-001-SN-001', newOwnerOrg: 'LogiCorp' });
  }

  it('should accept valid gateway-signed telemetry', async () => {
    await setupGatewaySignedEnv();

    const payload = { deviceID: 'DEV-TEMP-001', humidity: 45, productID: 'GTIN-001-SN-001', temperature: 5 };
    const { signedPayload, gatewaySignature } = gatewaySign(payload, gatewayKP.privateKey, KeyAlgorithm.Ed25519);

    const res = await request(app)
      .put('/api/telemetry/update')
      .set('Authorization', `Bearer ${logToken}`)
      .send({
        productID: 'GTIN-001-SN-001',
        deviceID: 'DEV-TEMP-001',
        temperature: 5,
        humidity: 45,
        signedPayload,
        gatewaySignature,
        gatewayAlgorithm: 'Ed25519',
        sequenceNumber: 1,
      });

    expect(res.status).toBe(200);
    expect(res.body.signatureVerified).toBe(true);
    expect(res.body.invalidated).toBe(false);
  });

  it('should enforce anti-replay (reject duplicate sequenceNumber)', async () => {
    await setupGatewaySignedEnv();

    const payload = { deviceID: 'DEV-TEMP-001', humidity: 45, productID: 'GTIN-001-SN-001', temperature: 5 };
    const { signedPayload, gatewaySignature } = gatewaySign(payload, gatewayKP.privateKey, KeyAlgorithm.Ed25519);

    // First submission — seq 1
    await request(app)
      .put('/api/telemetry/update')
      .set('Authorization', `Bearer ${logToken}`)
      .send({
        productID: 'GTIN-001-SN-001',
        deviceID: 'DEV-TEMP-001',
        temperature: 5,
        humidity: 45,
        signedPayload,
        gatewaySignature,
        gatewayAlgorithm: 'Ed25519',
        sequenceNumber: 1,
      });

    // Replay same sequence number — should be rejected
    const res = await request(app)
      .put('/api/telemetry/update')
      .set('Authorization', `Bearer ${logToken}`)
      .send({
        productID: 'GTIN-001-SN-001',
        deviceID: 'DEV-TEMP-001',
        temperature: 5,
        humidity: 45,
        signedPayload,
        gatewaySignature,
        gatewayAlgorithm: 'Ed25519',
        sequenceNumber: 1,
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('sequence');
  });

  it('should accept increasing sequence numbers', async () => {
    await setupGatewaySignedEnv();

    for (let seq = 1; seq <= 3; seq++) {
      const payload = { deviceID: 'DEV-TEMP-001', humidity: 45, productID: 'GTIN-001-SN-001', temperature: 5 };
      const { signedPayload, gatewaySignature } = gatewaySign(payload, gatewayKP.privateKey, KeyAlgorithm.Ed25519);

      const res = await request(app)
        .put('/api/telemetry/update')
        .set('Authorization', `Bearer ${logToken}`)
        .send({
          productID: 'GTIN-001-SN-001',
          deviceID: 'DEV-TEMP-001',
          temperature: 5,
          humidity: 45,
          signedPayload,
          gatewaySignature,
          gatewayAlgorithm: 'Ed25519',
          sequenceNumber: seq,
        });

      expect(res.status).toBe(200);
      expect(res.body.signatureVerified).toBe(true);
    }
  });

  it('should reject tampered gateway signature', async () => {
    await setupGatewaySignedEnv();

    const payload = { deviceID: 'DEV-TEMP-001', humidity: 45, productID: 'GTIN-001-SN-001', temperature: 5 };
    const { signedPayload, gatewaySignature } = gatewaySign(payload, gatewayKP.privateKey, KeyAlgorithm.Ed25519);

    const res = await request(app)
      .put('/api/telemetry/update')
      .set('Authorization', `Bearer ${logToken}`)
      .send({
        productID: 'GTIN-001-SN-001',
        deviceID: 'DEV-TEMP-001',
        temperature: 5,
        humidity: 45,
        signedPayload,
        gatewaySignature: gatewaySignature.slice(0, -4) + 'XXXX',
        gatewayAlgorithm: 'Ed25519',
        sequenceNumber: 1,
      });

    expect(res.status).toBe(403);
    expect(res.body.error).toContain('signature verification failed');
  });

  it('should reject mismatched algorithm', async () => {
    await setupGatewaySignedEnv();

    const payload = { deviceID: 'DEV-TEMP-001', humidity: 45, productID: 'GTIN-001-SN-001', temperature: 5 };
    const { signedPayload, gatewaySignature } = gatewaySign(payload, gatewayKP.privateKey, KeyAlgorithm.Ed25519);

    const res = await request(app)
      .put('/api/telemetry/update')
      .set('Authorization', `Bearer ${logToken}`)
      .send({
        productID: 'GTIN-001-SN-001',
        deviceID: 'DEV-TEMP-001',
        temperature: 5,
        humidity: 45,
        signedPayload,
        gatewaySignature,
        gatewayAlgorithm: 'ECDSA-P256', // gateway registered as Ed25519
        sequenceNumber: 1,
      });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('Algorithm mismatch');
  });

  it('should still accept unsigned telemetry (backward compat)', async () => {
    await registerAndActivateDevice(logToken, 'DEV-TEMP-001');
    await createMedicine();
    await request(app)
      .put('/api/custody/transfer')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ productID: 'GTIN-001-SN-001', newOwnerOrg: 'LogiCorp' });

    const res = await request(app)
      .put('/api/telemetry/update')
      .set('Authorization', `Bearer ${logToken}`)
      .send({
        productID: 'GTIN-001-SN-001',
        deviceID: 'DEV-TEMP-001',
        temperature: 5,
      });

    expect(res.status).toBe(200);
    expect(res.body.signatureVerified).toBeUndefined();
  });
});

// ════════════════════════════════════════════
// STEP 9: ReceiveAtPharmacy
// ════════════════════════════════════════════
describe('PUT /api/custody/receive-at-pharmacy', () => {
  it('WAREHOUSE → PHARMACY', async () => {
    // Setup: MANUFACTURED → DISTRIBUTION → WAREHOUSE
    await createMedicine();
    await request(app)
      .put('/api/custody/transfer')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ productID: 'GTIN-001-SN-001', newOwnerOrg: 'LogiCorp' });
    await request(app)
      .put('/api/custody/transfer')
      .set('Authorization', `Bearer ${logToken}`)
      .send({ productID: 'GTIN-001-SN-001', newOwnerOrg: 'WarehouseCo' });

    const res = await request(app)
      .put('/api/custody/receive-at-pharmacy')
      .set('Authorization', `Bearer ${pharmaToken}`)
      .send({ productID: 'GTIN-001-SN-001', location: { lat: 48.8534, lng: 2.3488, label: 'Pharmacy-Main' } });

    expect(res.status).toBe(200);
    expect(res.body.medicine.currentState).toBe('PHARMACY');
    expect(res.body.medicine.currentOwnerOrg).toBe('PharmacyOne');
  });

  it('should reject from DISTRIBUTION state', async () => {
    await createMedicine();
    await request(app)
      .put('/api/custody/transfer')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ productID: 'GTIN-001-SN-001', newOwnerOrg: 'LogiCorp' });

    const res = await request(app)
      .put('/api/custody/receive-at-pharmacy')
      .set('Authorization', `Bearer ${pharmaToken}`)
      .send({ productID: 'GTIN-001-SN-001' });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('Invalid state transition');
  });
});

// ════════════════════════════════════════════
// STEP 10: DeliverToPatient
// ════════════════════════════════════════════
describe('PUT /api/custody/deliver-to-patient', () => {
  it('PHARMACY → PATIENT (terminal)', async () => {
    // Full lifecycle: MFG → DIST → WAREHOUSE → PHARMACY
    await createMedicine();
    await request(app)
      .put('/api/custody/transfer')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ productID: 'GTIN-001-SN-001', newOwnerOrg: 'LogiCorp' });
    await request(app)
      .put('/api/custody/transfer')
      .set('Authorization', `Bearer ${logToken}`)
      .send({ productID: 'GTIN-001-SN-001', newOwnerOrg: 'WarehouseCo' });
    await request(app)
      .put('/api/custody/receive-at-pharmacy')
      .set('Authorization', `Bearer ${pharmaToken}`)
      .send({ productID: 'GTIN-001-SN-001' });

    const res = await request(app)
      .put('/api/custody/deliver-to-patient')
      .set('Authorization', `Bearer ${pharmaToken}`)
      .send({ productID: 'GTIN-001-SN-001' });

    expect(res.status).toBe(200);
    expect(res.body.medicine.currentState).toBe('PATIENT');
    expect(res.body.message).toContain('terminal');
  });

  it('should reject delivery from non-PHARMACY state', async () => {
    await createMedicine();

    const res = await request(app)
      .put('/api/custody/deliver-to-patient')
      .set('Authorization', `Bearer ${pharmaToken}`)
      .send({ productID: 'GTIN-001-SN-001' });

    expect(res.status).toBe(403); // Not the owner (PharmaCorp is mfg owner)
  });
});

// ════════════════════════════════════════════
// STEP 10b: GetCustodyByProduct
// ════════════════════════════════════════════
describe('GET /api/custody/:productID', () => {
  it('should return public minimal custody status without authentication', async () => {
    await createMedicine();

    const res = await request(app)
      .get('/api/custody/GTIN-001-SN-001');

    expect(res.status).toBe(200);
    expect(res.body.productID).toBe('GTIN-001-SN-001');
    expect(res.body.currentOwnerOrg).toBe('PharmaCorp');
    expect(res.body.currentState).toBe('MANUFACTURED');
    expect(res.body.destinationOrg).toBeUndefined();
    expect(res.body.location).toBeUndefined();
    expect(res.body.latestCustody).toBeUndefined();
    expect(res.body.custodyChain).toBeUndefined();
  });

  it('should return 404 for unknown product', async () => {
    await createMedicine();

    const res = await request(app)
      .get('/api/custody/NONEXISTENT');

    expect(res.status).toBe(404);
  });
});

// ════════════════════════════════════════════
// STEP 10c: DispenseProduct
// ════════════════════════════════════════════
describe('POST /api/custody/dispense', () => {
  it('should update custody upon dispensation (PHARMACY → PATIENT)', async () => {
    await moveToPharmacy();

    const res = await request(app)
      .post('/api/custody/dispense')
      .set('Authorization', `Bearer ${pharmaToken}`)
      .send({ productID: 'GTIN-001-SN-001' });

    expect(res.status).toBe(200);
    expect(res.body.medicine.currentState).toBe('PATIENT');
    expect(res.body.message).toContain('terminal');

    const audit = await AuditLog.findOne({ productID: 'GTIN-001-SN-001', action: 'DispenseProduct' });
    expect(audit).toBeTruthy();
  });

  it('should reject non-PHARMACY role', async () => {
    await moveToPharmacy();

    const res = await request(app)
      .post('/api/custody/dispense')
      .set('Authorization', `Bearer ${logToken}`)
      .send({ productID: 'GTIN-001-SN-001' });

    expect(res.status).toBe(403);
  });
});

// ════════════════════════════════════════════
// STEP 11: Invalidate
// ════════════════════════════════════════════
describe('PUT /api/recall/invalidate', () => {
  it('should invalidate a single pack (REGULATOR)', async () => {
    await createMedicine();

    const res = await request(app)
      .put('/api/recall/invalidate')
      .set('Authorization', `Bearer ${regToken}`)
      .send({
        productID: 'GTIN-001-SN-001',
        reason: 'Quality failure detected',
      });

    expect(res.status).toBe(200);
    expect(res.body.medicine.currentState).toBe('INVALIDATED');
  });

  it('should reject invalidation of already terminal pack', async () => {
    await createMedicine();
    await request(app)
      .put('/api/recall/invalidate')
      .set('Authorization', `Bearer ${regToken}`)
      .send({ productID: 'GTIN-001-SN-001', reason: 'First' });

    const res = await request(app)
      .put('/api/recall/invalidate')
      .set('Authorization', `Bearer ${regToken}`)
      .send({ productID: 'GTIN-001-SN-001', reason: 'Again' });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('terminal');
  });

  it('should reject LOGISTICS role', async () => {
    await createMedicine();

    const res = await request(app)
      .put('/api/recall/invalidate')
      .set('Authorization', `Bearer ${logToken}`)
      .send({ productID: 'GTIN-001-SN-001', reason: 'Nope' });

    expect(res.status).toBe(403);
  });
});

// ════════════════════════════════════════════
// STEP 12: IssueRecall (batch)
// ════════════════════════════════════════════
describe('PUT /api/recall/batch', () => {
  it('should recall all active packs in a batch', async () => {
    // Create 3 packs in same batch
    for (let i = 1; i <= 3; i++) {
      await request(app)
        .post('/api/medicine/init')
        .set('Authorization', `Bearer ${mfgToken}`)
        .send({
          productID: `BATCH-RCL-${i}`,
          batchID: 'BATCH-RECALL',
          name: 'Drug-Y',
          expiryDate: '2027-12-31T00:00:00.000Z',
          constraints: { minTemp: 2, maxTemp: 8, minHumidity: 30, maxHumidity: 60 },
        });
    }

    const res = await request(app)
      .put('/api/recall/batch')
      .set('Authorization', `Bearer ${regToken}`)
      .send({ batchID: 'BATCH-RECALL', reason: 'Contamination found' });

    expect(res.status).toBe(200);
    expect(res.body.affectedPacks).toHaveLength(3);

    // Verify all are INVALIDATED
    for (let i = 1; i <= 3; i++) {
      const med = await MedicinePack.findOne({ productID: `BATCH-RCL-${i}` });
      expect(med?.currentState).toBe('INVALIDATED');
    }
  });

  it('should skip already terminal packs', async () => {
    // Create 2 packs, invalidate 1 first
    for (let i = 1; i <= 2; i++) {
      await request(app)
        .post('/api/medicine/init')
        .set('Authorization', `Bearer ${mfgToken}`)
        .send({
          productID: `BATCH-MIX-${i}`,
          batchID: 'BATCH-MIX',
          name: 'Drug-Z',
          expiryDate: '2027-12-31T00:00:00.000Z',
          constraints: { minTemp: 2, maxTemp: 8, minHumidity: 30, maxHumidity: 60 },
        });
    }

    // Invalidate first one
    await request(app)
      .put('/api/recall/invalidate')
      .set('Authorization', `Bearer ${regToken}`)
      .send({ productID: 'BATCH-MIX-1', reason: 'Individual recall' });

    // Batch recall
    const res = await request(app)
      .put('/api/recall/batch')
      .set('Authorization', `Bearer ${regToken}`)
      .send({ batchID: 'BATCH-MIX', reason: 'Full batch recall' });

    expect(res.status).toBe(200);
    expect(res.body.affectedPacks).toHaveLength(1); // Only the active one
    expect(res.body.affectedPacks[0].productID).toBe('BATCH-MIX-2');
  });
});

// ════════════════════════════════════════════
// STEP 13: QueryProvenance
// ════════════════════════════════════════════
describe('GET /api/query/provenance/:productID', () => {
  it('should return full provenance with valid hash chain', async () => {
    // Full lifecycle
    await createMedicine();
    await request(app)
      .put('/api/custody/transfer')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ productID: 'GTIN-001-SN-001', newOwnerOrg: 'LogiCorp' });
    await request(app)
      .put('/api/custody/transfer')
      .set('Authorization', `Bearer ${logToken}`)
      .send({ productID: 'GTIN-001-SN-001', newOwnerOrg: 'WarehouseCo' });
    await request(app)
      .put('/api/custody/receive-at-pharmacy')
      .set('Authorization', `Bearer ${pharmaToken}`)
      .send({ productID: 'GTIN-001-SN-001' });
    await request(app)
      .put('/api/custody/deliver-to-patient')
      .set('Authorization', `Bearer ${pharmaToken}`)
      .send({ productID: 'GTIN-001-SN-001' });

    const res = await request(app)
      .get('/api/query/provenance/GTIN-001-SN-001')
      .set('Authorization', `Bearer ${regToken}`);

    expect(res.status).toBe(200);
    expect(res.body.medicine.currentState).toBe('PATIENT');
    expect(res.body.auditTrail.length).toBeGreaterThanOrEqual(5);
    expect(res.body.chainIntegrity.valid).toBe(true);
  });

  it('should return 404 for unknown product', async () => {
    const res = await request(app)
      .get('/api/query/provenance/NONEXISTENT')
      .set('Authorization', `Bearer ${regToken}`);

    expect(res.status).toBe(404);
  });

  it('org-scoped: owner and regulator can query', async () => {
    await createMedicine(); // owned by PharmaCorp (MFG)

    // MFG (PharmaCorp) is in custody chain — allowed
    const mfgRes = await request(app)
      .get('/api/query/provenance/GTIN-001-SN-001')
      .set('Authorization', `Bearer ${mfgToken}`);
    expect(mfgRes.status).toBe(200);

    // Regulator can query anything
    const regRes = await request(app)
      .get('/api/query/provenance/GTIN-001-SN-001')
      .set('Authorization', `Bearer ${regToken}`);
    expect(regRes.status).toBe(200);

    // LogiCorp is NOT in custody chain — rejected (H12)
    const logRes = await request(app)
      .get('/api/query/provenance/GTIN-001-SN-001')
      .set('Authorization', `Bearer ${logToken}`);
    expect(logRes.status).toBe(403);
  });
});

// ════════════════════════════════════════════
// STEP 14: Device Management
// ════════════════════════════════════════════

const testDevicePayload = {
  deviceID: 'DEV-TEST-001',
  deviceType: 'TEMPERATURE',
  publicKey: 'MCowBQYDK2VwAyEATestPublicKeyBase64EncodedHere1234567890abcdef',
  keyAlgorithm: 'Ed25519',
  calibrationDate: '2026-01-15T00:00:00.000Z',
  metadata: { model: 'TempSensor-v3', firmware: '2.1.0', location: 'Warehouse A' },
};

describe('POST /api/gateways/register', () => {
  it('should register a new device (MANUFACTURER)', async () => {
    const res = await request(app)
      .post('/api/gateways/register')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send(testDevicePayload);

    expect(res.status).toBe(201);
    expect(res.body.device.deviceID).toBe('DEV-TEST-001');
    expect(res.body.device.ownerOrg).toBe('PharmaCorp');
    expect(res.body.device.status).toBe('REGISTERED');
    expect(res.body.device.keyAlgorithm).toBe('Ed25519');
    expect(res.body.device.publicKey).toBe(testDevicePayload.publicKey);
  });

  it('should register a device (LOGISTICS)', async () => {
    const res = await request(app)
      .post('/api/gateways/register')
      .set('Authorization', `Bearer ${logToken}`)
      .send({ ...testDevicePayload, deviceID: 'DEV-LOG-001' });

    expect(res.status).toBe(201);
    expect(res.body.device.ownerOrg).toBe('LogiCorp');
  });

  it('should reject duplicate deviceID', async () => {
    await request(app)
      .post('/api/gateways/register')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send(testDevicePayload);

    const res = await request(app)
      .post('/api/gateways/register')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send(testDevicePayload);

    expect(res.status).toBe(409);
  });

  it('should reject PHARMACY role', async () => {
    const res = await request(app)
      .post('/api/gateways/register')
      .set('Authorization', `Bearer ${pharmaToken}`)
      .send(testDevicePayload);

    expect(res.status).toBe(403);
  });

  it('should reject missing auth', async () => {
    const res = await request(app).post('/api/gateways/register').send(testDevicePayload);
    expect(res.status).toBe(401);
  });

  it('should reject invalid device type', async () => {
    const res = await request(app)
      .post('/api/gateways/register')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ ...testDevicePayload, deviceType: 'INVALID' });

    expect(res.status).toBe(400);
  });
});

// ════════════════════════════════════════════
// STEP 15: Device Lifecycle (REGISTERED → ACTIVE → SUSPENDED → REVOKED)
// ════════════════════════════════════════════
describe('Gateway Lifecycle', () => {
  async function registerTestDevice(token = mfgToken, id = 'DEV-TEST-001') {
    return request(app)
      .post('/api/gateways/register')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...testDevicePayload, deviceID: id });
  }

  it('REGISTERED → ACTIVE', async () => {
    await registerTestDevice();

    const res = await request(app)
      .put('/api/gateways/activate')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ deviceID: 'DEV-TEST-001' });

    expect(res.status).toBe(200);
    expect(res.body.device.status).toBe('ACTIVE');
  });

  it('ACTIVE → SUSPENDED', async () => {
    await registerTestDevice();
    await request(app)
      .put('/api/gateways/activate')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ deviceID: 'DEV-TEST-001' });

    const res = await request(app)
      .put('/api/gateways/suspend')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ deviceID: 'DEV-TEST-001', reason: 'Calibration required' });

    expect(res.status).toBe(200);
    expect(res.body.device.status).toBe('SUSPENDED');
    expect(res.body.device.suspendedReason).toBe('Calibration required');
  });

  it('SUSPENDED → ACTIVE (reactivate)', async () => {
    await registerTestDevice();
    await request(app)
      .put('/api/gateways/activate')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ deviceID: 'DEV-TEST-001' });
    await request(app)
      .put('/api/gateways/suspend')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ deviceID: 'DEV-TEST-001', reason: 'Maintenance' });

    const res = await request(app)
      .put('/api/gateways/activate')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ deviceID: 'DEV-TEST-001' });

    expect(res.status).toBe(200);
    expect(res.body.device.status).toBe('ACTIVE');
  });

  it('ACTIVE → REVOKED', async () => {
    await registerTestDevice();
    await request(app)
      .put('/api/gateways/activate')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ deviceID: 'DEV-TEST-001' });

    const res = await request(app)
      .put('/api/gateways/revoke')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ deviceID: 'DEV-TEST-001', reason: 'Compromised' });

    expect(res.status).toBe(200);
    expect(res.body.device.status).toBe('REVOKED');
    expect(res.body.device.revokedReason).toBe('Compromised');
  });

  it('SUSPENDED → REVOKED', async () => {
    await registerTestDevice();
    await request(app)
      .put('/api/gateways/activate')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ deviceID: 'DEV-TEST-001' });
    await request(app)
      .put('/api/gateways/suspend')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ deviceID: 'DEV-TEST-001', reason: 'Investigation' });

    const res = await request(app)
      .put('/api/gateways/revoke')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ deviceID: 'DEV-TEST-001', reason: 'Key leaked' });

    expect(res.status).toBe(200);
    expect(res.body.device.status).toBe('REVOKED');
  });

  it('cannot activate a REVOKED device', async () => {
    await registerTestDevice();
    await request(app)
      .put('/api/gateways/activate')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ deviceID: 'DEV-TEST-001' });
    await request(app)
      .put('/api/gateways/revoke')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ deviceID: 'DEV-TEST-001', reason: 'Compromised' });

    const res = await request(app)
      .put('/api/gateways/activate')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ deviceID: 'DEV-TEST-001' });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('REVOKED');
  });

  it('cannot revoke an already REVOKED device', async () => {
    await registerTestDevice();
    await request(app)
      .put('/api/gateways/revoke')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ deviceID: 'DEV-TEST-001', reason: 'First revoke' });

    const res = await request(app)
      .put('/api/gateways/revoke')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ deviceID: 'DEV-TEST-001', reason: 'Second revoke' });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('already revoked');
  });

  it('REGULATOR can suspend any device', async () => {
    await registerTestDevice();
    await request(app)
      .put('/api/gateways/activate')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ deviceID: 'DEV-TEST-001' });

    const res = await request(app)
      .put('/api/gateways/suspend')
      .set('Authorization', `Bearer ${regToken}`)
      .send({ deviceID: 'DEV-TEST-001', reason: 'Regulatory investigation' });

    expect(res.status).toBe(200);
    expect(res.body.device.status).toBe('SUSPENDED');
  });

  it('should reject cross-org device management', async () => {
    await registerTestDevice(mfgToken, 'DEV-MFG-ONLY');

    const res = await request(app)
      .put('/api/gateways/activate')
      .set('Authorization', `Bearer ${logToken}`)
      .send({ deviceID: 'DEV-MFG-ONLY' });

    expect(res.status).toBe(403);
  });
});

// ════════════════════════════════════════════
// STEP 16: Device Key Rotation
// ════════════════════════════════════════════
describe('PUT /api/gateways/rotate-key', () => {
  it('should rotate device key', async () => {
    await request(app)
      .post('/api/gateways/register')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send(testDevicePayload);

    const newPubKey = 'MCowBQYDK2VwAyEANewKeyAfterRotation1234567890abcdefghijklm';
    const res = await request(app)
      .put('/api/gateways/rotate-key')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ deviceID: 'DEV-TEST-001', newPublicKey: newPubKey, keyAlgorithm: 'Ed25519' });

    expect(res.status).toBe(200);
    expect(res.body.device.publicKey).toBe(newPubKey);
  });

  it('should reject key rotation for revoked device', async () => {
    await request(app)
      .post('/api/gateways/register')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send(testDevicePayload);
    await request(app)
      .put('/api/gateways/revoke')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ deviceID: 'DEV-TEST-001', reason: 'Compromised' });

    const res = await request(app)
      .put('/api/gateways/rotate-key')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send({ deviceID: 'DEV-TEST-001', newPublicKey: 'newkey', keyAlgorithm: 'Ed25519' });

    expect(res.status).toBe(400);
    expect(res.body.error).toContain('revoked');
  });
});

// ════════════════════════════════════════════
// STEP 17: Device Listing & Get
// ════════════════════════════════════════════
describe('GET /api/gateways', () => {
  it('should list own org devices (MANUFACTURER)', async () => {
    await request(app)
      .post('/api/gateways/register')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send(testDevicePayload);
    await request(app)
      .post('/api/gateways/register')
      .set('Authorization', `Bearer ${logToken}`)
      .send({ ...testDevicePayload, deviceID: 'DEV-LOG-001' });

    const res = await request(app)
      .get('/api/gateways')
      .set('Authorization', `Bearer ${mfgToken}`);

    expect(res.status).toBe(200);
    expect(res.body.devices).toHaveLength(1);
    expect(res.body.devices[0].ownerOrg).toBe('PharmaCorp');
  });

  it('REGULATOR sees all devices', async () => {
    await request(app)
      .post('/api/gateways/register')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send(testDevicePayload);
    await request(app)
      .post('/api/gateways/register')
      .set('Authorization', `Bearer ${logToken}`)
      .send({ ...testDevicePayload, deviceID: 'DEV-LOG-001' });

    const res = await request(app)
      .get('/api/gateways')
      .set('Authorization', `Bearer ${regToken}`);

    expect(res.status).toBe(200);
    expect(res.body.devices).toHaveLength(2);
  });

  it('should get a single device by ID', async () => {
    await request(app)
      .post('/api/gateways/register')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send(testDevicePayload);

    const res = await request(app)
      .get('/api/gateways/DEV-TEST-001')
      .set('Authorization', `Bearer ${mfgToken}`);

    expect(res.status).toBe(200);
    expect(res.body.device.deviceID).toBe('DEV-TEST-001');
  });

  it('should reject cross-org device access', async () => {
    await request(app)
      .post('/api/gateways/register')
      .set('Authorization', `Bearer ${mfgToken}`)
      .send(testDevicePayload);

    const res = await request(app)
      .get('/api/gateways/DEV-TEST-001')
      .set('Authorization', `Bearer ${logToken}`);

    expect(res.status).toBe(403);
  });

  it('PHARMACY cannot list devices', async () => {
    const res = await request(app)
      .get('/api/gateways')
      .set('Authorization', `Bearer ${pharmaToken}`);

    expect(res.status).toBe(403);
  });
});
