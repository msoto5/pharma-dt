import apiClient from './client';
import type {
  GatewayResponse,
  GatewayListResponse,
  IoTDevice,
  KeyAlgorithm,
} from '../types';

// ─── List ───
export async function listGateways(): Promise<IoTDevice[]> {
  const res = await apiClient.get<GatewayListResponse>('/gateways');
  return res.data.devices;
}

export async function getGateway(deviceID: string): Promise<IoTDevice> {
  const res = await apiClient.get<GatewayResponse>(`/gateways/${deviceID}`);
  return res.data.device;
}

// ─── Register ───
export interface RegisterGatewayPayload {
  deviceID: string;
  deviceType: string;
  publicKey: string;
  keyAlgorithm?: KeyAlgorithm;
  calibrationDate: string;
  metadata?: { model?: string; firmware?: string; location?: string };
}

export async function registerGateway(data: RegisterGatewayPayload): Promise<IoTDevice> {
  const res = await apiClient.post<GatewayResponse>('/gateways/register', data);
  return res.data.device;
}

// ─── Lifecycle ───
export async function activateGateway(deviceID: string): Promise<IoTDevice> {
  const res = await apiClient.put<GatewayResponse>('/gateways/activate', { deviceID });
  return res.data.device;
}

export async function suspendGateway(deviceID: string, reason: string): Promise<IoTDevice> {
  const res = await apiClient.put<GatewayResponse>('/gateways/suspend', { deviceID, reason });
  return res.data.device;
}

export async function revokeGateway(deviceID: string, reason: string): Promise<IoTDevice> {
  const res = await apiClient.put<GatewayResponse>('/gateways/revoke', { deviceID, reason });
  return res.data.device;
}

// ─── Key Rotation ───
export async function rotateGatewayKey(
  deviceID: string,
  newPublicKey: string,
  keyAlgorithm?: KeyAlgorithm,
): Promise<IoTDevice> {
  const res = await apiClient.put<GatewayResponse>('/gateways/rotate-key', {
    deviceID,
    newPublicKey,
    keyAlgorithm,
  });
  return res.data.device;
}
