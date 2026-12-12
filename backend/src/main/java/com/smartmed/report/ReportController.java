package com.smartmed.report;

import com.smartmed.entity.PatientProfile;
import com.smartmed.service.PatientProfileService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.Map;

@RestController
@RequestMapping("/api/reports")
public class ReportController {

    private final ReportService reportService;
    private final PatientProfileService patientProfileService;

    public ReportController(ReportService reportService, PatientProfileService patientProfileService) {
        this.reportService = reportService;
        this.patientProfileService = patientProfileService;
    }

    @GetMapping("/summary")
    public ResponseEntity<Map<String, Object>> summary(
            Authentication auth,
            @RequestParam(defaultValue = "weekly") String period,
            @RequestParam(required = false) LocalDate from,
            @RequestParam(required = false) LocalDate to) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        return ResponseEntity.ok(reportService.generateReport(patient, period, from, to));
    }
}
