package com.smartmed.recommendation;

import com.smartmed.entity.PatientProfile;
import com.smartmed.service.PatientProfileService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/recommendations")
public class RecommendationController {

    private final RecommendationService recommendationService;
    private final PatientProfileService patientProfileService;

    public RecommendationController(RecommendationService recommendationService, PatientProfileService patientProfileService) {
        this.recommendationService = recommendationService;
        this.patientProfileService = patientProfileService;
    }

    @GetMapping
    public ResponseEntity<List<Map<String, Object>>> list(Authentication auth) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        return ResponseEntity.ok(recommendationService.generateForPatient(patient));
    }

    @PostMapping("/{id}/dismiss")
    public ResponseEntity<Map<String, Object>> dismiss(Authentication auth, @PathVariable Long id) {
        PatientProfile patient = patientProfileService.getByEmail(auth.getName());
        recommendationService.dismiss(patient.getId(), id);
        return ResponseEntity.ok(Map.of("id", id, "dismissed", true));
    }
}
