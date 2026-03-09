import apiClient from './client';
import type { MedicineResponse, GeoLocation } from '../types';

export interface InitMedicineData {
  productID: string;
  batchID: string;
  name: string;
  expiryDate: string;
  location?: GeoLocation;
  constraints: {
    minTemp: number;
    maxTemp: number;
    minHumidity: number;
    maxHumidity: number;
  };
  passport?: {
    imageHash?: string;
    qualityCertHash?: string;
    rawTelemetryHash?: string;
    gmpCertificateHash?: string;
  };
}

export async function initMedicine(data: InitMedicineData): Promise<MedicineResponse> {
  const res = await apiClient.post<MedicineResponse>('/medicine/init', data);
  return res.data;
}
