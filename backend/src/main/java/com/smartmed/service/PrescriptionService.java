package com.smartmed.service;

import com.smartmed.dto.ClinicalDtos.PrescriptionDto;
import com.smartmed.dto.ClinicalDtos.PrescriptionRequest;
import com.smartmed.entity.*;
import com.smartmed.exception.BusinessRuleException;
import com.smartmed.exception.ResourceNotFoundException;
import com.smartmed.exception.UnauthorizedAccessException;
import com.smartmed.mapper.SmartMedMapper;
import com.smartmed.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;

@Service
public class PrescriptionService {

    private final PrescriptionRepository prescriptionRepository;
    private final MedicationRepository medicationRepository;
    private final MedicationScheduleRepository scheduleRepository;
    private final DoseLogRepository doseLogRepository;
    private final ScheduleEngineService scheduleEngineService;
    private final SmartMedMapper mapper;

    public PrescriptionService(
            PrescriptionRepository prescriptionRepository,
            MedicationRepository medicationRepository,
            MedicationScheduleRepository scheduleRepository,
            DoseLogRepository doseLogRepository,
            ScheduleEngineService scheduleEngineService,
            SmartMedMapper mapper) {
        this.prescriptionRepository = prescriptionRepository;
        this.medicationRepository = medicationRepository;
        this.scheduleRepository = scheduleRepository;
        this.doseLogRepository = doseLogRepository;
        this.scheduleEngineService = scheduleEngineService;
        this.mapper = mapper;
    }

    public List<PrescriptionDto> listForPatient(Long patientId, boolean includeInactive) {
        List<Prescription> list = includeInactive
                ? prescriptionRepository.findByPatientIdOrderByActiveDescCreatedAtDesc(patientId)
                : prescriptionRepository.findByPatientIdAndActiveTrueOrderByCreatedAtDesc(patientId);
        return list.stream()
                .map(p -> mapper.toPrescriptionDto(p, scheduleRepository.findByPrescriptionIdOrderByScheduledTimeAsc(p.getId())))
                .toList();
    }

    @Transactional
    public PrescriptionDto create(PatientProfile patient, PrescriptionRequest req) {
        if (req.endDate() != null && req.endDate().isBefore(req.startDate())) {
            throw new BusinessRuleException("End date must be on or after start date");
        }
        Medication med = medicationRepository.findByIdAndPatientId(req.medicationId(), patient.getId())
                .orElseThrow(() -> new UnauthorizedAccessException("Medication does not belong to you"));
        if (!Boolean.TRUE.equals(med.getActive())) {
            throw new BusinessRuleException("Cannot prescribe a deactivated medication");
        }

        Prescription rx = new Prescription();
        rx.setPatient(patient);
        rx.setMedication(med);
        rx.setDosageAmount(req.dosageAmount());
        rx.setDosageUnit(req.dosageUnit().trim());
        rx.setFrequency(req.frequency());
        rx.setStartDate(req.startDate());
        rx.setEndDate(req.endDate());
        rx.setInstructions(req.instructions());
        rx.setActive(true);
        Prescription saved = prescriptionRepository.save(rx);

        List<String> times = scheduleEngineService.resolveTimesForFrequency(req.frequency(), req.customTimes());
        String days = req.daysOfWeek() != null && !req.daysOfWeek().isEmpty()
                ? String.join(",", req.daysOfWeek())
                : "MON,TUE,WED,THU,FRI,SAT,SUN";

        for (String time : times) {
            MedicationSchedule s = new MedicationSchedule();
            s.setPrescription(saved);
            s.setScheduledTime(time);
            s.setDaysOfWeek(days);
            s.setTimezone(patient.getTimezone());
            s.setActive(true);
            scheduleRepository.save(s);
        }

        scheduleEngineService.generateDosesForPatient(patient, null);
        return mapper.toPrescriptionDto(saved, scheduleRepository.findByPrescriptionIdOrderByScheduledTimeAsc(saved.getId()));
    }

    @Transactional
    public PrescriptionDto update(PatientProfile patient, Long rxId, PrescriptionRequest req) {
        if (req.endDate() != null && req.endDate().isBefore(req.startDate())) {
            throw new BusinessRuleException("End date must be on or after start date");
        }
        Prescription rx = prescriptionRepository.findByIdAndPatientId(rxId, patient.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Prescription not found"));
        Medication med = medicationRepository.findByIdAndPatientId(req.medicationId(), patient.getId())
                .orElseThrow(() -> new UnauthorizedAccessException("Medication does not belong to you"));

        rx.setMedication(med);
        rx.setDosageAmount(req.dosageAmount());
        rx.setDosageUnit(req.dosageUnit().trim());
        rx.setFrequency(req.frequency());
        rx.setStartDate(req.startDate());
        rx.setEndDate(req.endDate());
        rx.setInstructions(req.instructions());
        prescriptionRepository.save(rx);

        doseLogRepository.deleteFuturePendingByPrescription(rx.getId(), Instant.now());
        scheduleRepository.findByPrescriptionIdOrderByScheduledTimeAsc(rx.getId()).forEach(s -> {
            s.setActive(false);
            scheduleRepository.save(s);
        });

        List<String> times = scheduleEngineService.resolveTimesForFrequency(req.frequency(), req.customTimes());
        String days = req.daysOfWeek() != null && !req.daysOfWeek().isEmpty()
                ? String.join(",", req.daysOfWeek())
                : "MON,TUE,WED,THU,FRI,SAT,SUN";

        for (String time : times) {
            MedicationSchedule s = scheduleRepository
                    .findByPrescriptionIdAndScheduledTimeAndDaysOfWeek(rx.getId(), time, days)
                    .orElseGet(MedicationSchedule::new);
            s.setPrescription(rx);
            s.setScheduledTime(time);
            s.setDaysOfWeek(days);
            s.setTimezone(patient.getTimezone());
            s.setActive(true);
            scheduleRepository.save(s);
        }

        scheduleEngineService.generateDosesForPatient(patient, null);
        return mapper.toPrescriptionDto(rx, scheduleRepository.findByPrescriptionIdOrderByScheduledTimeAsc(rx.getId()));
    }

    @Transactional
    public void deactivate(Long patientId, Long rxId) {
        Prescription rx = prescriptionRepository.findByIdAndPatientId(rxId, patientId)
                .orElseThrow(() -> new ResourceNotFoundException("Prescription not found"));
        rx.setActive(false);
        prescriptionRepository.save(rx);
        scheduleRepository.findByPrescriptionIdOrderByScheduledTimeAsc(rxId).forEach(s -> {
            s.setActive(false);
            scheduleRepository.save(s);
        });
    }
}
