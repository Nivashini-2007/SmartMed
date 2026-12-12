export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'SmartMed API — Complete Platform (Part 1 + Part 2)',
    version: '2.0.0',
    description:
      'REST API for SmartMed Medication Adherence Monitoring, Notification Engine, Missed-Dose & Caregiver Alerts, Adherence Analytics, Refill Inventory, Explainable Risk Assessment, Recommendations, Reports, Audit Logging, and Admin Management. Note: SmartMed is a medication adherence management platform, not a medical diagnosis or treatment tool.',
  },
  servers: [{ url: '/api', description: 'SmartMed API Base' }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  paths: {
    '/health': {
      get: {
        summary: 'Health check & database connectivity status',
        tags: ['System'],
        responses: { '200': { description: 'Backend and database health status' } },
      },
    },
    '/auth/register': {
      post: {
        summary: 'Register a PATIENT or CAREGIVER account',
        tags: ['Authentication'],
        responses: { '201': { description: 'Account created with JWT token' }, '400': { description: 'Validation error' } },
      },
    },
    '/auth/admin-bootstrap-status': {
      get: {
        summary: 'Check whether an initial ADMIN account has been configured',
        tags: ['Authentication'],
        responses: { '200': { description: 'Bootstrap status' } },
      },
    },
    '/auth/admin-claim': {
      post: {
        summary: 'One-time first-run ADMIN setup (locks immediately once an admin exists)',
        tags: ['Authentication'],
        responses: { '201': { description: 'Admin account created' }, '403': { description: 'Already initialized or invalid passcode' } },
      },
    },
    '/auth/login': {
      post: {
        summary: 'Authenticate and receive a JWT Bearer token',
        tags: ['Authentication'],
        responses: { '200': { description: 'Authenticated' }, '401': { description: 'Invalid credentials' } },
      },
    },
    '/auth/me': {
      get: {
        summary: 'Get authenticated user profile',
        tags: ['Authentication'],
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'User profile DTO' } },
      },
    },
    '/auth/logout': {
      post: {
        summary: 'Revoke current JWT token',
        tags: ['Authentication'],
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Logged out' } },
      },
    },
    '/patients/me': {
      get: { summary: 'Get current patient profile', tags: ['Patient'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Patient profile' } } },
      put: { summary: 'Update current patient profile', tags: ['Patient'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Updated profile' } } },
    },
    '/patients/me/dashboard': {
      get: { summary: 'Get patient dashboard metrics, today doses, upcoming schedule & recent history', tags: ['Patient'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Dashboard summary' } } },
    },
    '/patients/me/caregivers': {
      get: { summary: 'List patient caregiver links', tags: ['Caregiver Linking'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'List of links' } } },
    },
    '/patients/me/caregivers/{linkId}/revoke': {
      post: { summary: 'Revoke a caregiver link', tags: ['Caregiver Linking'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Revoked' } } },
    },
    '/caregivers/me': {
      get: { summary: 'Get current caregiver profile', tags: ['Caregiver'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Caregiver profile' } } },
      put: { summary: 'Update current caregiver profile', tags: ['Caregiver'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Updated' } } },
    },
    '/caregivers/invitations': {
      post: { summary: 'Patient invites a caregiver by email', tags: ['Caregiver Linking'], security: [{ bearerAuth: [] }], responses: { '201': { description: 'Invitation created' } } },
      get: { summary: 'Caregiver lists pending invitations', tags: ['Caregiver Linking'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Invitations' } } },
    },
    '/caregivers/invitations/{linkId}/accept': {
      post: { summary: 'Caregiver accepts patient invitation', tags: ['Caregiver Linking'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Activated' } } },
    },
    '/caregivers/patients': {
      get: { summary: 'Caregiver lists active linked patients with summary adherence, alerts & risk', tags: ['Caregiver'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Enriched linked patients' } } },
    },
    '/caregivers/patients/{patientId}/overview': {
      get: { summary: 'Caregiver views authorized patient overview', tags: ['Caregiver'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Patient overview' } } },
    },
    '/caregivers/patients/{patientId}/medications': {
      get: { summary: 'Caregiver views authorized patient medications & prescriptions', tags: ['Caregiver'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Patient medications' } } },
    },
    '/caregivers/patients/{patientId}/schedule': {
      get: { summary: 'Caregiver views authorized patient schedule & doses', tags: ['Caregiver'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Patient schedule' } } },
    },
    '/caregivers/patients/{patientId}/adherence': {
      get: { summary: 'Caregiver views authorized patient adherence analytics', tags: ['Caregiver'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Today/weekly/monthly adherence' } } },
    },
    '/caregivers/patients/{patientId}/risk': {
      get: { summary: 'Caregiver views authorized patient risk assessment & recommendations', tags: ['Caregiver'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Risk and recommendations' } } },
    },
    '/caregivers/patients/{patientId}/alerts': {
      get: { summary: 'Caregiver views alerts for authorized linked patient', tags: ['Caregiver'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Patient alerts' } } },
    },
    '/caregivers/patients/{patientId}/inventory': {
      get: { summary: 'Caregiver views read-only inventory & refill predictions for linked patient', tags: ['Caregiver'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Patient inventory' } } },
    },
    '/caregivers/patients/{patientId}/report': {
      get: { summary: 'Caregiver downloads or previews linked patient adherence report (JSON or CSV)', tags: ['Caregiver'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Report payload or CSV' } } },
    },
    '/medications': {
      get: { summary: 'List patient medications', tags: ['Medications'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Medications list' } } },
      post: { summary: 'Add a medication', tags: ['Medications'], security: [{ bearerAuth: [] }], responses: { '201': { description: 'Created' } } },
    },
    '/medications/{id}': {
      get: { summary: 'Get medication details & history', tags: ['Medications'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Medication detail' } } },
      put: { summary: 'Update medication', tags: ['Medications'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Updated' } } },
    },
    '/medications/{id}/deactivate': {
      patch: { summary: 'Deactivate medication', tags: ['Medications'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Deactivated' } } },
    },
    '/prescriptions': {
      get: { summary: 'List patient prescriptions', tags: ['Prescriptions'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Prescriptions list' } } },
      post: { summary: 'Create prescription and generate schedule & doses', tags: ['Prescriptions'], security: [{ bearerAuth: [] }], responses: { '201': { description: 'Created' } } },
    },
    '/prescriptions/{id}': {
      get: { summary: 'Get prescription details', tags: ['Prescriptions'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Prescription' } } },
      put: { summary: 'Update prescription and refresh pending schedule', tags: ['Prescriptions'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Updated' } } },
    },
    '/prescriptions/{id}/deactivate': {
      patch: { summary: 'Deactivate prescription and schedules', tags: ['Prescriptions'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Deactivated' } } },
    },
    '/schedules': {
      get: { summary: 'List active medication schedules', tags: ['Schedules'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Schedules' } } },
    },
    '/schedules/generate': {
      post: { summary: 'Generate upcoming dose logs within configured window', tags: ['Schedules'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Generation count' } } },
    },
    '/doses/today': {
      get: { summary: 'Get today doses for patient', tags: ['Dose Tracking'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Today doses' } } },
    },
    '/doses/upcoming': {
      get: { summary: 'Get upcoming scheduled doses', tags: ['Dose Tracking'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Upcoming doses' } } },
    },
    '/doses/history': {
      get: { summary: 'Get historical dose logs', tags: ['Dose Tracking'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Dose history' } } },
    },
    '/doses/{id}/taken': {
      post: { summary: 'Mark dose TAKEN or LATE and deduct tracked medication inventory', tags: ['Dose Tracking'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Dose updated' } } },
    },
    '/doses/{id}/skipped': {
      post: { summary: 'Mark dose SKIPPED', tags: ['Dose Tracking'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Dose updated' } } },
    },
    '/doses/{id}/snooze': {
      post: { summary: 'Snooze pending dose while preserving original scheduled timestamp', tags: ['Dose Tracking'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Dose snoozed' } } },
    },
    '/notifications': {
      get: { summary: 'List notification history for authenticated user', tags: ['Notifications'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Notifications list' } } },
    },
    '/notifications/unread-count': {
      get: { summary: 'Get unread notification count', tags: ['Notifications'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Unread count' } } },
    },
    '/notifications/{id}/read': {
      post: { summary: 'Mark a notification as read', tags: ['Notifications'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Marked read' } } },
    },
    '/notifications/read-all': {
      post: { summary: 'Mark all user notifications as read', tags: ['Notifications'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'All marked read' } } },
    },
    '/notifications/run-scheduler': {
      post: { summary: 'Trigger notification & missed-dose alert evaluation', tags: ['Notifications'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Scheduler summary' } } },
    },
    '/alerts': {
      get: { summary: 'List patient or caregiver alerts', tags: ['Alerts'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Alerts list' } } },
    },
    '/alerts/{id}/acknowledge': {
      post: { summary: 'Caregiver acknowledges an active patient alert', tags: ['Alerts'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Acknowledged' } } },
    },
    '/alerts/{id}/resolve': {
      post: { summary: 'Caregiver resolves an active patient alert', tags: ['Alerts'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Resolved' } } },
    },
    '/adherence/today': {
      get: { summary: 'Get daily adherence metrics', tags: ['Adherence Analytics'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Today metrics' } } },
    },
    '/adherence/weekly': {
      get: { summary: 'Get 7-day adherence metrics & trend', tags: ['Adherence Analytics'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Weekly metrics' } } },
    },
    '/adherence/monthly': {
      get: { summary: 'Get 30-day adherence metrics & trend', tags: ['Adherence Analytics'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Monthly metrics' } } },
    },
    '/adherence/custom': {
      get: { summary: 'Get custom date-range adherence metrics', tags: ['Adherence Analytics'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Custom adherence metrics' } } },
    },
    '/adherence/medication/{id}': {
      get: { summary: 'Get medication-specific adherence metrics', tags: ['Adherence Analytics'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Medication adherence' } } },
    },
    '/inventory': {
      get: { summary: 'List patient medication inventory & refill predictions', tags: ['Inventory'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Inventory list' } } },
      post: { summary: 'Create or update inventory record for a medication', tags: ['Inventory'], security: [{ bearerAuth: [] }], responses: { '201': { description: 'Inventory saved' } } },
    },
    '/inventory/{id}': {
      put: { summary: 'Update medication inventory quantities and thresholds', tags: ['Inventory'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Inventory updated' } } },
    },
    '/inventory/{id}/refill': {
      post: { summary: 'Record a medication refill and add stock', tags: ['Inventory'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Refill recorded' } } },
    },
    '/inventory/{id}/history': {
      get: { summary: 'Get refill history for an inventory record', tags: ['Inventory'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Refill records' } } },
    },
    '/risk/current': {
      get: { summary: 'Compute and retrieve current explainable adherence risk assessment', tags: ['Risk & Recommendations'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Current risk score & reasons' } } },
    },
    '/risk/history': {
      get: { summary: 'Get historical risk assessments', tags: ['Risk & Recommendations'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Risk history' } } },
    },
    '/recommendations': {
      get: { summary: 'Get personalized rule-based non-medical adherence recommendations', tags: ['Risk & Recommendations'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Recommendations list' } } },
    },
    '/recommendations/{id}/dismiss': {
      post: { summary: 'Dismiss a reminder recommendation', tags: ['Risk & Recommendations'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Dismissed' } } },
    },
    '/reports/summary': {
      get: { summary: 'Generate adherence report (JSON or CSV)', tags: ['Reports'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Adherence report' } } },
    },
    '/admin/dashboard': {
      get: { summary: 'Admin system statistics & recent audit events', tags: ['Admin'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Admin dashboard metrics' } } },
    },
    '/admin/users': {
      get: { summary: 'Search and filter platform user accounts', tags: ['Admin'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'User list' } } },
    },
    '/admin/users/{id}/status': {
      patch: { summary: 'Enable or disable a user account', tags: ['Admin'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'User status updated' } } },
    },
    '/admin/notifications': {
      get: { summary: 'Inspect recent notification delivery records', tags: ['Admin'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Notification logs' } } },
    },
    '/admin/audit-logs': {
      get: { summary: 'Inspect immutable system audit logs', tags: ['Admin'], security: [{ bearerAuth: [] }], responses: { '200': { description: 'Audit log entries' } } },
    },
  },
};
