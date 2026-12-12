package com.smartmed.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "risk_assessments")
public class RiskAssessment {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "patient_id", nullable = false)
    private PatientProfile patient;

    @Column(precision = 5, scale = 2)
    private BigDecimal score;

    @Column(name = "risk_level", nullable = false, length = 24)
    private String riskLevel;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String explanation;

    @Column(name = "assessment_period", nullable = false, length = 32)
    private String assessmentPeriod = "LAST_14_DAYS";

    @Column(name = "calculated_timestamp", nullable = false)
    private Instant calculatedTimestamp;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public PatientProfile getPatient() { return patient; }
    public void setPatient(PatientProfile patient) { this.patient = patient; }
    public BigDecimal getScore() { return score; }
    public void setScore(BigDecimal score) { this.score = score; }
    public String getRiskLevel() { return riskLevel; }
    public void setRiskLevel(String riskLevel) { this.riskLevel = riskLevel; }
    public String getExplanation() { return explanation; }
    public void setExplanation(String explanation) { this.explanation = explanation; }
    public String getAssessmentPeriod() { return assessmentPeriod; }
    public void setAssessmentPeriod(String assessmentPeriod) { this.assessmentPeriod = assessmentPeriod; }
    public Instant getCalculatedTimestamp() { return calculatedTimestamp; }
    public void setCalculatedTimestamp(Instant calculatedTimestamp) { this.calculatedTimestamp = calculatedTimestamp; }
}
