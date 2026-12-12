# SmartMed Database Schema (MySQL 8.x InnoDB)

Schema evolution is managed strictly via Flyway migrations (`backend/src/main/resources/db/migration/`). Hibernate runs with `ddl-auto: validate`.

## V1 Tables (`V1__init_schema.sql`)

| Table | Key Columns | Relationships & Constraints |
|---|---|---|
| `users` | `id`, `full_name`, `email` (UNIQUE), `phone_number`, `password_hash`, `role` (`PATIENT`/`CAREGIVER`/`ADMIN`), `active` | Root identity table |
| `patient_profiles` | `id`, `user_id` (UNIQUE FK), `date_of_birth`, `emergency_contact_name`, `emergency_contact_phone`, `timezone`, `reminder_lead_minutes`, `preferred_reminder_channel` | 1:1 with `users` |
| `caregiver_profiles` | `id`, `user_id` (UNIQUE FK), `relationship`, `notes` | 1:1 with `users` |
| `caregiver_patients` | `id`, `patient_id` (FK), `caregiver_id` (FK), `relationship_label`, `status` (`PENDING`/`ACTIVE`/`REVOKED`), `invited_by_user_id` (FK), `responded_at` | Unique `(patient_id, caregiver_id)` |
| `medications` | `id`, `patient_id` (FK), `medication_name`, `generic_name`, `strength`, `dosage_form`, `instructions`, `active` | Owned by `patient_profiles` |
| `prescriptions` | `id`, `patient_id` (FK), `medication_id` (FK), `dosage_amount`, `dosage_unit`, `frequency`, `start_date`, `end_date`, `instructions`, `active` | References `patient_profiles` and `medications` |
| `medication_schedules` | `id`, `prescription_id` (FK), `scheduled_time`, `days_of_week`, `timezone`, `active` | References `prescriptions` |
| `dose_logs` | `id`, `schedule_id` (FK), `patient_id` (FK), `scheduled_timestamp`, `effective_due_timestamp`, `actual_taken_timestamp`, `status` (`PENDING`/`TAKEN`/`MISSED`/`SKIPPED`/`SNOOZED`/`LATE`), `notes`, `snooze_count` | Unique `(schedule_id, scheduled_timestamp)` preventing duplicate dose slots |
| `revoked_tokens` | `id`, `token_jti` (UNIQUE), `expires_at` | Stores logged-out JWT JTIs |

## V2 Tables (`V2__part2_extensions.sql`)

| Table | Key Columns | Relationships & Constraints |
|---|---|---|
| `notifications` | `id`, `user_id` (FK), `dose_id` (FK nullable), `notification_type`, `title`, `message`, `channel` (`IN_APP`/`EMAIL`/`SMS`), `status` (`PENDING`/`SENT`/`MOCK_DELIVERY`/`FAILED`), `is_read`, `read_at`, `idempotency_key` (UNIQUE), `provider_response`, `scheduled_timestamp`, `sent_timestamp` | Unique `idempotency_key` prevents duplicate reminder creation |
| `alerts` | `id`, `patient_id` (FK), `caregiver_id` (FK nullable), `dose_id` (FK nullable), `alert_type`, `severity` (`LOW`/`MEDIUM`/`HIGH`), `message`, `status` (`OPEN`/`ACKNOWLEDGED`/`RESOLVED`), `idempotency_key` (UNIQUE), `acknowledged_at`, `resolved_at` | Links alerts to patient and active caregiver |
| `medication_inventory` | `id`, `patient_id` (FK), `medication_id` (FK), `quantity_remaining`, `unit`, `daily_consumption`, `reorder_threshold`, `last_updated` | Unique `(patient_id, medication_id)` |
| `refill_records` | `id`, `inventory_id` (FK), `quantity_added`, `previous_quantity`, `new_quantity`, `refill_date`, `notes`, `created_at` | Tracks refill audit history per inventory item |
| `risk_assessments` | `id`, `patient_id` (FK), `score` (0–100 or NULL), `risk_level` (`LOW`/`MEDIUM`/`HIGH`/`INSUFFICIENT_DATA`), `explanation`, `assessment_period`, `calculated_timestamp` | Stores historical explainable risk evaluations |
| `reminder_recommendations` | `id`, `patient_id` (FK), `recommendation_type`, `title`, `reason`, `suggested_action`, `supporting_metric`, `dismissed`, `created_at` | Non-medical rule-based reminder suggestions |
| `audit_logs` | `id`, `user_id` (FK nullable), `action`, `entity_type`, `entity_id`, `metadata`, `timestamp` | Append-only security & activity trail (sensitive fields stripped) |
