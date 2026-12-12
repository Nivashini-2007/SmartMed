import { apiClient } from './apiClient';
import type { DoseLog } from '../types';

export const doseService = {
  async getToday(): Promise<DoseLog[]> {
    const { data } = await apiClient.get<DoseLog[]>('/doses/today');
    return data;
  },

  async getUpcoming(from?: string, to?: string): Promise<DoseLog[]> {
    const { data } = await apiClient.get<DoseLog[]>('/doses/upcoming', { params: { from, to } });
    return data;
  },

  async getHistory(status?: string, medicationId?: number): Promise<DoseLog[]> {
    const { data } = await apiClient.get<DoseLog[]>('/doses/history', { params: { status, medicationId } });
    return data;
  },

  async markTaken(doseId: number, notes?: string): Promise<DoseLog> {
    const { data } = await apiClient.post<DoseLog>(`/doses/${doseId}/taken`, { notes });
    return data;
  },

  async markSkipped(doseId: number, notes?: string): Promise<DoseLog> {
    const { data } = await apiClient.post<DoseLog>(`/doses/${doseId}/skipped`, { notes });
    return data;
  },

  async snooze(doseId: number, minutes = 15, notes?: string): Promise<DoseLog> {
    const { data } = await apiClient.post<DoseLog>(`/doses/${doseId}/snooze`, { minutes, notes });
    return data;
  },
};
