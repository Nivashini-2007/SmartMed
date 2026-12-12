package com.smartmed.service;

import com.smartmed.dto.ClinicalDtos.PrescriptionRequest;
import com.smartmed.entity.*;
import com.smartmed.exception.BusinessRuleException;
import com.smartmed.mapper.SmartMedMapper;
import com.smartmed.repository.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.assertThrows;

@ExtendWith(MockitoExtension.class)
class PrescriptionAndScheduleTest {

    @Mock private PrescriptionRepository prescriptionRepository;
    @Mock private MedicationRepository medicationRepository;
    @Mock private MedicationScheduleRepository scheduleRepository;
    @Mock private DoseLogRepository doseLogRepository;
    @Mock private ScheduleEngineService scheduleEngineService;
    @Spy private SmartMedMapper mapper = new SmartMedMapper();

    @InjectMocks private PrescriptionService prescriptionService;

    @Test
    void rejectsEndDateBeforeStartDate() {
        PatientProfile p = new PatientProfile();
        p.setId(1L);
        PrescriptionRequest req = new PrescriptionRequest(
                1L, BigDecimal.ONE, "tablet", Frequency.TWICE_DAILY,
                LocalDate.of(2026, 5, 10), LocalDate.of(2026, 5, 1),
                null, null, null);

        assertThrows(BusinessRuleException.class, () -> prescriptionService.create(p, req));
    }
}
