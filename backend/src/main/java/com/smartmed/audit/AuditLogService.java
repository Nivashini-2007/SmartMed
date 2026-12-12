package com.smartmed.audit;

import com.smartmed.entity.AuditLog;
import com.smartmed.entity.User;
import com.smartmed.repository.AuditLogRepository;
import com.smartmed.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
public class AuditLogService {

    private static final Set<String> SENSITIVE_KEYS = Set.of(
            "password", "passwordhash", "confirmpassword", "token", "jwt", "secret", "authorization", "apikey"
    );

    private final AuditLogRepository auditLogRepository;
    private final UserRepository userRepository;

    public AuditLogService(AuditLogRepository auditLogRepository, UserRepository userRepository) {
        this.auditLogRepository = auditLogRepository;
        this.userRepository = userRepository;
    }

    @Transactional
    public void record(Long userId, String action, String entityType, String entityId, String metadataJson) {
        AuditLog log = new AuditLog();
        if (userId != null) {
            userRepository.findById(userId).ifPresent(log::setUser);
        }
        log.setAction(action);
        log.setEntityType(entityType);
        log.setEntityId(entityId);
        log.setMetadata(sanitizeMetadata(metadataJson));
        log.setTimestamp(Instant.now());
        auditLogRepository.save(log);
    }

    @Transactional
    public void record(User user, String action, String entityType, String entityId, String metadataJson) {
        AuditLog log = new AuditLog();
        log.setUser(user);
        log.setAction(action);
        log.setEntityType(entityType);
        log.setEntityId(entityId);
        log.setMetadata(sanitizeMetadata(metadataJson));
        log.setTimestamp(Instant.now());
        auditLogRepository.save(log);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listRecent() {
        return auditLogRepository.findTop100ByOrderByTimestampDesc().stream().map(l -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", l.getId());
            m.put("userId", l.getUser() != null ? l.getUser().getId() : null);
            m.put("userEmail", l.getUser() != null ? l.getUser().getEmail() : null);
            m.put("userName", l.getUser() != null ? l.getUser().getFullName() : null);
            m.put("userRole", l.getUser() != null ? l.getUser().getRole().name() : null);
            m.put("action", l.getAction());
            m.put("entityType", l.getEntityType());
            m.put("entityId", l.getEntityId());
            m.put("metadata", l.getMetadata());
            m.put("timestamp", l.getTimestamp());
            return m;
        }).toList();
    }

    private String sanitizeMetadata(String raw) {
        if (raw == null || raw.isBlank()) return null;
        String lower = raw.toLowerCase();
        for (String key : SENSITIVE_KEYS) {
            if (lower.contains("\"" + key + "\"")) {
                return "{\"redacted\":true}";
            }
        }
        return raw;
    }
}
