package com.smartmed.controller;

import com.smartmed.entity.PatientProfile;
import com.smartmed.service.MissedDoseAndAlertService;
import com.smartmed.service.PatientProfileService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/alerts")
public class AlertController {

    private final MissedDoseAndAlertService alertService;
    private final PatientProfileService patientProfileService;

    public AlertController(MissedDoseAndAlertService alertService, PatientProfileService patientProfileService) {
        this.alertService = alertService;
        this.patientProfileService = patientProfileService;
    }

    @GetMapping
    public ResponseEntity<List<Map<String, Object>>> list(
            Authentication auth, @RequestParam(required = false) Long patientId) {
        boolean isCaregiver = auth.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals("ROLE_CAREGIVER"));
        if (isCaregiver) {
            return ResponseEntity.ok(alertService.listAlertsForCaregiver(auth.getName(), patientId));
        }
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        alertService.evaluateMissedDosesAndAlerts(patient);
        return ResponseEntity.ok(alertService.listAlertsForPatient(patient.getId()));
    }

    @PostMapping("/{id}/acknowledge")
    @PreAuthorize("hasRole('CAREGIVER')")
    public ResponseEntity<Map<String, Object>> acknowledge(Authentication auth, @PathVariable Long id) {
        return ResponseEntity.ok(alertService.acknowledgeAlert(auth.getName(), id));
    }

    @PostMapping("/{id}/resolve")
    @PreAuthorize("hasRole('CAREGIVER')")
    public ResponseEntity<Map<String, Object>> resolve(Authentication auth, @PathVariable Long id) {
        return ResponseEntity.ok(alertService.resolveAlert(auth.getName(), id));
    }
}
