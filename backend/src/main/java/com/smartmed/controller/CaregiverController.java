package com.smartmed.controller;

import com.smartmed.analytics.AdherenceAnalyticsService;
import com.smartmed.dto.ClinicalDtos.*;
import com.smartmed.entity.PatientProfile;
import com.smartmed.inventory.InventoryService;
import com.smartmed.recommendation.RecommendationService;
import com.smartmed.report.ReportService;
import com.smartmed.risk.RiskAssessmentService;
import com.smartmed.service.CaregiverService;
import com.smartmed.service.MissedDoseAndAlertService;
import com.smartmed.service.PatientProfileService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/caregivers")
public class CaregiverController {

    private final CaregiverService caregiverService;
    private final PatientProfileService patientProfileService;
    private final AdherenceAnalyticsService analyticsService;
    private final RiskAssessmentService riskService;
    private final RecommendationService recommendationService;
    private final MissedDoseAndAlertService alertService;
    private final InventoryService inventoryService;
    private final ReportService reportService;

    public CaregiverController(
            CaregiverService caregiverService,
            PatientProfileService patientProfileService,
            AdherenceAnalyticsService analyticsService,
            RiskAssessmentService riskService,
            RecommendationService recommendationService,
            MissedDoseAndAlertService alertService,
            InventoryService inventoryService,
            ReportService reportService) {
        this.caregiverService = caregiverService;
        this.patientProfileService = patientProfileService;
        this.analyticsService = analyticsService;
        this.riskService = riskService;
        this.recommendationService = recommendationService;
        this.alertService = alertService;
        this.inventoryService = inventoryService;
        this.reportService = reportService;
    }

    @PutMapping("/me")
    @PreAuthorize("hasRole('CAREGIVER')")
    public ResponseEntity<Map<String, Object>> updateProfile(
            Authentication auth, @Valid @RequestBody CaregiverProfileUpdateRequest req) {
        return ResponseEntity.ok(caregiverService.updateProfile(auth.getName(), req));
    }

    @PostMapping("/invitations")
    @PreAuthorize("hasRole('PATIENT')")
    public ResponseEntity<CaregiverLinkDto> inviteCaregiver(
            Authentication auth, @Valid @RequestBody CaregiverInvitationRequest req) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        return ResponseEntity.status(HttpStatus.CREATED).body(caregiverService.inviteCaregiver(patient, req));
    }

    @GetMapping("/invitations")
    @PreAuthorize("hasRole('CAREGIVER')")
    public ResponseEntity<List<CaregiverLinkDto>> listPendingInvitations(Authentication auth) {
        return ResponseEntity.ok(caregiverService.listPendingInvitations(auth.getName()));
    }

    @PostMapping("/invitations/{linkId}/accept")
    @PreAuthorize("hasRole('CAREGIVER')")
    public ResponseEntity<CaregiverLinkDto> acceptInvitation(Authentication auth, @PathVariable Long linkId) {
        return ResponseEntity.ok(caregiverService.acceptInvitation(auth.getName(), linkId));
    }

    @PostMapping("/invitations/{linkId}/decline")
    @PreAuthorize("hasRole('CAREGIVER')")
    public ResponseEntity<CaregiverLinkDto> declineInvitation(Authentication auth, @PathVariable Long linkId) {
        return ResponseEntity.ok(caregiverService.declineInvitation(auth.getName(), linkId));
    }

    @GetMapping("/patients")
    @PreAuthorize("hasRole('CAREGIVER')")
    public ResponseEntity<List<CaregiverLinkDto>> listLinkedPatients(Authentication auth) {
        return ResponseEntity.ok(caregiverService.listLinkedPatients(auth.getName()));
    }

    @GetMapping("/patients/{patientId}/overview")
    @PreAuthorize("hasRole('CAREGIVER')")
    public ResponseEntity<Map<String, Object>> getPatientOverview(Authentication auth, @PathVariable Long patientId) {
        return ResponseEntity.ok(caregiverService.getPatientOverview(auth.getName(), patientId));
    }

    @GetMapping("/patients/{patientId}/medications")
    @PreAuthorize("hasRole('CAREGIVER')")
    public ResponseEntity<Map<String, Object>> getPatientMedications(Authentication auth, @PathVariable Long patientId) {
        return ResponseEntity.ok(caregiverService.getPatientMedications(auth.getName(), patientId));
    }

    @GetMapping("/patients/{patientId}/schedule")
    @PreAuthorize("hasRole('CAREGIVER')")
    public ResponseEntity<Map<String, Object>> getPatientSchedule(Authentication auth, @PathVariable Long patientId) {
        return ResponseEntity.ok(caregiverService.getPatientSchedule(auth.getName(), patientId));
    }

    @GetMapping("/patients/{patientId}/adherence")
    @PreAuthorize("hasRole('CAREGIVER')")
    public ResponseEntity<Map<String, Object>> getPatientAdherence(Authentication auth, @PathVariable Long patientId) {
        PatientProfile patient = caregiverService.verifyActiveAccess(auth.getName(), patientId);
        return ResponseEntity.ok(Map.of(
                "today", analyticsService.getToday(patient),
                "weekly", analyticsService.getWeekly(patient),
                "monthly", analyticsService.getMonthly(patient)
        ));
    }

    @GetMapping("/patients/{patientId}/risk")
    @PreAuthorize("hasRole('CAREGIVER')")
    public ResponseEntity<Map<String, Object>> getPatientRisk(Authentication auth, @PathVariable Long patientId) {
        PatientProfile patient = caregiverService.verifyActiveAccess(auth.getName(), patientId);
        return ResponseEntity.ok(Map.of(
                "current", riskService.calculateAndSave(patient),
                "history", riskService.getHistory(patient.getId()),
                "recommendations", recommendationService.generateForPatient(patient)
        ));
    }

    @GetMapping("/patients/{patientId}/alerts")
    @PreAuthorize("hasRole('CAREGIVER')")
    public ResponseEntity<List<Map<String, Object>>> getPatientAlerts(Authentication auth, @PathVariable Long patientId) {
        PatientProfile patient = caregiverService.verifyActiveAccess(auth.getName(), patientId);
        alertService.evaluateMissedDosesAndAlerts(patient);
        return ResponseEntity.ok(alertService.listAlertsForCaregiver(auth.getName(), patientId));
    }

    @GetMapping("/patients/{patientId}/inventory")
    @PreAuthorize("hasRole('CAREGIVER')")
    public ResponseEntity<List<Map<String, Object>>> getPatientInventory(Authentication auth, @PathVariable Long patientId) {
        PatientProfile patient = caregiverService.verifyActiveAccess(auth.getName(), patientId);
        return ResponseEntity.ok(inventoryService.listForPatient(patient.getId()));
    }

    @GetMapping("/patients/{patientId}/report")
    @PreAuthorize("hasRole('CAREGIVER')")
    public ResponseEntity<Map<String, Object>> getPatientReport(
            Authentication auth,
            @PathVariable Long patientId,
            @RequestParam(defaultValue = "weekly") String period,
            @RequestParam(required = false) LocalDate from,
            @RequestParam(required = false) LocalDate to) {
        PatientProfile patient = caregiverService.verifyActiveAccess(auth.getName(), patientId);
        return ResponseEntity.ok(reportService.generateReport(patient, period, from, to));
    }
}
