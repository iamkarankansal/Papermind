package com.papermind.dto;

import lombok.*;

import java.util.List;

@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
@Builder
public class ChatResponseDto {
    private String answer;
    private String conversationId;
    private List<CitationDto> citations;
    private Long responseTimeMs;

    //  true when at least one chunk cleared the similarity threshold, i.e. the answer is
    //  actually backed by the user's documents rather than the model's general knowledge
    private Boolean groundedInDocuments;

    //  best similarity among the retrieved chunks - useful for tuning the threshold
    private Double topSimilarity;

    //  context was supplied but scored below the grounding threshold
    private Boolean weakMatch;
}
