package com.papermind.dto;

import com.papermind.entity.Role;

public record UserDto(
        Long id,
        String username,
        String email,
        Role role
) {
}
