package com.smartmed.service;

import com.smartmed.dto.ClinicalDtos.*;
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
import java.util.Map;

@Service
public class CaregiverService {

    private final UserRepository userRepository;
    private final CaregiverProfileRepository caregiverProfileRepository;
    private final PatientProfileRepository patientProfileRepository;
    private final CaregiverPatientRepository caregiverPatientRepository;
    private final MedicationRepository medicationRepository;
    private final PrescriptionRepository prescriptionRepository;
    private final MedicationScheduleRepository scheduleRepository;
    private final DoseTrackingService doseTrackingService;
    private final SmartMedMapper mapper;

    public CaregiverService(
            UserRepository userRepository,
            CaregiverProfileRepository caregiverProfileRepository,
            PatientProfileRepository patientProfileRepository,
            CaregiverPatientRepository caregiverPatientRepository,
            MedicationRepository medicationRepository,
            PrescriptionRepository prescriptionRepository,
            MedicationScheduleRepository scheduleRepository,
            DoseTrackingService doseTrackingService,
            SmartMedMapper mapper) {
        this.userRepository = userRepository;
        this.caregiverProfileRepository = caregiverProfileRepository;
        this.patientProfileRepository = patientProfileRepository;
        this.caregiverPatientRepository = caregiverPatientRepository;
        this.medicationRepository = medicationRepository;
        this.prescriptionRepository = prescriptionRepository;
        this.scheduleRepository = scheduleRepository;
        this.doseTrackingService = doseTrackingService;
        this.mapper = mapper;
    }

    public CaregiverProfile getCaregiverByEmail(String email) {
        User user = userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        return caregiverProfileRepository.findByUserId(user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Caregiver profile not found"));
    }

    @Transactional
    public Map<String, Object> updateProfile(String email, CaregiverProfileUpdateRequest req) {
        CaregiverProfile profile = getCaregiverByEmail(email);
        User user = profile.getUser();
        user.setFullName(req.fullName().trim());
        user.setPhoneNumber(req.phoneNumber().trim());
        profile.setRelationship(req.relationship().trim());
        profile.setNotes(req.notes());
        userRepository.save(user);
        caregiverProfileRepository.save(profile);
        return Map.of(
                "caregiverId", profile.getId(),
                "fullName", user.getFullName(),
                "email", user.getEmail(),
                "phoneNumber", user.getPhoneNumber(),
                "relationship", profile.getRelationship()
        );
    }

    @Transactional
    public CaregiverLinkDto inviteCaregiver(PatientProfile patient, CaregiverInvitationRequest req) {
        User cgUser = userRepository.findByEmailIgnoreCase(req.caregiverEmail().trim())
                .orElseThrow(() -> new ResourceNotFoundException("No registered caregiver found for email"));
        if (cgUser.getRole() != Role.CAREGIVER) {
            throw new BusinessRuleException("Target user is not registered as a caregiver");
        }
        CaregiverProfile caregiver = caregiverProfileRepository.findByUserId(cgUser.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Caregiver profile not found"));

        CaregiverPatient link = caregiverPatientRepository
                .findByPatientIdAndCaregiverId(patient.getId(), caregiver.getId())
                .orElseGet(CaregiverPatient::new);

        if (link.getId() != null && link.getStatus() == LinkStatus.ACTIVE) {
            throw new BusinessRuleException("Caregiver is already actively linked");
        }

        link.setPatient(patient);
        link.setCaregiver(caregiver);
        link.setRelationshipLabel(req.relationshipLabel() != null && !req.relationshipLabel().isBlank()
                ? req.relationshipLabel().trim() : caregiver.getRelationship());
        link.setStatus(LinkStatus.PENDING);
        link.setInvitedByUser(patient.getUser());
        link.setRespondedAt(null);

        return toDto(caregiverPatientRepository.save(link));
    }

    public List<CaregiverLinkDto> listPatientCaregivers(Long patientId) {
        return caregiverPatientRepository.findByPatientIdOrderByCreatedAtDesc(patientId)
                .stream().map(this::toDto).toList();
    }

    @Transactional
    public CaregiverLinkDto revokeLink(Long patientId, Long linkId) {
        CaregiverPatient link = caregiverPatientRepository.findByIdAndPatientId(linkId, patientId)
                .orElseThrow(() -> new ResourceNotFoundException("Caregiver link not found"));
        link.setStatus(LinkStatus.REVOKED);
        link.setRespondedAt(Instant.now());
        return toDto(caregiverPatientRepository.save(link));
    }

    public List<CaregiverLinkDto> listPendingInvitations(String caregiverEmail) {
        CaregiverProfile cg = getCaregiverByEmail(caregiverEmail);
        return caregiverPatientRepository.findByCaregiverIdAndStatusOrderByCreatedAtDesc(cg.getId(), LinkStatus.PENDING)
                .stream().map(this::toDto).toList();
    }

    @Transactional
    public CaregiverLinkDto acceptInvitation(String caregiverEmail, Long linkId) {
        CaregiverProfile cg = getCaregiverByEmail(caregiverEmail);
        CaregiverPatient link = caregiverPatientRepository.findByIdAndCaregiverId(linkId, cg.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Invitation not found"));
        if (link.getStatus() != LinkStatus.PENDING) {
            throw new BusinessRuleException("Invitation is no longer pending");
        }
        link.setStatus(LinkStatus.ACTIVE);
        link.setRespondedAt(Instant.now());
        return toDto(caregiverPatientRepository.save(link));
    }

    @Transactional
    public CaregiverLinkDto declineInvitation(String caregiverEmail, Long linkId) {
        CaregiverProfile cg = getCaregiverByEmail(caregiverEmail);
        CaregiverPatient link = caregiverPatientRepository.findByIdAndCaregiverId(linkId, cg.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Invitation not found"));
        link.setStatus(LinkStatus.REVOKED);
        link.setRespondedAt(Instant.now());
        return toDto(caregiverPatientRepository.save(link));
    }

    public List<CaregiverLinkDto> listLinkedPatients(String caregiverEmail) {
        CaregiverProfile cg = getCaregiverByEmail(caregiverEmail);
        return caregiverPatientRepository.findByCaregiverIdAndStatusOrderByCreatedAtDesc(cg.getId(), LinkStatus.ACTIVE)
                .stream().map(this::toDto).toList();
    }

    public PatientProfile verifyActiveAccess(String caregiverEmail, Long patientId) {
        CaregiverProfile cg = getCaregiverByEmail(caregiverEmail);
        if (!caregiverPatientRepository.existsByCaregiverIdAndPatientIdAndStatus(cg.getId(), patientId, LinkStatus.ACTIVE)) {
            throw new UnauthorizedAccessException("You are not authorized to access this patient record");
        }
        return patientProfileRepository.findById(patientId)
                .orElseThrow(() -> new ResourceNotFoundException("Patient not found"));
    }

    public Map<String, Object> getPatientOverview(String caregiverEmail, Long patientId) {
        PatientProfile patient = verifyActiveAccess(caregiverEmail, patientId);
        List<DoseLogDto> todayDoses = doseTrackingService.getTodayDoses(patient);
        long activeMeds = medicationRepository.countByPatientIdAndActiveTrue(patientId);
        long activeRxs = prescriptionRepository.countByPatientIdAndActiveTrue(patientId);

        return Map.of(
                "patient", mapper.toPatientProfileDto(patient),
                "activeMedicationsCount", activeMeds,
                "activePrescriptionsCount", activeRxs,
                "todayDoses", todayDoses
        );
    }

    public Map<String, Object> getPatientMedications(String caregiverEmail, Long patientId) {
        verifyActiveAccess(caregiverEmail, patientId);
        List<MedicationDto> meds = medicationRepository.findByPatientIdOrderByActiveDescCreatedAtDesc(patientId)
                .stream().map(mapper::toMedicationDto).toList();
        List<PrescriptionDto> rxs = prescriptionRepository.findByPatientIdOrderByActiveDescCreatedAtDesc(patientId)
                .stream().map(p -> mapper.toPrescriptionDto(p, scheduleRepository.findByPrescriptionIdOrderByScheduledTimeAsc(p.getId())))
                .toList();
        return Map.of("medications", meds, "prescriptions", rxs);
    }

    public Map<String, Object> getPatientSchedule(String caregiverEmail, Long patientId) {
        PatientProfile patient = verifyActiveAccess(caregiverEmail, patientId);
        List<ScheduleDto> schedules = scheduleRepository.findActiveSchedulesForPatient(patientId)
                .stream().map(mapper::toScheduleDto).toList();
        List<DoseLogDto> doses = doseTrackingService.getHistory(patient);
        return Map.of("schedules", schedules, "doses", doses);
    }

    private CaregiverLinkDto toDto(CaregiverPatient cp) {
        return new CaregiverLinkDto(
                cp.getId(),
                cp.getPatient().getId(),
                cp.getCaregiver().getId(),
                cp.getCaregiver().getUser().getFullName(),
                cp.getCaregiver().getUser().getEmail(),
                cp.getPatient().getUser().getFullName(),
                cp.getPatient().getUser().getEmail(),
                cp.getRelationshipLabel(),
                cp.getStatus(),
                cp.getRespondedAt(),
                cp.getCreatedAt()
        );
    }
}
