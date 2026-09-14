package com.papermind.service;


import com.fasterxml.jackson.databind.ObjectMapper;
import com.papermind.config.AppProperties;
import com.papermind.dto.*;
import com.papermind.entity.Conversation;
import com.papermind.entity.User;
import com.papermind.exception.ResourceNotFoundException;
import com.papermind.repository.ConversationRepository;
import jakarta.validation.constraints.NotBlank;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.memory.ChatMemory;
import org.springframework.ai.chat.messages.Message;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.ai.document.Document;
import org.springframework.ai.vectorstore.SearchRequest;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.ai.vectorstore.filter.Filter;
import org.springframework.ai.vectorstore.filter.FilterExpressionBuilder;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;

import java.time.LocalDateTime;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class RagService {
    private static final Logger log = LoggerFactory.getLogger(RagService.class);

    //  a follow-up worth rewriting: short, or leaning on the previous turn
    private static final Pattern FOLLOW_UP_HINT = Pattern.compile(
            "\\b(it|its|it's|that|this|these|those|they|them|their|he|she|his|her|" +
                    "the (first|second|third|last|next|previous|above)|" +
                    "there|then|also|instead|more|why|how come|what about|and)\\b",
            Pattern.CASE_INSENSITIVE);

    private static final int MAX_REWRITTEN_QUERY_CHARS = 400;
    private static final int MAX_HISTORY_CHARS_PER_MESSAGE = 300;
    private static final int SHORT_QUESTION_WORDS = 12;

    private final VectorStore vectorStore;
    private final AppProperties appProperties;
    private final ChatClient chatClient;

    //  the raw model, used for the query-rewrite call: no advisors, so it never touches
    //  chat memory or the document system prompt
    private final ChatModel chatModel;
    private final ChatMemory chatMemory;

    private final ConversationRepository conversationRepository;
    private final ConversationService conversationService;
    private final ObjectMapper objectMapper;


    //to ask any thing related to document
    public ChatResponseDto askQuestion(ChatRequestDto request, User user) {

        long startTime = System.currentTimeMillis();

        String conversationId = request.getConversationId() != null ? request.getConversationId() : UUID.randomUUID().toString();
        // the resolved id must be used for chat memory AND returned to the client,
        // otherwise the advisor falls back to Spring AI's shared "default" conversation
        request.setConversationId(conversationId);

        ensureConversationExists(conversationId, user, request.getQuestion());

        log.info("Processing query: '{}', scoped documentId: {}", request.getQuestion(), request.getDocumentId());

        //  a pronoun-heavy follow-up embeds to noise on its own, so resolve it against
        //  the conversation before hitting the vector store
        String retrievalQuery = resolveRetrievalQuery(request.getQuestion(), conversationId);

        List<Document> similarDocuments = this.retrieveRelevantDocuments(
                retrievalQuery,
                request.getDocumentId(),
                request.getTopK(),
                request.getMinSimilarity(),
                user
        );

        List<CitationDto> citationDtos = similarDocuments.stream().map(this::mapToCitation).toList();
        String contextText = buildContextString(similarDocuments);

        //  grounded = the model actually received document context. The score only grades
        //  how good that context looked; it must never decide whether the model sees it.
        boolean grounded = !similarDocuments.isEmpty();
        Double topScore = topSimilarity(citationDtos);

        log.info("Context for the model: {} chunk(s), {} chars, top similarity {}",
                similarDocuments.size(), contextText.length(), topScore);

        String answer = this.chatClient
                .prompt()
                .system(s -> s.param("doc_context", contextText))
                .user(request.getQuestion())
                .advisors(a -> a.param(ChatMemory.CONVERSATION_ID, conversationId))
                .call().content();

        long responseTime = System.currentTimeMillis() - startTime;

        //  the advisor has already written the answer row; annotate it so reopening this
        //  conversation later still shows the sources
        conversationService.attachCitations(conversationId, citationDtos, responseTime);

        log.info("Completed Q&A in {} ms, grounded={}, citations={}", responseTime, grounded, citationDtos.size());

        return ChatResponseDto.builder()
                .answer(answer)
                .conversationId(conversationId)
                .citations(citationDtos)
                .responseTimeMs(responseTime)
                .groundedInDocuments(grounded)
                .topSimilarity(topScore)
                .weakMatch(isWeak(grounded, topScore))
                .build();
    }


    /**
     * Streams the answer as newline-free JSON frames over SSE:
     * <p>
     * {"type":"meta","conversationId":..,"groundedInDocuments":..,"topSimilarity":..,"citations":[..]}
     * {"type":"token","text":".."}
     * {"type":"done","responseTimeMs":..}
     * <p>
     * Citations now travel with the answer instead of the client running a second
     * similarity search of its own - one retrieval per question, and the sources shown are
     * exactly the chunks the model was given.
     */
    public Flux<String> streamQuestionAnswer(ChatRequestDto requestDto, User user) {
        log.info("Streaming query: '{}'", requestDto.getQuestion());

        long startTime = System.currentTimeMillis();
        LocalDateTime startedAt = LocalDateTime.now();

        String conversationId = requestDto.getConversationId() != null ? requestDto.getConversationId() : UUID.randomUUID().toString();
        requestDto.setConversationId(conversationId);
        ensureConversationExists(conversationId, user, requestDto.getQuestion());

        String retrievalQuery = resolveRetrievalQuery(requestDto.getQuestion(), conversationId);

        List<Document> relevantDocuments = retrieveRelevantDocuments(
                retrievalQuery,
                requestDto.getDocumentId(),
                requestDto.getTopK(),
                requestDto.getMinSimilarity(),
                user
        );

        List<CitationDto> citationDtos = relevantDocuments.stream().map(this::mapToCitation).toList();
        String contextText = buildContextString(relevantDocuments);
        boolean grounded = !relevantDocuments.isEmpty();
        Double topScore = topSimilarity(citationDtos);

        log.info("Context for the model: {} chunk(s), {} chars, top similarity {}",
                relevantDocuments.size(), contextText.length(), topScore);

        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("type", "meta");
        meta.put("conversationId", conversationId);
        meta.put("groundedInDocuments", grounded);
        meta.put("topSimilarity", topScore);
        meta.put("weakMatch", isWeak(grounded, topScore));
        meta.put("citations", citationDtos);

        Flux<String> tokens = chatClient.prompt()
                .system(s -> s.param("doc_context", contextText))
                .user(requestDto.getQuestion())
                .advisors(a -> a.param(ChatMemory.CONVERSATION_ID, conversationId))
                .stream()
                .content()
                .map(token -> {
                    Map<String, Object> frame = new LinkedHashMap<>();
                    frame.put("type", "token");
                    frame.put("text", token);
                    return toFrame(frame);
                });

        Flux<String> done = Flux.defer(() -> {
            Map<String, Object> frame = new LinkedHashMap<>();
            frame.put("type", "done");
            frame.put("responseTimeMs", System.currentTimeMillis() - startTime);
            return Flux.just(toFrame(frame));
        });

        return Flux.concat(Flux.just(toFrame(meta)), tokens, done)
                //  the advisor persists the answer once the stream completes, so annotate it
                //  off the event loop rather than blocking the emitting thread
                .doOnComplete(() ->
                        Mono.fromRunnable(() -> conversationService.attachCitationsAfterStream(
                                        conversationId,
                                        citationDtos,
                                        System.currentTimeMillis() - startTime,
                                        startedAt))
                                .subscribeOn(Schedulers.boundedElastic())
                                .subscribe()
                );
    }


    public SearchResultDto searchSimilarChunks(SearchRequestDto request, User user) {

        List<Document> matchedDocs = retrieveRelevantDocuments(
                request.getQuery(), request.getDocumentId(), request.getTopK(), request.getSimilaritySearch(), user);

        List<CitationDto> citations = matchedDocs.stream().map(this::mapToCitation).toList();

        return SearchResultDto.builder()
                .query(request.getQuery())
                .totalMatches(citations.size())
                .matches(citations)
                .build();
    }


    /**
     * Turns a context-dependent follow-up into a standalone retrieval query.
     * Falls back to the original question on any problem - retrieval must never break
     * because the rewrite call did.
     */
    private String resolveRetrievalQuery(String question, String conversationId) {

        if (!appProperties.getRag().isQueryRewriteEnabled()) {
            return question;
        }

        List<Message> history;
        try {
            history = chatMemory.get(conversationId);
        } catch (Exception e) {
            log.debug("No history available for rewrite: {}", e.getMessage());
            return question;
        }

        if (history == null || history.isEmpty() || !looksLikeFollowUp(question)) {
            return question;
        }

        String transcript = history.stream()
                .skip(Math.max(0, history.size() - appProperties.getRag().getQueryRewriteHistoryWindow()))
                .map(m -> m.getMessageType() + ": " + truncate(m.getText()))
                .collect(Collectors.joining("\n"));

        String instruction = """
                Rewrite the user's latest question into a single standalone search query.
                Resolve pronouns and references ("it", "that clause", "the second one") using the conversation.
                Reply with the query text only - no preamble, no quotes, no explanation.
                If the question already stands on its own, repeat it unchanged.

                Conversation so far:
                %s

                Latest question: %s
                """.formatted(transcript, question);

        try {
            String rewritten = chatModel.call(new Prompt(instruction))
                    .getResult().getOutput().getText();

            if (rewritten == null || rewritten.isBlank() || rewritten.length() > MAX_REWRITTEN_QUERY_CHARS) {
                return question;
            }

            String cleaned = rewritten.trim().replaceAll("^\"|\"$", "");
            log.info("Rewrote follow-up for retrieval: '{}' -> '{}'", question, cleaned);
            return cleaned;

        } catch (Exception e) {
            log.warn("Query rewrite failed, using the original question: {}", e.getMessage());
            return question;
        }
    }

    //  cheap gate so we do not pay for a rewrite call on every single turn
    private boolean looksLikeFollowUp(String question) {
        int words = question.trim().split("\\s+").length;
        return words <= SHORT_QUESTION_WORDS || FOLLOW_UP_HINT.matcher(question).find();
    }

    private String truncate(String text) {
        if (text == null) {
            return "";
        }
        return text.length() > MAX_HISTORY_CHARS_PER_MESSAGE
                ? text.substring(0, MAX_HISTORY_CHARS_PER_MESSAGE) + "..."
                : text;
    }

    private String toFrame(Map<String, Object> frame) {
        try {
            //  writeValueAsString escapes newlines, so every frame is a single SSE data line
            return objectMapper.writeValueAsString(frame);
        } catch (Exception e) {
            log.warn("Could not serialize stream frame: {}", e.getMessage());
            return "{\"type\":\"token\",\"text\":\"\"}";
        }
    }

    //  context was provided, but nothing in it scored well - worth flagging in the UI
    //  rather than hiding the context from the model
    private boolean isWeak(boolean grounded, Double topScore) {
        return grounded && topScore != null && topScore < appProperties.getRag().getGroundingThreshold();
    }

    private Double topSimilarity(List<CitationDto> citations) {
        return citations.stream()
                .map(CitationDto::getSimilarityScore)
                .filter(java.util.Objects::nonNull)
                .max(Double::compareTo)
                .orElse(null);
    }


    private void ensureConversationExists(String conversationId, User user, @NotBlank(message = "Question cannot be empty") String question) {

        Optional<Conversation> existing = conversationRepository.findById(conversationId);

        if (existing.isPresent()) {
            Conversation conversation = existing.get();
            Long ownerId = conversation.getUser() != null ? conversation.getUser().getId() : null;
            if (ownerId == null || !ownerId.equals(user.getId())) {
                // save() on an existing primary key is a merge, which would silently
                // reassign another user's conversation - refuse instead
                log.warn("User {} tried to use conversation {} owned by user {}", user.getId(), conversationId, ownerId);
                throw new ResourceNotFoundException("Conversation not found: " + conversationId);
            }
            return;
        }

        String title = question.length() > 50 ? question.substring(0, 47) + "..." : question;
        conversationRepository.save(
                Conversation.builder()
                        .id(conversationId)
                        .title(title)
                        .user(user)
                        .createdAt(LocalDateTime.now())
                        .updatedAt(LocalDateTime.now())
                        .build()
        );
    }


    private String buildContextString(List<Document> similarDocuments) {
        if (similarDocuments == null || similarDocuments.isEmpty()) {
            return "";
        }

        return similarDocuments.stream().map(doc -> {
            String fileName = (String) doc.getMetadata().getOrDefault("fileName", "Unknown File");
            Object page = doc.getMetadata().getOrDefault("pageNumber", "N/A");
            return String.format("[Source: %s | Page: %s]\n%s", fileName, page, doc.getText());
        }).collect(Collectors.joining("\n\n---\n\n"));
    }


    private CitationDto mapToCitation(Document document) {

        Map<String, Object> meta = document.getMetadata();
        UUID docId = null;
        if (meta.get("documentId") != null) {
            try {
                docId = UUID.fromString(meta.get("documentId").toString());
            } catch (Exception ignore) {

            }
        }
        Integer chunkIndex = null;
        if (meta.get("chunkIndex") instanceof Number n) {
            chunkIndex = n.intValue();
        }

        Integer pageNumber = null;
        if (meta.get("pageNumber") instanceof Number n) {
            pageNumber = n.intValue();
        } else if (meta.get("page_number") instanceof Number n) {
            pageNumber = n.intValue();
        }

        Double score = null;
        if (meta.get("distance") instanceof Number n) {
            score = 1.0 - n.doubleValue();
        }
        return CitationDto.builder()
                .documentId(docId)
                .fileName((String) meta.getOrDefault("fileName", "Unknown"))
                .chunkIndex(chunkIndex)
                .pageNumber(pageNumber)
                .snippet(document.getText())
                .similarityScore(score)
                .metadata(meta)
                .build();
    }

    //    this is very important document that fetches the similar result from vector db
    private List<Document> retrieveRelevantDocuments(@NotBlank(message = "Query cannot be empty") String query, UUID documentId, Integer topK, Double similaritySearch, User user) {

        int effectiveTopK = (topK != null && topK > 0) ? topK : appProperties.getRag().getTopK();

        double effectiveSimilarity = (similaritySearch != null) ? similaritySearch : appProperties.getRag().getSimilarityThreshold();

        SearchRequest.Builder searchRequestBuilder = SearchRequest.builder().
                query(query).
                topK(effectiveTopK);

        if (effectiveSimilarity > 0.0) {
            searchRequestBuilder.similarityThreshold(effectiveSimilarity);
        }

        FilterExpressionBuilder b = new FilterExpressionBuilder();
        Filter.Expression filterExpression;
        if (documentId != null) {
            log.info("Filtering from document :");

            filterExpression =
                    b.and(
//                            introduced userId filter
                            b.eq("userId", user.getId().toString()),
                            b.eq("documentId", documentId.toString())

                    ).build();

        } else {
            // introduced userId filter
            filterExpression = b.eq("userId", user.getId().toString()).build();

        }
        searchRequestBuilder.filterExpression(filterExpression);


        try {
            List<Document> documents = vectorStore.similaritySearch(searchRequestBuilder.build());
            log.info("Retrieved {} chunks for query: '{}' (threshold {}, scoped docId: {})",
                    documents.size(), query, effectiveSimilarity, documentId);
            return documents == null ? Collections.emptyList() : documents;
        } catch (Exception e) {
            log.error("Similarity search failed for query: '{}'", query, e);
            return Collections.emptyList();
        }
    }
}
