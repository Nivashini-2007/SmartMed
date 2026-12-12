package com.smartmed.service;

import com.smartmed.audit.AuditLogService;
import com.smartmed.entity.*;
import com.smartmed.exception.BusinessRuleException;
import com.smartmed.exception.ResourceNotFoundException;
import com.smartmed.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
public class AdminService {

    private final UserRepository userRepository;
    private final MedicationRepository medicationRepository;
    private final PrescriptionRepository prescriptionRepository;
    private final DoseLogRepository doseLogRepository;
    private final NotificationRepository notificationRepository;
    private final AlertRepository alertRepository;
    private final AuditLogService auditLogService;

    public AdminService(
            UserRepository userRepository,
            MedicationRepository medicationRepository,
            PrescriptionRepository prescriptionRepository,
            DoseLogRepository doseLogRepository,
            NotificationRepository notificationRepository,
            AlertRepository alertRepository,
            AuditLogService auditLogService) {
        this.userRepository = userRepository;
        this.medicationRepository = medicationRepository;
        this.prescriptionRepository = prescriptionRepository;
        this.doseLogRepository = doseLogRepository;
        this.notificationRepository = notificationRepository;
        this.alertRepository = alertRepository;
        this.auditLogService = auditLogService;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getDashboard() {
        List<User> allUsers = userRepository.findAll();
        long activeUsers = allUsers.stream().filter(u -> Boolean.TRUE.equals(u.getActive())).count();
        long patients = allUsers.stream().filter(u -> u.getRole() == Role.PATIENT).count();
        long caregivers = allUsers.stream().filter(u -> u.getRole() == Role.CAREGIVER).count();
        long admins = allUsers.stream().filter(u -> u.getRole() == Role.ADMIN).count();

        List<DoseLog> doses = doseLogRepository.findAll();
        long takenDoses = doses.stream().filter(d -> d.getStatus() == DoseStatus.TAKEN || d.getStatus() == DoseStatus.LATE).count();
        long missedDoses = doses.stream().filter(d -> d.getStatus() == DoseStatus.MISSED).count();

        List<Notification> notifs = notificationRepository.findAll();
        long sentNotifs = notifs.stream().filter(n -> n.getStatus() == NotificationStatus.SENT).count();
        long mockNotifs = notifs.stream().filter(n -> n.getStatus() == NotificationStatus.MOCK_DELIVERY).count();
        long failedNotifs = notifs.stream().filter(n -> n.getStatus() == NotificationStatus.FAILED).count();

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("users", Map.of("total", allUsers.size(), "active", activeUsers, "patients", patients, "caregivers", caregivers, "admins", admins));
        res.put("clinical", Map.of(
                "activeMedications", medicationRepository.findAll().stream().filter(m -> Boolean.TRUE.equals(m.getActive())).count(),
                "activePrescriptions", prescriptionRepository.findAll().stream().filter(p -> Boolean.TRUE.equals(p.getActive())).count(),
                "totalDosesTracked", doses.size(),
                "takenDoses", takenDoses,
                "missedDoses", missedDoses
        ));
        res.put("notifications", Map.of("total", notifs.size(), "sent", sentNotifs, "mockDelivery", mockNotifs, "failed", failedNotifs));
        res.put("alerts", Map.of(
                "total", alertRepository.count(),
                "open", alertRepository.countByStatus(AlertStatus.OPEN),
                "acknowledged", alertRepository.countByStatus(AlertStatus.ACKNOWLEDGED),
                "resolved", alertRepository.countByStatus(AlertStatus.RESOLVED)
        ));
        res.put("recentAuditLogs", auditLogService.listRecent());
        return res;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listUsers(String search, String role) {
        String q = search != null ? search.trim().toLowerCase() : "";
        return userRepository.findAll().stream()
                .filter(u -> role == null || role.isBlank() || "ALL".equalsIgnoreCase(role) || u.getRole().name().equalsIgnoreCase(role))
                .filter(u -> q.isEmpty() || u.getFullName().toLowerCase().contains(q) || u.getEmail().toLowerCase().contains(q))
                .map(u -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", u.getId());
                    m.put("fullName", u.getFullName());
                    m.put("email", u.getEmail());
                    m.put("phoneNumber", u.getPhoneNumber());
                    m.put("role", u.getRole().name());
                    m.put("active", u.getActive());
                    m.put("createdAt", u.getCreatedAt());
                    m.put("updatedAt", u.getUpdatedAt());
                    return m;
                }).toList();
    }

    @Transactional
    public Map<String, Object> updateUserStatus(String adminEmail, Long userId, boolean active) {
        User admin = userRepository.findByEmailIgnoreCase(adminEmail)
                .orElseThrow(() -> new ResourceNotFoundException("Admin not found"));
        if (admin.getId().equals(userId)) {
            throw new BusinessRuleException("Administrators cannot deactivate their own active session account");
        }
        User target = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        target.setActive(active);
        userRepository.save(target);
        auditLogService.record(admin, "ADMIN_USER_STATUS_CHANGED", "USER", String.valueOf(userId), "{\"active\":" + active + "}");
        return Map.of("id", userId, "active", active);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listRecentNotifications() {
        return notificationRepository.findTop150ByOrderByCreatedAtDesc().stream().map(n -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", n.getId());
            m.put("userId", n.getUser().getId());
            m.put("userName", n.getUser().getFullName());
            m.put("userEmail", n.getUser().getEmail());
            m.put("notificationType", n.getNotificationType().name());
            m.put("title", n.getTitle());
            m.put("channel", n.getChannel().name());
            m.put("status", n.getStatus().name());
            m.put("providerResponse", n.getProviderResponse());
            m.put("isRead", n.getIsRead());
            m.put("createdAt", n.getCreatedAt());
            return m;
        }).toList();
    }
}
