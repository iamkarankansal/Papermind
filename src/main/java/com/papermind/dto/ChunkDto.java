package com.papermind.dto;

import lombok.*;

@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
@Builder
public class ChunkDto {

    private Integer chunkIndex;
    private Integer pageNumber;
    private String content;
    private Integer contentLength;
}
