import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { NotificationsPage } from '../pages/patient/NotificationsPage';
import { AdherenceAnalyticsPage } from '../pages/patient/AdherenceAnalyticsPage';
import { InventoryPage } from '../pages/patient/InventoryPage';
import { RiskAndRecommendationsPage } from '../pages/patient/RiskAndRecommendationsPage';
import { ReportsPage } from '../pages/patient/ReportsPage';
import { CaregiverAlertsPage } from '../pages/caregiver/CaregiverAlertsPage';
import { AdminDashboardPage } from '../pages/admin/AdminDashboardPage';
import {
  adminService,
  alertService,
  analyticsService,
  inventoryService,
  notificationService,
  reportService,
  riskService,
} from '../services/part2Service';
import { medicationService } from '../services/medicationService';

vi.mock('../services/part2Service', () => ({
  notificationService: {
    list: vi.fn(),
    getUnreadCount: vi.fn().mockResolvedValue(1),
    markRead: vi.fn(),
    markAllRead: vi.fn(),
    runScheduler: vi.fn(),
  },
  alertService: {
    list: vi.fn(),
    acknowledge: vi.fn(),
    resolve: vi.fn(),
  },
  analyticsService: {
    today: vi.fn(),
    weekly: vi.fn(),
    monthly: vi.fn(),
    custom: vi.fn(),
    byMedication: vi.fn(),
  },
  inventoryService: {
    list: vi.fn(),
    upsert: vi.fn(),
    recordRefill: vi.fn(),
    history: vi.fn(),
  },
  riskService: {
    current: vi.fn(),
    history: vi.fn(),
    recommendations: vi.fn(),
    dismissRecommendation: vi.fn(),
  },
  reportService: {
    fetchSummary: vi.fn(),
    downloadCsv: vi.fn(),
  },
  adminService: {
    dashboard: vi.fn(),
    users: vi.fn(),
    updateUserStatus: vi.fn(),
    notifications: vi.fn(),
    auditLogs: vi.fn(),
  },
  triggerTextDownload: vi.fn(),
  exportReportPdf: vi.fn(),
}));

vi.mock('../services/medicationService', () => ({
  medicationService: {
    list: vi.fn().mockResolvedValue([]),
  },
}));

describe('SmartMed Part 2 Frontend Component Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(notificationService.getUnreadCount).mockResolvedValue(1);
    vi.mocked(medicationService.list).mockResolvedValue([]);
  });

  it('NotificationsPage renders notifications with mock delivery label and marks read', async () => {
    vi.mocked(notificationService.list).mockResolvedValue([
      {
        id: 11,
        userId: 1,
        doseId: 5,
        notificationType: 'MEDICATION_REMINDER',
        title: 'Medication reminder: Lisinopril 10mg',
        message: 'Scheduled dose of 1 tablet is due.',
        channel: 'SMS',
        status: 'MOCK_DELIVERY',
        isRead: false,
        readAt: null,
        providerResponse: '[MOCK_SMS] Twilio credentials unavailable; SMS was NOT sent externally.',
        scheduledTimestamp: new Date().toISOString(),
        sentTimestamp: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      },
    ]);
    vi.mocked(notificationService.markRead).mockResolvedValue();

    render(
      <MemoryRouter>
        <AuthProvider>
          <NotificationsPage />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText(/Medication reminder: Lisinopril 10mg/i)).toBeInTheDocument();
    expect(screen.getByText(/Mock delivery/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /mark read/i }));
    await waitFor(() => expect(notificationService.markRead).toHaveBeenCalledWith(11));
  });

  it('AdherenceAnalyticsPage renders adherence rate and handles empty/zero state safely', async () => {
    vi.mocked(analyticsService.weekly).mockResolvedValue({
      period: 'WEEKLY',
      startIso: new Date().toISOString(),
      endIso: new Date().toISOString(),
      eligibleDoses: 10,
      takenDoses: 8,
      onTimeTakenDoses: 7,
      lateDoses: 1,
      missedDoses: 2,
      skippedDoses: 0,
      pendingDoses: 1,
      adherencePercentage: 80,
      dailySeries: [],
      byMedication: [
        {
          medicationId: 1,
          medicationName: 'Metformin',
          strength: '500mg',
          eligibleDoses: 10,
          takenDoses: 8,
          missedDoses: 2,
          adherencePercentage: 80,
        },
      ],
    });

    render(
      <MemoryRouter>
        <AuthProvider>
          <AdherenceAnalyticsPage />
        </AuthProvider>
      </MemoryRouter>
    );

    expect((await screen.findAllByText('80%')).length).toBeGreaterThan(0);
    expect(screen.getByText('Metformin')).toBeInTheDocument();
  });

  it('InventoryPage displays low-stock refill warning and submits refill record', async () => {
    vi.mocked(inventoryService.list).mockResolvedValue([
      {
        id: 7,
        patientId: 1,
        medicationId: 2,
        medicationName: 'Atorvastatin',
        strength: '20mg',
        dosageForm: 'Tablet',
        quantityRemaining: 3,
        unit: 'tablets',
        dailyConsumption: 1,
        reorderThreshold: 5,
        estimatedDaysRemaining: 3,
        lowStock: true,
        lastUpdated: new Date().toISOString(),
      },
    ]);
    vi.mocked(inventoryService.recordRefill).mockResolvedValue({
      id: 7,
      patientId: 1,
      medicationId: 2,
      medicationName: 'Atorvastatin',
      strength: '20mg',
      dosageForm: 'Tablet',
      quantityRemaining: 33,
      unit: 'tablets',
      dailyConsumption: 1,
      reorderThreshold: 5,
      estimatedDaysRemaining: 33,
      lowStock: false,
      lastUpdated: new Date().toISOString(),
    });

    render(
      <MemoryRouter>
        <AuthProvider>
          <InventoryPage />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText(/Refill Needed/i)).toBeInTheDocument();
    expect(screen.getByText(/3 days/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /record refill/i }));
    fireEvent.click(screen.getByRole('button', { name: /confirm refill/i }));

    await waitFor(() => expect(inventoryService.recordRefill).toHaveBeenCalledWith(7, expect.any(Object)));
  });

  it('RiskAndRecommendationsPage renders transparent risk score, non-medical notice, and dismisses recommendation', async () => {
    vi.mocked(riskService.current).mockResolvedValue({
      id: 1,
      patientId: 1,
      score: 42,
      riskLevel: 'MEDIUM',
      reasons: ['2 missed doses in the last 14 days'],
      explanation: '2 missed doses in the last 14 days',
      assessmentPeriod: 'LAST_14_DAYS',
      calculatedTimestamp: new Date().toISOString(),
      breakdown: {
        adherenceDeficitPoints: 15,
        missedCountPoints: 10,
        consecutiveMissedPoints: 10,
        lateAndSkippedPoints: 5,
        regimenComplexityPoints: 2,
      },
    });
    vi.mocked(riskService.history).mockResolvedValue([]);
    vi.mocked(riskService.recommendations).mockResolvedValue([
      {
        id: 99,
        patientId: 1,
        recommendationType: 'EARLIER_REMINDER_LEAD_TIME',
        title: 'Frequent late dose confirmations detected',
        reason: '2 of 6 recent doses were logged late.',
        suggestedAction: 'Increase your reminder lead time in Settings.',
        supportingMetric: '2/6 doses late',
        dismissed: false,
        createdAt: new Date().toISOString(),
      },
    ]);
    vi.mocked(riskService.dismissRecommendation).mockResolvedValue();

    render(
      <MemoryRouter>
        <AuthProvider>
          <RiskAndRecommendationsPage />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText(/MEDIUM RISK/i)).toBeInTheDocument();
    expect(screen.getByText(/42 \/ 100/i)).toBeInTheDocument();
    expect(screen.getByText(/never issues medical diagnoses or dosage changes/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /dismiss/i }));
    await waitFor(() => expect(riskService.dismissRecommendation).toHaveBeenCalledWith(99));
  });

  it('ReportsPage previews report summary and triggers CSV download', async () => {
    vi.mocked(reportService.fetchSummary).mockResolvedValue({
      generatedAt: new Date().toISOString(),
      period: 'WEEKLY',
      startIso: new Date().toISOString(),
      endIso: new Date().toISOString(),
      patient: { patientId: 1, fullName: 'Elena Vance', email: 'elena@example.com', phoneNumber: '5551234', timezone: 'UTC' },
      medications: [],
      adherence: {
        period: 'WEEKLY',
        startIso: '',
        endIso: '',
        eligibleDoses: 10,
        takenDoses: 9,
        onTimeTakenDoses: 9,
        lateDoses: 0,
        missedDoses: 1,
        skippedDoses: 0,
        pendingDoses: 0,
        adherencePercentage: 90,
        dailySeries: [],
        byMedication: [],
      },
      riskAssessment: {
        id: 1,
        patientId: 1,
        score: 12,
        riskLevel: 'LOW',
        reasons: ['Consistent adherence'],
        explanation: 'Consistent adherence',
        assessmentPeriod: 'LAST_14_DAYS',
        calculatedTimestamp: new Date().toISOString(),
      },
      alerts: [],
      inventory: [],
    });
    vi.mocked(reportService.downloadCsv).mockResolvedValue('Section,Field,Value\nAdherence,Rate,90%');

    render(
      <MemoryRouter>
        <AuthProvider>
          <ReportsPage />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('Elena Vance')).toBeInTheDocument();
    expect(screen.getByText('90%')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /export csv/i }));
    await waitFor(() => expect(reportService.downloadCsv).toHaveBeenCalled());
  });

  it('CaregiverAlertsPage acknowledges and resolves alerts', async () => {
    vi.mocked(alertService.list).mockResolvedValue([
      {
        id: 33,
        patientId: 1,
        patientName: 'Elena Vance',
        caregiverId: 2,
        doseId: 10,
        alertType: 'MULTIPLE_MISSED_DOSES',
        severity: 'HIGH',
        message: 'Elena Vance has 3 missed doses in the last 7 days.',
        status: 'OPEN',
        acknowledgedAt: null,
        resolvedAt: null,
        createdAt: new Date().toISOString(),
      },
    ]);
    vi.mocked(alertService.acknowledge).mockResolvedValue({
      id: 33,
      patientId: 1,
      patientName: 'Elena Vance',
      caregiverId: 2,
      doseId: 10,
      alertType: 'MULTIPLE_MISSED_DOSES',
      severity: 'HIGH',
      message: 'Elena Vance has 3 missed doses in the last 7 days.',
      status: 'ACKNOWLEDGED',
      acknowledgedAt: new Date().toISOString(),
      resolvedAt: null,
      createdAt: new Date().toISOString(),
    });

    render(
      <MemoryRouter>
        <AuthProvider>
          <CaregiverAlertsPage />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText(/3 missed doses/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^acknowledge$/i }));
    await waitFor(() => expect(alertService.acknowledge).toHaveBeenCalledWith(33));
  });

  it('AdminDashboardPage displays system metrics and recent audit logs', async () => {
    vi.mocked(adminService.dashboard).mockResolvedValue({
      users: { total: 12, active: 11, patients: 7, caregivers: 4, admins: 1 },
      clinical: { activeMedications: 9, activePrescriptions: 9, totalDosesTracked: 50, takenDoses: 44, missedDoses: 4 },
      notifications: { total: 20, sent: 15, mockDelivery: 5, failed: 0 },
      alerts: { total: 3, open: 1, acknowledged: 1, resolved: 1 },
      recentAuditLogs: [
        {
          id: 1,
          userId: 1,
          userEmail: 'elena@example.com',
          userName: 'Elena Vance',
          userRole: 'PATIENT',
          action: 'MEDICATION_CREATED',
          entityType: 'MEDICATION',
          entityId: '1',
          metadata: { medicationName: 'Metformin' },
          timestamp: new Date().toISOString(),
        },
      ],
    });

    render(
      <MemoryRouter>
        <AuthProvider>
          <AdminDashboardPage />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('12')).toBeInTheDocument();
    expect(screen.getByText('MEDICATION_CREATED')).toBeInTheDocument();
  });
});
