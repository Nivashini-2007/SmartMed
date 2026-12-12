package com.smartmed.scheduler;

import com.smartmed.entity.PatientProfile;
import com.smartmed.notification.NotificationService;
import com.smartmed.repository.PatientProfileRepository;
import com.smartmed.service.MissedDoseAndAlertService;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Component
public class NotificationAndAlertScheduler {

    private final PatientProfileRepository patientRepository;
    private final NotificationService notificationService;
    private final MissedDoseAndAlertService alertService;

    public NotificationAndAlertScheduler(
            PatientProfileRepository patientRepository,
            NotificationService notificationService,
            MissedDoseAndAlertService alertService) {
        this.patientRepository = patientRepository;
        this.notificationService = notificationService;
        this.alertService = alertService;
    }

    @Scheduled(fixedDelayString = "PT1M")
    @Transactional
    public void runNotificationsAndAlerts() {
        List<PatientProfile> patients = patientRepository.findAll();
        for (PatientProfile p : patients) {
            if (Boolean.TRUE.equals(p.getUser().getActive())) {
                notificationService.generateUpcomingRemindersForPatient(p);
                alertService.evaluateMissedDosesAndAlerts(p);
            }
        }
    }
}
