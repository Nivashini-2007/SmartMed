package com.smartmed.controller;

import com.smartmed.dto.ClinicalDtos.DoseActionRequest;
import com.smartmed.dto.ClinicalDtos.DoseLogDto;
import com.smartmed.dto.ClinicalDtos.SnoozeRequest;
import com.smartmed.entity.PatientProfile;
import com.smartmed.service.DoseTrackingService;
import com.smartmed.service.PatientProfileService;
import com.smartmed.service.ScheduleEngineService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class DoseController {

    private final DoseTrackingService doseTrackingService;
    private final PatientProfileService patientProfileService;
    private final ScheduleEngineService scheduleEngineService;

    public DoseController(
            DoseTrackingService doseTrackingService,
            PatientProfileService patientProfileService,
            ScheduleEngineService scheduleEngineService) {
        this.doseTrackingService = doseTrackingService;
        this.patientProfileService = patientProfileService;
        this.scheduleEngineService = scheduleEngineService;
    }

    @PostMapping("/schedules/generate")
    public ResponseEntity<Map<String, Object>> generate(
            Authentication auth, @RequestBody(required = false) Map<String, Integer> body) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        Integer windowDays = body != null ? body.get("windowDays") : null;
        int generated = scheduleEngineService.generateDosesForPatient(patient, windowDays);
        return ResponseEntity.ok(Map.of("generatedCount", generated));
    }

    @GetMapping("/doses/today")
    public ResponseEntity<List<DoseLogDto>> today(Authentication auth) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        return ResponseEntity.ok(doseTrackingService.getTodayDoses(patient));
    }

    @GetMapping("/doses/upcoming")
    public ResponseEntity<List<DoseLogDto>> upcoming(Authentication auth) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        return ResponseEntity.ok(doseTrackingService.getUpcomingDoses(patient));
    }

    @GetMapping("/doses/history")
    public ResponseEntity<List<DoseLogDto>> history(Authentication auth) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        return ResponseEntity.ok(doseTrackingService.getHistory(patient));
    }

    @PostMapping("/doses/{id}/taken")
    public ResponseEntity<DoseLogDto> markTaken(
            Authentication auth, @PathVariable Long id, @RequestBody(required = false) @Valid DoseActionRequest req) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        return ResponseEntity.ok(doseTrackingService.markTaken(patient.getId(), id, req != null ? req.notes() : null));
    }

    @PostMapping("/doses/{id}/skipped")
    public ResponseEntity<DoseLogDto> markSkipped(
            Authentication auth, @PathVariable Long id, @RequestBody(required = false) @Valid DoseActionRequest req) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        return ResponseEntity.ok(doseTrackingService.markSkipped(patient.getId(), id, req != null ? req.notes() : null));
    }

    @PostMapping("/doses/{id}/snooze")
    public ResponseEntity<DoseLogDto> snooze(
            Authentication auth, @PathVariable Long id, @RequestBody(required = false) @Valid SnoozeRequest req) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        int minutes = req != null && req.minutes() != null ? req.minutes() : 15;
        String notes = req != null ? req.notes() : null;
        return ResponseEntity.ok(doseTrackingService.snooze(patient.getId(), id, minutes, notes));
    }
}
