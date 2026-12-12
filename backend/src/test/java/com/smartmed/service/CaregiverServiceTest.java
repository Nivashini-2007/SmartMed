package com.smartmed.service;

import com.smartmed.entity.*;
import com.smartmed.exception.UnauthorizedAccessException;
import com.smartmed.mapper.SmartMedMapper;
import com.smartmed.repository.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CaregiverServiceTest {

    @Mock private UserRepository userRepository;
    @Mock private CaregiverProfileRepository caregiverProfileRepository;
    @Mock private PatientProfileRepository patientProfileRepository;
    @Mock private CaregiverPatientRepository caregiverPatientRepository;
    @Mock private MedicationRepository medicationRepository;
    @Mock private PrescriptionRepository prescriptionRepository;
    @Mock private MedicationScheduleRepository scheduleRepository;
    @Mock private DoseTrackingService doseTrackingService;
    @Spy private SmartMedMapper mapper = new SmartMedMapper();

    @InjectMocks private CaregiverService caregiverService;

    @Test
    void blocksAccessToUnlinkedPatient() {
        User cgUser = new User();
        cgUser.setId(2L);
        cgUser.setEmail("cg@example.com");
        CaregiverProfile cg = new CaregiverProfile();
        cg.setId(5L);
        cg.setUser(cgUser);

        when(userRepository.findByEmailIgnoreCase("cg@example.com")).thenReturn(Optional.of(cgUser));
        when(caregiverProfileRepository.findByUserId(2L)).thenReturn(Optional.of(cg));
        when(caregiverPatientRepository.existsByCaregiverIdAndPatientIdAndStatus(5L, 99L, LinkStatus.ACTIVE))
                .thenReturn(false);

        assertThrows(UnauthorizedAccessException.class,
                () -> caregiverService.verifyActiveAccess("cg@example.com", 99L));
    }
}
