import { Request, Response } from 'express';
import { MedicinePack, IoTDevice } from '../models';
import { State, ViolationType, DeviceStatus, KeyAlgorithm } from '../types';
import { StateMachine } from '../services/StateMachine';
import { AuditService } from '../services/AuditService';
import { updateTelemetrySchema } from '../validators/telemetrySchemas';
import { verifyGatewaySignature } from '../services/CryptoService';
import { config } from '../config';

/**
 * PUT /api/telemetry/update
 * Roles: MANUFACTURER, LOGISTICS
 * Updates telemetry data. If temperature/humidity breaches constraints,
 * auto-transitions to INVALIDATED.
 */
export async function updateTelemetry(req: Request, res: Response): Promise<void> {
  try {
    const parsed = updateTelemetrySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const { productID, deviceID, temperature, humidity, location,
      signedPayload, gatewaySignature, gatewayAlgorithm, sequenceNumber } = parsed.data;
    const user = req.user!;

    const medicine = await MedicinePack.findOne({ productID });
    if (!medicine) {
      res.status(404).json({ error: `Medicine pack ${productID} not found` });
      return;
    }

    // Can only update telemetry in DISTRIBUTION state (active monitoring)
    if (medicine.currentState !== State.DISTRIBUTION) {
      res.status(400).json({
        error: `Telemetry updates only allowed in DISTRIBUTION state. Current: ${medicine.currentState}`,
      });
      return;
    }

    // Verify device exists and is ACTIVE
    const device = await IoTDevice.findOne({ deviceID });
    if (!device) {
      res.status(404).json({ error: `Gateway ${deviceID} not found in gateway registry` });
      return;
    }
    if (device.status !== DeviceStatus.ACTIVE) {
      res.status(403).json({
        error: `Device ${deviceID} is not ACTIVE (current status: ${device.status})`,
      });
      return;
    }

    // Verify gateway owner matches medicine current owner
    if (device.ownerOrg !== medicine.currentOwnerOrg) {
      res.status(403).json({
        error: `Gateway owner (${device.ownerOrg}) does not match medicine owner (${medicine.currentOwnerOrg})`,
      });
      return;
    }

    // Update lastSeenAt on the device
    device.lastSeenAt = new Date();
    await device.save();

    // Auto-attach device to medicine if not already present
    if (!medicine.attachedDeviceIDs.includes(deviceID)) {
      medicine.attachedDeviceIDs.push(deviceID);
    }

    // ─── Gateway Signature Verification (when present) ───
    let signatureVerified: boolean | undefined;

    // M3 — Reject unsigned telemetry if mandatory signatures are enabled
    if (config.requireTelemetrySignatures && !signedPayload) {
      res.status(400).json({
        error: 'Telemetry signatures are required but none was provided',
      });
      return;
    }

    if (signedPayload && gatewaySignature && gatewayAlgorithm) {
      // Verify algorithm matches the gateway's registered algorithm
      if (gatewayAlgorithm !== device.keyAlgorithm) {
        res.status(400).json({
          error: `Algorithm mismatch: telemetry specifies ${gatewayAlgorithm} but gateway is registered with ${device.keyAlgorithm}`,
        });
        return;
      }

      // Anti-replay: sequence number must be strictly greater than last accepted
      if (sequenceNumber === undefined || sequenceNumber <= device.lastSequenceNumber) {
        res.status(400).json({
          error: `Anti-replay check failed: sequenceNumber (${sequenceNumber}) must be greater than last accepted (${device.lastSequenceNumber})`,
        });
        return;
      }

      const isValid = verifyGatewaySignature(
        signedPayload,
        gatewaySignature,
        device.publicKey,
        gatewayAlgorithm as KeyAlgorithm,
      );

      if (!isValid) {
        res.status(403).json({
          error: 'Gateway signature verification failed',
        });
        return;
      }

      // Update the gateway's last sequence number
      device.lastSequenceNumber = sequenceNumber;
      await device.save();
      signatureVerified = true;
    }

    const violations: Array<{ type: ViolationType; value: number }> = [];

    // Check temperature thresholds
    if (temperature !== undefined) {
      if (temperature < medicine.constraints.minTemp || temperature > medicine.constraints.maxTemp) {
        violations.push({ type: ViolationType.TEMP_BREACH, value: temperature });
      }
    }

    // Check humidity thresholds
    if (humidity !== undefined) {
      if (humidity < medicine.constraints.minHumidity || humidity > medicine.constraints.maxHumidity) {
        violations.push({ type: ViolationType.HUMIDITY_BREACH, value: humidity });
      }
    }

    if (location) {
      medicine.location = location;
    }

    let invalidated = false;

    if (violations.length > 0) {
      // Record violations
      for (const v of violations) {
        medicine.violations.push({
          timestamp: new Date(),
          type: v.type,
          value: v.value,
          recordedByDevice: deviceID,
        });
      }

      // Auto-transition to INVALIDATED
      const previousState = medicine.currentState;
      if (StateMachine.canTransition(previousState, State.INVALIDATED)) {
        medicine.currentState = State.INVALIDATED;
        invalidated = true;

        await AuditService.append({
          productID,
          action: 'UpdateTelemetry:AUTO_INVALIDATION',
          performedBy: user.id,
          organizationName: user.organizationName,
          previousState,
          newState: State.INVALIDATED,
          payload: { violations, deviceID, signatureVerified },
        });
      }
    }

    await medicine.save();

    // Audit the telemetry update regardless
    if (!invalidated) {
      await AuditService.append({
        productID,
        action: 'UpdateTelemetry',
        performedBy: user.id,
        organizationName: user.organizationName,
        previousState: medicine.currentState,
        newState: medicine.currentState,
        payload: { deviceID, temperature, humidity, location, signatureVerified },
      });
    }

    res.json({
      message: invalidated
        ? 'Telemetry violation detected — medicine INVALIDATED'
        : 'Telemetry updated successfully',
      invalidated,
      violations: violations.length > 0 ? violations : undefined,
      signatureVerified,
      medicine,
    });
  } catch (error) {
    console.error('UpdateTelemetry error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}
