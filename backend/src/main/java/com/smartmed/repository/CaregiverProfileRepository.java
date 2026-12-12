package com.smartmed.repository;

import com.smartmed.entity.CaregiverProfile;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface CaregiverProfileRepository extends JpaRepository<CaregiverProfile, Long> {
    Optional<CaregiverProfile> findByUserId(Long userId);
    Optional<CaregiverProfile> findByUserEmailIgnoreCase(String email);
}
