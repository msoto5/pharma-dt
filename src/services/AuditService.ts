import crypto from 'crypto';
import { AuditLog, IAuditLog } from '../models/AuditLog';
import { config } from '../config';

export interface AuditEntry {
  productID: string;
  action: string;
  performedBy: string;
  organizationName: string;
  previousState: string;
  newState: string;
  payload?: Record<string, unknown>;
}

export class AuditService {
  /**
   * M12 — Compute HMAC-SHA-256 hash over the audit entry data + previous hash.
   * Uses a server-side HMAC key to ensure chain integrity cannot be forged.
   */
  static computeHash(entry: AuditEntry, previousHash: string, timestamp: Date): string {
    const data = JSON.stringify({
      productID: entry.productID,
      action: entry.action,
      performedBy: entry.performedBy,
      organizationName: entry.organizationName,
      previousState: entry.previousState,
      newState: entry.newState,
      payload: entry.payload || {},
      timestamp: timestamp.toISOString(),
      previousHash,
    });

    return crypto.createHmac('sha256', config.auditHmacKey).update(data).digest('hex');
  }

  /**
   * Append audit log entry with SHA-256 hash chain.
   * Retrieves the last audit entry for the given productID to maintain the chain.
   */
  static async append(entry: AuditEntry): Promise<IAuditLog> {
    // Get the last audit log for this product to chain the hash
    const lastLog = await AuditLog.findOne({ productID: entry.productID })
      .sort({ timestamp: -1 })
      .lean();

    const previousHash = lastLog ? lastLog.currentHash : '0'.repeat(64); // Genesis hash
    const timestamp = new Date();
    const currentHash = AuditService.computeHash(entry, previousHash, timestamp);

    const auditLog = await AuditLog.create({
      ...entry,
      payload: entry.payload || {},
      timestamp,
      previousHash,
      currentHash,
    });

    return auditLog;
  }

  /**
   * Retrieve the full audit trail for a product, ordered by timestamp.
   */
  static async getTrail(productID: string) {
    return AuditLog.find({ productID }).sort({ timestamp: 1 }).lean();
  }

  /**
   * Verify the integrity of the hash chain for a product.
   * Returns true if the chain is intact, false if tampered.
   */
  static async verifyChain(productID: string): Promise<{ valid: boolean; brokenAt?: number }> {
    const trail = await AuditService.getTrail(productID);

    if (trail.length === 0) {
      return { valid: true };
    }

    for (let i = 0; i < trail.length; i++) {
      const entry = trail[i];

      // Check previous hash linkage
      if (i === 0) {
        if (entry.previousHash !== '0'.repeat(64)) {
          return { valid: false, brokenAt: i };
        }
      } else {
        if (entry.previousHash !== trail[i - 1].currentHash) {
          return { valid: false, brokenAt: i };
        }
      }

      // Recompute and verify current hash
      const expectedHash = AuditService.computeHash(
        {
          productID: entry.productID,
          action: entry.action,
          performedBy: entry.performedBy,
          organizationName: entry.organizationName,
          previousState: entry.previousState,
          newState: entry.newState,
          payload: entry.payload as Record<string, unknown>,
        },
        entry.previousHash,
        entry.timestamp
      );

      if (entry.currentHash !== expectedHash) {
        return { valid: false, brokenAt: i };
      }
    }

    return { valid: true };
  }
}
