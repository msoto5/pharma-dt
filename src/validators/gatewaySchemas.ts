import { z } from 'zod';
import { DeviceType, KeyAlgorithm } from '../types';

export const registerGatewaySchema = z.object({
  deviceID: z.string().min(1, 'deviceID required'),
  deviceType: z.nativeEnum(DeviceType, { errorMap: () => ({ message: 'Invalid device type' }) }),
  publicKey: z.string().min(1, 'publicKey required'),
  keyAlgorithm: z
    .nativeEnum(KeyAlgorithm, { errorMap: () => ({ message: 'Invalid key algorithm' }) })
    .optional()
    .default(KeyAlgorithm.Ed25519),
  calibrationDate: z.string().datetime({ message: 'calibrationDate must be ISO 8601' }),
  metadata: z
    .object({
      model: z.string().optional(),
      firmware: z.string().optional(),
      location: z.string().optional(),
    })
    .optional(),
  sensorManifest: z
    .array(
      z.object({
        sensorID: z.string().min(1),
        type: z.string().min(1),
        interface: z.string().min(1),
      })
    )
    .optional(),
});

export const activateGatewaySchema = z.object({
  deviceID: z.string().min(1, 'deviceID required'),
});

export const suspendGatewaySchema = z.object({
  deviceID: z.string().min(1, 'deviceID required'),
  reason: z.string().min(1, 'reason required'),
});

export const revokeGatewaySchema = z.object({
  deviceID: z.string().min(1, 'deviceID required'),
  reason: z.string().min(1, 'reason required'),
});

export const rotateKeySchema = z.object({
  deviceID: z.string().min(1, 'deviceID required'),
  newPublicKey: z.string().min(1, 'newPublicKey required'),
  keyAlgorithm: z
    .nativeEnum(KeyAlgorithm, { errorMap: () => ({ message: 'Invalid key algorithm' }) })
    .optional()
    .default(KeyAlgorithm.Ed25519),
});

export type RegisterGatewayInput = z.infer<typeof registerGatewaySchema>;
export type ActivateGatewayInput = z.infer<typeof activateGatewaySchema>;
export type SuspendGatewayInput = z.infer<typeof suspendGatewaySchema>;
export type RevokeGatewayInput = z.infer<typeof revokeGatewaySchema>;
export type RotateKeyInput = z.infer<typeof rotateKeySchema>;
