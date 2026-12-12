import { apiClient } from './apiClient';
import type { FrequencyType, Prescription, ScheduleSlot } from '../types';

export interface PrescriptionPayload {
  medicationId: number;
  dosageAmount: number;
  dosageUnit: string;
  frequency: FrequencyType;
  startDate: string;
  endDate?: string | null;
  instructions?: string | null;
  customTimes?: string[];
  daysOfWeek?: Array<'MON' | 'TUE' | 'WED' | 'THU' | 'FRI' | 'SAT' | 'SUN'>;
}

export const prescriptionService = {
  async list(includeInactive = false): Promise<Prescription[]> {
    const { data } = await apiClient.get<Prescription[]>('/prescriptions', { params: { includeInactive } });
    return data;
  },

  async create(payload: PrescriptionPayload): Promise<Prescription> {
    const { data } = await apiClient.post<Prescription>('/prescriptions', payload);
    return data;
  },

  async update(id: number, payload: PrescriptionPayload): Promise<Prescription> {
    const { data } = await apiClient.put<Prescription>(`/prescriptions/${id}`, payload);
    return data;
  },

  async deactivate(id: number): Promise<void> {
    await apiClient.patch(`/prescriptions/${id}/deactivate`);
  },

  async listSchedules(): Promise<ScheduleSlot[]> {
    const { data } = await apiClient.get<ScheduleSlot[]>('/schedules');
    return data;
  },

  async generateDoses(windowDays?: number): Promise<{ generatedCount: number }> {
    const { data } = await apiClient.post<{ generatedCount: number }>('/schedules/generate', { windowDays });
    return data;
  },
};
