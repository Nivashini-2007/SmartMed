package com.smartmed.analytics;

import com.smartmed.entity.PatientProfile;
import com.smartmed.exception.ResourceNotFoundException;
import com.smartmed.repository.MedicationRepository;
import com.smartmed.service.PatientProfileService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.Map;

@RestController
@RequestMapping("/api/adherence")
public class AnalyticsController {

    private final AdherenceAnalyticsService analyticsService;
    private final PatientProfileService patientProfileService;
    private final MedicationRepository medicationRepository;

    public AnalyticsController(
            AdherenceAnalyticsService analyticsService,
            PatientProfileService patientProfileService,
            MedicationRepository medicationRepository) {
        this.analyticsService = analyticsService;
        this.patientProfileService = patientProfileService;
        this.medicationRepository = medicationRepository;
    }

    @GetMapping("/today")
    public ResponseEntity<Map<String, Object>> today(Authentication auth) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        return ResponseEntity.ok(analyticsService.getToday(patient));
    }

    @GetMapping("/weekly")
    public ResponseEntity<Map<String, Object>> weekly(Authentication auth) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        return ResponseEntity.ok(analyticsService.getWeekly(patient));
    }

    @GetMapping("/monthly")
    public ResponseEntity<Map<String, Object>> monthly(Authentication auth) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        return ResponseEntity.ok(analyticsService.getMonthly(patient));
    }

    @GetMapping("/custom")
    public ResponseEntity<Map<String, Object>> custom(
            Authentication auth,
            @RequestParam(required = false) LocalDate from,
            @RequestParam(required = false) LocalDate to,
            @RequestParam(required = false) Long medicationId) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        Instant end = to != null ? to.plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant() : Instant.now();
        Instant start = from != null ? from.atStartOfDay(ZoneOffset.UTC).toInstant() : Instant.now().minus(14, ChronoUnit.DAYS);
        return ResponseEntity.ok(analyticsService.computeMetrics(patient, "CUSTOM", start, end, medicationId));
    }

    @GetMapping("/medication/{id}")
    public ResponseEntity<Map<String, Object>> byMedication(
            Authentication auth, @PathVariable Long id, @RequestParam(defaultValue = "30") int days) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        medicationRepository.findByIdAndPatientId(id, patient.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Medication not found"));
        return ResponseEntity.ok(analyticsService.getMedication(patient, id, Math.min(90, Math.max(1, days))));
    }
}
