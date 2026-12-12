package com.smartmed.dto;

import com.smartmed.entity.DoseStatus;
import com.smartmed.entity.Frequency;
import com.smartmed.entity.LinkStatus;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public class ClinicalDtos {

    public record PatientProfileUpdateRequest(
        @NotBlank @Size(min = 2, max = 150) String fullName,
        @NotBlank @Size(min = 7, max = 32) String phoneNumber,
        LocalDate dateOfBirth,
        String emergencyContactName,
        String emergencyContactPhone,
        @NotBlank String timezone,
        @Min(0) @Max(120) Integer reminderLeadMinutes,
        String preferredReminderChannel
    ) {}

    public record PatientProfileDto(
        Long patientId,
        Long userId,
        String fullName,
        String email,
        String phoneNumber,
        LocalDate dateOfBirth,
        String emergencyContactName,
        String emergencyContactPhone,
        String timezone,
        Integer reminderLeadMinutes,
        String preferredReminderChannel,
        Instant createdAt,
        Instant updatedAt
    ) {}

    public record CaregiverProfileUpdateRequest(
        @NotBlank @Size(min = 2, max = 150) String fullName,
        @NotBlank @Size(min = 7, max = 32) String phoneNumber,
        @NotBlank @Size(min = 2, max = 80) String relationship,
        @Size(max = 500) String notes
    ) {}

    public record CaregiverInvitationRequest(
        @NotBlank @Email String caregiverEmail,
        @Size(max = 80) String relationshipLabel
    ) {}

    public record CaregiverLinkDto(
        Long relationshipId,
        Long patientId,
        Long caregiverId,
        String caregiverName,
        String caregiverEmail,
        String patientName,
        String patientEmail,
        String relationshipLabel,
        LinkStatus status,
        Instant respondedAt,
        Instant createdAt
    ) {}

    public record MedicationRequest(
        @NotBlank(message = "Medication name is required") @Size(min = 2, max = 150) String medicationName,
        @Size(max = 150) String genericName,
        @NotBlank(message = "Strength is required") @Size(max = 64) String strength,
        @NotBlank(message = "Dosage form is required") @Size(max = 64) String dosageForm,
        @Size(max = 1000) String instructions
    ) {}

    public record MedicationDto(
        Long medicationId,
        Long patientId,
        String medicationName,
        String genericName,
        String strength,
        String dosageForm,
        String instructions,
        Boolean active,
        Instant createdAt,
        Instant updatedAt
    ) {}

    public record PrescriptionRequest(
        @NotNull(message = "Medication ID is required") Long medicationId,
        @NotNull(message = "Dosage amount is required") @DecimalMin(value = "0.01", message = "Dosage must be positive") BigDecimal dosageAmount,
        @NotBlank(message = "Dosage unit is required") @Size(max = 40) String dosageUnit,
        @NotNull(message = "Frequency is required") Frequency frequency,
        @NotNull(message = "Start date is required") LocalDate startDate,
        LocalDate endDate,
        @Size(max = 1000) String instructions,
        List<String> customTimes,
        List<String> daysOfWeek
    ) {}

    public record ScheduleDto(
        Long scheduleId,
        String scheduledTime,
        List<String> daysOfWeek,
        String timezone,
        Boolean active
    ) {}

    public record PrescriptionDto(
        Long prescriptionId,
        Long patientId,
        Long medicationId,
        String medicationName,
        String strength,
        String dosageForm,
        BigDecimal dosageAmount,
        String dosageUnit,
        Frequency frequency,
        LocalDate startDate,
        LocalDate endDate,
        String instructions,
        Boolean active,
        List<ScheduleDto> schedules
    ) {}

    public record DoseActionRequest(
        @Size(max = 500) String notes
    ) {}

    public record SnoozeRequest(
        @Min(5) @Max(60) Integer minutes,
        @Size(max = 500) String notes
    ) {}

    public record DoseLogDto(
        Long doseId,
        Long scheduleId,
        Long patientId,
        Long prescriptionId,
        Long medicationId,
        String medicationName,
        String strength,
        String dosageForm,
        BigDecimal dosageAmount,
        String dosageUnit,
        Frequency frequency,
        String scheduledTime,
        String timezone,
        String instructions,
        Instant scheduledTimestamp,
        Instant effectiveDueTimestamp,
        Instant actualTakenTimestamp,
        DoseStatus status,
        String notes,
        Integer snoozeCount
    ) {}
}
