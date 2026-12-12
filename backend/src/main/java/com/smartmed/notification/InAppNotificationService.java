package com.smartmed.notification;

import com.smartmed.entity.NotificationStatus;
import org.springframework.stereotype.Service;

@Service
public class InAppNotificationService {
    public NotificationDispatchResult send() {
        return new NotificationDispatchResult(NotificationStatus.SENT, "Delivered to in-app notification center");
    }
}
