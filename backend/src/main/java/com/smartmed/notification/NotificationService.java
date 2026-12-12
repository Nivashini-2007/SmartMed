package com.smartmed.notification;

import com.smartmed.entity.*;
import com.smartmed.exception.ResourceNotFoundException;
import com.smartmed.repository.DoseLogRepository;
import com.smartmed.repository.NotificationRepository;
import com.smartmed.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
public class NotificationService {

    private final NotificationRepository notificationRepository;
    private final UserRepository userRepository;
    private final DoseLogRepository doseLogRepository;
    private final InAppNotificationService inAppService;
    private final EmailNotificationService emailService;
    private final SmsNotificationService smsService;

    public NotificationService(
            NotificationRepository notificationRepository,
            UserRepository userRepository,
            DoseLogRepository doseLogRepository,
            InAppNotificationService inAppService,
            EmailNotificationService emailService,
            SmsNotificationService smsService) {
        this.notificationRepository = notificationRepository;
        this.userRepository = userRepository;
        this.doseLogRepository = doseLogRepository;
        this.inAppService = inAppService;
        this.emailService = emailService;
        this.smsService = smsService;
    }

    @Transactional
    public Optional<Notification> createAndDispatch(
            User user,
            DoseLog dose,
            NotificationType type,
            String title,
            String message,
            NotificationChannel channel,
            Instant scheduledTimestamp,
            String idempotencyKey) {
        if (idempotencyKey != null && notificationRepository.existsByIdempotencyKey(idempotencyKey)) {
            return Optional.empty();
        }

        NotificationDispatchResult result = switch (channel) {
            case EMAIL -> emailService.send(user.getEmail(), title, message);
            case SMS -> smsService.send(user.getPhoneNumber(), title + ": " + message);
            case IN_APP -> inAppService.send();
        };

        Notification notification = new Notification();
        notification.setUser(user);
        notification.setDose(dose);
        notification.setNotificationType(type);
        notification.setTitle(title);
        notification.setMessage(message);
        notification.setChannel(channel);
        notification.setStatus(result.status());
        notification.setIsRead(false);
        notification.setIdempotencyKey(idempotencyKey);
        notification.setProviderResponse(result.providerResponse());
        notification.setScheduledTimestamp(scheduledTimestamp != null ? scheduledTimestamp : Instant.now());
        if (result.status() != NotificationStatus.FAILED) {
            notification.setSentTimestamp(Instant.now());
        }

        return Optional.of(notificationRepository.save(notification));
    }

    @Transactional
    public int generateUpcomingRemindersForPatient(PatientProfile patient) {
        int leadMinutes = patient.getReminderLeadMinutes() != null ? Math.max(0, patient.getReminderLeadMinutes()) : 15;
        Instant now = Instant.now();
        Instant start = now.minus(120, ChronoUnit.MINUTES);
        Instant end = now.plus(leadMinutes, ChronoUnit.MINUTES);

        List<DoseLog> dueDoses = doseLogRepository
                .findByPatientIdAndStatusInAndEffectiveDueTimestampGreaterThanEqualOrderByEffectiveDueTimestampAsc(
                        patient.getId(), List.of(DoseStatus.PENDING, DoseStatus.SNOOZED), start)
                .stream()
                .filter(d -> !d.getEffectiveDueTimestamp().isAfter(end))
                .toList();

        NotificationChannel preferred = parseChannel(patient.getPreferredReminderChannel());
        int created = 0;

        for (DoseLog dose : dueDoses) {
            Medication med = dose.getSchedule().getPrescription().getMedication();
            String title = "Medication reminder: " + med.getMedicationName() + " " + med.getStrength();
            String body = "Scheduled dose of " + dose.getSchedule().getPrescription().getDosageAmount()
                    + " " + dose.getSchedule().getPrescription().getDosageUnit() + " is due.";

            if (createAndDispatch(
                    patient.getUser(), dose, NotificationType.MEDICATION_REMINDER, title, body,
                    NotificationChannel.IN_APP, dose.getEffectiveDueTimestamp(),
                    "MED_REMINDER:" + dose.getId() + ":IN_APP").isPresent()) {
                created++;
            }

            if (preferred != NotificationChannel.IN_APP) {
                if (createAndDispatch(
                        patient.getUser(), dose, NotificationType.MEDICATION_REMINDER, title, body,
                        preferred, dose.getEffectiveDueTimestamp(),
                        "MED_REMINDER:" + dose.getId() + ":" + preferred.name()).isPresent()) {
                    created++;
                }
            }
        }
        return created;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listForUser(String email, boolean unreadOnly) {
        User user = userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        List<Notification> list = unreadOnly
                ? notificationRepository.findTop100ByUserIdAndIsReadFalseOrderByCreatedAtDesc(user.getId())
                : notificationRepository.findTop100ByUserIdOrderByCreatedAtDesc(user.getId());
        return list.stream().map(this::toDto).toList();
    }

    @Transactional(readOnly = true)
    public long getUnreadCount(String email) {
        User user = userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        return notificationRepository.countByUserIdAndIsReadFalse(user.getId());
    }

    @Transactional
    public void markRead(String email, Long notificationId) {
        User user = userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        Notification n = notificationRepository.findByIdAndUserId(notificationId, user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Notification not found"));
        n.setIsRead(true);
        n.setReadAt(Instant.now());
        notificationRepository.save(n);
    }

    @Transactional
    public int markAllRead(String email) {
        User user = userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        List<Notification> unread = notificationRepository.findTop100ByUserIdAndIsReadFalseOrderByCreatedAtDesc(user.getId());
        Instant now = Instant.now();
        unread.forEach(n -> {
            n.setIsRead(true);
            n.setReadAt(now);
        });
        notificationRepository.saveAll(unread);
        return unread.size();
    }

    private NotificationChannel parseChannel(String raw) {
        try {
            return NotificationChannel.valueOf(raw);
        } catch (Exception e) {
            return NotificationChannel.IN_APP;
        }
    }

    private Map<String, Object> toDto(Notification n) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", n.getId());
        m.put("userId", n.getUser().getId());
        m.put("doseId", n.getDose() != null ? n.getDose().getId() : null);
        m.put("notificationType", n.getNotificationType().name());
        m.put("title", n.getTitle());
        m.put("message", n.getMessage());
        m.put("channel", n.getChannel().name());
        m.put("status", n.getStatus().name());
        m.put("isRead", n.getIsRead());
        m.put("readAt", n.getReadAt());
        m.put("providerResponse", n.getProviderResponse());
        m.put("scheduledTimestamp", n.getScheduledTimestamp());
        m.put("sentTimestamp", n.getSentTimestamp());
        m.put("createdAt", n.getCreatedAt());
        return m;
    }
}
