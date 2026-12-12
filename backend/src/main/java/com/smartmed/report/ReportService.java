package com.smartmed.report;

import com.smartmed.analytics.AdherenceAnalyticsService;
import com.smartmed.entity.PatientProfile;
import com.smartmed.inventory.InventoryService;
import com.smartmed.repository.MedicationRepository;
import com.smartmed.risk.RiskAssessmentService;
import com.smartmed.service.MissedDoseAndAlertService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
public class ReportService {

    private final AdherenceAnalyticsService analyticsService;
    private final RiskAssessmentService riskService;
    private final MissedDoseAndAlertService alertService;
    private final InventoryService inventoryService;
    private final MedicationRepository medicationRepository;

    public ReportService(
            AdherenceAnalyticsService analyticsService,
            RiskAssessmentService riskService,
            MissedDoseAndAlertService alertService,
            InventoryService inventoryService,
            MedicationRepository medicationRepository) {
        this.analyticsService = analyticsService;
        this.riskService = riskService;
        this.alertService = alertService;
        this.inventoryService = inventoryService;
        this.medicationRepository = medicationRepository;
    }

    @Transactional
    public Map<String, Object> generateReport(PatientProfile patient, String period, LocalDate from, LocalDate to) {
        Instant now = Instant.now();
        Instant end = to != null ? to.plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant() : now;
        Instant start = switch (period.toLowerCase()) {
            case "daily" -> now.minus(1, ChronoUnit.DAYS);
            case "monthly" -> now.minus(30, ChronoUnit.DAYS);
            case "custom" -> from != null ? from.atStartOfDay(ZoneOffset.UTC).toInstant() : now.minus(7, ChronoUnit.DAYS);
            default -> now.minus(7, ChronoUnit.DAYS);
        };

        Map<String, Object> patientDto = new LinkedHashMap<>();
        patientDto.put("patientId", patient.getId());
        patientDto.put("fullName", patient.getUser().getFullName());
        patientDto.put("email", patient.getUser().getEmail());
        patientDto.put("phoneNumber", patient.getUser().getPhoneNumber());
        patientDto.put("timezone", patient.getTimezone());

        List<Map<String, Object>> meds = medicationRepository.findByPatientIdOrderByActiveDescCreatedAtDesc(patient.getId())
                .stream().map(med -> {
                    Map<String, Object> mm = new LinkedHashMap<>();
                    mm.put("medicationName", med.getMedicationName());
                    mm.put("genericName", med.getGenericName());
                    mm.put("strength", med.getStrength());
                    mm.put("dosageForm", med.getDosageForm());
                    mm.put("active", med.getActive());
                    return mm;
                }).toList();

        Map<String, Object> report = new LinkedHashMap<>();
        report.put("generatedAt", now);
        report.put("period", period.toUpperCase());
        report.put("startIso", start);
        report.put("endIso", end);
        report.put("patient", patientDto);
        report.put("medications", meds);
        report.put("adherence", analyticsService.computeMetrics(patient, period.toUpperCase(), start, end, null));
        report.put("riskAssessment", riskService.calculateAndSave(patient));
        report.put("alerts", alertService.listAlertsForPatient(patient.getId()));
        report.put("inventory", inventoryService.listForPatient(patient.getId()));
        return report;
    }
}
