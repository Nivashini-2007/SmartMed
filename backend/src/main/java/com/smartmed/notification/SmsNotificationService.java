package com.smartmed.notification;

import com.smartmed.entity.NotificationStatus;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.Base64;

@Service
public class SmsNotificationService {

    private final String accountSid;
    private final String authToken;
    private final String fromNumber;
    private final HttpClient httpClient = HttpClient.newHttpClient();

    public SmsNotificationService(
            @Value("${smartmed.twilio.account-sid:}") String accountSid,
            @Value("${smartmed.twilio.auth-token:}") String authToken,
            @Value("${smartmed.twilio.from-number:}") String fromNumber) {
        this.accountSid = accountSid;
        this.authToken = authToken;
        this.fromNumber = fromNumber;
    }

    public NotificationDispatchResult send(String toPhone, String body) {
        if (accountSid.isBlank() || authToken.isBlank() || fromNumber.isBlank()) {
            return new NotificationDispatchResult(
                    NotificationStatus.MOCK_DELIVERY,
                    "[MOCK_SMS] Twilio credentials unavailable; SMS to " + toPhone + " was NOT sent externally."
            );
        }
        try {
            String form = "To=" + URLEncoder.encode(toPhone, StandardCharsets.UTF_8)
                    + "&From=" + URLEncoder.encode(fromNumber, StandardCharsets.UTF_8)
                    + "&Body=" + URLEncoder.encode(body, StandardCharsets.UTF_8);
            String basicAuth = Base64.getEncoder().encodeToString((accountSid + ":" + authToken).getBytes(StandardCharsets.UTF_8));
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create("https://api.twilio.com/2010-04-01/Accounts/" + accountSid + "/Messages.json"))
                    .header("Authorization", "Basic " + basicAuth)
                    .header("Content-Type", "application/x-www-form-urlencoded")
                    .POST(HttpRequest.BodyPublishers.ofString(form))
                    .build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() >= 200 && response.statusCode() < 300) {
                return new NotificationDispatchResult(NotificationStatus.SENT, "Twilio accepted (" + response.statusCode() + ")");
            }
            return new NotificationDispatchResult(NotificationStatus.FAILED, "Twilio HTTP " + response.statusCode());
        } catch (Exception ex) {
            return new NotificationDispatchResult(NotificationStatus.FAILED, "Twilio request failed: " + ex.getMessage());
        }
    }
}
