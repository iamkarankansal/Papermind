package com.papermind.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record UpdateConversationRequest(

        @NotBlank(message = "Title cannot be empty")
        @Size(max = 120, message = "Title must be at most 120 characters")
        String title
) {
}
