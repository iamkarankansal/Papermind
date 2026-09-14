package com.papermind.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.papermind.dto.ChatMessageDto;
import com.papermind.dto.CitationDto;
import com.papermind.dto.ConversationDto;
import com.papermind.entity.ChatMessage;
import com.papermind.entity.Conversation;
import com.papermind.entity.MessageType;
import com.papermind.entity.User;
import com.papermind.exception.ResourceNotFoundException;
import com.papermind.repository.ChatMessageRepository;
import com.papermind.repository.ConversationRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;
import java.util.Optional;

/**
 * Owns the conversation history that the chat memory advisor writes into the database.
 * Everything here is scoped to the authenticated user.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class ConversationService {

    //  how long to wait for the memory advisor to flush a streamed answer before giving up
    private static final int CITATION_ATTEMPTS = 6;
    private static final long CITATION_RETRY_MS = 250L;

    //  keep persisted snippets small - the full chunk text already lives in the vector store
    private static final int SNIPPET_LIMIT = 500;

    private final ConversationRepository conversationRepository;
    private final ChatMessageRepository chatMessageRepository;
    private final ObjectMapper objectMapper;

    @Transactional(readOnly = true)
    public List<ConversationDto> listForUser(User user) {
        return conversationRepository.findByUserOrderByUpdatedAtDesc(user)
                .stream()
                .map(this::toDto)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<ChatMessageDto> getMessages(String conversationId, User user) {
        requireOwned(conversationId, user);

        return chatMessageRepository.findByConversation_IdOrderByCreatedAtAsc(conversationId)
                .stream()
                .map(this::toDto)
                .toList();
    }

    @Transactional
    public ConversationDto rename(String conversationId, String title, User user) {
        Conversation conversation = requireOwned(conversationId, user);
        conversation.setTitle(title.trim());
        conversation.setUpdatedAt(LocalDateTime.now());
        return toDto(conversationRepository.save(conversation));
    }

    @Transactional
    public void delete(String conversationId, User user) {
        Conversation conversation = requireOwned(conversationId, user);
        //  messages cascade from the Conversation mapping
        conversationRepository.delete(conversation);
        log.info("Deleted conversation {} for user {}", conversationId, user.getId());
    }

    /**
     * Attaches citations to the assistant message the advisor has just written.
     * Used by the blocking chat path, where the row already exists by the time we return.
     */
    @Transactional
    public void attachCitations(String conversationId, List<CitationDto> citations, Long responseTimeMs) {
        findLatestAnswer(conversationId)
                .ifPresent(message -> store(message, citations, responseTimeMs));
    }

    /**
     * Same, for the streaming path: the advisor persists the answer when the stream completes,
     * so poll briefly for a row newer than the moment the request started.
     */
    public void attachCitationsAfterStream(String conversationId,
                                           List<CitationDto> citations,
                                           Long responseTimeMs,
                                           LocalDateTime startedAt) {

        for (int attempt = 0; attempt < CITATION_ATTEMPTS; attempt++) {
            Optional<ChatMessage> latest = findLatestAnswer(conversationId);

            if (latest.isPresent() && !latest.get().getCreatedAt().isBefore(startedAt)) {
                store(latest.get(), citations, responseTimeMs);
                return;
            }

            try {
                Thread.sleep(CITATION_RETRY_MS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return;
            }
        }

        log.debug("Gave up attaching citations for streamed answer in conversation {}", conversationId);
    }

    private Optional<ChatMessage> findLatestAnswer(String conversationId) {
        return chatMessageRepository
                .findFirstByConversation_IdAndMessageTypeOrderByCreatedAtDesc(conversationId, MessageType.ASSISTANT);
    }

    private void store(ChatMessage message, List<CitationDto> citations, Long responseTimeMs) {
        if (message.getCitations() != null) {
            //  already annotated - never overwrite an earlier turn
            return;
        }

        try {
            message.setCitations(objectMapper.writeValueAsString(trim(citations)));
        } catch (Exception e) {
            log.warn("Could not serialize citations for message {}: {}", message.getId(), e.getMessage());
        }

        message.setResponseTimeMs(responseTimeMs);
        chatMessageRepository.save(message);
    }

    //  drop the raw metadata map and cap the snippet: this row is for redisplay, not retrieval
    private List<CitationDto> trim(List<CitationDto> citations) {
        if (citations == null) {
            return Collections.emptyList();
        }

        return citations.stream()
                .map(c -> CitationDto.builder()
                        .documentId(c.getDocumentId())
                        .fileName(c.getFileName())
                        .chunkIndex(c.getChunkIndex())
                        .pageNumber(c.getPageNumber())
                        .similarityScore(c.getSimilarityScore())
                        .snippet(c.getSnippet() != null && c.getSnippet().length() > SNIPPET_LIMIT
                                ? c.getSnippet().substring(0, SNIPPET_LIMIT) + "..."
                                : c.getSnippet())
                        .build())
                .toList();
    }

    private Conversation requireOwned(String conversationId, User user) {
        return conversationRepository.findByIdAndUser(conversationId, user)
                .orElseThrow(() -> new ResourceNotFoundException("Conversation not found: " + conversationId));
    }

    private ConversationDto toDto(Conversation conversation) {
        return ConversationDto.builder()
                .id(conversation.getId())
                .title(conversation.getTitle())
                .createdAt(conversation.getCreatedAt())
                .updatedAt(conversation.getUpdatedAt())
                .build();
    }

    private ChatMessageDto toDto(ChatMessage message) {
        return ChatMessageDto.builder()
                .id(message.getId())
                .messageType(message.getMessageType())
                .content(message.getContent())
                .createdAt(message.getCreatedAt())
                .responseTimeMs(message.getResponseTimeMs())
                .citations(readCitations(message))
                .build();
    }

    private List<CitationDto> readCitations(ChatMessage message) {
        if (message.getCitations() == null || message.getCitations().isBlank()) {
            return Collections.emptyList();
        }

        try {
            return objectMapper.readValue(message.getCitations(), new TypeReference<List<CitationDto>>() {
            });
        } catch (Exception e) {
            log.warn("Could not read citations for message {}: {}", message.getId(), e.getMessage());
            return Collections.emptyList();
        }
    }
}
