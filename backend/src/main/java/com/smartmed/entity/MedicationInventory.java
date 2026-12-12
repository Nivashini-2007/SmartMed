package com.smartmed.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "medication_inventory", uniqueConstraints = {
    @UniqueConstraint(name = "uk_inventory_patient_med", columnNames = {"patient_id", "medication_id"})
})
public class MedicationInventory {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "patient_id", nullable = false)
    private PatientProfile patient;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "medication_id", nullable = false)
    private Medication medication;

    @Column(name = "quantity_remaining", nullable = false, precision = 10, scale = 2)
    private BigDecimal quantityRemaining = BigDecimal.ZERO;

    @Column(nullable = false, length = 40)
    private String unit = "tablets";

    @Column(name = "daily_consumption", nullable = false, precision = 10, scale = 2)
    private BigDecimal dailyConsumption = BigDecimal.ONE;

    @Column(name = "reorder_threshold", nullable = false, precision = 10, scale = 2)
    private BigDecimal reorderThreshold = BigDecimal.valueOf(7);

    @Column(name = "last_updated", nullable = false)
    private Instant lastUpdated;

    @PrePersist
    @PreUpdate
    protected void onTouch() {
        this.lastUpdated = Instant.now();
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public PatientProfile getPatient() { return patient; }
    public void setPatient(PatientProfile patient) { this.patient = patient; }
    public Medication getMedication() { return medication; }
    public void setMedication(Medication medication) { this.medication = medication; }
    public BigDecimal getQuantityRemaining() { return quantityRemaining; }
    public void setQuantityRemaining(BigDecimal quantityRemaining) { this.quantityRemaining = quantityRemaining; }
    public String getUnit() { return unit; }
    public void setUnit(String unit) { this.unit = unit; }
    public BigDecimal getDailyConsumption() { return dailyConsumption; }
    public void setDailyConsumption(BigDecimal dailyConsumption) { this.dailyConsumption = dailyConsumption; }
    public BigDecimal getReorderThreshold() { return reorderThreshold; }
    public void setReorderThreshold(BigDecimal reorderThreshold) { this.reorderThreshold = reorderThreshold; }
    public Instant getLastUpdated() { return lastUpdated; }
}
