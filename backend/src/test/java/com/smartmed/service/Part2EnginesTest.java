package com.smartmed.service;

import com.smartmed.analytics.AdherenceAnalyticsService;
import com.smartmed.entity.*;
import com.smartmed.inventory.InventoryService;
import com.smartmed.notification.*;
import com.smartmed.recommendation.RecommendationService;
import com.smartmed.repository.*;
import com.smartmed.risk.RiskAssessmentService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.ObjectProvider;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class Part2EnginesTest {

    @Mock private NotificationRepository notificationRepository;
    @Mock private UserRepository userRepository;
    @Mock private DoseLogRepository doseLogRepository;
    @Mock private MissedDoseAndAlertService alertService;
    @Mock private MedicationInventoryRepository inventoryRepository;
    @Mock private RefillRecordRepository refillRepository;
    @Mock private MedicationRepository medicationRepository;
    @Mock private PrescriptionRepository prescriptionRepository;
    @Mock private RiskAssessmentRepository riskRepository;
    @Mock private CaregiverPatientRepository linkRepository;
    @Mock private ReminderRecommendationRepository recommendationRepository;
    @Mock private ObjectProvider<org.springframework.mail.javamail.JavaMailSender> mailSenderProvider;

    private PatientProfile samplePatient() {
        User u = new User();
        u.setId(1L);
        u.setFullName("Alice Patient");
        u.setEmail("alice@example.com");
        u.setPhoneNumber("+15551112222");
        u.setRole(Role.PATIENT);
        u.setActive(true);

        PatientProfile p = new PatientProfile();
        p.setId(10L);
        p.setUser(u);
        p.setTimezone("UTC");
        p.setReminderLeadMinutes(15);
        p.setPreferredReminderChannel("IN_APP");
        return p;
    }

    private DoseLog buildDose(PatientProfile p, DoseStatus status, Instant scheduledAt, String timeStr, int snoozes) {
        Medication med = new Medication();
        med.setId(100L);
        med.setMedicationName("Lisinopril");
        med.setStrength("10mg");
        med.setDosageForm("Tablet");

        Prescription rx = new Prescription();
        rx.setId(200L);
        rx.setPatient(p);
        rx.setMedication(med);
        rx.setDosageAmount(BigDecimal.ONE);
        rx.setDosageUnit("tablet");
        rx.setFrequency(Frequency.ONCE_DAILY);

        MedicationSchedule sched = new MedicationSchedule();
        sched.setId(300L);
        sched.setPrescription(rx);
        sched.setScheduledTime(timeStr);
        sched.setTimezone("UTC");

        DoseLog d = new DoseLog();
        d.setId(new Random().nextLong(1, 10000));
        d.setPatient(p);
        d.setSchedule(sched);
        d.setScheduledTimestamp(scheduledAt);
        d.setEffectiveDueTimestamp(scheduledAt);
        d.setStatus(status);
        d.setSnoozeCount(snoozes);
        return d;
    }

    @Test
    void smsProviderMarksMockModeExplicitlyWithoutCredentials() {
        SmsNotificationService sms = new SmsNotificationService("", "", "");
        NotificationDispatchResult res = sms.send("+15551112222", "Reminder");
        assertEquals(NotificationStatus.MOCK_DELIVERY, res.status());
        assertTrue(res.providerResponse().contains("[MOCK_SMS]"));
    }

    @Test
    void notificationCreationIsIdempotent() {
        NotificationService svc = new NotificationService(
                notificationRepository, userRepository, doseLogRepository,
                new InAppNotificationService(),
                new EmailNotificationService(mailSenderProvider, "", "", "noreply@smartmed.local"),
                new SmsNotificationService("", "", "")
        );
        PatientProfile p = samplePatient();
        when(notificationRepository.existsByIdempotencyKey("MED_REMINDER:1:IN_APP")).thenReturn(true);

        var res = svc.createAndDispatch(p.getUser(), null, NotificationType.MEDICATION_REMINDER,
                "Title", "Body", NotificationChannel.IN_APP, Instant.now(), "MED_REMINDER:1:IN_APP");
        assertTrue(res.isEmpty());
        verify(notificationRepository, never()).save(any());
    }

    @Test
    void adherenceCalculationExcludesPendingAndHandlesZeroDenominator() {
        PatientProfile p = samplePatient();
        AdherenceAnalyticsService analytics = new AdherenceAnalyticsService(doseLogRepository, alertService);
        Instant now = Instant.now();

        List<DoseLog> doses = List.of(
                buildDose(p, DoseStatus.TAKEN, now.minus(3, ChronoUnit.HOURS), "08:00", 0),
                buildDose(p, DoseStatus.LATE, now.minus(2, ChronoUnit.HOURS), "10:00", 0),
                buildDose(p, DoseStatus.MISSED, now.minus(1, ChronoUnit.HOURS), "12:00", 0),
                buildDose(p, DoseStatus.PENDING, now.minus(10, ChronoUnit.MINUTES), "14:00", 0)
        );
        when(doseLogRepository.findByPatientIdAndScheduledTimestampBetweenOrderByScheduledTimestampAsc(any(), any(), any()))
                .thenReturn(doses);

        var metrics = analytics.computeMetrics(p, "WEEKLY", now.minus(7, ChronoUnit.DAYS), now, null);
        assertEquals(3, metrics.get("eligibleDoses"));
        assertEquals(2, metrics.get("takenDoses"));
        assertEquals(66.7, metrics.get("adherencePercentage"));

        when(doseLogRepository.findByPatientIdAndScheduledTimestampBetweenOrderByScheduledTimestampAsc(any(), any(), any()))
                .thenReturn(List.of());
        var emptyMetrics = analytics.computeMetrics(p, "TODAY", now.minus(1, ChronoUnit.DAYS), now, null);
        assertNull(emptyMetrics.get("adherencePercentage"));
    }

    @Test
    void inventoryRefillComputesEstimatedDaysRemaining() {
        PatientProfile p = samplePatient();
        Medication med = new Medication();
        med.setId(5L);
        med.setMedicationName("Metformin");
        med.setStrength("500mg");
        med.setDosageForm("Tablet");

        MedicationInventory inv = new MedicationInventory();
        inv.setId(9L);
        inv.setPatient(p);
        inv.setMedication(med);
        inv.setQuantityRemaining(BigDecimal.valueOf(4));
        inv.setUnit("tablets");
        inv.setDailyConsumption(BigDecimal.valueOf(2));
        inv.setReorderThreshold(BigDecimal.valueOf(6));

        NotificationService mockNotify = mock(NotificationService.class);
        InventoryService invService = new InventoryService(inventoryRepository, refillRepository, medicationRepository, mockNotify);
        when(inventoryRepository.findByIdAndPatientId(9L, 10L)).thenReturn(Optional.of(inv));
        when(inventoryRepository.save(any())).thenAnswer(i -> i.getArgument(0));

        var updated = invService.recordRefill(p, 9L, BigDecimal.valueOf(20), LocalDate.now(), "Pharmacy refill");
        assertEquals(new BigDecimal("24.00"), updated.get("quantityRemaining"));
        assertEquals(12.0, updated.get("estimatedDaysRemaining"));
        assertEquals(false, updated.get("lowStock"));
    }

    @Test
    void riskEngineReturnsInsufficientDataBelowFiveDosesAndHighRiskOnMultipleMissed() {
        PatientProfile p = samplePatient();
        RiskAssessmentService riskService = new RiskAssessmentService(
                doseLogRepository, medicationRepository, prescriptionRepository, riskRepository);

        when(riskRepository.save(any())).thenAnswer(i -> {
            RiskAssessment ra = i.getArgument(0);
            ra.setId(1L);
            return ra;
        });

        when(doseLogRepository.findByPatientIdAndScheduledTimestampAfterOrderByScheduledTimestampAsc(any(), any()))
                .thenReturn(List.of(buildDose(p, DoseStatus.TAKEN, Instant.now().minus(1, ChronoUnit.DAYS), "08:00", 0)));
        var insufficient = riskService.calculateAndSave(p);
        assertEquals("INSUFFICIENT_DATA", insufficient.get("riskLevel"));
        assertNull(insufficient.get("score"));

        Instant base = Instant.now().minus(3, ChronoUnit.DAYS);
        List<DoseLog> missedHistory = List.of(
                buildDose(p, DoseStatus.MISSED, base, "08:00", 0),
                buildDose(p, DoseStatus.MISSED, base.plus(1, ChronoUnit.HOURS), "09:00", 0),
                buildDose(p, DoseStatus.MISSED, base.plus(2, ChronoUnit.HOURS), "10:00", 0),
                buildDose(p, DoseStatus.MISSED, base.plus(3, ChronoUnit.HOURS), "11:00", 0),
                buildDose(p, DoseStatus.LATE, base.plus(4, ChronoUnit.HOURS), "12:00", 1)
        );
        when(doseLogRepository.findByPatientIdAndScheduledTimestampAfterOrderByScheduledTimestampAsc(any(), any()))
                .thenReturn(missedHistory);
        when(medicationRepository.countByPatientIdAndActiveTrue(10L)).thenReturn(1L);
        when(prescriptionRepository.countByPatientIdAndActiveTrue(10L)).thenReturn(1L);

        var highRisk = riskService.calculateAndSave(p);
        assertEquals("HIGH", highRisk.get("riskLevel"));
        assertTrue(((Integer) highRisk.get("score")) > 60);
    }

    @Test
    void recommendationEngineNeverSuggestsDosageChanges() {
        PatientProfile p = samplePatient();
        RecommendationService recService = new RecommendationService(
                doseLogRepository, linkRepository, recommendationRepository);

        Instant now = Instant.now().minus(1, ChronoUnit.DAYS);
        List<DoseLog> history = List.of(
                buildDose(p, DoseStatus.TAKEN, now, "08:00", 0),
                buildDose(p, DoseStatus.TAKEN, now.plus(1, ChronoUnit.HOURS), "09:00", 0),
                buildDose(p, DoseStatus.MISSED, now.plus(2, ChronoUnit.HOURS), "20:00", 1),
                buildDose(p, DoseStatus.MISSED, now.plus(3, ChronoUnit.HOURS), "21:00", 2)
        );
        when(doseLogRepository.findByPatientIdAndScheduledTimestampAfterOrderByScheduledTimestampAsc(any(), any()))
                .thenReturn(history);
        when(recommendationRepository.saveAll(any())).thenAnswer(i -> i.getArgument(0));

        var recs = recService.generateForPatient(p);
        assertFalse(recs.isEmpty());
        for (var rec : recs) {
            String text = (rec.get("title") + " " + rec.get("suggestedAction")).toLowerCase();
            assertFalse(text.contains("increase dosage") || text.contains("stop taking"));
        }
    }
}
