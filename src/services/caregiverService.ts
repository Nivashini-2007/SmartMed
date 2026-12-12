import { apiClient } from './apiClient';
import type {
  AdherenceMetrics,
  AlertRecord,
  CaregiverLink,
  CaregiverProfile,
  DoseLog,
  InventoryItem,
  LinkedPatientSummary,
  Medication,
  PatientReport,
  Prescription,
  RecommendationItem,
  RiskAssessment,
  ScheduleSlot,
} from '../types';

export interface UpdateCaregiverProfilePayload {
  fullName: string;
  phoneNumber: string;
  relationship: string;
  notes?: string | null;
}

export interface PatientOverviewResponse {
  patient: {
    patientId: number;
    fullName: string;
    email: string;
    phoneNumber: string;
    timezone: string;
    emergencyContactName: string | null;
    emergencyContactPhone: string | null;
  };
  localDate: string;
  activeMedicationsCount: number;
  activePrescriptionsCount: number;
  summary: {
    totalScheduled: number;
    takenCount: number;
    pendingCount: number;
    missedCount: number;
    skippedCount: number;
  };
  todayDoses: DoseLog[];
}

export const caregiverService = {
  async getProfile(): Promise<CaregiverProfile> {
    const { data } = await apiClient.get<CaregiverProfile>('/caregivers/me');
    return data;
  },

  async updateProfile(payload: UpdateCaregiverProfilePayload): Promise<CaregiverProfile> {
    const { data } = await apiClient.put<CaregiverProfile>('/caregivers/me', payload);
    return data;
  },

  async listInvitations(): Promise<CaregiverLink[]> {
    const { data } = await apiClient.get<CaregiverLink[]>('/caregivers/invitations');
    return data;
  },

  async acceptInvitation(linkId: number): Promise<void> {
    await apiClient.post(`/caregivers/invitations/${linkId}/accept`);
  },

  async declineInvitation(linkId: number): Promise<void> {
    await apiClient.post(`/caregivers/invitations/${linkId}/decline`);
  },

  async listLinkedPatients(): Promise<LinkedPatientSummary[]> {
    const { data } = await apiClient.get<LinkedPatientSummary[]>('/caregivers/patients');
    return data;
  },

  async getPatientOverview(patientId: number): Promise<PatientOverviewResponse> {
    const { data } = await apiClient.get<PatientOverviewResponse>(`/caregivers/patients/${patientId}/overview`);
    return data;
  },

  async getPatientMedications(patientId: number): Promise<{ medications: Medication[]; prescriptions: Prescription[] }> {
    const { data } = await apiClient.get<{ medications: Medication[]; prescriptions: Prescription[] }>(
      `/caregivers/patients/${patientId}/medications`
    );
    return data;
  },

  async getPatientSchedule(patientId: number): Promise<{ schedules: ScheduleSlot[]; doses: DoseLog[] }> {
    const { data } = await apiClient.get<{ schedules: ScheduleSlot[]; doses: DoseLog[] }>(
      `/caregivers/patients/${patientId}/schedule`
    );
    return data;
  },

  async getPatientAdherence(
    patientId: number
  ): Promise<{ today: AdherenceMetrics; weekly: AdherenceMetrics; monthly: AdherenceMetrics }> {
    const { data } = await apiClient.get(`/caregivers/patients/${patientId}/adherence`);
    return data;
  },

  async getPatientRisk(
    patientId: number
  ): Promise<{ current: RiskAssessment; history: RiskAssessment[]; recommendations: RecommendationItem[] }> {
    const { data } = await apiClient.get(`/caregivers/patients/${patientId}/risk`);
    return data;
  },

  async getPatientAlerts(patientId: number): Promise<AlertRecord[]> {
    const { data } = await apiClient.get<AlertRecord[]>(`/caregivers/patients/${patientId}/alerts`);
    return data;
  },

  async getPatientInventory(patientId: number): Promise<InventoryItem[]> {
    const { data } = await apiClient.get<InventoryItem[]>(`/caregivers/patients/${patientId}/inventory`);
    return data;
  },

  async getPatientReport(
    patientId: number,
    params: { period: string; from?: string; to?: string }
  ): Promise<PatientReport> {
    const { data } = await apiClient.get<PatientReport>(`/caregivers/patients/${patientId}/report`, { params });
    return data;
  },

  async downloadPatientReportCsv(patientId: number, params: { period: string; from?: string; to?: string }): Promise<string> {
    const { data } = await apiClient.get<string>(`/caregivers/patients/${patientId}/report`, {
      params: { ...params, format: 'csv' },
      responseType: 'text',
    });
    return data;
  },
};
