import { apiClient } from './apiClient';
import type { CaregiverLink, PatientDashboardData, PatientProfile } from '../types';

export interface UpdatePatientProfilePayload {
  fullName: string;
  phoneNumber: string;
  dateOfBirth?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  timezone: string;
  reminderLeadMinutes?: number;
  preferredReminderChannel?: 'IN_APP' | 'EMAIL' | 'SMS';
}

export const patientService = {
  async getProfile(): Promise<PatientProfile> {
    const { data } = await apiClient.get<PatientProfile>('/patients/me');
    return data;
  },

  async updateProfile(payload: UpdatePatientProfilePayload): Promise<PatientProfile> {
    const { data } = await apiClient.put<PatientProfile>('/patients/me', payload);
    return data;
  },

  async getDashboard(): Promise<PatientDashboardData> {
    const { data } = await apiClient.get<PatientDashboardData>('/patients/me/dashboard');
    return data;
  },

  async listCaregivers(): Promise<CaregiverLink[]> {
    const { data } = await apiClient.get<CaregiverLink[]>('/patients/me/caregivers');
    return data;
  },

  async inviteCaregiver(caregiverEmail: string, relationshipLabel?: string): Promise<CaregiverLink> {
    const { data } = await apiClient.post<CaregiverLink>('/caregivers/invitations', {
      caregiverEmail,
      relationshipLabel,
    });
    return data;
  },

  async revokeCaregiver(linkId: number): Promise<void> {
    await apiClient.post(`/patients/me/caregivers/${linkId}/revoke`);
  },
};
