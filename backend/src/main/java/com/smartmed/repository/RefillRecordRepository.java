package com.smartmed.repository;

import com.smartmed.entity.RefillRecord;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface RefillRecordRepository extends JpaRepository<RefillRecord, Long> {
    List<RefillRecord> findByInventoryIdOrderByRefillDateDescIdDesc(Long inventoryId);
}
