package com.smartmed.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class HealthController {

    private final JdbcTemplate jdbcTemplate;

    public HealthController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @GetMapping("/health")
    public ResponseEntity<Map<String, Object>> health() {
        Integer result = jdbcTemplate.queryForObject("SELECT 1", Integer.class);
        boolean connected = result != null && result == 1;
        return ResponseEntity.ok(Map.of(
                "status", connected ? "UP" : "DOWN",
                "service", "smartmed",
                "database", Map.of("engine", "mysql", "connected", connected, "databaseName", "smartmed"),
                "timestamp", Instant.now().toString()
        ));
    }
}
