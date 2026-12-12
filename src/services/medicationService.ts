import { apiClient } from './apiClient';
import type { Medication, MedicationDetail } from '../types';

export interface MedicationPayload {
  medicationName: string;
  genericName?: string | null;
  strength: string;
  dosageForm: string;
  instructions?: string | null;
}

export const medicationService = {
  async list(includeInactive = false): Promise<Medication[]> {
    const { data } = await apiClient.get<Medication[]>('/medications', { params: { includeInactive } });
    return data;
  },

  async getById(id: number): Promise<MedicationDetail> {
    const { data } = await apiClient.get<MedicationDetail>(`/medications/${id}`);
    return data;
  },

  async create(payload: MedicationPayload): Promise<Medication> {
    const { data } = await apiClient.post<Medication>('/medications', payload);
    return data;
  },

  async update(id: number, payload: MedicationPayload): Promise<Medication> {
    const { data } = await apiClient.put<Medication>(`/medications/${id}`, payload);
    return data;
  },

  async deactivate(id: number): Promise<void> {
    await apiClient.patch(`/medications/${id}/deactivate`);
  },
};
