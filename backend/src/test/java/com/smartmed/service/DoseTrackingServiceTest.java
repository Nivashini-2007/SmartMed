package com.smartmed.service;

import com.smartmed.config.SchedulingProperties;
import com.smartmed.entity.*;
import com.smartmed.exception.BusinessRuleException;
import com.smartmed.mapper.SmartMedMapper;
import com.smartmed.repository.DoseLogRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DoseTrackingServiceTest {

    @Mock private DoseLogRepository doseLogRepository;
    @Mock private ScheduleEngineService scheduleEngineService;

    private DoseTrackingService doseTrackingService;
    private SchedulingProperties props;

    @BeforeEach
    void setup() {
        props = new SchedulingProperties();
        props.getDose().setLateGraceMinutes(30);
        props.getDose().setMissedGraceMinutes(120);
        doseTrackingService = new DoseTrackingService(
                doseLogRepository, scheduleEngineService, props, new SmartMedMapper());
    }

    private DoseLog buildDose(Instant scheduled, DoseStatus status) {
        PatientProfile p = new PatientProfile();
        p.setId(10L);
        Medication m = new Medication();
        m.setId(20L);
        m.setMedicationName("Metformin");
        m.setStrength("500mg");
        m.setDosageForm("Tablet");
        Prescription rx = new Prescription();
        rx.setId(30L);
        rx.setPatient(p);
        rx.setMedication(m);
        rx.setDosageAmount(BigDecimal.ONE);
        rx.setDosageUnit("tablet");
        rx.setFrequency(Frequency.TWICE_DAILY);
        MedicationSchedule s = new MedicationSchedule();
        s.setId(40L);
        s.setPrescription(rx);
        s.setScheduledTime("08:00");
        s.setTimezone("UTC");

        DoseLog d = new DoseLog();
        d.setId(50L);
        d.setPatient(p);
        d.setSchedule(s);
        d.setScheduledTimestamp(scheduled);
        d.setEffectiveDueTimestamp(scheduled);
        d.setStatus(status);
        d.setSnoozeCount(0);
        return d;
    }

    @Test
    void markTakenPreventsDuplicateConfirmation() {
        DoseLog takenDose = buildDose(Instant.now(), DoseStatus.TAKEN);
        when(doseLogRepository.findByIdAndPatientId(50L, 10L)).thenReturn(Optional.of(takenDose));
        assertThrows(BusinessRuleException.class, () -> doseTrackingService.markTaken(10L, 50L, null));
    }

    @Test
    void markTakenIdentifiesLateDosePastGraceWindow() {
        Instant twoHoursAgo = Instant.now().minusSeconds(7200);
        DoseLog pending = buildDose(twoHoursAgo, DoseStatus.PENDING);
        when(doseLogRepository.findByIdAndPatientId(50L, 10L)).thenReturn(Optional.of(pending));
        when(doseLogRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        var dto = doseTrackingService.markTaken(10L, 50L, "Took after breakfast");
        assertEquals(DoseStatus.LATE, dto.status());
        assertNotNull(dto.actualTakenTimestamp());
    }

    @Test
    void snoozePreservesOriginalScheduledTimestamp() {
        Instant orig = Instant.now().plusSeconds(300);
        DoseLog pending = buildDose(orig, DoseStatus.PENDING);
        when(doseLogRepository.findByIdAndPatientId(50L, 10L)).thenReturn(Optional.of(pending));
        when(doseLogRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        var dto = doseTrackingService.snooze(10L, 50L, 15, "In meeting");
        assertEquals(DoseStatus.SNOOZED, dto.status());
        assertEquals(orig, dto.scheduledTimestamp());
        assertTrue(dto.effectiveDueTimestamp().isAfter(orig));
        assertEquals(1, dto.snoozeCount());
    }
}
