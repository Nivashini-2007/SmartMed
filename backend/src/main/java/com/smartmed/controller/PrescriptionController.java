package com.smartmed.controller;

import com.smartmed.dto.ClinicalDtos.PrescriptionDto;
import com.smartmed.dto.ClinicalDtos.PrescriptionRequest;
import com.smartmed.entity.PatientProfile;
import com.smartmed.service.PatientProfileService;
import com.smartmed.service.PrescriptionService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/prescriptions")
public class PrescriptionController {

    private final PrescriptionService prescriptionService;
    private final PatientProfileService patientProfileService;

    public PrescriptionController(PrescriptionService prescriptionService, PatientProfileService patientProfileService) {
        this.prescriptionService = prescriptionService;
        this.patientProfileService = patientProfileService;
    }

    @GetMapping
    public ResponseEntity<List<PrescriptionDto>> list(
            Authentication auth, @RequestParam(defaultValue = "false") boolean includeInactive) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        return ResponseEntity.ok(prescriptionService.listForPatient(patient.getId(), includeInactive));
    }

    @PostMapping
    public ResponseEntity<PrescriptionDto> create(Authentication auth, @Valid @RequestBody PrescriptionRequest req) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        return ResponseEntity.status(HttpStatus.CREATED).body(prescriptionService.create(patient, req));
    }

    @PutMapping("/{id}")
    public ResponseEntity<PrescriptionDto> update(
            Authentication auth, @PathVariable Long id, @Valid @RequestBody PrescriptionRequest req) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        return ResponseEntity.ok(prescriptionService.update(patient, id, req));
    }

    @PatchMapping("/{id}/deactivate")
    public ResponseEntity<Map<String, Object>> deactivate(Authentication auth, @PathVariable Long id) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        prescriptionService.deactivate(patient.getId(), id);
        return ResponseEntity.ok(Map.of("prescriptionId", id, "active", false));
    }
}
