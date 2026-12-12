package com.smartmed.analytics;

import com.smartmed.entity.*;
import com.smartmed.repository.DoseLogRepository;
import com.smartmed.service.MissedDoseAndAlertService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
public class AdherenceAnalyticsService {

    private final DoseLogRepository doseLogRepository;
    private final MissedDoseAndAlertService missedDoseAndAlertService;

    public AdherenceAnalyticsService(DoseLogRepository doseLogRepository, MissedDoseAndAlertService missedDoseAndAlertService) {
        this.doseLogRepository = doseLogRepository;
        this.missedDoseAndAlertService = missedDoseAndAlertService;
    }

    @Transactional
    public Map<String, Object> computeMetrics(PatientProfile patient, String period, Instant start, Instant end, Long medicationId) {
        missedDoseAndAlertService.evaluateMissedDosesAndAlerts(patient);
        Instant now = Instant.now();
        Instant effectiveEnd = end.isBefore(now) ? end : now;
        ZoneId zone = parseZone(patient.getTimezone());

        List<DoseLog> rows = doseLogRepository
                .findByPatientIdAndScheduledTimestampBetweenOrderByScheduledTimestampAsc(patient.getId(), start, effectiveEnd)
                .stream()
                .filter(d -> medicationId == null || d.getSchedule().getPrescription().getMedication().getId().equals(medicationId))
                .toList();

        int onTime = 0, late = 0, missed = 0, skipped = 0, pending = 0;
        Map<String, int[]> dayBuckets = new TreeMap<>();
        Map<Long, MedAcc> medBuckets = new LinkedHashMap<>();

        for (DoseLog d : rows) {
            String dayKey = d.getScheduledTimestamp().atZone(zone).toLocalDate().toString();
            int[] db = dayBuckets.computeIfAbsent(dayKey, k -> new int[4]); // taken, missed, skipped, eligible

            Medication med = d.getSchedule().getPrescription().getMedication();
            MedAcc mb = medBuckets.computeIfAbsent(med.getId(), k -> new MedAcc(med.getId(), med.getMedicationName(), med.getStrength()));

            switch (d.getStatus()) {
                case TAKEN -> {
                    onTime++; db[0]++; db[3]++; mb.taken++; mb.eligible++;
                }
                case LATE -> {
                    late++; db[0]++; db[3]++; mb.taken++; mb.eligible++;
                }
                case MISSED -> {
                    missed++; db[1]++; db[3]++; mb.missed++; mb.eligible++;
                }
                case SKIPPED -> {
                    skipped++; db[2]++; db[3]++; mb.eligible++;
                }
                case PENDING, SNOOZED -> pending++;
            }
        }

        int taken = onTime + late;
        int eligible = taken + missed + skipped;
        Double adherencePct = eligible > 0 ? Math.round((taken * 1000.0) / eligible) / 10.0 : null;

        List<Map<String, Object>> dailySeries = dayBuckets.entrySet().stream().map(e -> {
            int[] b = e.getValue();
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("date", e.getKey());
            m.put("taken", b[0]);
            m.put("missed", b[1]);
            m.put("skipped", b[2]);
            m.put("adherencePercentage", b[3] > 0 ? Math.round((b[0] * 1000.0) / b[3]) / 10.0 : null);
            return m;
        }).toList();

        List<Map<String, Object>> byMedication = medBuckets.values().stream().map(mb -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("medicationId", mb.id);
            m.put("medicationName", mb.name);
            m.put("strength", mb.strength);
            m.put("eligibleDoses", mb.eligible);
            m.put("takenDoses", mb.taken);
            m.put("missedDoses", mb.missed);
            m.put("adherencePercentage", mb.eligible > 0 ? Math.round((mb.taken * 1000.0) / mb.eligible) / 10.0 : null);
            return m;
        }).toList();

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("period", period);
        result.put("startIso", start.toString());
        result.put("endIso", effectiveEnd.toString());
        result.put("eligibleDoses", eligible);
        result.put("takenDoses", taken);
        result.put("onTimeTakenDoses", onTime);
        result.put("lateDoses", late);
        result.put("missedDoses", missed);
        result.put("skippedDoses", skipped);
        result.put("pendingDoses", pending);
        result.put("adherencePercentage", adherencePct);
        result.put("dailySeries", dailySeries);
        result.put("byMedication", byMedication);
        return result;
    }

    @Transactional
    public Map<String, Object> getToday(PatientProfile patient) {
        ZoneId zone = parseZone(patient.getTimezone());
        LocalDate today = LocalDate.now(zone);
        return computeMetrics(patient, "TODAY", today.atStartOfDay(zone).toInstant(), today.plusDays(1).atStartOfDay(zone).toInstant(), null);
    }

    @Transactional
    public Map<String, Object> getWeekly(PatientProfile patient) {
        Instant now = Instant.now();
        return computeMetrics(patient, "WEEKLY", now.minus(7, ChronoUnit.DAYS), now, null);
    }

    @Transactional
    public Map<String, Object> getMonthly(PatientProfile patient) {
        Instant now = Instant.now();
        return computeMetrics(patient, "MONTHLY", now.minus(30, ChronoUnit.DAYS), now, null);
    }

    @Transactional
    public Map<String, Object> getMedication(PatientProfile patient, Long medicationId, int days) {
        Instant now = Instant.now();
        return computeMetrics(patient, "MEDICATION_" + days + "D", now.minus(days, ChronoUnit.DAYS), now, medicationId);
    }

    private ZoneId parseZone(String tz) {
        try {
            return ZoneId.of(tz);
        } catch (Exception e) {
            return ZoneOffset.UTC;
        }
    }

    private static class MedAcc {
        final Long id;
        final String name;
        final String strength;
        int taken, missed, eligible;
        MedAcc(Long id, String name, String strength) { this.id = id; this.name = name; this.strength = strength; }
    }
}
