package com.smartmed.service;

import com.smartmed.entity.*;
import com.smartmed.exception.ResourceNotFoundException;
import com.smartmed.exception.UnauthorizedAccessException;
import com.smartmed.notification.NotificationService;
import com.smartmed.repository.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
public class MissedDoseAndAlertService {

    private final DoseTrackingService doseTrackingService;
    private final DoseLogRepository doseLogRepository;
    private final AlertRepository alertRepository;
    private final CaregiverPatientRepository linkRepository;
    private final CaregiverProfileRepository caregiverRepository;
    private final PatientProfileRepository patientRepository;
    private final NotificationService notificationService;
    private final int caregiverAlertThreshold;
    private final int highAlertThreshold;
    private final int lowAdherenceThreshold;

    public MissedDoseAndAlertService(
            DoseTrackingService doseTrackingService,
            DoseLogRepository doseLogRepository,
            AlertRepository alertRepository,
            CaregiverPatientRepository linkRepository,
            CaregiverProfileRepository caregiverRepository,
            PatientProfileRepository patientRepository,
            NotificationService notificationService,
            @Value("${smartmed.alerts.caregiver-missed-threshold:2}") int caregiverAlertThreshold,
            @Value("${smartmed.alerts.high-missed-threshold:3}") int highAlertThreshold,
            @Value("${smartmed.alerts.low-adherence-threshold:70}") int lowAdherenceThreshold) {
        this.doseTrackingService = doseTrackingService;
        this.doseLogRepository = doseLogRepository;
        this.alertRepository = alertRepository;
        this.linkRepository = linkRepository;
        this.caregiverRepository = caregiverRepository;
        this.patientRepository = patientRepository;
        this.notificationService = notificationService;
        this.caregiverAlertThreshold = Math.max(1, caregiverAlertThreshold);
        this.highAlertThreshold = Math.max(2, highAlertThreshold);
        this.lowAdherenceThreshold = Math.min(95, Math.max(30, lowAdherenceThreshold));
    }

    @Transactional
    public int evaluateMissedDosesAndAlerts(PatientProfile patient) {
        doseTrackingService.evaluateMissed(patient.getId());
        int alertsCreated = 0;

        List<DoseLog> recentMissed = doseLogRepository
                .findByPatientIdAndStatusOrderByScheduledTimestampDesc(patient.getId(), DoseStatus.MISSED);

        for (DoseLog d : recentMissed.stream().limit(20).toList()) {
            Medication med = d.getSchedule().getPrescription().getMedication();
            notificationService.createAndDispatch(
                    patient.getUser(), d, NotificationType.MISSED_DOSE,
                    "Missed dose recorded: " + med.getMedicationName() + " " + med.getStrength(),
                    "Your scheduled dose was marked missed after the grace window expired.",
                    NotificationChannel.IN_APP, d.getScheduledTimestamp(),
                    "MISSED_DOSE_NOTIFY:" + d.getId()
            );
        }

        Instant sevenDaysAgo = Instant.now().minus(7, ChronoUnit.DAYS);
        Instant fourteenDaysAgo = Instant.now().minus(14, ChronoUnit.DAYS);

        long missed7 = recentMissed.stream()
                .filter(d -> !d.getScheduledTimestamp().isBefore(sevenDaysAgo))
                .count();

        List<DoseLog> last14Eligible = doseLogRepository
                .findByPatientIdAndScheduledTimestampAfterOrderByScheduledTimestampAsc(patient.getId(), fourteenDaysAgo)
                .stream()
                .filter(d -> d.getStatus() == DoseStatus.TAKEN || d.getStatus() == DoseStatus.LATE
                        || d.getStatus() == DoseStatus.MISSED || d.getStatus() == DoseStatus.SKIPPED)
                .toList();

        long taken14 = last14Eligible.stream()
                .filter(d -> d.getStatus() == DoseStatus.TAKEN || d.getStatus() == DoseStatus.LATE)
                .count();
        int adherence14Pct = last14Eligible.isEmpty() ? 100 : (int) Math.round((taken14 * 100.0) / last14Eligible.size());

        List<CaregiverPatient> activeLinks = linkRepository.findByPatientIdOrderByCreatedAtDesc(patient.getId())
                .stream().filter(l -> l.getStatus() == LinkStatus.ACTIVE).toList();

        String todayKey = LocalDate.now(ZoneOffset.UTC).toString();
        DoseLog latestMissed = recentMissed.isEmpty() ? null : recentMissed.get(0);

        for (CaregiverPatient link : activeLinks) {
            CaregiverProfile cg = link.getCaregiver();
            if (missed7 >= highAlertThreshold) {
                String key = "HIGH_MISSED:" + patient.getId() + ":" + cg.getId() + ":" + todayKey + ":" + missed7;
                String msg = patient.getUser().getFullName() + " has " + missed7 + " missed doses in the last 7 days.";
                if (createAlertIdempotent(patient, cg, latestMissed, "MULTIPLE_MISSED_DOSES", AlertSeverity.HIGH, msg, key)) {
                    alertsCreated++;
                    notificationService.createAndDispatch(
                            cg.getUser(), latestMissed, NotificationType.CAREGIVER_ALERT,
                            "High Priority Alert: " + patient.getUser().getFullName(), msg,
                            NotificationChannel.IN_APP, Instant.now(), "NOTIFY_" + key
                    );
                }
            } else if (missed7 >= caregiverAlertThreshold) {
                String key = "REPEATED_MISSED:" + patient.getId() + ":" + cg.getId() + ":" + todayKey + ":" + missed7;
                String msg = patient.getUser().getFullName() + " has " + missed7 + " missed doses in the last 7 days.";
                if (createAlertIdempotent(patient, cg, latestMissed, "REPEATED_MISSED_DOSES", AlertSeverity.MEDIUM, msg, key)) {
                    alertsCreated++;
                    notificationService.createAndDispatch(
                            cg.getUser(), latestMissed, NotificationType.CAREGIVER_ALERT,
                            "Caregiver Alert: " + patient.getUser().getFullName(), msg,
                            NotificationChannel.IN_APP, Instant.now(), "NOTIFY_" + key
                    );
                }
            }

            if (last14Eligible.size() >= 4 && adherence14Pct < lowAdherenceThreshold) {
                AlertSeverity severity = adherence14Pct < 50 ? AlertSeverity.HIGH : AlertSeverity.MEDIUM;
                String key = "LOW_ADHERENCE:" + patient.getId() + ":" + cg.getId() + ":" + todayKey;
                String msg = patient.getUser().getFullName() + "'s 14-day adherence is " + adherence14Pct + "%.";
                if (createAlertIdempotent(patient, cg, null, "LOW_ADHERENCE_WARNING", severity, msg, key)) {
                    alertsCreated++;
                    notificationService.createAndDispatch(
                            cg.getUser(), null, NotificationType.CAREGIVER_ALERT,
                            "Adherence Warning: " + patient.getUser().getFullName(), msg,
                            NotificationChannel.IN_APP, Instant.now(), "NOTIFY_" + key
                    );
                }
            }
        }
        return alertsCreated;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listAlertsForCaregiver(String email, Long patientId) {
        CaregiverProfile cg = caregiverRepository.findByUserEmailIgnoreCase(email)
                .orElseThrow(() -> new ResourceNotFoundException("Caregiver profile not found"));
        List<Alert> raw = patientId != null
                ? alertRepository.findByCaregiverIdAndPatientIdOrderByCreatedAtDesc(cg.getId(), patientId)
                : alertRepository.findByCaregiverIdOrderByCreatedAtDesc(cg.getId());
        return raw.stream()
                .filter(a -> linkRepository.existsByCaregiverIdAndPatientIdAndStatus(cg.getId(), a.getPatient().getId(), LinkStatus.ACTIVE))
                .map(this::toDto)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listAlertsForPatient(Long patientId) {
        return alertRepository.findByPatientIdOrderByCreatedAtDesc(patientId).stream().map(this::toDto).toList();
    }

    @Transactional
    public Map<String, Object> acknowledgeAlert(String caregiverEmail, Long alertId) {
        Alert alert = requireAuthorizedCaregiverAlert(caregiverEmail, alertId);
        alert.setStatus(AlertStatus.ACKNOWLEDGED);
        if (alert.getAcknowledgedAt() == null) alert.setAcknowledgedAt(Instant.now());
        return toDto(alertRepository.save(alert));
    }

    @Transactional
    public Map<String, Object> resolveAlert(String caregiverEmail, Long alertId) {
        Alert alert = requireAuthorizedCaregiverAlert(caregiverEmail, alertId);
        Instant now = Instant.now();
        alert.setStatus(AlertStatus.RESOLVED);
        if (alert.getAcknowledgedAt() == null) alert.setAcknowledgedAt(now);
        alert.setResolvedAt(now);
        return toDto(alertRepository.save(alert));
    }

    private Alert requireAuthorizedCaregiverAlert(String email, Long alertId) {
        CaregiverProfile cg = caregiverRepository.findByUserEmailIgnoreCase(email)
                .orElseThrow(() -> new ResourceNotFoundException("Caregiver profile not found"));
        Alert alert = alertRepository.findByIdAndCaregiverId(alertId, cg.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Alert not found"));
        if (!linkRepository.existsByCaregiverIdAndPatientIdAndStatus(cg.getId(), alert.getPatient().getId(), LinkStatus.ACTIVE)) {
            throw new UnauthorizedAccessException("Active caregiver link required to update alert");
        }
        return alert;
    }

    private boolean createAlertIdempotent(
            PatientProfile patient, CaregiverProfile caregiver, DoseLog dose,
            String type, AlertSeverity severity, String message, String key) {
        if (alertRepository.existsByIdempotencyKey(key)) return false;
        Alert alert = new Alert();
        alert.setPatient(patient);
        alert.setCaregiver(caregiver);
        alert.setDose(dose);
        alert.setAlertType(type);
        alert.setSeverity(severity);
        alert.setMessage(message);
        alert.setStatus(AlertStatus.OPEN);
        alert.setIdempotencyKey(key);
        alertRepository.save(alert);
        return true;
    }

    private Map<String, Object> toDto(Alert a) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", a.getId());
        m.put("patientId", a.getPatient().getId());
        m.put("patientName", a.getPatient().getUser().getFullName());
        m.put("caregiverId", a.getCaregiver() != null ? a.getCaregiver().getId() : null);
        m.put("doseId", a.getDose() != null ? a.getDose().getId() : null);
        m.put("alertType", a.getAlertType());
        m.put("severity", a.getSeverity().name());
        m.put("message", a.getMessage());
        m.put("status", a.getStatus().name());
        m.put("acknowledgedAt", a.getAcknowledgedAt());
        m.put("resolvedAt", a.getResolvedAt());
        m.put("createdAt", a.getCreatedAt());
        return m;
    }
}
