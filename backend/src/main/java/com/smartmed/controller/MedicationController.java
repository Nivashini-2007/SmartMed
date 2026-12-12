package com.smartmed.controller;

import com.smartmed.dto.ClinicalDtos.MedicationDto;
import com.smartmed.dto.ClinicalDtos.MedicationRequest;
import com.smartmed.entity.PatientProfile;
import com.smartmed.service.MedicationService;
import com.smartmed.service.PatientProfileService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/medications")
public class MedicationController {

    private final MedicationService medicationService;
    private final PatientProfileService patientProfileService;

    public MedicationController(MedicationService medicationService, PatientProfileService patientProfileService) {
        this.medicationService = medicationService;
        this.patientProfileService = patientProfileService;
    }

    @GetMapping
    public ResponseEntity<List<MedicationDto>> list(
            Authentication auth, @RequestParam(defaultValue = "false") boolean includeInactive) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        return ResponseEntity.ok(medicationService.listForPatient(patient.getId(), includeInactive));
    }

    @GetMapping("/{id}")
    public ResponseEntity<MedicationDto> getOne(Authentication auth, @PathVariable Long id) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        return ResponseEntity.ok(medicationService.getById(patient.getId(), id));
    }

    @PostMapping
    public ResponseEntity<MedicationDto> create(Authentication auth, @Valid @RequestBody MedicationRequest req) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        return ResponseEntity.status(HttpStatus.CREATED).body(medicationService.create(patient, req));
    }

    @PutMapping("/{id}")
    public ResponseEntity<MedicationDto> update(
            Authentication auth, @PathVariable Long id, @Valid @RequestBody MedicationRequest req) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        return ResponseEntity.ok(medicationService.update(patient.getId(), id, req));
    }

    @PatchMapping("/{id}/deactivate")
    public ResponseEntity<Map<String, Object>> deactivate(Authentication auth, @PathVariable Long id) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        medicationService.deactivate(patient.getId(), id);
        return ResponseEntity.ok(Map.of("medicationId", id, "active", false));
    }
}
