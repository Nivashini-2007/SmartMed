package com.smartmed.notification;

import com.smartmed.entity.PatientProfile;
import com.smartmed.repository.PatientProfileRepository;
import com.smartmed.scheduler.NotificationAndAlertScheduler;
import com.smartmed.service.PatientProfileService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/notifications")
public class NotificationController {

    private final NotificationService notificationService;
    private final PatientProfileService patientProfileService;
    private final NotificationAndAlertScheduler scheduler;

    public NotificationController(
            NotificationService notificationService,
            PatientProfileService patientProfileService,
            NotificationAndAlertScheduler scheduler) {
        this.notificationService = notificationService;
        this.patientProfileService = patientProfileService;
        this.scheduler = scheduler;
    }

    @GetMapping
    public ResponseEntity<List<Map<String, Object>>> list(
            Authentication auth, @RequestParam(defaultValue = "false") boolean unreadOnly) {
        return ResponseEntity.ok(notificationService.listForUser(auth.getName(), unreadOnly));
    }

    @GetMapping("/unread-count")
    public ResponseEntity<Map<String, Long>> unreadCount(Authentication auth) {
        return ResponseEntity.ok(Map.of("unreadCount", notificationService.getUnreadCount(auth.getName())));
    }

    @PostMapping("/{id}/read")
    public ResponseEntity<Map<String, Object>> markRead(Authentication auth, @PathVariable Long id) {
        notificationService.markRead(auth.getName(), id);
        return ResponseEntity.ok(Map.of("id", id, "isRead", true));
    }

    @PostMapping("/read-all")
    public ResponseEntity<Map<String, Integer>> markAllRead(Authentication auth) {
        return ResponseEntity.ok(Map.of("updatedCount", notificationService.markAllRead(auth.getName())));
    }

    @PostMapping("/run-scheduler")
    public ResponseEntity<Map<String, Object>> runScheduler(Authentication auth) {
        scheduler.runNotificationsAndAlerts();
        return ResponseEntity.ok(Map.of("status", "completed"));
    }
}
