package com.papermind.controller;

import com.papermind.dto.ApiResponse;
import com.papermind.dto.ChatMessageDto;
import com.papermind.dto.ConversationDto;
import com.papermind.dto.UpdateConversationRequest;
import com.papermind.entity.User;
import com.papermind.service.ConversationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;

@Slf4j
@RestController
@RequestMapping("/api/v1/conversations")
@Tag(
        name = "Conversation Management",
        description = "Chat history: list the logged-in user's conversations, read their messages, rename and delete."
)
@RequiredArgsConstructor
public class ConversationController {

    private final ConversationService conversationService;

    @GetMapping
    @Operation(summary = "List the logged-in user's conversations, most recently updated first")
    public ResponseEntity<ApiResponse<List<ConversationDto>>> listConversations(
            Authentication authentication
    ) {
        User user = (User) authentication.getPrincipal();
        List<ConversationDto> conversations = conversationService.listForUser(user);

        return ResponseEntity.ok(
                ApiResponse.<List<ConversationDto>>builder()
                        .success(true)
                        .message("Conversations fetched successfully")
                        .data(conversations)
                        .timestamp(LocalDateTime.now())
                        .build()
        );
    }

    @GetMapping("/{id}/messages")
    @Operation(summary = "Full transcript of one conversation, with the citations of each answer")
    public ResponseEntity<ApiResponse<List<ChatMessageDto>>> getMessages(
            @PathVariable String id,
            Authentication authentication
    ) {
        User user = (User) authentication.getPrincipal();
        List<ChatMessageDto> messages = conversationService.getMessages(id, user);

        return ResponseEntity.ok(
                ApiResponse.<List<ChatMessageDto>>builder()
                        .success(true)
                        .message("Messages fetched successfully")
                        .data(messages)
                        .timestamp(LocalDateTime.now())
                        .build()
        );
    }

    @PatchMapping("/{id}")
    @Operation(summary = "Rename a conversation")
    public ResponseEntity<ApiResponse<ConversationDto>> rename(
            @PathVariable String id,
            @Valid @RequestBody UpdateConversationRequest request,
            Authentication authentication
    ) {
        User user = (User) authentication.getPrincipal();
        ConversationDto conversation = conversationService.rename(id, request.title(), user);

        return ResponseEntity.ok(
                ApiResponse.<ConversationDto>builder()
                        .success(true)
                        .message("Conversation renamed successfully")
                        .data(conversation)
                        .timestamp(LocalDateTime.now())
                        .build()
        );
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Delete a conversation and all of its messages")
    public ResponseEntity<ApiResponse<Void>> delete(
            @PathVariable String id,
            Authentication authentication
    ) {
        User user = (User) authentication.getPrincipal();
        conversationService.delete(id, user);

        return ResponseEntity.ok(
                ApiResponse.<Void>builder()
                        .success(true)
                        .message("Conversation deleted successfully")
                        .data(null)
                        .timestamp(LocalDateTime.now())
                        .build()
        );
    }
}
