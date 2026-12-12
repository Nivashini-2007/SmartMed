package com.smartmed.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "reminder_recommendations")
public class ReminderRecommendation {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "patient_id", nullable = false)
    private PatientProfile patient;

    @Column(name = "recommendation_type", nullable = false, length = 48)
    private String recommendationType;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String reason;

    @Column(name = "suggested_action", nullable = false, length = 255)
    private String suggestedAction;

    @Column(name = "supporting_metric", length = 120)
    private String supportingMetric;

    @Column(nullable = false)
    private Boolean dismissed = false;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    protected void onCreate() {
        this.createdAt = Instant.now();
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public PatientProfile getPatient() { return patient; }
    public void setPatient(PatientProfile patient) { this.patient = patient; }
    public String getRecommendationType() { return recommendationType; }
    public void setRecommendationType(String recommendationType) { this.recommendationType = recommendationType; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
    public String getSuggestedAction() { return suggestedAction; }
    public void setSuggestedAction(String suggestedAction) { this.suggestedAction = suggestedAction; }
    public String getSupportingMetric() { return supportingMetric; }
    public void setSupportingMetric(String supportingMetric) { this.supportingMetric = supportingMetric; }
    public Boolean getDismissed() { return dismissed; }
    public void setDismissed(Boolean dismissed) { this.dismissed = dismissed; }
    public Instant getCreatedAt() { return createdAt; }
}
