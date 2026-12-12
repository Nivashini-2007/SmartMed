package com.smartmed.service;

import com.smartmed.config.SchedulingProperties;
import com.smartmed.entity.*;
import com.smartmed.repository.DoseLogRepository;
import com.smartmed.repository.MedicationScheduleRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.*;
import java.util.*;

@Service
public class ScheduleEngineService {

    private final MedicationScheduleRepository scheduleRepository;
    private final DoseLogRepository doseLogRepository;
    private final SchedulingProperties properties;

    public ScheduleEngineService(
            MedicationScheduleRepository scheduleRepository,
            DoseLogRepository doseLogRepository,
            SchedulingProperties properties) {
        this.scheduleRepository = scheduleRepository;
        this.doseLogRepository = doseLogRepository;
        this.properties = properties;
    }

    public List<String> resolveTimesForFrequency(Frequency frequency, List<String> customTimes) {
        return switch (frequency) {
            case ONCE_DAILY -> customTimes != null && !customTimes.isEmpty()
                    ? List.of(customTimes.get(0)) : List.of("08:00");
            case TWICE_DAILY -> customTimes != null && customTimes.size() >= 2
                    ? customTimes.subList(0, 2) : List.of("08:00", "20:00");
            case THREE_TIMES_DAILY -> customTimes != null && customTimes.size() >= 3
                    ? customTimes.subList(0, 3) : List.of("08:00", "14:00", "20:00");
            case CUSTOM -> customTimes != null && !customTimes.isEmpty()
                    ? customTimes.stream().distinct().sorted().toList() : List.of("09:00");
        };
    }

    @Transactional
    public int generateDosesForPatient(PatientProfile patient, Integer overrideWindowDays) {
        int windowDays = overrideWindowDays != null ? Math.min(30, Math.max(1, overrideWindowDays))
                : properties.getScheduling().getWindowDays();
        List<MedicationSchedule> schedules = scheduleRepository.findActiveSchedulesForPatient(patient.getId());
        return generateForSchedules(schedules, windowDays);
    }

    @Transactional
    public int generateDosesForAllActivePatients() {
        List<MedicationSchedule> schedules = scheduleRepository.findAllActiveSchedules();
        return generateForSchedules(schedules, properties.getScheduling().getWindowDays());
    }

    private int generateForSchedules(List<MedicationSchedule> schedules, int windowDays) {
        int created = 0;
        Instant now = Instant.now();

        for (MedicationSchedule sched : schedules) {
            Prescription rx = sched.getPrescription();
            ZoneId zone = parseZone(sched.getTimezone() != null ? sched.getTimezone() : rx.getPatient().getTimezone());
            Set<String> allowedDays = new HashSet<>(Arrays.asList(sched.getDaysOfWeek().split(",")));
            LocalTime localTime = LocalTime.parse(sched.getScheduledTime());
            LocalDate baseDate = LocalDate.now(zone);

            for (int offset = 0; offset < windowDays; offset++) {
                LocalDate targetDate = baseDate.plusDays(offset);
                if (targetDate.isBefore(rx.getStartDate())) continue;
                if (rx.getEndDate() != null && targetDate.isAfter(rx.getEndDate())) continue;

                String dayShort = targetDate.getDayOfWeek().name().substring(0, 3);
                if (!allowedDays.isEmpty() && !allowedDays.contains(dayShort)) continue;

                Instant scheduledUtc = ZonedDateTime.of(targetDate, localTime, zone).toInstant();
                if (!doseLogRepository.existsByScheduleIdAndScheduledTimestamp(sched.getId(), scheduledUtc)) {
                    DoseLog log = new DoseLog();
                    log.setSchedule(sched);
                    log.setPatient(rx.getPatient());
                    log.setScheduledTimestamp(scheduledUtc);
                    log.setEffectiveDueTimestamp(scheduledUtc);
                    log.setStatus(DoseStatus.PENDING);
                    log.setSnoozeCount(0);
                    doseLogRepository.save(log);
                    created++;
                }
            }
        }
        return created;
    }

    private ZoneId parseZone(String tz) {
        try {
            return ZoneId.of(tz);
        } catch (Exception e) {
            return ZoneOffset.UTC;
        }
    }
}
