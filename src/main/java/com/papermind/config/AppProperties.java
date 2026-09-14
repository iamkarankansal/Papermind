package com.papermind.config;

import jakarta.websocket.server.ServerEndpoint;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Configuration;

import java.util.ArrayList;
import java.util.List;

@Configuration
@ConfigurationProperties(prefix = "app")
@Getter
@Setter
public class AppProperties {

    private RagProperties rag = new RagProperties();
    private CorsProperties cors = new CorsProperties();
    private UploadProperties upload = new UploadProperties();


    @Getter
    @Setter
    public static class UploadProperties {

        //  where the original files are kept, so a document can be previewed and re-indexed
        private String dir = "./uploads";

        //  anything else is rejected before a single embedding is paid for
        private List<String> allowedExtensions =
                new ArrayList<>(List.of("pdf", "docx", "doc", "txt", "md", "csv"));
    }


    @Getter
    @Setter
    @AllArgsConstructor
    @NoArgsConstructor
    public static class CorsProperties {
        private String allowedOrigins = "*";
        private String allowedMethods = "GET,POST,PUT,DELETE,OPTIONS";
        private String allowedHeaders = "*";
    }

    @Getter
    @Setter
    @AllArgsConstructor
    @NoArgsConstructor
    public static class RagProperties {
        private int chunkSize = 600;
        private  int minChunkSizeChars=350;
        private  int minChunkLengthToEmbed=5;
        private  int maxNumChunks=10000;

        //  TokenTextSplitter has no overlap, so a fact straddling a chunk boundary used to be
        //  split in half with neither half able to answer the question. Each chunk now carries
        //  the last N characters of the previous one (~12% of a 700-token chunk).
        private int chunkOverlapChars = 350;
        private int topK = 5;

        //  Hard floor handed to pgvector. Keep this at 0 (or very low): cosine similarity
        //  for text-embedding-3-small sits around 0.2-0.5 even for genuinely relevant
        //  passages, so a high floor silently starves the model of context - the answer
        //  then looks like the retrieval is broken when it is only the filter.
        private double similarityThreshold = 0.0;

        //  Labelling only: at or above this top score the answer is presented as backed by
        //  the documents; below it the UI marks the match as weak. Never filters anything.
        private double groundingThreshold = 0.25;

        //  condense a follow-up question with the conversation history before embedding it
        private boolean queryRewriteEnabled = true;

        //  how many past messages the rewrite call is allowed to look at
        private int queryRewriteHistoryWindow = 4;

        //  hard stop on runaway documents: a 25MB CSV can otherwise mean thousands of
        //  embedding calls from a single upload
        private int maxChunksPerDocument = 2000;
    }
}
