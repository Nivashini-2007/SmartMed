package com.smartmed.scheduler;

import com.smartmed.service.ScheduleEngineService;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class DoseGenerationScheduler {

    private final ScheduleEngineService scheduleEngineService;

    public DoseGenerationScheduler(ScheduleEngineService scheduleEngineService) {
        this.scheduleEngineService = scheduleEngineService;
    }

    @Scheduled(fixedDelayString = "PT1H")
    public void generateUpcomingDoses() {
        scheduleEngineService.generateDosesForAllActivePatients();
    }
}
