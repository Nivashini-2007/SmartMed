package com.smartmed.repository;

import com.smartmed.entity.CaregiverPatient;
import com.smartmed.entity.LinkStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface CaregiverPatientRepository extends JpaRepository<CaregiverPatient, Long> {
    Optional<CaregiverPatient> findByPatientIdAndCaregiverId(Long patientId, Long caregiverId);
    Optional<CaregiverPatient> findByIdAndPatientId(Long id, Long patientId);
    Optional<CaregiverPatient> findByIdAndCaregiverId(Long id, Long caregiverId);
    List<CaregiverPatient> findByPatientIdOrderByCreatedAtDesc(Long patientId);
    List<CaregiverPatient> findByCaregiverIdAndStatusOrderByCreatedAtDesc(Long caregiverId, LinkStatus status);
    boolean existsByCaregiverIdAndPatientIdAndStatus(Long caregiverId, Long patientId, LinkStatus status);
}
