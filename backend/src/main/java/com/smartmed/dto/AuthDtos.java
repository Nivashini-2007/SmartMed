package com.smartmed.dto;

import com.smartmed.entity.Role;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public class AuthDtos {
    public record RegisterRequest(
        @NotBlank(message = "Full name is required") @Size(min = 2, max = 150) String fullName,
        @NotBlank(message = "Email is required") @Email(message = "Valid email is required") String email,
        @NotBlank(message = "Phone number is required") @Size(min = 7, max = 32) String phoneNumber,
        @NotBlank(message = "Password is required") @Size(min = 8, max = 100) String password,
        @NotBlank(message = "Confirm password is required") String confirmPassword,
        @NotNull(message = "Role is required") Role role,
        String timezone,
        String relationship
    ) {}

    public record LoginRequest(
        @NotBlank(message = "Email is required") @Email String email,
        @NotBlank(message = "Password is required") String password
    ) {}

    public record UserDto(
        Long id,
        String fullName,
        String email,
        String phoneNumber,
        Role role
    ) {}

    public record AuthResponse(
        String token,
        UserDto user
    ) {}
}
