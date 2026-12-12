import { apiClient, setAuthToken } from './apiClient';
import type { AuthResponse, User } from '../types';

export interface RegisterPayload {
  fullName: string;
  email: string;
  phoneNumber: string;
  password: string;
  confirmPassword: string;
  role: 'PATIENT' | 'CAREGIVER';
  timezone?: string;
  relationship?: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export const authService = {
  async register(payload: RegisterPayload): Promise<AuthResponse> {
    const { data } = await apiClient.post<AuthResponse>('/auth/register', payload);
    setAuthToken(data.token);
    return data;
  },

  async login(payload: LoginPayload): Promise<AuthResponse> {
    const { data } = await apiClient.post<AuthResponse>('/auth/login', payload);
    setAuthToken(data.token);
    return data;
  },

  async getMe(): Promise<User> {
    const { data } = await apiClient.get<User>('/auth/me');
    return data;
  },

  async logout(): Promise<void> {
    try {
      await apiClient.post('/auth/logout');
    } finally {
      setAuthToken(null);
    }
  },

  async getAdminBootstrapStatus(): Promise<{ adminExists: boolean; passcodeRequired: boolean }> {
    const { data } = await apiClient.get<{ adminExists: boolean; passcodeRequired: boolean }>(
      '/auth/admin-bootstrap-status'
    );
    return data;
  },

  async claimInitialAdmin(payload: {
    fullName: string;
    email: string;
    phoneNumber: string;
    password: string;
    confirmPassword: string;
    passcode?: string;
  }): Promise<AuthResponse> {
    const { data } = await apiClient.post<AuthResponse>('/auth/admin-claim', payload);
    setAuthToken(data.token);
    return data;
  },
};
