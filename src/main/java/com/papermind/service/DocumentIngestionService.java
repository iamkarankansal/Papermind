package com.papermind.service;


import com.papermind.config.AppProperties;
import com.papermind.entity.DocumentMetadata;
import com.papermind.entity.DocumentStatus;
import com.papermind.exception.DocumentProcessingException;
import com.papermind.repository.DocumentMetadataRepo;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.document.Document;
import org.springframework.ai.transformer.splitter.TokenTextSplitter;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import java.util.UUID;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class DocumentIngestionService {

    private static final Logger log= LoggerFactory.getLogger(DocumentIngestionService.class);

    private  final VectorStore vectorStore;
    private final DocumentMetadataRepo documentMetadataRepo;
    private final AppProperties appProperties;
    private final DocumentParserService parserService;
    private final FileStorageService fileStorageService;

    //  error_message column is capped at 1000 chars - a stack-trace-ish message must not
    //  blow up the very save() that records the failure
    static String truncate(String message) {
        if (message == null) {
            return "Unknown error";
        }
        return message.length() > 900 ? message.substring(0, 900) + "..." : message;
    }

    /**
     * Background indexing: parse -> chunk -> embed -> write to pgvector.
     * Runs off the request thread, so a 200-page PDF no longer holds an HTTP connection
     * (and a DB transaction) open for minutes. The document's status is the progress API.
     */
    @Async
    public void ingestAsync(UUID documentId) {

        DocumentMetadata metadata = documentMetadataRepo.findById(documentId).orElse(null);
        if (metadata == null) {
            log.warn("Document {} disappeared before indexing started", documentId);
            return;
        }

        try {
            byte[] bytes = fileStorageService.read(metadata.getStoragePath());
            List<Document> parsedDocs = parserService.parse(bytes, metadata.getFilename(), metadata.getContentType());
            ingest(metadata, parsedDocs);

        } catch (Exception ex) {
            log.error("Background indexing failed for document {}", documentId, ex);
            metadata.setStatus(DocumentStatus.FAILED);
            metadata.setErrorMessage(truncate(ex.getMessage()));
            metadata.setUpdatedAt(LocalDateTime.now());
            documentMetadataRepo.save(metadata);
        }
    }

    /**
     * Stitches the tail of each chunk onto the front of the next one, so a sentence cut by a
     * chunk boundary is still retrievable as a whole. The chunk keeps its OWN metadata: a
     * citation should point at where the bulk of the content lives, not at the borrowed tail.
     */
    private List<Document> applyOverlap(List<Document> chunks) {

        int overlap = appProperties.getRag().getChunkOverlapChars();
        if (overlap <= 0 || chunks.size() < 2) {
            return chunks;
        }

        List<Document> overlapped = new ArrayList<>(chunks.size());
        overlapped.add(chunks.get(0));

        for (int i = 1; i < chunks.size(); i++) {
            String previous = chunks.get(i - 1).getText() == null ? "" : chunks.get(i - 1).getText();
            String current = chunks.get(i).getText() == null ? "" : chunks.get(i).getText();

            String tail = previous.length() > overlap
                    ? previous.substring(previous.length() - overlap)
                    : previous;

            overlapped.add(new Document(tail + "\n" + current, chunks.get(i).getMetadata()));
        }

        log.debug("Applied {}-char overlap across {} chunks", overlap, chunks.size());
        return overlapped;
    }

    public int ingest(DocumentMetadata metadata, List<Document> parsedDocs) {
        log.info("Ingesting document [id={}, name={}, pages={}]", metadata.getId(),metadata.getFilename(), metadata.getFileSize());

        try{

            metadata.setStatus(DocumentStatus.PROCESSING);
            metadata.setTotalPages(parsedDocs.size());
            metadata.setUpdatedAt(LocalDateTime.now());
            documentMetadataRepo.save(metadata);

            //1. Text chunking using TokenTextSplitter

            TokenTextSplitter tokenTextSplitter= TokenTextSplitter.builder()
                    .withChunkSize(appProperties.getRag().getChunkSize())
                    .withMinChunkSizeChars(appProperties.getRag().getMinChunkSizeChars())
                    .withMinChunkLengthToEmbed(appProperties.getRag().getMinChunkLengthToEmbed())
                    .withMaxNumChunks(appProperties.getRag().getMaxNumChunks())
                    .withKeepSeparator(true)
                    .build();


            List<Document> chunks = new ArrayList<>(tokenTextSplitter.apply(parsedDocs));

            int maxChunks = appProperties.getRag().getMaxChunksPerDocument();
            if (chunks.size() > maxChunks) {
                //  fail loudly instead of quietly running thousands of embedding calls
                String message = "Document produced " + chunks.size() + " chunks, above the limit of "
                        + maxChunks + ". Split the file and upload it in parts.";
                log.warn("Refusing document {}: {}", metadata.getFilename(), message);
                metadata.setStatus(DocumentStatus.FAILED);
                metadata.setErrorMessage(message);
                metadata.setUpdatedAt(LocalDateTime.now());
                documentMetadataRepo.save(metadata);
                return 0;
            }

            chunks = applyOverlap(chunks);

            if(chunks.isEmpty()){
                metadata.setStatus(DocumentStatus.FAILED);
                metadata.setErrorMessage("Document appears to be empty or unscannable");
                metadata.setUpdatedAt(LocalDateTime.now());
                documentMetadataRepo.save(metadata);
                return 0;
            }


//            2. Meta data enrichment on each chunk
            List<Document> enrichedChunks = new ArrayList<>();
            for (int i = 0; i < chunks.size(); i++){
                Document chunk = chunks.get(i);
                Map<String, Object> enrichedMetadata = new HashMap<>(chunk.getMetadata());
                enrichedMetadata.put("documentId", metadata.getId().toString());
                enrichedMetadata.put("fileName", metadata.getFilename());
                enrichedMetadata.put("contentType", metadata.getContentType());
                enrichedMetadata.put("chunkIndex", i);
//                this step is very important for user based document
                enrichedMetadata.put("userId", metadata.getUser().getId().toString());
                // Preserve or calculate page number if available
                Object pageNumber = chunk.getMetadata().get("page_number");
                if (pageNumber == null) {
                    pageNumber = chunk.getMetadata().get("pageNumber");

                }

                if (pageNumber != null) {
                    enrichedMetadata.put("pageNumber", pageNumber);
                }
                Document enrichedDoc = new Document(chunk.getText(), enrichedMetadata);
                enrichedChunks.add(enrichedDoc);
            }


//            3. write chunks and embedding to pg vector
            log.info("Writing {} vector chunks to PgVectorStore for document: {}", enrichedChunks.size(), metadata.getFilename());
            vectorStore.add(enrichedChunks);

//            4. Update document status to index
            metadata.setStatus(DocumentStatus.INDEXED);
            metadata.setTotalChunks(enrichedChunks.size());
            metadata.setErrorMessage(null);
            metadata.setUpdatedAt(LocalDateTime.now());
            documentMetadataRepo.save(metadata);
            log.info("Successfully indexed document [id={}, name={}, chunks={}]", metadata.getId(), metadata.getFilename(), enrichedChunks.size());

            return enrichedChunks.size();
        }catch (Exception ex){
            log.error("Failed to ingest document into vector store: {}", metadata.getFilename(), ex);
            metadata.setStatus(DocumentStatus.FAILED);
            metadata.setErrorMessage(truncate(ex.getMessage()));
            metadata.setUpdatedAt(LocalDateTime.now());
            documentMetadataRepo.save(metadata);
            throw new DocumentProcessingException("Failed to index document: " + ex.getMessage(), ex);
        }



    }
}
