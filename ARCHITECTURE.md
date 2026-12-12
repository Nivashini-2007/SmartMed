# SmartMed Architecture

SmartMed follows a clean layered architecture across both the React/TypeScript frontend and the Java 21 Spring Boot / Node.js Express backends.

## System Topology

1. **Frontend (`src/`)**: React 19 + TypeScript + Vite SPA styled with Tailwind CSS v4, Recharts charts, Lucide icons, Zod + React Hook Form validation, and `jsPDF` client-side PDF generation. JWTs live solely in JavaScript memory (`apiClient.ts` + `AuthContext`) to protect against XSS token theft.
2. **Primary Backend (`backend/` — Java 21 Spring Boot 3.4)**:
   - `config`: Spring Security + CORS + JWT filter chain (`SecurityConfig`).
   - `controller`: Thin REST controllers (`AuthController`, `NotificationController`, `AlertController`, `AnalyticsController`, `InventoryController`, `RiskController`, `RecommendationController`, `ReportController`, `AdminController`, `CaregiverController`, etc.).
   - `service` / `analytics` / `risk` / `recommendation` / `inventory` / `report` / `audit`: Business logic, adherence calculations, explainable risk scoring, rule-based recommendations, inventory deductions, and audit trails.
   - `scheduler`: Spring `@Scheduled` job (`NotificationAndAlertScheduler`) running periodic reminder generation and missed-dose evaluation.
   - `notification`: `NotificationService` routing to `InAppNotificationService`, `EmailNotificationService` (`JavaMailSender`), and `SmsNotificationService` (Twilio REST API with explicit `MOCK_DELIVERY` fallback).
   - `repository` & `entity`: Spring Data JPA + Hibernate (`ddl-auto: validate`) backed by Flyway migrations (`V1__init_schema.sql`, `V2__part2_extensions.sql`) on MySQL 8.x InnoDB.
3. **Preview Runtime Backend (`server.ts` + `server/*.ts`)**:
   - Express + TypeScript runtime mirroring the exact Part 1 + Part 2 REST contract, Swagger UI (`/api/docs`), JWT/BCrypt auth, scheduler loop, and adherence/risk/inventory/audit engines on port `3000`.
   - Connects to MySQL 8.x when `DB_HOST` & `DB_USERNAME` are provided, or falls back to persistent local SQLite (`data/smartmed.db`) in Node-only sandboxes.

## Core Data & Decision Pipelines

### 1. Dose Lifecycle & Missed-Dose Evaluation
`Prescription Created` → `MedicationSchedule Slots` → `Future DoseLog Rows (PENDING)` → `Upcoming Reminder Notification (IN_APP / EMAIL / SMS)` → `Patient Action (TAKEN / LATE / SNOOZED / SKIPPED)` **OR** `Grace Period Expiry (SMARTMED_MISSED_GRACE_MINUTES)` → `MISSED` → `Caregiver Alert Evaluation`.

### 2. Adherence Analytics Formula
- **Eligible doses**: `TAKEN`, `LATE`, `MISSED`, and `SKIPPED` within the selected window up to `now` (excluding future doses and pending doses still inside their grace window).
- **Primary adherence**: `((TAKEN + LATE) / eligibleDoses) * 100`, returning `null` safely when `eligibleDoses == 0`.
- **Late breakdown**: `LATE` doses count as taken in the primary metric while being tracked separately (`lateDoses`) to power timing recommendations and risk scoring.

### 3. Explainable Adherence Risk Indicator (0–100)
Software-defined 14-day indicator (requires at least 5 eligible doses; otherwise `INSUFFICIENT_DATA`):
- Adherence deficit: up to **40 pts**
- Missed dose volume (`min(25, missed * 5)`): up to **25 pts**
- Consecutive missed streak (`min(15, maxStreak * 5)`): up to **15 pts**
- Late + skipped friction (`min(10, late * 2 + skipped * 3)`): up to **10 pts**
- Regimen complexity (`min(10, max(0, activeMeds - 1) * 2 + max(0, activeSlots - 2))`): up to **10 pts**
- Classifications: `LOW` (0–30), `MEDIUM` (31–60), `HIGH` (61–100).

### 4. Clinical Responsibility Boundary
SmartMed never diagnoses conditions, predicts clinical outcomes, or recommends altering prescribed dosages or stopping medications. Recommendations strictly address reminder timing, lead windows, notification channels, and caregiver support.
