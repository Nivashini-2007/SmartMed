package com.smartmed.notification;

import com.smartmed.entity.NotificationStatus;

public record NotificationDispatchResult(NotificationStatus status, String providerResponse) {}
