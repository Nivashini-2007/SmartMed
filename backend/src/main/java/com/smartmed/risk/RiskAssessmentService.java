package com.smartmed.risk;

import com.smartmed.entity.*;
import com.smartmed.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
public class RiskAssessmentService {

    private final DoseLogRepository doseLogRepository;
    private final MedicationRepository medicationRepository;
    private final PrescriptionRepository prescriptionRepository;
    private final RiskAssessmentRepository riskRepository;

    public RiskAssessmentService(
            DoseLogRepository doseLogRepository,
            MedicationRepository medicationRepository,
            PrescriptionRepository prescriptionRepository,
            RiskAssessmentRepository riskRepository) {
        this.doseLogRepository = doseLogRepository;
        this.medicationRepository = medicationRepository;
        this.prescriptionRepository = prescriptionRepository;
        this.riskRepository = riskRepository;
    }

    @Transactional
    public Map<String, Object> calculateAndSave(PatientProfile patient) {
        Instant now = Instant.now();
        Instant fourteenDaysAgo = now.minus(14, ChronoUnit.DAYS);
        Instant sevenDaysAgo = now.minus(7, ChronoUnit.DAYS);

        List<DoseLog> eligible = doseLogRepository
                .findByPatientIdAndScheduledTimestampAfterOrderByScheduledTimestampAsc(patient.getId(), fourteenDaysAgo)
                .stream()
                .filter(d -> !d.getScheduledTimestamp().isAfter(now))
                .filter(d -> d.getStatus() == DoseStatus.TAKEN || d.getStatus() == DoseStatus.LATE
                        || d.getStatus() == DoseStatus.MISSED || d.getStatus() == DoseStatus.SKIPPED)
                .toList();

        if (eligible.size() < 5) {
            String explanation = "Insufficient historical data (" + eligible.size() + "/5 minimum completed or missed doses in the last 14 days).";
            RiskAssessment saved = saveIfChanged(patient, null, "INSUFFICIENT_DATA", explanation, now);
            Map<String, Object> res = new LinkedHashMap<>();
            res.put("id", saved.getId());
            res.put("patientId", patient.getId());
            res.put("score", null);
            res.put("riskLevel", "INSUFFICIENT_DATA");
            res.put("reasons", List.of(explanation));
            res.put("explanation", explanation);
            res.put("assessmentPeriod", "LAST_14_DAYS");
            res.put("calculatedTimestamp", saved.getCalculatedTimestamp());
            res.put("breakdown", null);
            return res;
        }

        int taken = 0, late = 0, missed = 0, skipped = 0;
        int streak = 0, maxStreak = 0;
        int prevElig = 0, prevTaken = 0, currElig = 0, currTaken = 0;

        for (DoseLog d : eligible) {
            boolean currWeek = !d.getScheduledTimestamp().isBefore(sevenDaysAgo);
            if (d.getStatus() == DoseStatus.TAKEN || d.getStatus() == DoseStatus.LATE) {
                taken++;
                if (d.getStatus() == DoseStatus.LATE) late++;
                streak = 0;
                if (currWeek) { currElig++; currTaken++; } else { prevElig++; prevTaken++; }
            } else if (d.getStatus() == DoseStatus.MISSED) {
                missed++;
                streak++;
                maxStreak = Math.max(maxStreak, streak);
                if (currWeek) currElig++; else prevElig++;
            } else {
                skipped++;
                streak = 0;
                if (currWeek) currElig++; else prevElig++;
            }
        }

        double adherencePct = Math.round((taken * 1000.0) / eligible.size()) / 10.0;
        long activeMeds = medicationRepository.countByPatientIdAndActiveTrue(patient.getId());
        long activeRx = prescriptionRepository.countByPatientIdAndActiveTrue(patient.getId());

        int adherenceDeficit = (int) Math.round(((100.0 - adherencePct) / 100.0) * 40.0);
        int missedPoints = Math.min(25, missed * 5);
        int streakPoints = Math.min(15, maxStreak * 5);
        int lateSkippedPoints = Math.min(10, late * 2 + skipped * 3);
        int complexityPoints = (int) Math.min(10, Math.max(0, activeMeds - 1) * 2 + Math.max(0, activeRx - 1));

        int score = Math.min(100, adherenceDeficit + missedPoints + streakPoints + lateSkippedPoints + complexityPoints);
        String level = score <= 30 ? "LOW" : score <= 60 ? "MEDIUM" : "HIGH";

        List<String> reasons = new ArrayList<>();
        if (missed > 0) reasons.add(missed + " missed dose" + (missed == 1 ? "" : "s") + " in the last 14 days");
        if (maxStreak >= 2) reasons.add(maxStreak + " consecutive missed doses observed");
        if (late > 0) reasons.add(late + " dose" + (late == 1 ? "" : "s") + " taken past the on-time grace window");
        if (skipped > 0) reasons.add(skipped + " dose" + (skipped == 1 ? "" : "s") + " skipped");
        if (prevElig >= 2 && currElig >= 2) {
            int prevPct = (int) Math.round((prevTaken * 100.0) / prevElig);
            int currPct = (int) Math.round((currTaken * 100.0) / currElig);
            if (currPct <= prevPct - 10) {
                reasons.add("Adherence declined from " + prevPct + "% to " + currPct + "% week-over-week");
            }
        }
        if (reasons.isEmpty()) {
            reasons.add("Consistent adherence (" + adherencePct + "%) across " + eligible.size() + " tracked doses");
        }

        String explanation = String.join("; ", reasons);
        RiskAssessment saved = saveIfChanged(patient, BigDecimal.valueOf(score), level, explanation, now);

        Map<String, Object> breakdown = new LinkedHashMap<>();
        breakdown.put("adherenceDeficitPoints", adherenceDeficit);
        breakdown.put("missedCountPoints", missedPoints);
        breakdown.put("consecutiveMissedPoints", streakPoints);
        breakdown.put("lateAndSkippedPoints", lateSkippedPoints);
        breakdown.put("regimenComplexityPoints", complexityPoints);

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("id", saved.getId());
        res.put("patientId", patient.getId());
        res.put("score", score);
        res.put("riskLevel", level);
        res.put("reasons", reasons);
        res.put("explanation", explanation);
        res.put("assessmentPeriod", "LAST_14_DAYS");
        res.put("calculatedTimestamp", saved.getCalculatedTimestamp());
        res.put("breakdown", breakdown);
        return res;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getHistory(Long patientId) {
        return riskRepository.findTop15ByPatientIdOrderByCalculatedTimestampDescIdDesc(patientId).stream().map(r -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", r.getId());
            m.put("patientId", patientId);
            m.put("score", r.getScore() != null ? r.getScore().doubleValue() : null);
            m.put("riskLevel", r.getRiskLevel());
            m.put("explanation", r.getExplanation());
            m.put("reasons", Arrays.stream(r.getExplanation().split("; ")).filter(s -> !s.isBlank()).toList());
            m.put("assessmentPeriod", r.getAssessmentPeriod());
            m.put("calculatedTimestamp", r.getCalculatedTimestamp());
            return m;
        }).toList();
    }

    private RiskAssessment saveIfChanged(PatientProfile patient, BigDecimal score, String level, String explanation, Instant now) {
        List<RiskAssessment> recent = riskRepository.findTop15ByPatientIdOrderByCalculatedTimestampDescIdDesc(patient.getId());
        if (!recent.isEmpty()) {
            RiskAssessment last = recent.get(0);
            boolean sameScore = (last.getScore() == null && score == null)
                    || (last.getScore() != null && score != null && last.getScore().compareTo(score) == 0);
            if (sameScore && level.equals(last.getRiskLevel()) && explanation.equals(last.getExplanation())) {
                return last;
            }
        }
        RiskAssessment ra = new RiskAssessment();
        ra.setPatient(patient);
        ra.setScore(score);
        ra.setRiskLevel(level);
        ra.setExplanation(explanation);
        ra.setAssessmentPeriod("LAST_14_DAYS");
        ra.setCalculatedTimestamp(now);
        return riskRepository.save(ra);
    }
}
