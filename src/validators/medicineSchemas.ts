import { z } from 'zod';

export const initMedicineSchema = z.object({
  productID: z.string().min(1, 'productID required'),
  batchID: z.string().min(1, 'batchID required'),
  name: z.string().min(1, 'name required'),
  location: z.object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    label: z.string().optional(),
  }).optional(),
  expiryDate: z.string().datetime({ message: 'expiryDate must be ISO 8601' }),
  constraints: z.object({
    minTemp: z.number(),
    maxTemp: z.number(),
    minHumidity: z.number(),
    maxHumidity: z.number(),
  }).refine(c => c.minTemp < c.maxTemp, {
    message: 'minTemp must be less than maxTemp', // M13
  }).refine(c => c.minHumidity < c.maxHumidity, {
    message: 'minHumidity must be less than maxHumidity', // M13
  }),
  attachedDeviceIDs: z.array(z.string()).optional().default([]),
  passport: z
    .object({
      imageHash: z.string().optional(),
      qualityCertHash: z.string().optional(),
      rawTelemetryHash: z.string().optional(),
      gmpCertificateHash: z.string().optional(),
    })
    .optional()
    .default({}),
});

export type InitMedicineInput = z.infer<typeof initMedicineSchema>;
