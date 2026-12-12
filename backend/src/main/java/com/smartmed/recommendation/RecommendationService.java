package com.smartmed.recommendation;

import com.smartmed.entity.*;
import com.smartmed.exception.ResourceNotFoundException;
import com.smartmed.repository.CaregiverPatientRepository;
import com.smartmed.repository.DoseLogRepository;
import com.smartmed.repository.ReminderRecommendationRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
public class RecommendationService {

    private final DoseLogRepository doseLogRepository;
    private final CaregiverPatientRepository linkRepository;
    private final ReminderRecommendationRepository recommendationRepository;

    public RecommendationService(
            DoseLogRepository doseLogRepository,
            CaregiverPatientRepository linkRepository,
            ReminderRecommendationRepository recommendationRepository) {
        this.doseLogRepository = doseLogRepository;
        this.linkRepository = linkRepository;
        this.recommendationRepository = recommendationRepository;
    }

    @Transactional
    public List<Map<String, Object>> generateForPatient(PatientProfile patient) {
        Instant thirtyDaysAgo = Instant.now().minus(30, ChronoUnit.DAYS);
        List<DoseLog> doses = doseLogRepository
                .findByPatientIdAndScheduledTimestampAfterOrderByScheduledTimestampAsc(patient.getId(), thirtyDaysAgo)
                .stream()
                .filter(d -> d.getStatus() == DoseStatus.TAKEN || d.getStatus() == DoseStatus.LATE
                        || d.getStatus() == DoseStatus.MISSED || d.getStatus() == DoseStatus.SKIPPED)
                .toList();

        if (doses.size() < 3) {
            return List.of();
        }

        int morningTotal = 0, morningTaken = 0, morningLate = 0;
        int eveningTotal = 0, eveningTaken = 0, eveningLate = 0;
        int totalLate = 0, snoozedCount = 0, missedCount = 0;

        for (DoseLog d : doses) {
            int hour = Integer.parseInt(d.getSchedule().getScheduledTime().split(":")[0]);
            boolean taken = d.getStatus() == DoseStatus.TAKEN || d.getStatus() == DoseStatus.LATE;
            boolean late = d.getStatus() == DoseStatus.LATE;
            if (late) totalLate++;
            if (d.getStatus() == DoseStatus.MISSED) missedCount++;
            if (d.getSnoozeCount() != null && d.getSnoozeCount() > 0) snoozedCount++;

            if (hour >= 5 && hour < 12) {
                morningTotal++; if (taken) morningTaken++; if (late) morningLate++;
            } else if (hour >= 17 || hour < 5) {
                eveningTotal++; if (taken) eveningTaken++; if (late) eveningLate++;
            }
        }

        recommendationRepository.deleteByPatientIdAndDismissedFalse(patient.getId());
        List<ReminderRecommendation> created = new ArrayList<>();

        Integer morningPct = morningTotal >= 2 ? (int) Math.round((morningTaken * 100.0) / morningTotal) : null;
        Integer eveningPct = eveningTotal >= 2 ? (int) Math.round((eveningTaken * 100.0) / eveningTotal) : null;

        if (eveningPct != null && (eveningPct < 75 || (morningPct != null && eveningPct + 15 <= morningPct))) {
            created.add(build(patient, "EVENING_REMINDER_SUPPORT",
                    "Evening medication adherence is lower than target",
                    morningPct != null
                            ? "Evening adherence (" + eveningPct + "%) is lower than morning adherence (" + morningPct + "%)."
                            : "Evening adherence is " + eveningPct + "% across " + eveningTotal + " scheduled evening doses.",
                    "Enable an earlier evening reminder or turn on caregiver notifications for evening doses.",
                    "Evening: " + eveningPct + "%" + (morningPct != null ? " vs Morning: " + morningPct + "%" : "")));
        }

        if (totalLate >= 2 && ((double) totalLate / doses.size()) >= 0.25) {
            created.add(build(patient, "EARLIER_REMINDER_LEAD_TIME",
                    "Frequent late dose confirmations detected",
                    totalLate + " of " + doses.size() + " recent doses were logged after the on-time window.",
                    "Increase your reminder lead time in Settings (currently " + patient.getReminderLeadMinutes() + " minutes before scheduled time).",
                    totalLate + "/" + doses.size() + " doses late"));
        }

        if (snoozedCount >= 2) {
            created.add(build(patient, "CHANNEL_REVIEW",
                    "Reminders are frequently snoozed",
                    snoozedCount + " recent doses required snooze actions before confirmation.",
                    "IN_APP".equals(patient.getPreferredReminderChannel())
                            ? "Consider enabling Email or SMS reminders in Settings for more timely prompts."
                            : "Review reminder lead time in Settings so alerts arrive when you are available.",
                    snoozedCount + " snoozed doses"));
        }

        long activeCaregivers = linkRepository.findByPatientIdOrderByCreatedAtDesc(patient.getId())
                .stream().filter(l -> l.getStatus() == LinkStatus.ACTIVE).count();
        if (missedCount >= 2 && activeCaregivers == 0) {
            created.add(build(patient, "CAREGIVER_SUPPORT",
                    "Consider linking a trusted caregiver",
                    missedCount + " missed doses were logged recently without an active caregiver linked.",
                    "Invite a trusted family member or caregiver from Caregiver Management to receive missed-dose alerts.",
                    missedCount + " missed doses · 0 linked caregivers"));
        }

        List<ReminderRecommendation> saved = recommendationRepository.saveAll(created);
        return saved.stream().map(this::toDto).toList();
    }

    @Transactional
    public void dismiss(Long patientId, Long recommendationId) {
        ReminderRecommendation rec = recommendationRepository.findByIdAndPatientId(recommendationId, patientId)
                .orElseThrow(() -> new ResourceNotFoundException("Recommendation not found"));
        rec.setDismissed(true);
        recommendationRepository.save(rec);
    }

    private ReminderRecommendation build(PatientProfile patient, String type, String title, String reason, String action, String metric) {
        ReminderRecommendation r = new ReminderRecommendation();
        r.setPatient(patient);
        r.setRecommendationType(type);
        r.setTitle(title);
        r.setReason(reason);
        r.setSuggestedAction(action);
        r.setSupportingMetric(metric);
        r.setDismissed(false);
        return r;
    }

    private Map<String, Object> toDto(ReminderRecommendation r) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", r.getId());
        m.put("patientId", r.getPatient().getId());
        m.put("recommendationType", r.getRecommendationType());
        m.put("title", r.getTitle());
        m.put("reason", r.getReason());
        m.put("suggestedAction", r.getSuggestedAction());
        m.put("supportingMetric", r.getSupportingMetric());
        m.put("dismissed", r.getDismissed());
        m.put("createdAt", r.getCreatedAt());
        return m;
    }
}
