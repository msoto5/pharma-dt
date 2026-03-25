import { z } from 'zod';

export const transferCustodySchema = z.object({
  productID: z.string().min(1, 'productID required'),
  newOwnerOrg: z.string().min(1, 'newOwnerOrg required'),
  destinationOrg: z.string().min(1).optional(), // H10 — intended final recipient
  location: z.object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    label: z.string().optional(),
  }).optional(),
});

export const receiveAtPharmacySchema = z.object({
  productID: z.string().min(1, 'productID required'),
  location: z.object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    label: z.string().optional(),
  }).optional(),
});

export const deliverToPatientSchema = z.object({
  productID: z.string().min(1, 'productID required'),
});

export const getCustodyByProductSchema = z.object({
  productID: z.string().min(1, 'productID required'),
});

export const dispenseProductSchema = z.object({
  productID: z.string().min(1, 'productID required'),
});

export type TransferCustodyInput = z.infer<typeof transferCustodySchema>;
export type ReceiveAtPharmacyInput = z.infer<typeof receiveAtPharmacySchema>;
export type DeliverToPatientInput = z.infer<typeof deliverToPatientSchema>;
export type GetCustodyByProductInput = z.infer<typeof getCustodyByProductSchema>;
export type DispenseProductInput = z.infer<typeof dispenseProductSchema>;
