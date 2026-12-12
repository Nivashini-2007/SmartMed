import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { LoginPage } from '../pages/auth/LoginPage';
import { RegisterPage } from '../pages/auth/RegisterPage';
import { ProtectedRoute } from '../components/ProtectedRoute';
import { AddMedicationPage } from '../pages/patient/AddMedicationPage';
import { AddPrescriptionPage } from '../pages/patient/AddPrescriptionPage';
import { DoseActionCard } from '../components/DoseActionCard';
import { PatientDashboardPage } from '../pages/patient/PatientDashboardPage';
import { authService } from '../services/authService';
import { medicationService } from '../services/medicationService';
import { prescriptionService } from '../services/prescriptionService';
import { patientService } from '../services/patientService';
import type { DoseLog } from '../types';

vi.mock('../services/authService', () => ({
  authService: {
    login: vi.fn(),
    register: vi.fn(),
    getMe: vi.fn(),
    logout: vi.fn(),
    getAdminBootstrapStatus: vi.fn().mockResolvedValue({ adminExists: true, passcodeRequired: false }),
    claimInitialAdmin: vi.fn(),
  },
}));

vi.mock('../services/medicationService', () => ({
  medicationService: {
    list: vi.fn(),
    create: vi.fn(),
  },
}));

vi.mock('../services/prescriptionService', () => ({
  prescriptionService: {
    create: vi.fn(),
  },
}));

vi.mock('../services/patientService', () => ({
  patientService: {
    getDashboard: vi.fn(),
  },
}));

describe('SmartMed Frontend Unit & Component Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('LoginPage validates inputs and submits credentials', async () => {
    vi.mocked(authService.login).mockResolvedValue({
      token: 'jwt-123',
      user: { id: 1, fullName: 'Elena', email: 'elena@example.com', phoneNumber: '5551234', role: 'PATIENT' },
    });

    render(
      <MemoryRouter initialEntries={['/login']}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/patient/dashboard" element={<div>Patient Dash</div>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByText(/valid email/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: 'elena@example.com' } });
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'Password123' } });
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText('Patient Dash')).toBeInTheDocument();
  });

  it('RegisterPage toggles Patient/Caregiver roles and validates matching passwords', async () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <RegisterPage />
        </AuthProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Caregiver' }));
    expect(screen.getByLabelText(/caregiver relationship/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Marcus' } });
    fireEvent.change(screen.getByLabelText(/email address/i), { target: { value: 'marcus@example.com' } });
    fireEvent.change(screen.getByLabelText(/phone number/i), { target: { value: '5552223333' } });
    fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'Password123' } });
    fireEvent.change(screen.getByLabelText(/confirm password/i), { target: { value: 'Different123' } });
    fireEvent.click(screen.getByRole('button', { name: /create caregiver account/i }));

    expect(await screen.findByText(/passwords do not match/i)).toBeInTheDocument();
  });

  it('ProtectedRoute redirects unauthenticated users to /login', () => {
    render(
      <MemoryRouter initialEntries={['/patient/dashboard']}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<div>Login Gate</div>} />
            <Route
              path="/patient/dashboard"
              element={
                <ProtectedRoute allowedRoles={['PATIENT']}>
                  <div>Secret Dashboard</div>
                </ProtectedRoute>
              }
            />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );

    expect(screen.getByText('Login Gate')).toBeInTheDocument();
    expect(screen.queryByText('Secret Dashboard')).not.toBeInTheDocument();
  });

  it('AddMedicationPage validates and submits medication form', async () => {
    vi.mocked(medicationService.create).mockResolvedValue({
      medicationId: 1,
      patientId: 1,
      medicationName: 'Aspirin',
      genericName: null,
      strength: '81mg',
      dosageForm: 'Tablet',
      instructions: null,
      active: true,
      createdAt: '',
      updatedAt: '',
    });

    render(
      <MemoryRouter initialEntries={['/patient/medications/new']}>
        <AuthProvider>
          <Routes>
            <Route path="/patient/medications/new" element={<AddMedicationPage />} />
            <Route path="/patient/medications" element={<div>Medication List</div>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/medication name/i), { target: { value: 'Aspirin' } });
    fireEvent.change(screen.getByLabelText(/strength/i), { target: { value: '81mg' } });
    fireEvent.click(screen.getByRole('button', { name: /save medication/i }));

    await waitFor(() => {
      expect(medicationService.create).toHaveBeenCalledWith(
        expect.objectContaining({ medicationName: 'Aspirin', strength: '81mg' })
      );
    });
  });

  it('AddPrescriptionPage submits valid prescription', async () => {
    vi.mocked(medicationService.list).mockResolvedValue([
      {
        medicationId: 10,
        patientId: 1,
        medicationName: 'Metformin',
        genericName: null,
        strength: '500mg',
        dosageForm: 'Tablet',
        instructions: null,
        active: true,
        createdAt: '',
        updatedAt: '',
      },
    ]);
    vi.mocked(prescriptionService.create).mockResolvedValue({
      prescriptionId: 20,
      patientId: 1,
      medicationId: 10,
      medicationName: 'Metformin',
      strength: '500mg',
      dosageForm: 'Tablet',
      dosageAmount: 1,
      dosageUnit: 'tablet',
      frequency: 'TWICE_DAILY',
      startDate: '2026-12-11',
      endDate: null,
      instructions: null,
      active: true,
      schedules: [],
    });

    render(
      <MemoryRouter initialEntries={['/patient/prescriptions/new']}>
        <AuthProvider>
          <Routes>
            <Route path="/patient/prescriptions/new" element={<AddPrescriptionPage />} />
            <Route path="/patient/prescriptions" element={<div>Prescriptions List</div>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );

    const medSelect = await screen.findByLabelText(/medication/i);
    fireEvent.change(medSelect, { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: /save prescription/i }));

    await waitFor(() => {
      expect(prescriptionService.create).toHaveBeenCalledWith(
        expect.objectContaining({ medicationId: 10, dosageAmount: 1, frequency: 'TWICE_DAILY' })
      );
    });
  });

  it('DoseActionCard fires Mark Taken, Snooze 15m, and Skip handlers', async () => {
    const onTaken = vi.fn().mockResolvedValue(undefined);
    const onSkipped = vi.fn().mockResolvedValue(undefined);
    const onSnooze = vi.fn().mockResolvedValue(undefined);

    const sampleDose: DoseLog = {
      doseId: 5,
      scheduleId: 2,
      patientId: 1,
      prescriptionId: 3,
      medicationId: 4,
      medicationName: 'Vitamin D',
      strength: '1000 IU',
      dosageForm: 'Capsule',
      dosageAmount: 1,
      dosageUnit: 'capsule',
      frequency: 'ONCE_DAILY',
      scheduledTime: '08:00',
      timezone: 'UTC',
      instructions: 'Take after breakfast',
      scheduledTimestamp: new Date().toISOString(),
      effectiveDueTimestamp: new Date().toISOString(),
      actualTakenTimestamp: null,
      status: 'PENDING',
      notes: null,
      snoozeCount: 0,
    };

    render(
      <DoseActionCard
        dose={sampleDose}
        timezone="UTC"
        onTaken={onTaken}
        onSkipped={onSkipped}
        onSnooze={onSnooze}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /mark taken/i }));
    await waitFor(() => expect(onTaken).toHaveBeenCalledWith(5));

    fireEvent.click(screen.getByRole('button', { name: /snooze 15m/i }));
    await waitFor(() => expect(onSnooze).toHaveBeenCalledWith(5, 15));

    fireEvent.click(screen.getByRole('button', { name: /skip/i }));
    await waitFor(() => expect(onSkipped).toHaveBeenCalledWith(5));
  });

  it('PatientDashboardPage renders database-driven dashboard summary', async () => {
    vi.mocked(patientService.getDashboard).mockResolvedValue({
      patientName: 'Elena Vance',
      timezone: 'UTC',
      localDate: '2026-12-11',
      summary: { totalScheduled: 2, takenCount: 1, pendingCount: 1, missedCount: 0, skippedCount: 0 },
      nextUpcomingDose: null,
      todayDoses: [],
      upcomingSchedule: [],
      recentHistory: [],
    });

    render(
      <MemoryRouter>
        <AuthProvider>
          <PatientDashboardPage />
        </AuthProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText(/welcome back, elena vance/i)).toBeInTheDocument();
    expect(screen.getByText('Total Scheduled Today')).toBeInTheDocument();
  });
});
