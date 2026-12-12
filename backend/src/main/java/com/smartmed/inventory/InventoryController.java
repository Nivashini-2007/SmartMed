package com.smartmed.inventory;

import com.smartmed.entity.PatientProfile;
import com.smartmed.exception.ResourceNotFoundException;
import com.smartmed.repository.MedicationInventoryRepository;
import com.smartmed.service.PatientProfileService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/inventory")
public class InventoryController {

    public record InventoryRequest(
            @NotNull Long medicationId,
            @NotNull @DecimalMin("0.0") BigDecimal quantityRemaining,
            @NotBlank String unit,
            @NotNull @DecimalMin("0.0") BigDecimal dailyConsumption,
            @NotNull @DecimalMin("0.0") BigDecimal reorderThreshold
    ) {}

    public record RefillRequest(
            @NotNull @DecimalMin("0.01") BigDecimal quantityAdded,
            @NotNull LocalDate refillDate,
            String notes
    ) {}

    private final InventoryService inventoryService;
    private final PatientProfileService patientProfileService;
    private final MedicationInventoryRepository inventoryRepository;

    public InventoryController(
            InventoryService inventoryService,
            PatientProfileService patientProfileService,
            MedicationInventoryRepository inventoryRepository) {
        this.inventoryService = inventoryService;
        this.patientProfileService = patientProfileService;
        this.inventoryRepository = inventoryRepository;
    }

    @GetMapping
    public ResponseEntity<List<Map<String, Object>>> list(Authentication auth) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        return ResponseEntity.ok(inventoryService.listForPatient(patient.getId()));
    }

    @PostMapping
    public ResponseEntity<Map<String, Object>> upsert(Authentication auth, @Valid @RequestBody InventoryRequest req) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        return ResponseEntity.status(HttpStatus.CREATED).body(inventoryService.upsert(
                patient, req.medicationId(), req.quantityRemaining(), req.unit(), req.dailyConsumption(), req.reorderThreshold()));
    }

    @PutMapping("/{id}")
    public ResponseEntity<Map<String, Object>> update(Authentication auth, @PathVariable Long id, @Valid @RequestBody InventoryRequest req) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        var existing = inventoryRepository.findByIdAndPatientId(id, patient.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Inventory item not found"));
        return ResponseEntity.ok(inventoryService.upsert(
                patient, existing.getMedication().getId(), req.quantityRemaining(), req.unit(), req.dailyConsumption(), req.reorderThreshold()));
    }

    @PostMapping("/{id}/refill")
    public ResponseEntity<Map<String, Object>> refill(Authentication auth, @PathVariable Long id, @Valid @RequestBody RefillRequest req) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        return ResponseEntity.ok(inventoryService.recordRefill(patient, id, req.quantityAdded(), req.refillDate(), req.notes()));
    }

    @GetMapping("/{id}/history")
    public ResponseEntity<List<Map<String, Object>>> history(Authentication auth, @PathVariable Long id) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        return ResponseEntity.ok(inventoryService.getRefillHistory(patient.getId(), id));
    }
}
