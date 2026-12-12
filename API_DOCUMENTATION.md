# SmartMed REST API Documentation

Interactive OpenAPI 3.0 documentation is served at `/api/docs` (JSON spec at `/api/v3/api-docs`).

All protected routes require `Authorization: Bearer <token>`.

## Authentication & Bootstrap
- `GET /api/health` (Public) — Service & database connectivity status.
- `POST /api/auth/register` (Public) — Register `PATIENT` or `CAREGIVER` (`ADMIN` rejected with `403`).
- `GET /api/auth/admin-bootstrap-status` (Public) — Returns `{ adminExists, passcodeRequired }`.
- `POST /api/auth/admin-claim` (Public only while zero admins exist) — One-time atomic initialization of the first `ADMIN` account.
- `POST /api/auth/login` (Public) — Authenticate credentials and issue JWT.
- `GET /api/auth/me` (Authenticated) — Current user and role profile.
- `POST /api/auth/logout` (Authenticated) — Revokes current JWT JTI.

## Patient Core & Scheduling
- `GET /api/patients/me`, `PUT /api/patients/me` (`PATIENT`)
- `GET /api/patients/me/dashboard` (`PATIENT`)
- `GET /api/patients/me/caregivers`, `POST /api/patients/me/caregivers/{linkId}/revoke` (`PATIENT`)
- `GET /api/medications`, `GET /api/medications/{id}`, `POST /api/medications`, `PUT /api/medications/{id}`, `PATCH /api/medications/{id}/deactivate` (`PATIENT`)
- `GET /api/prescriptions`, `GET /api/prescriptions/{id}`, `POST /api/prescriptions`, `PUT /api/prescriptions/{id}`, `PATCH /api/prescriptions/{id}/deactivate` (`PATIENT`)
- `GET /api/schedules`, `POST /api/schedules/generate` (`PATIENT`)
- `GET /api/doses/today`, `GET /api/doses/upcoming`, `GET /api/doses/history` (`PATIENT`)
- `POST /api/doses/{id}/taken` (`PATIENT`) — Confirms dose (`TAKEN` or `LATE`) and deducts tracked inventory.
- `POST /api/doses/{id}/skipped`, `POST /api/doses/{id}/snooze` (`PATIENT`)

## Notifications (Part 2)
- `GET /api/notifications?unreadOnly=true|false` (Authenticated) — Lists notifications (`SENT`, `MOCK_DELIVERY`, `FAILED`, `PENDING`).
- `GET /api/notifications/unread-count` (Authenticated) — Returns `{ unreadCount }`.
- `POST /api/notifications/{id}/read`, `POST /api/notifications/read-all` (Authenticated) — Marks notifications read.
- `POST /api/notifications/run-scheduler` (Authenticated) — Triggers reminder generation & missed-dose evaluation.

## Caregiver Linking, Alerts & 360° Patient View (Part 2)
- `GET /api/caregivers/me`, `PUT /api/caregivers/me` (`CAREGIVER`)
- `POST /api/caregivers/invitations` (`PATIENT`)
- `GET /api/caregivers/invitations`, `POST /api/caregivers/invitations/{linkId}/accept`, `POST /api/caregivers/invitations/{linkId}/decline` (`CAREGIVER`)
- `GET /api/caregivers/patients` (`CAREGIVER`) — Lists active linked patients with today summary, 7d/30d adherence, risk indicator, open alert count, and low-stock count.
- `GET /api/caregivers/patients/{patientId}/overview|medications|schedule|adherence|risk|alerts|inventory|report` (`CAREGIVER`, active link required)
- `GET /api/alerts` (`PATIENT`, `CAREGIVER`) — Lists alerts scoped to patient or actively linked caregiver.
- `POST /api/alerts/{id}/acknowledge`, `POST /api/alerts/{id}/resolve` (`CAREGIVER`, active link required)

## Adherence Analytics, Inventory, Risk & Reports (Part 2)
- `GET /api/adherence/today`, `GET /api/adherence/weekly`, `GET /api/adherence/monthly`, `GET /api/adherence/custom?from=&to=&medicationId=`, `GET /api/adherence/medication/{id}?days=` (`PATIENT`)
- `GET /api/inventory`, `POST /api/inventory`, `PUT /api/inventory/{id}`, `POST /api/inventory/{id}/refill`, `GET /api/inventory/{id}/history` (`PATIENT`)
- `GET /api/risk/current`, `GET /api/risk/history` (`PATIENT`)
- `GET /api/recommendations`, `POST /api/recommendations/{id}/dismiss` (`PATIENT`)
- `GET /api/reports/summary?period=daily|weekly|monthly|custom&from=&to=&format=json|csv` (`PATIENT`)

## Admin System Oversight (Part 2)
- `GET /api/admin/dashboard` (`ADMIN`) — System-wide user, medication, dose, notification delivery, and alert KPIs + recent audit logs.
- `GET /api/admin/users?search=&role=` (`ADMIN`) — Filterable user directory.
- `PATCH /api/admin/users/{id}/status` (`ADMIN`) — Enable or disable user accounts (blocks self-deactivation).
- `GET /api/admin/notifications` (`ADMIN`) — Notification delivery records with provider responses.
- `GET /api/admin/audit-logs?limit=` (`ADMIN`) — Sanitized audit log history.
