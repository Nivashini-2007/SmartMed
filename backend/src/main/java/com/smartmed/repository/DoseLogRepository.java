package com.smartmed.repository;

import com.smartmed.entity.DoseLog;
import com.smartmed.entity.DoseStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface DoseLogRepository extends JpaRepository<DoseLog, Long> {
    boolean existsByScheduleIdAndScheduledTimestamp(Long scheduleId, Instant scheduledTimestamp);
    Optional<DoseLog> findByIdAndPatientId(Long id, Long patientId);

    List<DoseLog> findByPatientIdAndScheduledTimestampBetweenOrderByScheduledTimestampAsc(Long patientId, Instant start, Instant end);

    List<DoseLog> findByPatientIdAndStatusInAndEffectiveDueTimestampGreaterThanEqualOrderByEffectiveDueTimestampAsc(
        Long patientId, Collection<DoseStatus> statuses, Instant after
    );

    List<DoseLog> findByPatientIdOrderByScheduledTimestampDesc(Long patientId);
    List<DoseLog> findByPatientIdAndStatusOrderByScheduledTimestampDesc(Long patientId, DoseStatus status);
    List<DoseLog> findByPatientIdAndScheduledTimestampAfterOrderByScheduledTimestampAsc(Long patientId, Instant after);

    @Modifying
    @Query("UPDATE DoseLog d SET d.status = 'MISSED', d.updatedAt = :now WHERE d.patient.id = :patientId AND d.status IN ('PENDING', 'SNOOZED') AND d.effectiveDueTimestamp < :cutoff")
    int markMissedDoses(Long patientId, Instant cutoff, Instant now);

    @Modifying
    @Query("DELETE FROM DoseLog d WHERE d.schedule.prescription.id = :prescriptionId AND d.status = 'PENDING' AND d.scheduledTimestamp >= :after")
    int deleteFuturePendingByPrescription(Long prescriptionId, Instant after);
}
