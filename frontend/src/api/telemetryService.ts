import apiClient from './client';
import type { TelemetryResponse, GeoLocation } from '../types';

export interface TelemetryData {
  productID: string;
  deviceID: string;
  temperature?: number;
  humidity?: number;
  location?: GeoLocation;
  // Gateway signature fields (all-or-nothing)
  signedPayload?: string;
  gatewaySignature?: string;
  gatewayAlgorithm?: string;
  sequenceNumber?: number;
}

export async function updateTelemetry(data: TelemetryData): Promise<TelemetryResponse> {
  const res = await apiClient.put<TelemetryResponse>('/telemetry/update', data);
  return res.data;
}
