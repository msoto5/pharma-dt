import { Request, Response } from 'express';
import { MedicinePack } from '../models';
import { State, Role } from '../types';
import { StateMachine } from '../services/StateMachine';
import { AuditService } from '../services/AuditService';
import { invalidateSchema, issueRecallSchema } from '../validators/recallSchemas';

/**
 * PUT /api/recall/invalidate
 * Roles: REGULATOR, MANUFACTURER
 * Manually invalidates a single medicine pack.
 */
export async function invalidate(req: Request, res: Response): Promise<void> {
  try {
    const parsed = invalidateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const { productID, reason } = parsed.data;
    const user = req.user!;

    const medicine = await MedicinePack.findOne({ productID });
    if (!medicine) {
      res.status(404).json({ error: `Medicine pack ${productID} not found` });
      return;
    }

    const previousState = medicine.currentState;

    // Check if already in terminal state
    if (StateMachine.isTerminal(previousState)) {
      res.status(400).json({
        error: `Medicine is already in terminal state: ${previousState}`,
      });
      return;
    }

    // H11 — MANUFACTURER can only invalidate their own products
    if (user.role === Role.MANUFACTURER) {
      const originOrg = medicine.custodyChain[0]?.ownerOrg;
      if (originOrg !== user.organizationName && medicine.currentOwnerOrg !== user.organizationName) {
        res.status(403).json({ error: 'Manufacturers can only invalidate their own products' });
        return;
      }
    }

    try {
      StateMachine.transition(previousState, State.INVALIDATED);
    } catch (err: any) {
      res.status(400).json({ error: err.message });
      return;
    }

    // M8 — Atomic update
    const updated = await MedicinePack.findOneAndUpdate(
      { productID, currentState: previousState },
      { $set: { currentState: State.INVALIDATED } },
      { new: true }
    );

    if (!updated) {
      res.status(409).json({ error: 'Concurrent modification detected — please retry' });
      return;
    }

    await AuditService.append({
      productID,
      action: 'Invalidate',
      performedBy: user.id,
      organizationName: user.organizationName,
      previousState,
      newState: State.INVALIDATED,
      payload: { reason },
    });

    res.json({
      message: `Medicine invalidated. State: ${previousState} → INVALIDATED`,
      reason,
      medicine: updated,
    });
  } catch (error) {
    console.error('Invalidate error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * PUT /api/recall/batch
 * Roles: REGULATOR, MANUFACTURER
 * Issues a batch-wide recall. All non-terminal packs in the batch → INVALIDATED.
 */
export async function issueRecall(req: Request, res: Response): Promise<void> {
  try {
    const parsed = issueRecallSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const { batchID, reason } = parsed.data;
    const user = req.user!;

    // Find all non-terminal packs in the batch
    const terminalStates = [State.PATIENT, State.INVALIDATED];
    const filter: Record<string, any> = {
      batchID,
      currentState: { $nin: terminalStates },
    };

    // H11 — MANUFACTURER can only recall batches they originated
    if (user.role === Role.MANUFACTURER) {
      filter['custodyChain.0.ownerOrg'] = user.organizationName;
    }

    const packs = await MedicinePack.find(filter);

    if (packs.length === 0) {
      res.status(404).json({
        error: `No active medicine packs found for batch ${batchID}`,
      });
      return;
    }

    // M9 — Bulk update for atomicity
    await MedicinePack.updateMany(
      { _id: { $in: packs.map(p => p._id) }, currentState: { $nin: terminalStates } },
      { $set: { currentState: State.INVALIDATED } }
    );

    const results: Array<{ productID: string; previousState: string }> = [];

    for (const pack of packs) {
      const previousState = pack.currentState;
      await AuditService.append({
        productID: pack.productID,
        action: 'IssueRecall',
        performedBy: user.id,
        organizationName: user.organizationName,
        previousState,
        newState: State.INVALIDATED,
        payload: { batchID, reason },
      });
      results.push({ productID: pack.productID, previousState });
    }

    res.json({
      message: `Batch recall issued. ${results.length} pack(s) invalidated.`,
      batchID,
      reason,
      affectedPacks: results,
    });
  } catch (error) {
    console.error('IssueRecall error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}
