package com.smartmed.entity;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(name = "refill_records")
public class RefillRecord {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "inventory_id", nullable = false)
    private MedicationInventory inventory;

    @Column(name = "quantity_added", nullable = false, precision = 10, scale = 2)
    private BigDecimal quantityAdded;

    @Column(name = "previous_quantity", nullable = false, precision = 10, scale = 2)
    private BigDecimal previousQuantity;

    @Column(name = "new_quantity", nullable = false, precision = 10, scale = 2)
    private BigDecimal newQuantity;

    @Column(name = "refill_date", nullable = false)
    private LocalDate refillDate;

    @Column(length = 500)
    private String notes;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    protected void onCreate() {
        this.createdAt = Instant.now();
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public MedicationInventory getInventory() { return inventory; }
    public void setInventory(MedicationInventory inventory) { this.inventory = inventory; }
    public BigDecimal getQuantityAdded() { return quantityAdded; }
    public void setQuantityAdded(BigDecimal quantityAdded) { this.quantityAdded = quantityAdded; }
    public BigDecimal getPreviousQuantity() { return previousQuantity; }
    public void setPreviousQuantity(BigDecimal previousQuantity) { this.previousQuantity = previousQuantity; }
    public BigDecimal getNewQuantity() { return newQuantity; }
    public void setNewQuantity(BigDecimal newQuantity) { this.newQuantity = newQuantity; }
    public LocalDate getRefillDate() { return refillDate; }
    public void setRefillDate(LocalDate refillDate) { this.refillDate = refillDate; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public Instant getCreatedAt() { return createdAt; }
}
