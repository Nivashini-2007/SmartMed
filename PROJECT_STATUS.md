# SmartMed Project Status

**Current Phase:** Part 1 & Part 2 Complete — Full Intelligent Medication Adherence Monitoring, Risk Prediction, Caregiver Decision Support, Admin Oversight & Docker Deployment.

## Completed Features

### Part 1: Core Foundation
- React + TypeScript + Vite + Tailwind CSS v4 SPA & Java 21 Spring Boot + Flyway MySQL 8.x backend + mirrored Express TypeScript runtime.
- BCrypt + JWT authentication, token revocation on logout, role-based access (`PATIENT`, `CAREGIVER`, `ADMIN`).
- Patient & caregiver profiles, consent-based caregiver linking (`PENDING` → `ACTIVE` → `REVOKED`).
- Medication CRUD, prescription validation, timezone-aware duplicate-free schedule generation, and dose tracking (`PENDING`, `TAKEN`, `LATE`, `SKIPPED`, `SNOOZED`, `MISSED`).

### Part 2: Intelligent Features, Analytics & Administration
- **Automated Notification Engine**: `IN_APP`, `EMAIL` (Spring Mail / Nodemailer), and `SMS` (Twilio) with explicit `MOCK_DELIVERY` (`[MOCK_SMS]` / `[MOCK_EMAIL]`) fallback when provider credentials are absent, idempotency keys, background scheduler, and Notification Center UI with unread counts.
- **Missed-Dose Detection & Caregiver Alerts**: Idempotent grace-window missed-dose evaluation and severity-tiered caregiver alerts (`LOW`/`MEDIUM`/`HIGH`) with Acknowledge & Resolve workflows strictly restricted to actively linked caregivers.
- **Adherence Analytics Engine**: Today, Weekly, Monthly, Custom date range, and per-medication adherence (`(Taken + Late) / Eligible × 100`), excluding future/in-grace pending doses, safe zero-denominator handling, and Recharts visualizations.
- **Caregiver 360° Patient View**: Enriched caregiver dashboard and 9-section patient monitoring view (Overview, Schedule, Medications, Dose History, Adherence Analytics, Risk & Insights, Alerts, Inventory read-only, Reports).
- **Medication Inventory & Refill Prediction**: Remaining supply tracking, automatic deduction strictly on confirmed `TAKEN`/`LATE` doses, `estimatedDaysRemaining`, refill threshold notifications, and refill history log.
- **Explainable Adherence Risk & Recommendations**: Transparent 0–100 risk breakdown (`LOW`, `MEDIUM`, `HIGH`, `INSUFFICIENT_DATA`) and non-medical rule-based reminder recommendations with dismiss support.
- **Reports & Exports**: DB-driven JSON preview, PDF download (`jsPDF`), and formula-injection-safe CSV export.
- **Admin Console & Audit Trail**: First-run atomic `admin-claim` flow, Admin Dashboard KPIs, searchable User Management (enable/disable accounts), Notification Delivery Logs, and sanitized append-only Audit Logs.
- **Deployment & Security**: Multi-stage `backend/Dockerfile`, `frontend/Dockerfile`, `frontend/nginx.conf`, `docker-compose.yml`, and security verification documented in `walkthrough.md`.

## Environment Notes

- This Node.js preview sandbox has Node.js v22, `npm`, `bun`, and `tsx` installed, **without `java`, `mvn`, `docker`, or `mysqld`**. Accordingly:
  - All Node/Express Part 1 + Part 2 API integration, end-to-end workflow, React Testing Library, TypeScript lint, Vite production build, and `bun audit` checks run and pass directly in this environment.
  - The complete Java 21 Spring Boot codebase (`backend/`) and Docker configurations (`docker-compose.yml`, `Dockerfile`s) were authored and reviewed, but `mvn test` and `docker compose up` require a Java 21 / Maven / Docker host to execute.
