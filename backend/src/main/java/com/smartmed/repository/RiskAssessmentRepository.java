package com.smartmed.repository;

import com.smartmed.entity.RiskAssessment;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface RiskAssessmentRepository extends JpaRepository<RiskAssessment, Long> {
    List<RiskAssessment> findTop15ByPatientIdOrderByCalculatedTimestampDescIdDesc(Long patientId);
}
