package com.smartmed.risk;

import com.smartmed.entity.PatientProfile;
import com.smartmed.service.MissedDoseAndAlertService;
import com.smartmed.service.PatientProfileService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/risk")
public class RiskController {

    private final RiskAssessmentService riskService;
    private final PatientProfileService patientProfileService;
    private final MissedDoseAndAlertService alertService;

    public RiskController(
            RiskAssessmentService riskService,
            PatientProfileService patientProfileService,
            MissedDoseAndAlertService alertService) {
        this.riskService = riskService;
        this.patientProfileService = patientProfileService;
        this.alertService = alertService;
    }

    @GetMapping("/current")
    public ResponseEntity<Map<String, Object>> current(Authentication auth) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        alertService.evaluateMissedDosesAndAlerts(patient);
        return ResponseEntity.ok(riskService.calculateAndSave(patient));
    }

    @GetMapping("/history")
    public ResponseEntity<List<Map<String, Object>>> history(Authentication auth) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        return ResponseEntity.ok(riskService.getHistory(patient.getId()));
    }
}
