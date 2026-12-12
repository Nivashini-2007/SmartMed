import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '../components/ProtectedRoute';
import { LandingPage } from '../pages/LandingPage';
import { AboutPage } from '../pages/AboutPage';
import { FeaturesPage } from '../pages/FeaturesPage';
import { LoginPage } from '../pages/auth/LoginPage';
import { RegisterPage } from '../pages/auth/RegisterPage';
import { PatientDashboardPage } from '../pages/patient/PatientDashboardPage';
import { PatientProfilePage } from '../pages/patient/PatientProfilePage';
import { MedicationListPage } from '../pages/patient/MedicationListPage';
import { AddMedicationPage } from '../pages/patient/AddMedicationPage';
import { EditMedicationPage } from '../pages/patient/EditMedicationPage';
import { PrescriptionListPage } from '../pages/patient/PrescriptionListPage';
import { AddPrescriptionPage } from '../pages/patient/AddPrescriptionPage';
import { MedicationCalendarPage } from '../pages/patient/MedicationCalendarPage';
import { TodaysMedicationsPage } from '../pages/patient/TodaysMedicationsPage';
import { UpcomingDosesPage } from '../pages/patient/UpcomingDosesPage';
import { DoseHistoryPage } from '../pages/patient/DoseHistoryPage';
import { CaregiverManagementPage } from '../pages/patient/CaregiverManagementPage';
import { PatientSettingsPage } from '../pages/patient/PatientSettingsPage';
import { NotificationsPage } from '../pages/patient/NotificationsPage';
import { AdherenceAnalyticsPage } from '../pages/patient/AdherenceAnalyticsPage';
import { InventoryPage } from '../pages/patient/InventoryPage';
import { RiskAndRecommendationsPage } from '../pages/patient/RiskAndRecommendationsPage';
import { ReportsPage } from '../pages/patient/ReportsPage';
import { CaregiverDashboardPage } from '../pages/caregiver/CaregiverDashboardPage';
import { CaregiverProfilePage } from '../pages/caregiver/CaregiverProfilePage';
import { LinkedPatientsPage } from '../pages/caregiver/LinkedPatientsPage';
import { PatientOverviewPage } from '../pages/caregiver/PatientOverviewPage';
import { PatientMedicationsPage } from '../pages/caregiver/PatientMedicationsPage';
import { PatientSchedulePage } from '../pages/caregiver/PatientSchedulePage';
import { CaregiverAlertsPage } from '../pages/caregiver/CaregiverAlertsPage';
import { CaregiverNotificationsPage } from '../pages/caregiver/CaregiverNotificationsPage';
import { AdminDashboardPage } from '../pages/admin/AdminDashboardPage';
import { AdminUsersPage } from '../pages/admin/AdminUsersPage';
import { AdminAuditPage } from '../pages/admin/AdminAuditPage';

export function AppRoutes() {
  return (
    <Routes>
      {/* Public pages */}
      <Route path="/" element={<LandingPage />} />
      <Route path="/about" element={<AboutPage />} />
      <Route path="/features" element={<FeaturesPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      {/* Patient routes */}
      <Route
        path="/patient/dashboard"
        element={<ProtectedRoute allowedRoles={['PATIENT']}><PatientDashboardPage /></ProtectedRoute>}
      />
      <Route
        path="/patient/profile"
        element={<ProtectedRoute allowedRoles={['PATIENT']}><PatientProfilePage /></ProtectedRoute>}
      />
      <Route
        path="/patient/medications"
        element={<ProtectedRoute allowedRoles={['PATIENT']}><MedicationListPage /></ProtectedRoute>}
      />
      <Route
        path="/patient/medications/new"
        element={<ProtectedRoute allowedRoles={['PATIENT']}><AddMedicationPage /></ProtectedRoute>}
      />
      <Route
        path="/patient/medications/:id/edit"
        element={<ProtectedRoute allowedRoles={['PATIENT']}><EditMedicationPage /></ProtectedRoute>}
      />
      <Route
        path="/patient/prescriptions"
        element={<ProtectedRoute allowedRoles={['PATIENT']}><PrescriptionListPage /></ProtectedRoute>}
      />
      <Route
        path="/patient/prescriptions/new"
        element={<ProtectedRoute allowedRoles={['PATIENT']}><AddPrescriptionPage /></ProtectedRoute>}
      />
      <Route
        path="/patient/calendar"
        element={<ProtectedRoute allowedRoles={['PATIENT']}><MedicationCalendarPage /></ProtectedRoute>}
      />
      <Route
        path="/patient/today"
        element={<ProtectedRoute allowedRoles={['PATIENT']}><TodaysMedicationsPage /></ProtectedRoute>}
      />
      <Route
        path="/patient/upcoming"
        element={<ProtectedRoute allowedRoles={['PATIENT']}><UpcomingDosesPage /></ProtectedRoute>}
      />
      <Route
        path="/patient/history"
        element={<ProtectedRoute allowedRoles={['PATIENT']}><DoseHistoryPage /></ProtectedRoute>}
      />
      <Route
        path="/patient/analytics"
        element={<ProtectedRoute allowedRoles={['PATIENT']}><AdherenceAnalyticsPage /></ProtectedRoute>}
      />
      <Route
        path="/patient/notifications"
        element={<ProtectedRoute allowedRoles={['PATIENT']}><NotificationsPage /></ProtectedRoute>}
      />
      <Route
        path="/patient/inventory"
        element={<ProtectedRoute allowedRoles={['PATIENT']}><InventoryPage /></ProtectedRoute>}
      />
      <Route
        path="/patient/risk"
        element={<ProtectedRoute allowedRoles={['PATIENT']}><RiskAndRecommendationsPage /></ProtectedRoute>}
      />
      <Route
        path="/patient/reports"
        element={<ProtectedRoute allowedRoles={['PATIENT']}><ReportsPage /></ProtectedRoute>}
      />
      <Route
        path="/patient/caregivers"
        element={<ProtectedRoute allowedRoles={['PATIENT']}><CaregiverManagementPage /></ProtectedRoute>}
      />
      <Route
        path="/patient/settings"
        element={<ProtectedRoute allowedRoles={['PATIENT']}><PatientSettingsPage /></ProtectedRoute>}
      />

      {/* Caregiver routes */}
      <Route
        path="/caregiver/dashboard"
        element={<ProtectedRoute allowedRoles={['CAREGIVER']}><CaregiverDashboardPage /></ProtectedRoute>}
      />
      <Route
        path="/caregiver/profile"
        element={<ProtectedRoute allowedRoles={['CAREGIVER']}><CaregiverProfilePage /></ProtectedRoute>}
      />
      <Route
        path="/caregiver/patients"
        element={<ProtectedRoute allowedRoles={['CAREGIVER']}><LinkedPatientsPage /></ProtectedRoute>}
      />
      <Route
        path="/caregiver/alerts"
        element={<ProtectedRoute allowedRoles={['CAREGIVER']}><CaregiverAlertsPage /></ProtectedRoute>}
      />
      <Route
        path="/caregiver/notifications"
        element={<ProtectedRoute allowedRoles={['CAREGIVER']}><CaregiverNotificationsPage /></ProtectedRoute>}
      />
      <Route
        path="/caregiver/patients/:patientId"
        element={<ProtectedRoute allowedRoles={['CAREGIVER']}><PatientOverviewPage /></ProtectedRoute>}
      />
      <Route
        path="/caregiver/patients/:patientId/medications"
        element={<ProtectedRoute allowedRoles={['CAREGIVER']}><PatientMedicationsPage /></ProtectedRoute>}
      />
      <Route
        path="/caregiver/patients/:patientId/schedule"
        element={<ProtectedRoute allowedRoles={['CAREGIVER']}><PatientSchedulePage /></ProtectedRoute>}
      />

      {/* Admin routes */}
      <Route
        path="/admin/dashboard"
        element={<ProtectedRoute allowedRoles={['ADMIN']}><AdminDashboardPage /></ProtectedRoute>}
      />
      <Route
        path="/admin/users"
        element={<ProtectedRoute allowedRoles={['ADMIN']}><AdminUsersPage /></ProtectedRoute>}
      />
      <Route
        path="/admin/audit"
        element={<ProtectedRoute allowedRoles={['ADMIN']}><AdminAuditPage /></ProtectedRoute>}
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
