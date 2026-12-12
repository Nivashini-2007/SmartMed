package com.smartmed.service;

import com.smartmed.config.SchedulingProperties;
import com.smartmed.dto.ClinicalDtos.DoseLogDto;
import com.smartmed.entity.DoseLog;
import com.smartmed.entity.DoseStatus;
import com.smartmed.entity.PatientProfile;
import com.smartmed.exception.BusinessRuleException;
import com.smartmed.exception.ResourceNotFoundException;
import com.smartmed.inventory.InventoryService;
import com.smartmed.mapper.SmartMedMapper;
import com.smartmed.repository.DoseLogRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.*;
import java.util.List;

@Service
public class DoseTrackingService {

    private final DoseLogRepository doseLogRepository;
    private final ScheduleEngineService scheduleEngineService;
    private final SchedulingProperties properties;
    private final SmartMedMapper mapper;
    private final InventoryService inventoryService;

    public DoseTrackingService(
            DoseLogRepository doseLogRepository,
            ScheduleEngineService scheduleEngineService,
            SchedulingProperties properties,
            SmartMedMapper mapper) {
        this(doseLogRepository, scheduleEngineService, properties, mapper, null);
    }

    @Autowired
    public DoseTrackingService(
            DoseLogRepository doseLogRepository,
            ScheduleEngineService scheduleEngineService,
            SchedulingProperties properties,
            SmartMedMapper mapper,
            InventoryService inventoryService) {
        this.doseLogRepository = doseLogRepository;
        this.scheduleEngineService = scheduleEngineService;
        this.properties = properties;
        this.mapper = mapper;
        this.inventoryService = inventoryService;
    }

    @Transactional
    public List<DoseLogDto> getTodayDoses(PatientProfile patient) {
        scheduleEngineService.generateDosesForPatient(patient, null);
        evaluateMissed(patient.getId());
        ZoneId zone = parseZone(patient.getTimezone());
        LocalDate today = LocalDate.now(zone);
        Instant start = today.atStartOfDay(zone).toInstant();
        Instant end = today.plusDays(1).atStartOfDay(zone).toInstant();
        return doseLogRepository
                .findByPatientIdAndScheduledTimestampBetweenOrderByScheduledTimestampAsc(patient.getId(), start, end)
                .stream().map(mapper::toDoseLogDto).toList();
    }

    @Transactional
    public List<DoseLogDto> getUpcomingDoses(PatientProfile patient) {
        scheduleEngineService.generateDosesForPatient(patient, null);
        evaluateMissed(patient.getId());
        return doseLogRepository
                .findByPatientIdAndStatusInAndEffectiveDueTimestampGreaterThanEqualOrderByEffectiveDueTimestampAsc(
                        patient.getId(), List.of(DoseStatus.PENDING, DoseStatus.SNOOZED), Instant.now())
                .stream().map(mapper::toDoseLogDto).toList();
    }

    @Transactional
    public List<DoseLogDto> getHistory(PatientProfile patient) {
        evaluateMissed(patient.getId());
        return doseLogRepository.findByPatientIdOrderByScheduledTimestampDesc(patient.getId())
                .stream().map(mapper::toDoseLogDto).toList();
    }

    @Transactional
    public DoseLogDto markTaken(Long patientId, Long doseId, String notes) {
        DoseLog dose = doseLogRepository.findByIdAndPatientId(doseId, patientId)
                .orElseThrow(() -> new ResourceNotFoundException("Dose record not found"));
        ensureActionable(dose);

        Instant now = Instant.now();
        Instant lateThreshold = dose.getScheduledTimestamp()
                .plusSeconds(properties.getDose().getLateGraceMinutes() * 60L);
        dose.setStatus(now.isAfter(lateThreshold) ? DoseStatus.LATE : DoseStatus.TAKEN);
        dose.setActualTakenTimestamp(now);
        if (notes != null && !notes.isBlank()) {
            dose.setNotes(notes);
        }
        DoseLog saved = doseLogRepository.save(dose);
        if (inventoryService != null) {
            var prescription = saved.getSchedule().getPrescription();
            inventoryService.deductConfirmedDose(saved.getPatient(), prescription.getMedication(), prescription.getDosageAmount());
        }
        return mapper.toDoseLogDto(saved);
    }

    @Transactional
    public DoseLogDto markSkipped(Long patientId, Long doseId, String notes) {
        DoseLog dose = doseLogRepository.findByIdAndPatientId(doseId, patientId)
                .orElseThrow(() -> new ResourceNotFoundException("Dose record not found"));
        ensureActionable(dose);

        dose.setStatus(DoseStatus.SKIPPED);
        if (notes != null && !notes.isBlank()) {
            dose.setNotes(notes);
        }
        return mapper.toDoseLogDto(doseLogRepository.save(dose));
    }

    @Transactional
    public DoseLogDto snooze(Long patientId, Long doseId, int minutes, String notes) {
        DoseLog dose = doseLogRepository.findByIdAndPatientId(doseId, patientId)
                .orElseThrow(() -> new ResourceNotFoundException("Dose record not found"));
        ensureActionable(dose);

        int safeMinutes = Math.min(60, Math.max(5, minutes));
        Instant baseDue = dose.getEffectiveDueTimestamp().isAfter(Instant.now())
                ? dose.getEffectiveDueTimestamp() : Instant.now();
        // Original scheduledTimestamp is strictly preserved
        dose.setEffectiveDueTimestamp(baseDue.plusSeconds(safeMinutes * 60L));
        dose.setStatus(DoseStatus.SNOOZED);
        dose.setSnoozeCount(dose.getSnoozeCount() + 1);
        if (notes != null && !notes.isBlank()) {
            dose.setNotes(notes);
        }
        return mapper.toDoseLogDto(doseLogRepository.save(dose));
    }

    @Transactional
    public void evaluateMissed(Long patientId) {
        Instant cutoff = Instant.now().minusSeconds(properties.getDose().getMissedGraceMinutes() * 60L);
        doseLogRepository.markMissedDoses(patientId, cutoff, Instant.now());
    }

    private void ensureActionable(DoseLog dose) {
        if (dose.getStatus() != DoseStatus.PENDING && dose.getStatus() != DoseStatus.SNOOZED) {
            throw new BusinessRuleException("Dose has already been recorded as " + dose.getStatus());
        }
    }

    private ZoneId parseZone(String tz) {
        try {
            return ZoneId.of(tz);
        } catch (Exception e) {
            return ZoneOffset.UTC;
        }
    }
}
