import { Request, Response } from 'express';
import { MedicinePack } from '../models';
import { State, Action } from '../types';
import { initMedicineSchema } from '../validators/medicineSchemas';
import { AuditService } from '../services/AuditService';

/**
 * POST /api/medicine/init
 * Roles: MANUFACTURER
 * Creates a new medicine pack digital twin in MANUFACTURED state.
 */
export async function initMedicine(req: Request, res: Response): Promise<void> {
  try {
    const parsed = initMedicineSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const data = parsed.data;
    const user = req.user!;

    // Check for duplicate productID
    const existing = await MedicinePack.findOne({ productID: data.productID });
    if (existing) {
      res.status(409).json({ error: `Medicine pack ${data.productID} already exists` });
      return;
    }

    // Create the digital twin
    const medicine = await MedicinePack.create({
      productID: data.productID,
      batchID: data.batchID,
      name: data.name,
      currentOwnerOrg: user.organizationName,
      custodyChain: [
        {
          ownerOrg: user.organizationName,
          timestamp: new Date(),
          action: Action.MANUFACTURED,
        },
      ],
      location: data.location || null,
      currentState: State.MANUFACTURED,
      creationTimestamp: new Date(),
      expiryDate: new Date(data.expiryDate),
      attachedDeviceIDs: data.attachedDeviceIDs,
      constraints: data.constraints,
      violations: [],
      passport: data.passport,
    });

    // Audit log
    await AuditService.append({
      productID: data.productID,
      action: 'InitMedicine',
      performedBy: user.id,
      organizationName: user.organizationName,
      previousState: 'NONE',
      newState: State.MANUFACTURED,
      payload: { batchID: data.batchID, name: data.name, location: data.location || null },
    });

    res.status(201).json({
      message: 'Medicine pack created successfully',
      medicine,
    });
  } catch (error) {
    console.error('InitMedicine error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}
