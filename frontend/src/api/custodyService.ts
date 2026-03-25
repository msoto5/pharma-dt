import apiClient from './client';
import type { MedicineResponse, GeoLocation, CustodyStatusResponse } from '../types';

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

export interface DispenseData {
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

export async function getCustodyByProduct(productID: string): Promise<CustodyStatusResponse> {
  const res = await apiClient.get<CustodyStatusResponse>(`/custody/${encodeURIComponent(productID)}`);
  return res.data;
}

export async function dispenseProduct(data: DispenseData): Promise<MedicineResponse> {
  const res = await apiClient.post<MedicineResponse>('/custody/dispense', data);
  return res.data;
}
