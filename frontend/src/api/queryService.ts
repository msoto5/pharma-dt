import apiClient from './client';
import type { ProvenanceResponse } from '../types';

export async function getProvenance(productID: string): Promise<ProvenanceResponse> {
  const res = await apiClient.get<ProvenanceResponse>(`/query/provenance/${encodeURIComponent(productID)}`);
  return res.data;
}
