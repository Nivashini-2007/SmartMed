package com.smartmed.controller;

import com.smartmed.dto.AuthDtos.*;
import com.smartmed.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/register")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(authService.register(req));
    }

    @GetMapping("/admin-bootstrap-status")
    public ResponseEntity<Map<String, Object>> adminBootstrapStatus() {
        return ResponseEntity.ok(authService.getAdminBootstrapStatus());
    }

    @PostMapping("/admin-claim")
    public ResponseEntity<AuthResponse> claimInitialAdmin(@RequestBody Map<String, String> body) {
        return ResponseEntity.status(HttpStatus.CREATED).body(authService.claimInitialAdmin(
                body.getOrDefault("fullName", ""),
                body.getOrDefault("email", ""),
                body.getOrDefault("phoneNumber", ""),
                body.getOrDefault("password", ""),
                body.getOrDefault("confirmPassword", ""),
                body.get("passcode")
        ));
    }

    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest req) {
        return ResponseEntity.ok(authService.login(req));
    }

    @GetMapping("/me")
    public ResponseEntity<Map<String, Object>> me(Authentication auth) {
        return ResponseEntity.ok(authService.getCurrentUser(auth.getName()));
    }

    @PostMapping("/logout")
    public ResponseEntity<Map<String, String>> logout(@RequestHeader(value = "Authorization", required = false) String authHeader) {
        authService.logout(authHeader);
        return ResponseEntity.ok(Map.of("message", "Logged out successfully"));
    }
}
