import apiClient from './client';
import type { RecallResponse, BatchRecallResponse } from '../types';

export interface InvalidateData {
  productID: string;
  reason: string;
}

export interface BatchRecallData {
  batchID: string;
  reason: string;
}

export async function invalidate(data: InvalidateData): Promise<RecallResponse> {
  const res = await apiClient.put<RecallResponse>('/recall/invalidate', data);
  return res.data;
}

export async function batchRecall(data: BatchRecallData): Promise<BatchRecallResponse> {
  const res = await apiClient.put<BatchRecallResponse>('/recall/batch', data);
  return res.data;
}
