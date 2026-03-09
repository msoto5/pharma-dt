import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { AuditService } from '../services/AuditService';
import { AuditLog } from '../models';

let mongoServer: MongoMemoryServer;

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

afterEach(async () => {
  await AuditLog.deleteMany({});
});

describe('AuditService', () => {
  const baseEntry = {
    productID: 'GTIN-001-SN-001',
    action: 'InitMedicine',
    performedBy: 'user-001',
    organizationName: 'PharmaCorp',
    previousState: 'NONE',
    newState: 'MANUFACTURED',
  };

  describe('append', () => {
    it('should create an audit log with genesis hash', async () => {
      const log = await AuditService.append(baseEntry);

      expect(log.productID).toBe('GTIN-001-SN-001');
      expect(log.previousHash).toBe('0'.repeat(64));
      expect(log.currentHash).toHaveLength(64);
      expect(log.action).toBe('InitMedicine');
    });

    it('should chain hashes for subsequent entries', async () => {
      const first = await AuditService.append(baseEntry);

      const second = await AuditService.append({
        ...baseEntry,
        action: 'TransferCustody',
        previousState: 'MANUFACTURED',
        newState: 'DISTRIBUTION',
      });

      expect(second.previousHash).toBe(first.currentHash);
      expect(second.currentHash).not.toBe(first.currentHash);
    });
  });

  describe('getTrail', () => {
    it('should return audit trail in chronological order', async () => {
      await AuditService.append(baseEntry);
      await AuditService.append({
        ...baseEntry,
        action: 'TransferCustody',
        previousState: 'MANUFACTURED',
        newState: 'DISTRIBUTION',
      });
      await AuditService.append({
        ...baseEntry,
        action: 'TransferCustody',
        previousState: 'DISTRIBUTION',
        newState: 'WAREHOUSE',
      });

      const trail = await AuditService.getTrail('GTIN-001-SN-001');
      expect(trail).toHaveLength(3);
      expect(trail[0].action).toBe('InitMedicine');
      expect(trail[1].action).toBe('TransferCustody');
      expect(trail[2].newState).toBe('WAREHOUSE');
    });
  });

  describe('verifyChain', () => {
    it('should verify a valid chain', async () => {
      await AuditService.append(baseEntry);
      await AuditService.append({
        ...baseEntry,
        action: 'TransferCustody',
        previousState: 'MANUFACTURED',
        newState: 'DISTRIBUTION',
      });

      const result = await AuditService.verifyChain('GTIN-001-SN-001');
      expect(result.valid).toBe(true);
    });

    it('should detect tampering', async () => {
      await AuditService.append(baseEntry);
      await AuditService.append({
        ...baseEntry,
        action: 'TransferCustody',
        previousState: 'MANUFACTURED',
        newState: 'DISTRIBUTION',
      });

      // Tamper with the first entry
      const trail = await AuditLog.find({ productID: 'GTIN-001-SN-001' }).sort({ timestamp: 1 });
      await AuditLog.updateOne(
        { _id: trail[0]._id },
        { $set: { action: 'TAMPERED' } }
      );

      const result = await AuditService.verifyChain('GTIN-001-SN-001');
      expect(result.valid).toBe(false);
      expect(result.brokenAt).toBe(0);
    });

    it('should return valid for empty trail', async () => {
      const result = await AuditService.verifyChain('NON-EXISTENT');
      expect(result.valid).toBe(true);
    });
  });
});
