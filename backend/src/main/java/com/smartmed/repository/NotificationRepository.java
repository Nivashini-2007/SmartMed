package com.smartmed.repository;

import com.smartmed.entity.Notification;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface NotificationRepository extends JpaRepository<Notification, Long> {
    boolean existsByIdempotencyKey(String idempotencyKey);
    List<Notification> findTop100ByUserIdOrderByCreatedAtDesc(Long userId);
    List<Notification> findTop100ByUserIdAndIsReadFalseOrderByCreatedAtDesc(Long userId);
    long countByUserIdAndIsReadFalse(Long userId);
    Optional<Notification> findByIdAndUserId(Long id, Long userId);
    List<Notification> findTop150ByOrderByCreatedAtDesc();
}
