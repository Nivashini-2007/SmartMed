package com.smartmed.service;

import com.smartmed.dto.ClinicalDtos.*;
import com.smartmed.entity.PatientProfile;
import com.smartmed.entity.User;
import com.smartmed.exception.ResourceNotFoundException;
import com.smartmed.mapper.SmartMedMapper;
import com.smartmed.repository.PatientProfileRepository;
import com.smartmed.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.ZoneId;

@Service
public class PatientProfileService {

    private final UserRepository userRepository;
    private final PatientProfileRepository patientProfileRepository;
    private final SmartMedMapper mapper;

    public PatientProfileService(
            UserRepository userRepository,
            PatientProfileRepository patientProfileRepository,
            SmartMedMapper mapper) {
        this.userRepository = userRepository;
        this.patientProfileRepository = patientProfileRepository;
        this.mapper = mapper;
    }

    public PatientProfile getByEmail(String email) {
        User user = userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        return patientProfileRepository.findByUserId(user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Patient profile not found"));
    }

    public PatientProfileDto getProfileDto(String email) {
        return mapper.toPatientProfileDto(getByEmail(email));
    }

    @Transactional
    public PatientProfileDto updateProfile(String email, PatientProfileUpdateRequest req) {
        PatientProfile profile = getByEmail(email);
        User user = profile.getUser();
        user.setFullName(req.fullName().trim());
        user.setPhoneNumber(req.phoneNumber().trim());

        profile.setDateOfBirth(req.dateOfBirth());
        profile.setEmergencyContactName(req.emergencyContactName());
        profile.setEmergencyContactPhone(req.emergencyContactPhone());
        try {
            profile.setTimezone(ZoneId.of(req.timezone().trim()).getId());
        } catch (Exception e) {
            profile.setTimezone("UTC");
        }
        if (req.reminderLeadMinutes() != null) {
            profile.setReminderLeadMinutes(req.reminderLeadMinutes());
        }
        if (req.preferredReminderChannel() != null && !req.preferredReminderChannel().isBlank()) {
            profile.setPreferredReminderChannel(req.preferredReminderChannel());
        }

        userRepository.save(user);
        return mapper.toPatientProfileDto(patientProfileRepository.save(profile));
    }
}
