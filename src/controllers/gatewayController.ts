import { Request, Response } from 'express';
import { IoTDevice } from '../models';
import { DeviceStatus } from '../types';
import {
  registerGatewaySchema,
  activateGatewaySchema,
  suspendGatewaySchema,
  revokeGatewaySchema,
  rotateKeySchema,
} from '../validators/gatewaySchemas';

/**
 * POST /api/gateways/register
 * Roles: MANUFACTURER, LOGISTICS
 * Registers a new IoT gateway owned by the caller's organization.
 */
export async function registerGateway(req: Request, res: Response): Promise<void> {
  try {
    const parsed = registerGatewaySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const { deviceID, deviceType, publicKey, keyAlgorithm, calibrationDate, metadata } = parsed.data;
    const user = req.user!;
    const sensorManifest = parsed.data.sensorManifest; // M10 — read from validated data, not raw body

    const existing = await IoTDevice.findOne({ deviceID });
    if (existing) {
      res.status(409).json({ error: `Gateway ${deviceID} already registered` });
      return;
    }

    const device = await IoTDevice.create({
      deviceID,
      deviceType,
      ownerOrg: user.organizationName,
      status: DeviceStatus.REGISTERED,
      publicKey,
      keyAlgorithm,
      calibrationDate: new Date(calibrationDate),
      registeredBy: user.id,
      metadata,
      sensorManifest,
    });

    res.status(201).json({ message: 'Gateway registered successfully', device });
  } catch (error) {
    console.error('RegisterGateway error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * PUT /api/gateways/activate
 * Roles: MANUFACTURER, LOGISTICS
 * Activates a REGISTERED gateway (enables it for telemetry).
 */
export async function activateGateway(req: Request, res: Response): Promise<void> {
  try {
    const parsed = activateGatewaySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const { deviceID } = parsed.data;
    const user = req.user!;

    const device = await IoTDevice.findOne({ deviceID });
    if (!device) {
      res.status(404).json({ error: `Gateway ${deviceID} not found` });
      return;
    }

    if (device.ownerOrg !== user.organizationName) {
      res.status(403).json({ error: 'You can only manage gateways owned by your organization' });
      return;
    }

    if (device.status !== DeviceStatus.REGISTERED && device.status !== DeviceStatus.SUSPENDED) {
      res.status(400).json({
        error: `Cannot activate gateway in ${device.status} state. Must be REGISTERED or SUSPENDED.`,
      });
      return;
    }

    device.status = DeviceStatus.ACTIVE;
    device.suspendedReason = undefined;
    await device.save();

    res.json({ message: 'Gateway activated successfully', device });
  } catch (error) {
    console.error('ActivateGateway error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * PUT /api/gateways/suspend
 * Roles: MANUFACTURER, LOGISTICS, REGULATOR
 * Suspends an ACTIVE gateway (temporarily disables telemetry).
 */
export async function suspendGateway(req: Request, res: Response): Promise<void> {
  try {
    const parsed = suspendGatewaySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const { deviceID, reason } = parsed.data;
    const user = req.user!;

    const device = await IoTDevice.findOne({ deviceID });
    if (!device) {
      res.status(404).json({ error: `Gateway ${deviceID} not found` });
      return;
    }

    // Owner or REGULATOR can suspend
    if (device.ownerOrg !== user.organizationName && user.role !== 'REGULATOR') {
      res.status(403).json({ error: 'Only gateway owner or REGULATOR can suspend a gateway' });
      return;
    }

    if (device.status !== DeviceStatus.ACTIVE) {
      res.status(400).json({
        error: `Cannot suspend gateway in ${device.status} state. Must be ACTIVE.`,
      });
      return;
    }

    device.status = DeviceStatus.SUSPENDED;
    device.suspendedReason = reason;
    await device.save();

    res.json({ message: 'Gateway suspended successfully', device });
  } catch (error) {
    console.error('SuspendGateway error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * PUT /api/gateways/revoke
 * Roles: MANUFACTURER, LOGISTICS, REGULATOR
 * Permanently revokes a gateway (terminal state).
 */
export async function revokeGateway(req: Request, res: Response): Promise<void> {
  try {
    const parsed = revokeGatewaySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const { deviceID, reason } = parsed.data;
    const user = req.user!;

    const device = await IoTDevice.findOne({ deviceID });
    if (!device) {
      res.status(404).json({ error: `Gateway ${deviceID} not found` });
      return;
    }

    if (device.ownerOrg !== user.organizationName && user.role !== 'REGULATOR') {
      res.status(403).json({ error: 'Only gateway owner or REGULATOR can revoke a gateway' });
      return;
    }

    if (device.status === DeviceStatus.REVOKED) {
      res.status(400).json({ error: 'Gateway is already revoked' });
      return;
    }

    device.status = DeviceStatus.REVOKED;
    device.revokedReason = reason;
    device.lastSequenceNumber = 0;
    await device.save();

    res.json({ message: 'Gateway revoked permanently', device });
  } catch (error) {
    console.error('RevokeGateway error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * PUT /api/gateways/rotate-key
 * Roles: MANUFACTURER, LOGISTICS
 * Rotates a gateway's public key. Gateway must be ACTIVE or SUSPENDED.
 */
export async function rotateGatewayKey(req: Request, res: Response): Promise<void> {
  try {
    const parsed = rotateKeySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
      return;
    }

    const { deviceID, newPublicKey, keyAlgorithm } = parsed.data;
    const user = req.user!;

    const device = await IoTDevice.findOne({ deviceID });
    if (!device) {
      res.status(404).json({ error: `Gateway ${deviceID} not found` });
      return;
    }

    if (device.ownerOrg !== user.organizationName) {
      res.status(403).json({ error: 'You can only manage gateways owned by your organization' });
      return;
    }

    if (device.status === DeviceStatus.REVOKED) {
      res.status(400).json({ error: 'Cannot rotate key for a revoked gateway' });
      return;
    }

    device.publicKey = newPublicKey;
    device.keyAlgorithm = keyAlgorithm;
    device.lastSequenceNumber = 0;
    await device.save();

    res.json({ message: 'Gateway key rotated successfully', device });
  } catch (error) {
    console.error('RotateGatewayKey error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * GET /api/gateways
 * Roles: MANUFACTURER, LOGISTICS, REGULATOR
 * Lists gateways. REGULATOR sees all; others see only their org's gateways.
 */
export async function listGateways(req: Request, res: Response): Promise<void> {
  try {
    const user = req.user!;
    const filter = user.role === 'REGULATOR' ? {} : { ownerOrg: user.organizationName };
    const devices = await IoTDevice.find(filter).sort({ createdAt: -1 });
    res.json({ devices });
  } catch (error) {
    console.error('ListGateways error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * GET /api/gateways/:deviceID
 * Roles: MANUFACTURER, LOGISTICS, REGULATOR
 * Returns a single gateway. REGULATOR sees any; others only their own.
 */
export async function getGateway(req: Request, res: Response): Promise<void> {
  try {
    const { deviceID } = req.params;
    const user = req.user!;

    const device = await IoTDevice.findOne({ deviceID });
    if (!device) {
      res.status(404).json({ error: `Gateway ${deviceID} not found` });
      return;
    }

    if (user.role !== 'REGULATOR' && device.ownerOrg !== user.organizationName) {
      res.status(403).json({ error: 'You can only view gateways owned by your organization' });
      return;
    }

    res.json({ device });
  } catch (error) {
    console.error('GetGateway error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}
