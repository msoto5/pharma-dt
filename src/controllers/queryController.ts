import { Request, Response } from 'express';
import { MedicinePack } from '../models';
import { AuditService } from '../services/AuditService';
import { Role } from '../types';

/**
 * GET /api/query/provenance/:productID
 * Roles: ALL (any authenticated user)
 * Returns the full audit trail + medicine current state + hash chain verification.
 * H12 — Non-REGULATOR users can only query items where their org is in the custody chain.
 */
export async function queryProvenance(req: Request, res: Response): Promise<void> {
  try {
    const { productID } = req.params;
    const user = req.user!;

    if (!productID) {
      res.status(400).json({ error: 'productID parameter required' });
      return;
    }

    const medicine = await MedicinePack.findOne({ productID }).lean();
    if (!medicine) {
      res.status(404).json({ error: `Medicine pack ${productID} not found` });
      return;
    }

    // H12 — Org-scoped provenance access
    if (user.role !== Role.REGULATOR) {
      const orgInChain = medicine.custodyChain.some(
        (entry: any) => entry.ownerOrg === user.organizationName
      );
      const isCurrentOwner = medicine.currentOwnerOrg === user.organizationName;
      if (!orgInChain && !isCurrentOwner) {
        res.status(403).json({ error: 'Access denied: your organization is not part of this supply chain' });
        return;
      }
    }

    // Get full audit trail
    const auditTrail = await AuditService.getTrail(productID);

    // Verify chain integrity
    const chainVerification = await AuditService.verifyChain(productID);

    res.json({
      medicine,
      auditTrail,
      chainIntegrity: chainVerification,
    });
  } catch (error) {
    console.error('QueryProvenance error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}
