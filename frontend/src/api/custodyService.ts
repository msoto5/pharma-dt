import apiClient from './client';
import type { MedicineResponse, GeoLocation } from '../types';

export interface TransferData {
  productID: string;
  newOwnerOrg: string;
  location?: GeoLocation;
}

export interface ReceiveData {
  productID: string;
  location?: GeoLocation;
}

export interface DeliverData {
  productID: string;
}

export async function transfer(data: TransferData): Promise<MedicineResponse> {
  const res = await apiClient.put<MedicineResponse>('/custody/transfer', data);
  return res.data;
}

export async function receiveAtPharmacy(data: ReceiveData): Promise<MedicineResponse> {
  const res = await apiClient.put<MedicineResponse>('/custody/receive-at-pharmacy', data);
  return res.data;
}

export async function deliverToPatient(data: DeliverData): Promise<MedicineResponse> {
  const res = await apiClient.put<MedicineResponse>('/custody/deliver-to-patient', data);
  return res.data;
}
