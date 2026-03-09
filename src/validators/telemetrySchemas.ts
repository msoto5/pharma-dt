import { z } from 'zod';
import { KeyAlgorithm } from '../types';

export const updateTelemetrySchema = z.object({
  productID: z.string().min(1, 'productID required'),
  deviceID: z.string().min(1, 'deviceID required'),
  temperature: z.number().optional(),
  humidity: z.number().optional(),
  location: z.object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    label: z.string().optional(),
  }).optional(),
  // Gateway signature fields (optional — signing is optional)
  signedPayload: z.string().optional(),
  gatewaySignature: z.string().optional(),
  gatewayAlgorithm: z.nativeEnum(KeyAlgorithm).optional(),
  // Anti-replay sequence number (required when signature is present)
  sequenceNumber: z.number().int().min(1).optional(),
}).refine(
  (data) => {
    // If any signature field is present, all 3 must be present
    const sigFields = [data.signedPayload, data.gatewaySignature, data.gatewayAlgorithm];
    const present = sigFields.filter(f => f !== undefined).length;
    return present === 0 || present === 3;
  },
  { message: 'All signature fields must be provided together (signedPayload, gatewaySignature, gatewayAlgorithm)' },
).refine(
  (data) => {
    // If signature fields are present, sequenceNumber must also be present
    const hasSig = data.signedPayload !== undefined && data.gatewaySignature !== undefined && data.gatewayAlgorithm !== undefined;
    if (hasSig && data.sequenceNumber === undefined) return false;
    return true;
  },
  { message: 'sequenceNumber is required when signature fields are present' },
);

export type UpdateTelemetryInput = z.infer<typeof updateTelemetrySchema>;
