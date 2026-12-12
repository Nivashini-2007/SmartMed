-- SmartMed Part 2 Incremental Schema Extension (MySQL 8.x InnoDB + Flyway)
-- Preserves all Part 1 tables and records intact.

CREATE TABLE IF NOT EXISTS notifications (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    dose_id BIGINT NULL,
    notification_type VARCHAR(40) NOT NULL,
    title VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    channel VARCHAR(20) NOT NULL DEFAULT 'IN_APP',
    status VARCHAR(24) NOT NULL DEFAULT 'PENDING',
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    read_at DATETIME(3) NULL,
    idempotency_key VARCHAR(160) NULL,
    provider_response VARCHAR(255) NULL,
    scheduled_timestamp DATETIME(3) NOT NULL,
    sent_timestamp DATETIME(3) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_notifications_idempotency UNIQUE (idempotency_key),
    CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT fk_notifications_dose FOREIGN KEY (dose_id) REFERENCES dose_logs (id) ON DELETE SET NULL,
    INDEX idx_notifications_user_read (user_id, is_read, created_at),
    INDEX idx_notifications_type (notification_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS alerts (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    patient_id BIGINT NOT NULL,
    caregiver_id BIGINT NULL,
    dose_id BIGINT NULL,
    alert_type VARCHAR(48) NOT NULL,
    severity VARCHAR(16) NOT NULL,
    message TEXT NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'OPEN',
    idempotency_key VARCHAR(160) NULL,
    acknowledged_at DATETIME(3) NULL,
    resolved_at DATETIME(3) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_alerts_idempotency UNIQUE (idempotency_key),
    CONSTRAINT fk_alerts_patient FOREIGN KEY (patient_id) REFERENCES patient_profiles (id) ON DELETE CASCADE,
    CONSTRAINT fk_alerts_caregiver FOREIGN KEY (caregiver_id) REFERENCES caregiver_profiles (id) ON DELETE CASCADE,
    CONSTRAINT fk_alerts_dose FOREIGN KEY (dose_id) REFERENCES dose_logs (id) ON DELETE SET NULL,
    INDEX idx_alerts_caregiver_status (caregiver_id, status),
    INDEX idx_alerts_patient_created (patient_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS medication_inventory (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    patient_id BIGINT NOT NULL,
    medication_id BIGINT NOT NULL,
    quantity_remaining DECIMAL(10, 2) NOT NULL DEFAULT 0,
    unit VARCHAR(40) NOT NULL DEFAULT 'tablets',
    daily_consumption DECIMAL(10, 2) NOT NULL DEFAULT 1,
    reorder_threshold DECIMAL(10, 2) NOT NULL DEFAULT 7,
    last_updated TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT uk_inventory_patient_med UNIQUE (patient_id, medication_id),
    CONSTRAINT fk_inventory_patient FOREIGN KEY (patient_id) REFERENCES patient_profiles (id) ON DELETE CASCADE,
    CONSTRAINT fk_inventory_medication FOREIGN KEY (medication_id) REFERENCES medications (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS refill_records (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    inventory_id BIGINT NOT NULL,
    quantity_added DECIMAL(10, 2) NOT NULL,
    previous_quantity DECIMAL(10, 2) NOT NULL,
    new_quantity DECIMAL(10, 2) NOT NULL,
    refill_date DATE NOT NULL,
    notes VARCHAR(500) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_refill_inventory FOREIGN KEY (inventory_id) REFERENCES medication_inventory (id) ON DELETE CASCADE,
    INDEX idx_refill_inventory_date (inventory_id, refill_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS risk_assessments (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    patient_id BIGINT NOT NULL,
    score DECIMAL(5, 2) NULL,
    risk_level VARCHAR(24) NOT NULL,
    explanation TEXT NOT NULL,
    assessment_period VARCHAR(32) NOT NULL DEFAULT 'LAST_14_DAYS',
    calculated_timestamp DATETIME(3) NOT NULL,
    CONSTRAINT fk_risk_patient FOREIGN KEY (patient_id) REFERENCES patient_profiles (id) ON DELETE CASCADE,
    INDEX idx_risk_patient_calc (patient_id, calculated_timestamp)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reminder_recommendations (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    patient_id BIGINT NOT NULL,
    recommendation_type VARCHAR(48) NOT NULL,
    title VARCHAR(200) NOT NULL,
    reason TEXT NOT NULL,
    suggested_action VARCHAR(255) NOT NULL,
    supporting_metric VARCHAR(120) NULL,
    dismissed BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_rec_patient FOREIGN KEY (patient_id) REFERENCES patient_profiles (id) ON DELETE CASCADE,
    INDEX idx_rec_patient_created (patient_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NULL,
    action VARCHAR(80) NOT NULL,
    entity_type VARCHAR(64) NOT NULL,
    entity_id VARCHAR(64) NULL,
    metadata TEXT NULL,
    timestamp DATETIME(3) NOT NULL,
    CONSTRAINT fk_audit_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL,
    INDEX idx_audit_user_ts (user_id, timestamp),
    INDEX idx_audit_entity (entity_type, entity_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
