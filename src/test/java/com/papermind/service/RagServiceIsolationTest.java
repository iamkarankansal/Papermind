package com.papermind.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.papermind.config.AppProperties;
import com.papermind.dto.SearchRequestDto;
import com.papermind.entity.Role;
import com.papermind.entity.User;
import com.papermind.repository.ConversationRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.memory.ChatMemory;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.vectorstore.SearchRequest;
import org.springframework.ai.vectorstore.VectorStore;

import java.util.Collections;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * The multi-tenancy guarantee of this app is one filter expression. If it ever stops being
 * applied, one user starts answering questions out of another user's documents - and nothing
 * in the UI would show it. So it gets a test.
 */
@ExtendWith(MockitoExtension.class)
class RagServiceIsolationTest {

    @Mock
    private VectorStore vectorStore;
    @Mock
    private ChatClient chatClient;
    @Mock
    private ChatModel chatModel;
    @Mock
    private ChatMemory chatMemory;
    @Mock
    private ConversationRepository conversationRepository;
    @Mock
    private ConversationService conversationService;

    private final AppProperties appProperties = new AppProperties();

    private RagService ragService;

    @BeforeEach
    void setUp() {
        ragService = new RagService(
                vectorStore,
                appProperties,
                chatClient,
                chatModel,
                chatMemory,
                conversationRepository,
                conversationService,
                new ObjectMapper()
        );
    }

    private User user(long id) {
        return User.builder()
                .id(id)
                .username("user" + id)
                .email("user" + id + "@test.com")
                .password("irrelevant")
                .role(Role.USER)
                .build();
    }

    private SearchRequest captureSearch() {
        ArgumentCaptor<SearchRequest> captor = ArgumentCaptor.forClass(SearchRequest.class);
        verify(vectorStore).similaritySearch(captor.capture());
        return captor.getValue();
    }

    @Test
    @DisplayName("every search is filtered by the calling user's id")
    void searchIsScopedToTheCallingUser() {
        when(vectorStore.similaritySearch(any(SearchRequest.class))).thenReturn(Collections.emptyList());

        ragService.searchSimilarChunks(
                SearchRequestDto.builder().query("termination clause").topK(3).build(),
                user(7L)
        );

        SearchRequest request = captureSearch();

        assertThat(request.getTopK()).isEqualTo(3);
        assertThat(request.getFilterExpression()).isNotNull();
        assertThat(request.getFilterExpression().toString())
                .contains("userId")
                .contains("7");
    }

    @Test
    @DisplayName("scoping to one document keeps the user filter as well")
    void documentScopeStillCarriesTheUserFilter() {
        when(vectorStore.similaritySearch(any(SearchRequest.class))).thenReturn(Collections.emptyList());

        UUID documentId = UUID.randomUUID();
        ragService.searchSimilarChunks(
                SearchRequestDto.builder().query("notice period").documentId(documentId).build(),
                user(42L)
        );

        String filter = captureSearch().getFilterExpression().toString();

        assertThat(filter).contains("userId").contains("42");
        assertThat(filter).contains("documentId").contains(documentId.toString());
    }

    @Test
    @DisplayName("the configured grounding threshold reaches the vector store")
    void configuredThresholdIsApplied() {
        when(vectorStore.similaritySearch(any(SearchRequest.class))).thenReturn(Collections.emptyList());

        ragService.searchSimilarChunks(
                SearchRequestDto.builder().query("anything").build(),
                user(1L)
        );

        assertThat(captureSearch().getSimilarityThreshold())
                .isEqualTo(appProperties.getRag().getSimilarityThreshold());
    }

    @Test
    @DisplayName("a vector store failure degrades to no results instead of a 500")
    void vectorStoreFailureIsContained() {
        when(vectorStore.similaritySearch(any(SearchRequest.class)))
                .thenThrow(new RuntimeException("pgvector is down"));

        var result = ragService.searchSimilarChunks(
                SearchRequestDto.builder().query("anything").build(),
                user(1L)
        );

        assertThat(result.getTotalMatches()).isZero();
        assertThat(result.getMatches()).isEmpty();
    }
}
