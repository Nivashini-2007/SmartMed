package com.smartmed.mapper;

import com.smartmed.dto.AuthDtos.UserDto;
import com.smartmed.dto.ClinicalDtos.*;
import com.smartmed.entity.*;
import org.springframework.stereotype.Component;

import java.util.Arrays;
import java.util.List;

@Component
public class SmartMedMapper {

    public UserDto toUserDto(User u) {
        return new UserDto(u.getId(), u.getFullName(), u.getEmail(), u.getPhoneNumber(), u.getRole());
    }

    public PatientProfileDto toPatientProfileDto(PatientProfile p) {
        User u = p.getUser();
        return new PatientProfileDto(
                p.getId(),
                u.getId(),
                u.getFullName(),
                u.getEmail(),
                u.getPhoneNumber(),
                p.getDateOfBirth(),
                p.getEmergencyContactName(),
                p.getEmergencyContactPhone(),
                p.getTimezone(),
                p.getReminderLeadMinutes(),
                p.getPreferredReminderChannel(),
                p.getCreatedAt(),
                p.getUpdatedAt()
        );
    }

    public MedicationDto toMedicationDto(Medication m) {
        return new MedicationDto(
                m.getId(),
                m.getPatient().getId(),
                m.getMedicationName(),
                m.getGenericName(),
                m.getStrength(),
                m.getDosageForm(),
                m.getInstructions(),
                m.getActive(),
                m.getCreatedAt(),
                m.getUpdatedAt()
        );
    }

    public ScheduleDto toScheduleDto(MedicationSchedule s) {
        List<String> days = Arrays.stream(s.getDaysOfWeek().split(","))
                .map(String::trim)
                .filter(str -> !str.isEmpty())
                .toList();
        return new ScheduleDto(s.getId(), s.getScheduledTime(), days, s.getTimezone(), s.getActive());
    }

    public PrescriptionDto toPrescriptionDto(Prescription p, List<MedicationSchedule> schedules) {
        Medication m = p.getMedication();
        return new PrescriptionDto(
                p.getId(),
                p.getPatient().getId(),
                m.getId(),
                m.getMedicationName(),
                m.getStrength(),
                m.getDosageForm(),
                p.getDosageAmount(),
                p.getDosageUnit(),
                p.getFrequency(),
                p.getStartDate(),
                p.getEndDate(),
                p.getInstructions(),
                p.getActive(),
                schedules.stream().map(this::toScheduleDto).toList()
        );
    }

    public DoseLogDto toDoseLogDto(DoseLog d) {
        MedicationSchedule s = d.getSchedule();
        Prescription p = s.getPrescription();
        Medication m = p.getMedication();
        String instructions = p.getInstructions() != null && !p.getInstructions().isBlank()
                ? p.getInstructions()
                : m.getInstructions();
        return new DoseLogDto(
                d.getId(),
                s.getId(),
                d.getPatient().getId(),
                p.getId(),
                m.getId(),
                m.getMedicationName(),
                m.getStrength(),
                m.getDosageForm(),
                p.getDosageAmount(),
                p.getDosageUnit(),
                p.getFrequency(),
                s.getScheduledTime(),
                s.getTimezone(),
                instructions,
                d.getScheduledTimestamp(),
                d.getEffectiveDueTimestamp(),
                d.getActualTakenTimestamp(),
                d.getStatus(),
                d.getNotes(),
                d.getSnoozeCount()
        );
    }
}
