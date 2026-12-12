package com.smartmed.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "dose_logs", uniqueConstraints = {
    @UniqueConstraint(name = "uk_dose_schedule_timestamp", columnNames = {"schedule_id", "scheduled_timestamp"})
})
public class DoseLog {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "schedule_id", nullable = false)
    private MedicationSchedule schedule;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "patient_id", nullable = false)
    private PatientProfile patient;

    @Column(name = "scheduled_timestamp", nullable = false)
    private Instant scheduledTimestamp;

    @Column(name = "effective_due_timestamp", nullable = false)
    private Instant effectiveDueTimestamp;

    @Column(name = "actual_taken_timestamp")
    private Instant actualTakenTimestamp;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private DoseStatus status = DoseStatus.PENDING;

    @Column(length = 500)
    private String notes;

    @Column(name = "snooze_count", nullable = false)
    private Integer snoozeCount = 0;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    protected void onCreate() {
        Instant now = Instant.now();
        this.createdAt = now;
        this.updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = Instant.now();
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public MedicationSchedule getSchedule() { return schedule; }
    public void setSchedule(MedicationSchedule schedule) { this.schedule = schedule; }
    public PatientProfile getPatient() { return patient; }
    public void setPatient(PatientProfile patient) { this.patient = patient; }
    public Instant getScheduledTimestamp() { return scheduledTimestamp; }
    public void setScheduledTimestamp(Instant scheduledTimestamp) { this.scheduledTimestamp = scheduledTimestamp; }
    public Instant getEffectiveDueTimestamp() { return effectiveDueTimestamp; }
    public void setEffectiveDueTimestamp(Instant effectiveDueTimestamp) { this.effectiveDueTimestamp = effectiveDueTimestamp; }
    public Instant getActualTakenTimestamp() { return actualTakenTimestamp; }
    public void setActualTakenTimestamp(Instant actualTakenTimestamp) { this.actualTakenTimestamp = actualTakenTimestamp; }
    public DoseStatus getStatus() { return status; }
    public void setStatus(DoseStatus status) { this.status = status; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public Integer getSnoozeCount() { return snoozeCount; }
    public void setSnoozeCount(Integer snoozeCount) { this.snoozeCount = snoozeCount; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
