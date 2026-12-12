package com.smartmed.repository;

import com.smartmed.entity.Prescription;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface PrescriptionRepository extends JpaRepository<Prescription, Long> {
    List<Prescription> findByPatientIdOrderByActiveDescCreatedAtDesc(Long patientId);
    List<Prescription> findByPatientIdAndActiveTrueOrderByCreatedAtDesc(Long patientId);
    List<Prescription> findByMedicationIdAndPatientIdOrderByActiveDescStartDateDesc(Long medicationId, Long patientId);
    Optional<Prescription> findByIdAndPatientId(Long id, Long patientId);
    long countByPatientIdAndActiveTrue(Long patientId);
}
