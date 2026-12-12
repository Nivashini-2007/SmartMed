package com.smartmed.controller;

import com.smartmed.dto.ClinicalDtos.*;
import com.smartmed.entity.DoseStatus;
import com.smartmed.entity.PatientProfile;
import com.smartmed.service.CaregiverService;
import com.smartmed.service.DoseTrackingService;
import com.smartmed.service.PatientProfileService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/patients")
public class PatientController {

    private final PatientProfileService patientProfileService;
    private final DoseTrackingService doseTrackingService;
    private final CaregiverService caregiverService;

    public PatientController(
            PatientProfileService patientProfileService,
            DoseTrackingService doseTrackingService,
            CaregiverService caregiverService) {
        this.patientProfileService = patientProfileService;
        this.doseTrackingService = doseTrackingService;
        this.caregiverService = caregiverService;
    }

    @GetMapping("/me")
    public ResponseEntity<PatientProfileDto> getProfile(Authentication auth) {
        return ResponseEntity.ok(patientProfileService.getProfileDto(auth.getName()));
    }

    @PutMapping("/me")
    public ResponseEntity<PatientProfileDto> updateProfile(
            Authentication auth, @Valid @RequestBody PatientProfileUpdateRequest req) {
        return ResponseEntity.ok(patientProfileService.updateProfile(auth.getName(), req));
    }

    @GetMapping("/me/dashboard")
    public ResponseEntity<Map<String, Object>> getDashboard(Authentication auth) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        List<DoseLogDto> today = doseTrackingService.getTodayDoses(patient);
        List<DoseLogDto> upcoming = doseTrackingService.getUpcomingDoses(patient);
        List<DoseLogDto> history = doseTrackingService.getHistory(patient);

        long taken = today.stream().filter(d -> d.status() == DoseStatus.TAKEN || d.status() == DoseStatus.LATE).count();
        long pending = today.stream().filter(d -> d.status() == DoseStatus.PENDING || d.status() == DoseStatus.SNOOZED).count();
        long missed = today.stream().filter(d -> d.status() == DoseStatus.MISSED).count();
        long skipped = today.stream().filter(d -> d.status() == DoseStatus.SKIPPED).count();

        return ResponseEntity.ok(Map.of(
                "patientName", patient.getUser().getFullName(),
                "timezone", patient.getTimezone(),
                "summary", Map.of(
                        "totalScheduled", today.size(),
                        "takenCount", taken,
                        "pendingCount", pending,
                        "missedCount", missed,
                        "skippedCount", skipped
                ),
                "todayDoses", today,
                "upcomingSchedule", upcoming,
                "recentHistory", history.stream().limit(10).toList()
        ));
    }

    @GetMapping("/me/caregivers")
    public ResponseEntity<List<CaregiverLinkDto>> listCaregivers(Authentication auth) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        return ResponseEntity.ok(caregiverService.listPatientCaregivers(patient.getId()));
    }

    @PostMapping("/me/caregivers/{linkId}/revoke")
    public ResponseEntity<CaregiverLinkDto> revokeCaregiver(Authentication auth, @PathVariable Long linkId) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        return ResponseEntity.ok(caregiverService.revokeLink(patient.getId(), linkId));
    }
}
