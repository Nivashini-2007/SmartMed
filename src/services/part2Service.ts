import { jsPDF } from 'jspdf';
import { apiClient } from './apiClient';
import type {
  AdherenceMetrics,
  AdminAuditLog,
  AdminDashboardStats,
  AdminNotificationLog,
  AdminUserRecord,
  AlertRecord,
  InventoryItem,
  NotificationRecord,
  PatientReport,
  RecommendationItem,
  RefillRecord,
  RiskAssessment,
} from '../types';

export const notificationService = {
  async list(unreadOnly = false): Promise<NotificationRecord[]> {
    const { data } = await apiClient.get<NotificationRecord[]>('/notifications', {
      params: unreadOnly ? { unreadOnly: true } : undefined,
    });
    return data;
  },

  async getUnreadCount(): Promise<number> {
    const { data } = await apiClient.get<{ unreadCount: number }>('/notifications/unread-count');
    return data.unreadCount;
  },

  async markRead(id: number): Promise<void> {
    await apiClient.post(`/notifications/${id}/read`);
  },

  async markAllRead(): Promise<void> {
    await apiClient.post('/notifications/read-all');
  },

  async runScheduler(): Promise<Record<string, unknown>> {
    const { data } = await apiClient.post<Record<string, unknown>>('/notifications/run-scheduler');
    return data;
  },
};

export const alertService = {
  async list(patientId?: number): Promise<AlertRecord[]> {
    const { data } = await apiClient.get<AlertRecord[]>('/alerts', {
      params: patientId ? { patientId } : undefined,
    });
    return data;
  },

  async acknowledge(alertId: number): Promise<AlertRecord> {
    const { data } = await apiClient.post<AlertRecord>(`/alerts/${alertId}/acknowledge`);
    return data;
  },

  async resolve(alertId: number): Promise<AlertRecord> {
    const { data } = await apiClient.post<AlertRecord>(`/alerts/${alertId}/resolve`);
    return data;
  },
};

export const analyticsService = {
  async today(): Promise<AdherenceMetrics> {
    const { data } = await apiClient.get<AdherenceMetrics>('/adherence/today');
    return data;
  },

  async weekly(): Promise<AdherenceMetrics> {
    const { data } = await apiClient.get<AdherenceMetrics>('/adherence/weekly');
    return data;
  },

  async monthly(): Promise<AdherenceMetrics> {
    const { data } = await apiClient.get<AdherenceMetrics>('/adherence/monthly');
    return data;
  },

  async custom(params: { from?: string; to?: string; medicationId?: number }): Promise<AdherenceMetrics> {
    const { data } = await apiClient.get<AdherenceMetrics>('/adherence/custom', { params });
    return data;
  },

  async byMedication(medicationId: number, days = 30): Promise<AdherenceMetrics> {
    const { data } = await apiClient.get<AdherenceMetrics>(`/adherence/medication/${medicationId}`, {
      params: { days },
    });
    return data;
  },
};

export const inventoryService = {
  async list(): Promise<InventoryItem[]> {
    const { data } = await apiClient.get<InventoryItem[]>('/inventory');
    return data;
  },

  async upsert(payload: {
    medicationId: number;
    quantityRemaining: number;
    unit: string;
    dailyConsumption: number;
    reorderThreshold: number;
  }): Promise<InventoryItem> {
    const { data } = await apiClient.post<InventoryItem>('/inventory', payload);
    return data;
  },

  async recordRefill(
    inventoryId: number,
    payload: { quantityAdded: number; refillDate: string; notes?: string }
  ): Promise<InventoryItem> {
    const { data } = await apiClient.post<InventoryItem>(`/inventory/${inventoryId}/refill`, payload);
    return data;
  },

  async history(inventoryId: number): Promise<RefillRecord[]> {
    const { data } = await apiClient.get<RefillRecord[]>(`/inventory/${inventoryId}/history`);
    return data;
  },
};

export const riskService = {
  async current(): Promise<RiskAssessment> {
    const { data } = await apiClient.get<RiskAssessment>('/risk/current');
    return data;
  },

  async history(): Promise<RiskAssessment[]> {
    const { data } = await apiClient.get<RiskAssessment[]>('/risk/history');
    return data;
  },

  async recommendations(): Promise<RecommendationItem[]> {
    const { data } = await apiClient.get<RecommendationItem[]>('/recommendations');
    return data;
  },

  async dismissRecommendation(id: number): Promise<void> {
    await apiClient.post(`/recommendations/${id}/dismiss`);
  },
};

export const reportService = {
  async fetchSummary(params: { period: 'daily' | 'weekly' | 'monthly' | 'custom'; from?: string; to?: string }): Promise<PatientReport> {
    const { data } = await apiClient.get<PatientReport>('/reports/summary', { params });
    return data;
  },

  async downloadCsv(params: { period: 'daily' | 'weekly' | 'monthly' | 'custom'; from?: string; to?: string }): Promise<string> {
    const { data } = await apiClient.get<string>('/reports/summary', {
      params: { ...params, format: 'csv' },
      responseType: 'text',
    });
    return data;
  },
};

export const adminService = {
  async dashboard(): Promise<AdminDashboardStats> {
    const { data } = await apiClient.get<AdminDashboardStats>('/admin/dashboard');
    return data;
  },

  async users(params?: { search?: string; role?: string }): Promise<AdminUserRecord[]> {
    const { data } = await apiClient.get<AdminUserRecord[]>('/admin/users', { params });
    return data;
  },

  async updateUserStatus(userId: number, active: boolean): Promise<{ id: number; active: boolean }> {
    const { data } = await apiClient.patch<{ id: number; active: boolean }>(`/admin/users/${userId}/status`, { active });
    return data;
  },

  async notifications(): Promise<AdminNotificationLog[]> {
    const { data } = await apiClient.get<AdminNotificationLog[]>('/admin/notifications');
    return data;
  },

  async auditLogs(limit = 100): Promise<AdminAuditLog[]> {
    const { data } = await apiClient.get<AdminAuditLog[]>('/admin/audit-logs', { params: { limit } });
    return data;
  },
};

export function triggerTextDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportReportPdf(report: PatientReport, filename = 'smartmed-adherence-report.pdf') {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  let y = 48;
  const lineHeight = 16;

  const writeLine = (text: string, size = 10, bold = false) => {
    if (y > 770) {
      doc.addPage();
      y = 48;
    }
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    const wrapped = doc.splitTextToSize(text, 500) as string[];
    for (const chunk of wrapped) {
      if (y > 770) {
        doc.addPage();
        y = 48;
      }
      doc.text(chunk, 48, y);
      y += lineHeight;
    }
  };

  writeLine('SmartMed Medication Adherence Report', 16, true);
  writeLine(`Patient: ${report.patient.fullName} (${report.patient.email}) · Timezone: ${report.patient.timezone}`, 10);
  writeLine(`Period: ${report.period} · Generated: ${new Date(report.generatedAt).toLocaleString()}`, 10);
  y += 8;

  writeLine('Adherence Summary', 12, true);
  const pct = report.adherence.adherencePercentage !== null ? `${report.adherence.adherencePercentage}%` : 'Insufficient data';
  writeLine(
    `Adherence: ${pct} | Taken: ${report.adherence.takenDoses} (Late: ${report.adherence.lateDoses}) | Missed: ${report.adherence.missedDoses} | Skipped: ${report.adherence.skippedDoses} | Eligible: ${report.adherence.eligibleDoses}`,
    10
  );
  y += 6;

  writeLine('Medication Breakdown', 12, true);
  if (report.adherence.byMedication.length === 0) {
    writeLine('No eligible dose logs recorded for this period.');
  } else {
    for (const m of report.adherence.byMedication) {
      const mPct = m.adherencePercentage !== null ? `${m.adherencePercentage}%` : 'N/A';
      writeLine(`• ${m.medicationName} ${m.strength}: ${mPct} (${m.takenDoses}/${m.eligibleDoses} taken, ${m.missedDoses} missed)`);
    }
  }
  y += 6;

  writeLine('Explainable Adherence Risk Assessment (Software-Defined Indicator)', 12, true);
  writeLine(
    `Classification: ${report.riskAssessment.riskLevel}${report.riskAssessment.score !== null ? ` (Score ${report.riskAssessment.score}/100)` : ''}`,
    10,
    true
  );
  writeLine(`Factors: ${report.riskAssessment.explanation}`);
  y += 6;

  writeLine('Inventory & Refill Status', 12, true);
  if (report.inventory.length === 0) {
    writeLine('No medication inventory items tracked.');
  } else {
    for (const inv of report.inventory) {
      writeLine(
        `• ${inv.medicationName} ${inv.strength}: ${inv.quantityRemaining} ${inv.unit} remaining (${inv.estimatedDaysRemaining ?? 'N/A'} days est.)${inv.lowStock ? ' [REFILL NEEDED]' : ''}`
      );
    }
  }
  y += 6;

  writeLine(
    'Disclaimer: SmartMed is a medication adherence management platform and does not provide medical diagnoses or dosage adjustments.',
    8
  );

  doc.save(filename);
}
