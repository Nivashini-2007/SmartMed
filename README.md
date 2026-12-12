# SmartMed — Intelligent Medication Adherence Monitoring, Risk Prediction & Caregiver Decision Support System

SmartMed helps patients manage prescriptions, receive multi-channel medication reminders, track intake, predict refill dates, monitor adherence trends and risk indicators, export adherence reports, and share authorized oversight with linked caregivers.

> **Clinical Responsibility Notice:** SmartMed is a medication adherence management platform, not a medical diagnosis or treatment tool. It never recommends changing prescribed dosages or stopping medication.

---

## Architecture Overview

- **Frontend (`src/`)**: React 19, TypeScript, Vite, React Router DOM, Tailwind CSS v4, Axios (in-memory JWT), React Hook Form, Zod, Recharts, Lucide React, `jsPDF`.
- **Java 21 Spring Boot Backend (`backend/`)**: Spring Boot 3.4, Spring Web, Spring Data JPA, Hibernate (`ddl-auto: validate`), Spring Security + JWT (`jjwt`), BCrypt, Spring Mail, Spring Scheduler, Flyway (`V1__init_schema.sql`, `V2__part2_extensions.sql`), MySQL 8.x Connector/J, SpringDoc OpenAPI (`/api/docs`), JUnit 5 + Mockito.
- **Node/Express Preview Runtime (`server.ts` + `server/*.ts`)**: Mirrors the full Part 1 + Part 2 API contract, Swagger UI (`/api/docs`), background scheduler, and adherence/risk/inventory/notification engines on port `3000`. Uses MySQL 8.x (`mysql2`) when configured, with a persistent SQLite fallback (`data/smartmed.db`) in Node-only sandboxes.
- **Docker Compose (`docker-compose.yml`)**: Multi-container setup for `mysql:8.0`, `backend` (`backend/Dockerfile`), and Nginx-served `frontend` (`frontend/Dockerfile`, `frontend/nginx.conf`).

See `ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `API_DOCUMENTATION.md`, and `walkthrough.md` for full details.

---

## Environment Variables

Copy `.env.example` to `.env` and configure:

```env
DB_HOST=localhost
DB_PORT=3306
DB_NAME=smartmed
DB_USERNAME=your_mysql_user
DB_PASSWORD=your_mysql_password
JWT_SECRET=your_256_bit_secret_key

# Optional Admin First-Run Claim Passcode
ADMIN_BOOTSTRAP_PASSCODE=

# Scheduling & Alert Thresholds
SMARTMED_SCHEDULE_WINDOW_DAYS=7
SMARTMED_LATE_GRACE_MINUTES=30
SMARTMED_MISSED_GRACE_MINUTES=120
SMARTMED_CAREGIVER_ALERT_THRESHOLD=2
SMARTMED_HIGH_ALERT_THRESHOLD=3
SMARTMED_LOW_ADHERENCE_THRESHOLD=70

# Optional Email (SMTP) & SMS (Twilio) — runs in explicit MOCK_DELIVERY mode if unset
MAIL_HOST=
MAIL_PORT=587
MAIL_USERNAME=
MAIL_PASSWORD=
MAIL_FROM=noreply@smartmed.local
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_FROM_NUMBER=
```

---

## Running Locally

### Option A: Live Full-Stack Preview (Node.js + Vite)
```bash
npm install
npm run dev
# App & API: http://localhost:3000
# Swagger UI: http://localhost:3000/api/docs
# Health Check: http://localhost:3000/api/health
```

### Option B: Docker Compose (MySQL 8.0 + Spring Boot + Nginx Frontend)
```bash
cp .env.example .env
# Populate DB_PASSWORD, MYSQL_ROOT_PASSWORD, and JWT_SECRET in .env
docker compose up --build
```

### Option C: Java 21 Spring Boot + MySQL 8.x Directly
```bash
cd backend
mvn spring-boot:run
# Tests: mvn test
```

### Initial Administrator Account Setup
Public `ADMIN` self-registration via `/api/auth/register` is permanently disabled. When zero `ADMIN` accounts exist in the database, the Login page offers a one-time **Initial Admin Setup** form backed by `POST /api/auth/admin-claim` (optionally protected by `ADMIN_BOOTSTRAP_PASSCODE`). Once an administrator exists, that bootstrap endpoint automatically locks (`403`).
