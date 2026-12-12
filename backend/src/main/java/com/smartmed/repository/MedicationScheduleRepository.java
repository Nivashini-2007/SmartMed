package com.smartmed.repository;

import com.smartmed.entity.MedicationSchedule;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import java.util.List;
import java.util.Optional;

public interface MedicationScheduleRepository extends JpaRepository<MedicationSchedule, Long> {
    List<MedicationSchedule> findByPrescriptionIdOrderByScheduledTimeAsc(Long prescriptionId);
    Optional<MedicationSchedule> findByPrescriptionIdAndScheduledTimeAndDaysOfWeek(Long prescriptionId, String scheduledTime, String daysOfWeek);

    @Query("SELECT ms FROM MedicationSchedule ms JOIN ms.prescription p JOIN p.medication m WHERE p.patient.id = :patientId AND ms.active = true AND p.active = true AND m.active = true ORDER BY ms.scheduledTime ASC")
    List<MedicationSchedule> findActiveSchedulesForPatient(Long patientId);

    @Query("SELECT ms FROM MedicationSchedule ms JOIN ms.prescription p JOIN p.medication m WHERE ms.active = true AND p.active = true AND m.active = true")
    List<MedicationSchedule> findAllActiveSchedules();
}
