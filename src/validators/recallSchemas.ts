import { z } from 'zod';

export const invalidateSchema = z.object({
  productID: z.string().min(1, 'productID required'),
  reason: z.string().min(1, 'reason required'),
});

export const issueRecallSchema = z.object({
  batchID: z.string().min(1, 'batchID required'),
  reason: z.string().min(1, 'reason required'),
});

export type InvalidateInput = z.infer<typeof invalidateSchema>;
export type IssueRecallInput = z.infer<typeof issueRecallSchema>;
