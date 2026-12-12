package com.smartmed.service;

import com.smartmed.dto.ClinicalDtos.MedicationDto;
import com.smartmed.dto.ClinicalDtos.MedicationRequest;
import com.smartmed.entity.Medication;
import com.smartmed.entity.PatientProfile;
import com.smartmed.entity.Prescription;
import com.smartmed.exception.ResourceNotFoundException;
import com.smartmed.mapper.SmartMedMapper;
import com.smartmed.repository.MedicationRepository;
import com.smartmed.repository.MedicationScheduleRepository;
import com.smartmed.repository.PrescriptionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class MedicationService {

    private final MedicationRepository medicationRepository;
    private final PrescriptionRepository prescriptionRepository;
    private final MedicationScheduleRepository scheduleRepository;
    private final SmartMedMapper mapper;

    public MedicationService(
            MedicationRepository medicationRepository,
            PrescriptionRepository prescriptionRepository,
            MedicationScheduleRepository scheduleRepository,
            SmartMedMapper mapper) {
        this.medicationRepository = medicationRepository;
        this.prescriptionRepository = prescriptionRepository;
        this.scheduleRepository = scheduleRepository;
        this.mapper = mapper;
    }

    public List<MedicationDto> listForPatient(Long patientId, boolean includeInactive) {
        List<Medication> meds = includeInactive
                ? medicationRepository.findByPatientIdOrderByActiveDescCreatedAtDesc(patientId)
                : medicationRepository.findByPatientIdAndActiveTrueOrderByCreatedAtDesc(patientId);
        return meds.stream().map(mapper::toMedicationDto).toList();
    }

    public MedicationDto getById(Long patientId, Long medicationId) {
        Medication med = medicationRepository.findByIdAndPatientId(medicationId, patientId)
                .orElseThrow(() -> new ResourceNotFoundException("Medication not found"));
        return mapper.toMedicationDto(med);
    }

    @Transactional
    public MedicationDto create(PatientProfile patient, MedicationRequest req) {
        Medication med = new Medication();
        med.setPatient(patient);
        med.setMedicationName(req.medicationName().trim());
        med.setGenericName(req.genericName());
        med.setStrength(req.strength().trim());
        med.setDosageForm(req.dosageForm().trim());
        med.setInstructions(req.instructions());
        med.setActive(true);
        return mapper.toMedicationDto(medicationRepository.save(med));
    }

    @Transactional
    public MedicationDto update(Long patientId, Long medicationId, MedicationRequest req) {
        Medication med = medicationRepository.findByIdAndPatientId(medicationId, patientId)
                .orElseThrow(() -> new ResourceNotFoundException("Medication not found"));
        med.setMedicationName(req.medicationName().trim());
        med.setGenericName(req.genericName());
        med.setStrength(req.strength().trim());
        med.setDosageForm(req.dosageForm().trim());
        med.setInstructions(req.instructions());
        return mapper.toMedicationDto(medicationRepository.save(med));
    }

    @Transactional
    public void deactivate(Long patientId, Long medicationId) {
        Medication med = medicationRepository.findByIdAndPatientId(medicationId, patientId)
                .orElseThrow(() -> new ResourceNotFoundException("Medication not found"));
        med.setActive(false);
        medicationRepository.save(med);

        List<Prescription> rxs = prescriptionRepository.findByMedicationIdAndPatientIdOrderByActiveDescStartDateDesc(medicationId, patientId);
        for (Prescription rx : rxs) {
            rx.setActive(false);
            prescriptionRepository.save(rx);
            scheduleRepository.findByPrescriptionIdOrderByScheduledTimeAsc(rx.getId()).forEach(s -> {
                s.setActive(false);
                scheduleRepository.save(s);
            });
        }
    }
}
