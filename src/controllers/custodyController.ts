import { Request, Response } from 'express';
import { MedicinePack, Participant } from '../models';
import { State, Action } from '../types';
import { StateMachine } from '../services/StateMachine';
import { AuditService } from '../services/AuditService';
import {
  transferCustodySchema,
  receiveAtPharmacySchema,
  deliverToPatientSchema,
  getCustodyByProductSchema,
  dispenseProductSchema,
} from '../validators/custodySchemas';

async function completeDispensation(
  req: Request,
  res: Response,
  productID: string,
  auditAction: string,
  successMessage: string,
): Promise<void> {
  const user = req.user!;

  const medicine = await MedicinePack.findOne({ productID });
  if (!medicine) {
    res.status(404).json({ error: `Medicine pack ${productID} not found` });
    return;
  }

  // Must be current owner (pharmacy)
  if (medicine.currentOwnerOrg !== user.organizationName) {
    res.status(403).json({
      error: 'Only the current pharmacy owner can deliver to patient',
    });
    return;
  }

  const previousState = medicine.currentState;
  try {
    StateMachine.transition(previousState, State.PATIENT);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
    return;
  }

  // M8 — Atomic update
  const updated = await MedicinePack.findOneAndUpdate(
    { productID, currentState: previousState, currentOwnerOrg: user.organizationName },
    {
      $set: { currentState: State.PATIENT },
      $push: {
        custodyChain: {
          ownerOrg: user.organizationName,
          timestamp: new Date(),
          action: Action.PATIENT,
        },
      },
    },
    { new: true }
  );

  if (!updated) {
    res.status(409).json({ error: 'Concurrent modification detected — please retry' });
    return;
  }

  await AuditService.append({
    productID,
    action: auditAction,
    performedBy: user.id,
    organizationName: user.organizationName,
    previousState,
    newState: State.PATIENT,
  });

  res.json({
    message: `${successMessage}. State: ${previousState} → PATIENT (terminal)`,
    medicine: updated,
  });
}

/**
 * PUT /api/custody/transfer
 * Roles: MANUFACTURER, LOGISTICS
 * Transfers custody from current owner to newOwnerOrg.
 * MANUFACTURED → DISTRIBUTION, DISTRIBUTION → WAREHOUSE,
 * WAREHOUSE → DISTRIBUTION, DISTRIBUTION → DISTRIBUTION
 */
export async function transferCustody(req: Request, res: Response): Promise<void> {
  try {
    const parsed = transferCustodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const { productID, newOwnerOrg, destinationOrg, location } = parsed.data;
    const user = req.user!;

    const medicine = await MedicinePack.findOne({ productID });
    if (!medicine) {
      res.status(404).json({ error: `Medicine pack ${productID} not found` });
      return;
    }

    // Must be current owner
    if (medicine.currentOwnerOrg !== user.organizationName) {
      res.status(403).json({
        error: 'Only the current owner can transfer custody',
      });
      return;
    }

    // H9 — Validate that newOwnerOrg exists in the system
    const targetOrg = await Participant.findOne({ organizationName: newOwnerOrg });
    if (!targetOrg) {
      res.status(400).json({ error: `Organization '${newOwnerOrg}' is not registered in the system` });
      return;
    }

    // Determine target state based on current state
    let targetState: State;
    switch (medicine.currentState) {
      case State.MANUFACTURED:
        targetState = State.DISTRIBUTION;
        break;
      case State.DISTRIBUTION:
        targetState = State.WAREHOUSE;
        break;
      case State.WAREHOUSE:
        targetState = State.DISTRIBUTION;
        break;
      default:
        res.status(400).json({
          error: `Cannot transfer custody from state ${medicine.currentState}`,
        });
        return;
    }

    // Validate state transition
    const previousState = medicine.currentState;
    try {
      StateMachine.transition(previousState, targetState);
    } catch (err: any) {
      res.status(400).json({ error: err.message });
      return;
    }

    // M8 — Atomic update with state precondition to prevent TOCTOU
    const updateFields: Record<string, any> = {
      currentState: targetState,
      currentOwnerOrg: newOwnerOrg,
    };
    if (location) updateFields.location = location;
    // H10 — Store destination org if provided
    if (destinationOrg) updateFields.destinationOrg = destinationOrg;

    const updated = await MedicinePack.findOneAndUpdate(
      { productID, currentState: previousState, currentOwnerOrg: user.organizationName },
      {
        $set: updateFields,
        $push: {
          custodyChain: {
            ownerOrg: newOwnerOrg,
            timestamp: new Date(),
            action: Action.SHIPPED,
          },
        },
      },
      { new: true }
    );

    if (!updated) {
      res.status(409).json({ error: 'Concurrent modification detected — please retry' });
      return;
    }

    // Audit log
    await AuditService.append({
      productID,
      action: 'TransferCustody',
      performedBy: user.id,
      organizationName: user.organizationName,
      previousState,
      newState: targetState,
      payload: { newOwnerOrg, destinationOrg, location },
    });

    res.json({
      message: `Custody transferred. State: ${previousState} → ${targetState}`,
      medicine: updated,
    });
  } catch (error) {
    console.error('TransferCustody error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * PUT /api/custody/receive-at-pharmacy
 * Roles: PHARMACY
 * WAREHOUSE → PHARMACY
 */
export async function receiveAtPharmacy(req: Request, res: Response): Promise<void> {
  try {
    const parsed = receiveAtPharmacySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const { productID, location } = parsed.data;
    const user = req.user!;

    const medicine = await MedicinePack.findOne({ productID });
    if (!medicine) {
      res.status(404).json({ error: `Medicine pack ${productID} not found` });
      return;
    }

    // H10 — If destinationOrg is set, enforce it matches the pharmacy
    if (medicine.destinationOrg && medicine.destinationOrg !== user.organizationName) {
      res.status(403).json({
        error: 'This medicine is designated for a different pharmacy',
      });
      return;
    }

    // Validate transition: WAREHOUSE → PHARMACY
    const previousState = medicine.currentState;
    try {
      StateMachine.transition(previousState, State.PHARMACY);
    } catch (err: any) {
      res.status(400).json({ error: err.message });
      return;
    }

    // M8 — Atomic update
    const updateFields: Record<string, any> = {
      currentState: State.PHARMACY,
      currentOwnerOrg: user.organizationName,
    };
    if (location) updateFields.location = location;

    const updated = await MedicinePack.findOneAndUpdate(
      { productID, currentState: previousState },
      {
        $set: updateFields,
        $push: {
          custodyChain: {
            ownerOrg: user.organizationName,
            timestamp: new Date(),
            action: Action.RECEIVED,
          },
        },
      },
      { new: true }
    );

    if (!updated) {
      res.status(409).json({ error: 'Concurrent modification detected — please retry' });
      return;
    }

    await AuditService.append({
      productID,
      action: 'ReceiveAtPharmacy',
      performedBy: user.id,
      organizationName: user.organizationName,
      previousState,
      newState: State.PHARMACY,
      payload: { location },
    });

    res.json({
      message: `Received at pharmacy. State: ${previousState} → PHARMACY`,
      medicine: updated,
    });
  } catch (error) {
    console.error('ReceiveAtPharmacy error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * PUT /api/custody/deliver-to-patient
 * Roles: PHARMACY
 * PHARMACY → PATIENT
 */
export async function deliverToPatient(req: Request, res: Response): Promise<void> {
  try {
    const parsed = deliverToPatientSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const { productID } = parsed.data;
    await completeDispensation(
      req,
      res,
      productID,
      'DeliverToPatient',
      'Delivered to patient'
    );
  } catch (error) {
    console.error('DeliverToPatient error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * GET /api/custody/:productID
 * Public endpoint
 * Returns current custody information for a product.
 */
export async function getCustodyByProduct(req: Request, res: Response): Promise<void> {
  try {
    const parsed = getCustodyByProductSchema.safeParse(req.params);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const { productID } = parsed.data;

    const medicine = await MedicinePack.findOne({ productID }).lean();
    if (!medicine) {
      res.status(404).json({ error: `Medicine pack ${productID} not found` });
      return;
    }

    res.json({
      productID: medicine.productID,
      currentOwnerOrg: medicine.currentOwnerOrg,
      currentState: medicine.currentState,
    });
  } catch (error) {
    console.error('GetCustodyByProduct error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * POST /api/custody/dispense
 * Roles: PHARMACY
 * Triggers custody update upon medicine dispensation.
 */
export async function dispenseProduct(req: Request, res: Response): Promise<void> {
  try {
    const parsed = dispenseProductSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const { productID } = parsed.data;
    await completeDispensation(
      req,
      res,
      productID,
      'DispenseProduct',
      'Dispensation completed'
    );
  } catch (error) {
    console.error('DispenseProduct error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}
