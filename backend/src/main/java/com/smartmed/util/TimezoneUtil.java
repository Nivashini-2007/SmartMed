package com.smartmed.util;

import java.time.ZoneId;

public final class TimezoneUtil {
    private TimezoneUtil() {}

    public static String normalizeTimezone(String tz) {
        if (tz == null || tz.isBlank()) return "UTC";
        try {
            return ZoneId.of(tz.trim()).getId();
        } catch (Exception e) {
            return "UTC";
        }
    }
}
