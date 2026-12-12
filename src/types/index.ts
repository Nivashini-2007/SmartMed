export type UserRole = 'PATIENT' | 'CAREGIVER' | 'ADMIN';
export type LinkStatus = 'PENDING' | 'ACTIVE' | 'REVOKED';
export type FrequencyType = 'ONCE_DAILY' | 'TWICE_DAILY' | 'THREE_TIMES_DAILY' | 'CUSTOM';
export type DoseStatus = 'PENDING' | 'TAKEN' | 'MISSED' | 'SKIPPED' | 'SNOOZED' | 'LATE';

export interface User {
  id: number;
  fullName: string;
  email: string;
  phoneNumber: string;
  role: UserRole;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface PatientProfile {
  patientId: number;
  userId: number;
  fullName: string;
  email: string;
  phoneNumber: string;
  dateOfBirth: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  timezone: string;
  reminderLeadMinutes: number;
  preferredReminderChannel: 'IN_APP' | 'EMAIL' | 'SMS';
  createdAt: string;
  updatedAt: string;
}

export interface CaregiverProfile {
  caregiverId: number;
  userId: number;
  fullName: string;
  email: string;
  phoneNumber: string;
  relationship: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CaregiverLink {
  relationshipId: number;
  patientId: number;
  caregiverId?: number;
  caregiverName?: string;
  caregiverEmail?: string;
  caregiverPhone?: string;
  patientName?: string;
  patientEmail?: string;
  patientPhone?: string;
  timezone?: string;
  relationshipLabel: string | null;
  status: LinkStatus;
  respondedAt?: string | null;
  createdAt: string;
}

export interface LinkedPatientSummary {
  relationshipId: number;
  patientId: number;
  fullName: string;
  email: string;
  phoneNumber: string;
  timezone: string;
  relationshipLabel: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  linkedSince: string | null;
  todaySummary?: {
    takenCount: number;
    missedCount: number;
    pendingCount: number;
    adherencePercentage: number | null;
  };
  weeklyAdherencePercentage?: number | null;
  monthlyAdherencePercentage?: number | null;
  openAlertsCount?: number;
  riskLevel?: RiskLevel;
  riskScore?: number | null;
  lowStockCount?: number;
}

export interface Medication {
  medicationId: number;
  patientId: number;
  medicationName: string;
  genericName: string | null;
  strength: string;
  dosageForm: string;
  instructions: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MedicationDetail extends Medication {
  prescriptions: Array<{
    prescriptionId: number;
    dosageAmount: number;
    dosageUnit: string;
    frequency: FrequencyType;
    startDate: string;
    endDate: string | null;
    instructions: string | null;
    active: boolean;
  }>;
  doseHistory: DoseLog[];
}

export interface ScheduleSlot {
  scheduleId: number;
  prescriptionId?: number;
  medicationName?: string;
  strength?: string;
  dosageForm?: string;
  dosageAmount?: number;
  dosageUnit?: string;
  frequency?: FrequencyType;
  scheduledTime: string;
  daysOfWeek: string[];
  timezone: string;
  active: boolean;
}

export interface Prescription {
  prescriptionId: number;
  patientId: number;
  medicationId: number;
  medicationName: string;
  genericName?: string | null;
  strength: string;
  dosageForm: string;
  dosageAmount: number;
  dosageUnit: string;
  frequency: FrequencyType;
  startDate: string;
  endDate: string | null;
  instructions: string | null;
  active: boolean;
  schedules: ScheduleSlot[];
}

export interface DoseLog {
  doseId: number;
  scheduleId: number;
  patientId: number;
  prescriptionId: number;
  medicationId: number;
  medicationName: string;
  genericName?: string | null;
  strength: string;
  dosageForm: string;
  dosageAmount: number;
  dosageUnit: string;
  frequency: FrequencyType;
  scheduledTime: string;
  timezone: string;
  instructions: string | null;
  scheduledTimestamp: string;
  effectiveDueTimestamp: string;
  actualTakenTimestamp: string | null;
  status: DoseStatus;
  notes: string | null;
  snoozeCount: number;
}

export interface DashboardSummary {
  totalScheduled: number;
  takenCount: number;
  pendingCount: number;
  missedCount: number;
  skippedCount: number;
}

export interface PatientDashboardData {
  patientName: string;
  timezone: string;
  localDate: string;
  summary: DashboardSummary;
  nextUpcomingDose: DoseLog | null;
  todayDoses: DoseLog[];
  upcomingSchedule: DoseLog[];
  recentHistory: DoseLog[];
}

export type NotificationType =
  | 'MEDICATION_REMINDER'
  | 'MISSED_DOSE'
  | 'CAREGIVER_ALERT'
  | 'REFILL_REMINDER'
  | 'SYSTEM_NOTIFICATION';

export type NotificationChannel = 'IN_APP' | 'EMAIL' | 'SMS';

export interface NotificationRecord {
  id: number;
  userId: number;
  doseId: number | null;
  notificationType: NotificationType;
  title: string;
  message: string;
  channel: NotificationChannel;
  status: 'PENDING' | 'SENT' | 'MOCK_DELIVERY' | 'FAILED';
  isRead: boolean;
  readAt: string | null;
  providerResponse: string | null;
  scheduledTimestamp: string;
  sentTimestamp: string | null;
  createdAt: string;
}

export interface AlertRecord {
  id: number;
  patientId: number;
  patientName: string | null;
  caregiverId: number | null;
  doseId: number | null;
  alertType: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  message: string;
  status: 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';
  acknowledgedAt: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface AdherenceMetrics {
  period: string;
  startIso: string;
  endIso: string;
  eligibleDoses: number;
  takenDoses: number;
  onTimeTakenDoses: number;
  lateDoses: number;
  missedDoses: number;
  skippedDoses: number;
  pendingDoses: number;
  adherencePercentage: number | null;
  dailySeries: Array<{
    date: string;
    taken: number;
    missed: number;
    skipped: number;
    adherencePercentage: number | null;
  }>;
  byMedication: Array<{
    medicationId: number;
    medicationName: string;
    strength: string;
    eligibleDoses: number;
    takenDoses: number;
    missedDoses: number;
    adherencePercentage: number | null;
  }>;
}

export interface InventoryItem {
  id: number;
  patientId: number;
  medicationId: number;
  medicationName: string;
  strength: string;
  dosageForm: string;
  quantityRemaining: number;
  unit: string;
  dailyConsumption: number;
  reorderThreshold: number;
  estimatedDaysRemaining: number | null;
  lowStock: boolean;
  lastUpdated: string;
}

export interface RefillRecord {
  id: number;
  inventoryId: number;
  quantityAdded: number;
  previousQuantity: number;
  newQuantity: number;
  refillDate: string;
  notes: string | null;
  createdAt: string;
}

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'INSUFFICIENT_DATA';

export interface RiskAssessment {
  id: number;
  patientId: number;
  score: number | null;
  riskLevel: RiskLevel;
  reasons: string[];
  explanation: string;
  assessmentPeriod: string;
  calculatedTimestamp: string;
  breakdown?: {
    adherenceDeficitPoints: number;
    missedCountPoints: number;
    consecutiveMissedPoints: number;
    lateAndSkippedPoints: number;
    regimenComplexityPoints: number;
  } | null;
}

export interface RecommendationItem {
  id: number;
  patientId: number;
  recommendationType: string;
  title: string;
  reason: string;
  suggestedAction: string;
  supportingMetric: string | null;
  dismissed: boolean;
  createdAt: string;
}

export interface PatientReport {
  generatedAt: string;
  period: string;
  startIso: string;
  endIso: string;
  patient: {
    patientId: number;
    fullName: string;
    email: string;
    phoneNumber: string;
    timezone: string;
  };
  medications: Array<{
    medicationName: string;
    genericName: string | null;
    strength: string;
    dosageForm: string;
    active: boolean;
  }>;
  adherence: AdherenceMetrics;
  riskAssessment: RiskAssessment;
  alerts: AlertRecord[];
  inventory: InventoryItem[];
}

export interface AdminAuditLog {
  id: number;
  userId: number | null;
  userEmail: string | null;
  userName: string | null;
  userRole: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: unknown;
  timestamp: string;
}

export interface AdminDashboardStats {
  users: { total: number; active: number; patients: number; caregivers: number; admins: number };
  clinical: {
    activeMedications: number;
    activePrescriptions: number;
    totalDosesTracked: number;
    takenDoses: number;
    missedDoses: number;
  };
  notifications: { total: number; sent: number; mockDelivery: number; failed: number };
  alerts: { total: number; open: number; acknowledged: number; resolved: number };
  recentAuditLogs: AdminAuditLog[];
}

export interface AdminUserRecord {
  id: number;
  fullName: string;
  email: string;
  phoneNumber: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminNotificationLog {
  id: number;
  userId: number;
  userName: string;
  userEmail: string;
  notificationType: NotificationType;
  title: string;
  channel: NotificationChannel;
  status: string;
  providerResponse: string | null;
  isRead: boolean;
  createdAt: string;
}
