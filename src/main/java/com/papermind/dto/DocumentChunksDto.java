package com.papermind.dto;

import lombok.*;

import java.util.List;
import java.util.UUID;

@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
@Builder
public class DocumentChunksDto {

    private UUID documentId;
    private String fileName;
    private int page;
    private int size;
    private long totalChunks;
    private List<ChunkDto> chunks;
}
