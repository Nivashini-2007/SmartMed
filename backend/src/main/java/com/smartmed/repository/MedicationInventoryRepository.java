package com.smartmed.repository;

import com.smartmed.entity.MedicationInventory;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface MedicationInventoryRepository extends JpaRepository<MedicationInventory, Long> {
    List<MedicationInventory> findByPatientIdOrderByMedicationMedicationNameAsc(Long patientId);
    Optional<MedicationInventory> findByIdAndPatientId(Long id, Long patientId);
    Optional<MedicationInventory> findByPatientIdAndMedicationId(Long patientId, Long medicationId);
}
