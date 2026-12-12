package com.smartmed.inventory;

import com.smartmed.entity.*;
import com.smartmed.exception.ResourceNotFoundException;
import com.smartmed.notification.NotificationService;
import com.smartmed.repository.MedicationInventoryRepository;
import com.smartmed.repository.MedicationRepository;
import com.smartmed.repository.RefillRecordRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.*;

@Service
public class InventoryService {

    private final MedicationInventoryRepository inventoryRepository;
    private final RefillRecordRepository refillRepository;
    private final MedicationRepository medicationRepository;
    private final NotificationService notificationService;

    public InventoryService(
            MedicationInventoryRepository inventoryRepository,
            RefillRecordRepository refillRepository,
            MedicationRepository medicationRepository,
            NotificationService notificationService) {
        this.inventoryRepository = inventoryRepository;
        this.refillRepository = refillRepository;
        this.medicationRepository = medicationRepository;
        this.notificationService = notificationService;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listForPatient(Long patientId) {
        return inventoryRepository.findByPatientIdOrderByMedicationMedicationNameAsc(patientId)
                .stream().map(this::toDto).toList();
    }

    @Transactional
    public Map<String, Object> upsert(PatientProfile patient, Long medicationId, BigDecimal quantityRemaining,
                                      String unit, BigDecimal dailyConsumption, BigDecimal reorderThreshold) {
        Medication med = medicationRepository.findByIdAndPatientId(medicationId, patient.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Medication not found"));

        MedicationInventory inv = inventoryRepository.findByPatientIdAndMedicationId(patient.getId(), medicationId)
                .orElseGet(MedicationInventory::new);
        inv.setPatient(patient);
        inv.setMedication(med);
        inv.setQuantityRemaining(quantityRemaining.max(BigDecimal.ZERO));
        inv.setUnit(unit);
        inv.setDailyConsumption(dailyConsumption.max(BigDecimal.ZERO));
        inv.setReorderThreshold(reorderThreshold.max(BigDecimal.ZERO));
        MedicationInventory saved = inventoryRepository.save(inv);
        checkThresholdAndNotify(saved);
        return toDto(saved);
    }

    @Transactional
    public Map<String, Object> recordRefill(PatientProfile patient, Long inventoryId, BigDecimal quantityAdded, LocalDate refillDate, String notes) {
        MedicationInventory inv = inventoryRepository.findByIdAndPatientId(inventoryId, patient.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Inventory item not found"));
        BigDecimal prev = inv.getQuantityRemaining();
        BigDecimal next = prev.add(quantityAdded).setScale(2, RoundingMode.HALF_UP);

        RefillRecord rec = new RefillRecord();
        rec.setInventory(inv);
        rec.setQuantityAdded(quantityAdded);
        rec.setPreviousQuantity(prev);
        rec.setNewQuantity(next);
        rec.setRefillDate(refillDate);
        rec.setNotes(notes);
        refillRepository.save(rec);

        inv.setQuantityRemaining(next);
        MedicationInventory saved = inventoryRepository.save(inv);
        checkThresholdAndNotify(saved);
        return toDto(saved);
    }

    @Transactional
    public void deductConfirmedDose(PatientProfile patient, Medication medication, BigDecimal doseAmount) {
        inventoryRepository.findByPatientIdAndMedicationId(patient.getId(), medication.getId()).ifPresent(inv -> {
            BigDecimal amount = doseAmount != null && doseAmount.compareTo(BigDecimal.ZERO) > 0 ? doseAmount : BigDecimal.ONE;
            BigDecimal next = inv.getQuantityRemaining().subtract(amount).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
            inv.setQuantityRemaining(next);
            MedicationInventory saved = inventoryRepository.save(inv);
            checkThresholdAndNotify(saved);
        });
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getRefillHistory(Long patientId, Long inventoryId) {
        inventoryRepository.findByIdAndPatientId(inventoryId, patientId)
                .orElseThrow(() -> new ResourceNotFoundException("Inventory item not found"));
        return refillRepository.findByInventoryIdOrderByRefillDateDescIdDesc(inventoryId).stream().map(r -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", r.getId());
            m.put("inventoryId", inventoryId);
            m.put("quantityAdded", r.getQuantityAdded());
            m.put("previousQuantity", r.getPreviousQuantity());
            m.put("newQuantity", r.getNewQuantity());
            m.put("refillDate", r.getRefillDate());
            m.put("notes", r.getNotes());
            m.put("createdAt", r.getCreatedAt());
            return m;
        }).toList();
    }

    @Transactional
    public void checkThresholdAndNotify(MedicationInventory inv) {
        if (inv.getQuantityRemaining().compareTo(inv.getReorderThreshold()) <= 0) {
            String todayKey = LocalDate.now(ZoneOffset.UTC).toString();
            String key = "REFILL_REMINDER:" + inv.getId() + ":" + inv.getQuantityRemaining().stripTrailingZeros().toPlainString() + ":" + todayKey;
            notificationService.createAndDispatch(
                    inv.getPatient().getUser(), null, NotificationType.REFILL_REMINDER,
                    "Refill needed soon: " + inv.getMedication().getMedicationName() + " " + inv.getMedication().getStrength(),
                    "Remaining quantity is " + inv.getQuantityRemaining() + " " + inv.getUnit() + ".",
                    NotificationChannel.IN_APP, Instant.now(), key
            );
        }
    }

    private Map<String, Object> toDto(MedicationInventory inv) {
        Double estDays = inv.getDailyConsumption().compareTo(BigDecimal.ZERO) > 0
                ? inv.getQuantityRemaining().divide(inv.getDailyConsumption(), 1, RoundingMode.HALF_UP).doubleValue()
                : null;
        boolean lowStock = inv.getQuantityRemaining().compareTo(inv.getReorderThreshold()) <= 0
                || (estDays != null && estDays <= 5.0);

        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", inv.getId());
        m.put("patientId", inv.getPatient().getId());
        m.put("medicationId", inv.getMedication().getId());
        m.put("medicationName", inv.getMedication().getMedicationName());
        m.put("strength", inv.getMedication().getStrength());
        m.put("dosageForm", inv.getMedication().getDosageForm());
        m.put("quantityRemaining", inv.getQuantityRemaining());
        m.put("unit", inv.getUnit());
        m.put("dailyConsumption", inv.getDailyConsumption());
        m.put("reorderThreshold", inv.getReorderThreshold());
        m.put("estimatedDaysRemaining", estDays);
        m.put("lowStock", lowStock);
        m.put("lastUpdated", inv.getLastUpdated());
        return m;
    }
}
