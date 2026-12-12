package com.smartmed.service;

import com.smartmed.dto.AuthDtos.*;
import com.smartmed.entity.*;
import com.smartmed.exception.BusinessRuleException;
import com.smartmed.exception.ResourceNotFoundException;
import com.smartmed.exception.UnauthorizedAccessException;
import com.smartmed.mapper.SmartMedMapper;
import com.smartmed.repository.*;
import com.smartmed.audit.AuditLogService;
import com.smartmed.security.JwtService;
import io.jsonwebtoken.Claims;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.time.ZoneId;
import java.util.Map;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final PatientProfileRepository patientProfileRepository;
    private final CaregiverProfileRepository caregiverProfileRepository;
    private final RevokedTokenRepository revokedTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final SmartMedMapper mapper;

    @Autowired(required = false)
    private AuditLogService auditLogService;

    @Value("${smartmed.security.admin-bootstrap-passcode:}")
    private String adminBootstrapPasscode = "";

    public AuthService(
            UserRepository userRepository,
            PatientProfileRepository patientProfileRepository,
            CaregiverProfileRepository caregiverProfileRepository,
            RevokedTokenRepository revokedTokenRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            SmartMedMapper mapper) {
        this.userRepository = userRepository;
        this.patientProfileRepository = patientProfileRepository;
        this.caregiverProfileRepository = caregiverProfileRepository;
        this.revokedTokenRepository = revokedTokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.mapper = mapper;
    }

    @Transactional
    public AuthResponse register(RegisterRequest req) {
        if (req.role() == Role.ADMIN) {
            throw new UnauthorizedAccessException("Public admin registration is disabled");
        }
        if (!req.password().equals(req.confirmPassword())) {
            throw new BusinessRuleException("Passwords do not match");
        }
        String email = req.email().trim().toLowerCase();
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new BusinessRuleException("An account with this email already exists");
        }

        User user = new User();
        user.setFullName(req.fullName().trim());
        user.setEmail(email);
        user.setPhoneNumber(req.phoneNumber().trim());
        user.setPasswordHash(passwordEncoder.encode(req.password()));
        user.setRole(req.role());
        user.setActive(true);
        User saved = userRepository.save(user);

        if (req.role() == Role.PATIENT) {
            PatientProfile profile = new PatientProfile();
            profile.setUser(saved);
            profile.setTimezone(validateTimezone(req.timezone()));
            patientProfileRepository.save(profile);
        } else {
            CaregiverProfile profile = new CaregiverProfile();
            profile.setUser(saved);
            profile.setRelationship(req.relationship() != null && !req.relationship().isBlank()
                    ? req.relationship().trim() : "Family Caregiver");
            caregiverProfileRepository.save(profile);
        }

        String token = jwtService.generateToken(saved);
        if (auditLogService != null) {
            auditLogService.record(saved, "USER_REGISTERED", "USER", String.valueOf(saved.getId()), "{\"role\":\"" + saved.getRole() + "\"}");
        }
        return new AuthResponse(token, mapper.toUserDto(saved));
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getAdminBootstrapStatus() {
        return Map.of(
                "adminExists", userRepository.countByRole(Role.ADMIN) > 0,
                "passcodeRequired", adminBootstrapPasscode != null && !adminBootstrapPasscode.isBlank()
        );
    }

    @Transactional
    public AuthResponse claimInitialAdmin(String fullName, String emailRaw, String phoneNumber, String password, String confirmPassword, String passcode) {
        if (userRepository.countByRole(Role.ADMIN) > 0) {
            throw new UnauthorizedAccessException("Admin account already initialized; public admin registration is disabled");
        }
        if (adminBootstrapPasscode != null && !adminBootstrapPasscode.isBlank()) {
            byte[] a = (passcode != null ? passcode : "").getBytes(StandardCharsets.UTF_8);
            byte[] b = adminBootstrapPasscode.getBytes(StandardCharsets.UTF_8);
            if (!MessageDigest.isEqual(a, b)) {
                throw new UnauthorizedAccessException("Invalid admin setup passcode");
            }
        }
        if (!password.equals(confirmPassword)) {
            throw new BusinessRuleException("Passwords do not match");
        }
        String email = emailRaw.trim().toLowerCase();
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new BusinessRuleException("An account with this email already exists");
        }
        User admin = new User();
        admin.setFullName(fullName.trim());
        admin.setEmail(email);
        admin.setPhoneNumber(phoneNumber.trim());
        admin.setPasswordHash(passwordEncoder.encode(password));
        admin.setRole(Role.ADMIN);
        admin.setActive(true);
        User saved = userRepository.save(admin);
        if (auditLogService != null) {
            auditLogService.record(saved, "ADMIN_CLAIMED", "USER", String.valueOf(saved.getId()), null);
        }
        return new AuthResponse(jwtService.generateToken(saved), mapper.toUserDto(saved));
    }

    public AuthResponse login(LoginRequest req) {
        User user = userRepository.findByEmailIgnoreCase(req.email().trim())
                .orElseThrow(() -> new UnauthorizedAccessException("Invalid email or password"));
        if (!passwordEncoder.matches(req.password(), user.getPasswordHash())) {
            throw new UnauthorizedAccessException("Invalid email or password");
        }
        if (!Boolean.TRUE.equals(user.getActive())) {
            throw new UnauthorizedAccessException("Account is deactivated");
        }
        String token = jwtService.generateToken(user);
        return new AuthResponse(token, mapper.toUserDto(user));
    }

    public Map<String, Object> getCurrentUser(String email) {
        User user = userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        return Map.of(
                "id", user.getId(),
                "fullName", user.getFullName(),
                "email", user.getEmail(),
                "phoneNumber", user.getPhoneNumber(),
                "role", user.getRole()
        );
    }

    @Transactional
    public void logout(String bearerHeader) {
        if (bearerHeader != null && bearerHeader.startsWith("Bearer ")) {
            String token = bearerHeader.substring(7).trim();
            Claims claims = jwtService.parseClaims(token);
            String jti = claims.getId();
            if (jti != null && !revokedTokenRepository.existsByTokenJti(jti)) {
                RevokedToken rt = new RevokedToken();
                rt.setTokenJti(jti);
                rt.setExpiresAt(claims.getExpiration() != null
                        ? claims.getExpiration().toInstant() : Instant.now().plusSeconds(86400));
                revokedTokenRepository.save(rt);
            }
        }
    }

    private String validateTimezone(String tz) {
        if (tz == null || tz.isBlank()) return "UTC";
        try {
            return ZoneId.of(tz.trim()).getId();
        } catch (Exception e) {
            return "UTC";
        }
    }
}
