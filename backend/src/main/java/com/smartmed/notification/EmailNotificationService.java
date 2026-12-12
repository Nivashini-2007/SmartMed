package com.smartmed.notification;

import com.smartmed.entity.NotificationStatus;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

@Service
public class EmailNotificationService {

    private final ObjectProvider<JavaMailSender> mailSenderProvider;
    private final String mailHost;
    private final String mailUsername;
    private final String mailFrom;

    public EmailNotificationService(
            ObjectProvider<JavaMailSender> mailSenderProvider,
            @Value("${spring.mail.host:}") String mailHost,
            @Value("${spring.mail.username:}") String mailUsername,
            @Value("${smartmed.mail.from:noreply@smartmed.local}") String mailFrom) {
        this.mailSenderProvider = mailSenderProvider;
        this.mailHost = mailHost;
        this.mailUsername = mailUsername;
        this.mailFrom = mailFrom;
    }

    public NotificationDispatchResult send(String toEmail, String subject, String body) {
        JavaMailSender sender = mailSenderProvider.getIfAvailable();
        if (sender == null || mailHost.isBlank() || mailUsername.isBlank()) {
            return new NotificationDispatchResult(
                    NotificationStatus.MOCK_DELIVERY,
                    "[MOCK_EMAIL] SMTP credentials not configured; email to " + toEmail + " simulated only."
            );
        }
        try {
            SimpleMailMessage msg = new SimpleMailMessage();
            msg.setFrom(mailFrom);
            msg.setTo(toEmail);
            msg.setSubject(subject);
            msg.setText(body);
            sender.send(msg);
            return new NotificationDispatchResult(NotificationStatus.SENT, "SMTP accepted for " + toEmail);
        } catch (Exception ex) {
            return new NotificationDispatchResult(NotificationStatus.FAILED, "SMTP error: " + ex.getMessage());
        }
    }
}
