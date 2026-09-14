package com.papermind.dto;

public record LoginResponse(
        String accessToken,
        UserDto user
) {
}
