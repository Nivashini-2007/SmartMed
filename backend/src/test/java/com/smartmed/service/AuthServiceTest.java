package com.smartmed.service;

import com.smartmed.dto.AuthDtos.LoginRequest;
import com.smartmed.dto.AuthDtos.RegisterRequest;
import com.smartmed.entity.Role;
import com.smartmed.entity.User;
import com.smartmed.exception.BusinessRuleException;
import com.smartmed.exception.UnauthorizedAccessException;
import com.smartmed.mapper.SmartMedMapper;
import com.smartmed.repository.*;
import com.smartmed.security.JwtService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock private UserRepository userRepository;
    @Mock private PatientProfileRepository patientProfileRepository;
    @Mock private CaregiverProfileRepository caregiverProfileRepository;
    @Mock private RevokedTokenRepository revokedTokenRepository;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private JwtService jwtService;
    @Spy private SmartMedMapper mapper = new SmartMedMapper();

    @InjectMocks private AuthService authService;

    @Test
    void registerRejectsAdminRole() {
        RegisterRequest req = new RegisterRequest(
                "Admin Attempt", "admin@example.com", "5551234567",
                "Password123", "Password123", Role.ADMIN, "UTC", null);
        assertThrows(UnauthorizedAccessException.class, () -> authService.register(req));
    }

    @Test
    void registerRejectsDuplicateEmail() {
        RegisterRequest req = new RegisterRequest(
                "Jane Doe", "jane@example.com", "5551234567",
                "Password123", "Password123", Role.PATIENT, "America/New_York", null);
        when(userRepository.existsByEmailIgnoreCase("jane@example.com")).thenReturn(true);
        assertThrows(BusinessRuleException.class, () -> authService.register(req));
    }

    @Test
    void registerCreatesPatientAndReturnsJwt() {
        RegisterRequest req = new RegisterRequest(
                "Jane Doe", "jane@example.com", "5551234567",
                "Password123", "Password123", Role.PATIENT, "America/New_York", null);
        when(userRepository.existsByEmailIgnoreCase("jane@example.com")).thenReturn(false);
        when(passwordEncoder.encode("Password123")).thenReturn("$2a$10$hashed");
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(1L);
            return u;
        });
        when(jwtService.generateToken(any(User.class))).thenReturn("jwt-token-123");

        var resp = authService.register(req);
        assertEquals("jwt-token-123", resp.token());
        assertEquals(Role.PATIENT, resp.user().role());
        verify(patientProfileRepository).save(any());
    }

    @Test
    void loginRejectsBadPassword() {
        User u = new User();
        u.setId(1L);
        u.setEmail("jane@example.com");
        u.setPasswordHash("hashed");
        u.setActive(true);
        when(userRepository.findByEmailIgnoreCase("jane@example.com")).thenReturn(Optional.of(u));
        when(passwordEncoder.matches("wrong", "hashed")).thenReturn(false);

        assertThrows(UnauthorizedAccessException.class,
                () -> authService.login(new LoginRequest("jane@example.com", "wrong")));
    }
}
