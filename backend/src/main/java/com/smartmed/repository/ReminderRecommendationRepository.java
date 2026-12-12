package com.smartmed.repository;

import com.smartmed.entity.ReminderRecommendation;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface ReminderRecommendationRepository extends JpaRepository<ReminderRecommendation, Long> {
    List<ReminderRecommendation> findByPatientIdAndDismissedFalseOrderByCreatedAtDesc(Long patientId);
    Optional<ReminderRecommendation> findByIdAndPatientId(Long id, Long patientId);
    void deleteByPatientIdAndDismissedFalse(Long patientId);
}
