import apiClient from './client';
import type { AuthResponse } from '../types';

export interface RegisterData {
  email: string;
  password: string;
  role: string;
  organizationName: string;
  licenseNumber: string;
}

export interface LoginData {
  email: string;
  password: string;
}

export async function register(data: RegisterData): Promise<AuthResponse> {
  const res = await apiClient.post<AuthResponse>('/auth/register', data);
  return res.data;
}

export async function login(data: LoginData): Promise<AuthResponse> {
  const res = await apiClient.post<AuthResponse>('/auth/login', data);
  return res.data;
}
