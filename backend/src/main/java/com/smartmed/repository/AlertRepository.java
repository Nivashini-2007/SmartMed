package com.smartmed.repository;

import com.smartmed.entity.Alert;
import com.smartmed.entity.AlertStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface AlertRepository extends JpaRepository<Alert, Long> {
    boolean existsByIdempotencyKey(String idempotencyKey);
    List<Alert> findByPatientIdOrderByCreatedAtDesc(Long patientId);
    List<Alert> findByCaregiverIdOrderByCreatedAtDesc(Long caregiverId);
    List<Alert> findByCaregiverIdAndPatientIdOrderByCreatedAtDesc(Long caregiverId, Long patientId);
    Optional<Alert> findByIdAndCaregiverId(Long id, Long caregiverId);
    long countByStatus(AlertStatus status);
}
