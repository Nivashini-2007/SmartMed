# Changelog

## [0.2.0] - 2026-12-11 — Part 2 Intelligent Features, Analytics & Deployment

### Added
- **Database Migration (`V2__part2_extensions.sql` & `server/db.ts`)**: Added `notifications`, `alerts`, `medication_inventory`, `refill_records`, `risk_assessments`, `reminder_recommendations`, and `audit_logs` tables.
- **Notification, Missed-Dose & Alert Engines**: Implemented `InApp`, `Email`, and `Sms` (with explicit `MOCK_DELIVERY` mode) notification services, idempotent scheduler loop, missed-dose detection, and severity-tiered caregiver alerts with Acknowledge/Resolve workflows.
- **Analytics, Inventory, Risk, Recommendations & Reports**: Implemented daily/weekly/monthly/custom/per-medication adherence analytics, dose-linked inventory deduction & refill prediction, explainable 0–100 adherence risk scoring, non-medical reminder recommendations, and JSON/PDF/CSV report exports.
- **Admin Console & Audit Logging**: Added atomic first-run `admin-claim`, Admin Dashboard, User Management (enable/disable), Notification Delivery Inspector, and sanitized `AuditLog` tracking across Java Spring Boot (`backend/`) and Express (`server/`).
- **Frontend Part 2 Views**: Built Notification Center, Adherence Analytics, Inventory & Refills, Risk & Insights, Reports, Caregiver Alerts, 9-section Caregiver Patient Overview, and Admin Dashboard/Users/Audit pages.
- **Docker & Security Review**: Added `backend/Dockerfile`, `frontend/Dockerfile`, `frontend/nginx.conf`, `docker-compose.yml`, `ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `API_DOCUMENTATION.md`, and `walkthrough.md` (with PoC fixes for `JwtAuthenticationFilter`, atomic `admin-claim`, and path parameter validation).

## [0.1.0] - 2026-12-11 — Part 1 Core Application

### Added
- Initialized React + TypeScript + Vite + Tailwind CSS v4 frontend architecture (`src/pages`, `src/layouts`, `src/services`, `src/context`, `src/routes`, `src/components`, `src/types`, `src/utils`).
- Implemented Java 21 Spring Boot 3.4 backend (`backend/src/main/java/com/smartmed/...`) with Flyway MySQL 8.x InnoDB migrations (`V1__init_schema.sql`), Spring Security + JWT + BCrypt, OpenAPI/Swagger, and JUnit 5 + Mockito unit tests.
- Implemented live Express + TypeScript API server (`server.ts`, `server/db.ts`, `server/auth.ts`, `server/scheduling.ts`, `server/routes.ts`, `server/openapi.ts`) with Swagger UI at `/api/docs`.
- Added Vitest + React Testing Library frontend tests (`src/test/frontend.test.tsx`) and backend API integration tests (`src/test/backend.api.test.ts`).
