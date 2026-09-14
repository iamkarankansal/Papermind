package com.papermind.dto;

import com.papermind.entity.MessageType;
import lombok.*;

import java.time.LocalDateTime;
import java.util.List;

@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
@Builder
public class ChatMessageDto {

    private Long id;
    private MessageType messageType;
    private String content;
    private LocalDateTime createdAt;

    //  citations are persisted alongside the assistant message, so reopening an old
    //  conversation still shows which chunks the answer came from
    private List<CitationDto> citations;
    private Long responseTimeMs;
}
