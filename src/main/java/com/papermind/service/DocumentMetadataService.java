package com.papermind.service;

import com.papermind.dto.ChunkDto;
import com.papermind.dto.DocumentChunksDto;
import com.papermind.dto.DocumentMetadataDto;
import com.papermind.dto.DocumentResponseDto;
import com.papermind.entity.DocumentMetadata;
import com.papermind.entity.DocumentStatus;
import com.papermind.entity.User;
import com.papermind.config.AppProperties;
import com.papermind.exception.DocumentProcessingException;
import com.papermind.exception.DuplicateDocumentException;
import com.papermind.exception.UnsupportedDocumentTypeException;
import com.papermind.exception.ResourceNotFoundException;
import com.papermind.repository.DocumentMetadataRepo;
import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import org.modelmapper.ModelMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.Resource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class DocumentMetadataService {


    private static final Logger log = LoggerFactory.getLogger(DocumentMetadataService.class);

    private final DocumentMetadataRepo documentMetadataRepo;
    private final DocumentIngestionService ingestionService;
    private final ModelMapper modelMapper;
    private final JdbcTemplate jdbcTemplate;
    private final FileStorageService fileStorageService;
    private final AppProperties appProperties;


    /**
     * Accepts the upload, stores the original bytes, and hands indexing to a background
     * thread. Returns immediately with status UPLOADING - the client watches the document's
     * status (UPLOADING -> PROCESSING -> INDEXED / FAILED) instead of holding a request open
     * while every chunk is embedded.
     */
    public DocumentResponseDto uploadAndProcess(MultipartFile file, User user) {

        String fileName = file.getOriginalFilename() != null ? file.getOriginalFilename() : "document";
        String contentType = file.getContentType() != null ? file.getContentType() : "application/octet-stream";

        requireSupportedType(fileName);

        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (Exception e) {
            throw new DocumentProcessingException("Could not read uploaded file: " + fileName, e);
        }

        if (bytes.length == 0) {
            throw new DocumentProcessingException("File is empty: " + fileName);
        }

        String fileHash = sha256(bytes);

        //  the same bytes twice would double this user's chunks, their embedding bill and
        //  every citation list
        documentMetadataRepo.findByUserAndFileHash(user, fileHash).ifPresent(existing -> {
            throw new DuplicateDocumentException(
                    "You already uploaded this file as \"" + existing.getFilename() + "\"");
        });

        DocumentMetadata documentMetadata = documentMetadataRepo.save(
                DocumentMetadata.builder()
                        .filename(fileName)
                        .contentType(contentType)
                        .status(DocumentStatus.UPLOADING)
                        .fileSize((long) bytes.length)
                        .fileHash(fileHash)
                        .createdAt(LocalDateTime.now())
                        .updatedAt(LocalDateTime.now())
                        .user(user)
                        .build()
        );

        //  keep the original so the document can be previewed and re-indexed later
        String storagePath = fileStorageService.store(documentMetadata.getId(), user.getId(), fileName, bytes);
        documentMetadata.setStoragePath(storagePath);
        documentMetadata = documentMetadataRepo.save(documentMetadata);

        //  different bean, so the @Async proxy actually applies
        ingestionService.ingestAsync(documentMetadata.getId());

        log.info("Queued document [id={}, name={}] for background indexing",
                documentMetadata.getId(), fileName);

        return DocumentResponseDto.builder()
                .id(documentMetadata.getId())
                .fileName(documentMetadata.getFilename())
                .fileSize(documentMetadata.getFileSize())
                .chunksCreated(0)
                .status(documentMetadata.getStatus())
                .message("Uploaded. Indexing in the background - watch the document status.")
                .userId(user.getId())
                .build();
    }

    private void requireSupportedType(String fileName) {
        String lower = fileName.toLowerCase(Locale.ROOT);
        boolean allowed = appProperties.getUpload().getAllowedExtensions().stream()
                .anyMatch(ext -> lower.endsWith("." + ext.trim().toLowerCase(Locale.ROOT)));

        if (!allowed) {
            throw new UnsupportedDocumentTypeException(
                    "Unsupported file type. Allowed: " + appProperties.getUpload().getAllowedExtensions());
        }
    }

    private String sha256(byte[] bytes) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
        } catch (Exception e) {
            throw new DocumentProcessingException("Could not hash uploaded file", e);
        }
    }

    public List<DocumentResponseDto> uploadMultipleDocuments(List<MultipartFile> files, User user) {

        List<DocumentResponseDto> responseDtos = new ArrayList<>();

        //  one bad file must not abort the whole batch
        for (MultipartFile file : files) {
            try {
                responseDtos.add(this.uploadAndProcess(file, user));
            } catch (Exception e) {
                log.error("Skipping failed file {} in batch upload", file.getOriginalFilename(), e);
                responseDtos.add(
                        DocumentResponseDto.builder()
                                .fileName(file.getOriginalFilename())
                                .fileSize(file.getSize())
                                .chunksCreated(0)
                                .status(DocumentStatus.FAILED)
                                .message("Failed to process: " + e.getMessage())
                                .userId(user.getId())
                                .build()
                );
            }
        }

        return responseDtos;
    }


    //    to get all the documents: This method is useful for admin
    public List<DocumentMetadataDto> getAllDocuments() {

        List<DocumentMetadata> allDocuments = documentMetadataRepo.findAllByOrderByCreatedAtDesc();
        return allDocuments.stream()
                .map(documentMetadata -> modelMapper.map(documentMetadata, DocumentMetadataDto.class))
                .toList();

    }

    public List<DocumentMetadataDto> getAllDocumentsByUser(User user) {
        List<DocumentMetadata> documents = documentMetadataRepo.findByUserOrderByCreatedAtDesc(user);
        return documents.stream()
                .map(documentMetadata -> modelMapper.map(documentMetadata, DocumentMetadataDto.class))
                .toList();
    }

    //  scoped to the owner: a logged-in user must not be able to read another user's document
    public DocumentMetadataDto getDocumentById(UUID id, User user) {
        DocumentMetadata documentMetadata = documentMetadataRepo.findByIdAndUser(id, user)
                .orElseThrow(() -> new ResourceNotFoundException("Document with given id not found !!"));
        return modelMapper.map(documentMetadata, DocumentMetadataDto.class);
    }

    /**
     * Real chunk listing, straight out of the vector store by metadata - replaces the
     * frontend trick of running a similarity search with a made-up query to fake a listing.
     */
    public DocumentChunksDto getChunks(UUID documentId, User user, int page, int size) {

        DocumentMetadata metadata = documentMetadataRepo.findByIdAndUser(documentId, user)
                .orElseThrow(() -> new ResourceNotFoundException("Document with given id not found !!"));

        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 100);

        String docId = documentId.toString();
        String userId = user.getId().toString();

        Long total = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM vector_store WHERE metadata->>'documentId' = ? AND metadata->>'userId' = ?",
                Long.class, docId, userId
        );

        //  let Postgres pull the two metadata fields out of the jsonb column
        String chunkSql =
                "SELECT content, "
                        + "metadata->>'chunkIndex' AS chunk_index, "
                        + "metadata->>'pageNumber' AS page_number "
                        + "FROM vector_store "
                        + "WHERE metadata->>'documentId' = ? AND metadata->>'userId' = ? "
                        + "ORDER BY (metadata->>'chunkIndex')::int "
                        + "LIMIT ? OFFSET ?";

        List<ChunkDto> chunks = jdbcTemplate.query(
                chunkSql,
                (rs, rowNum) -> {
                    String content = rs.getString("content");
                    return ChunkDto.builder()
                            .chunkIndex(toInt(rs.getString("chunk_index")))
                            .pageNumber(toInt(rs.getString("page_number")))
                            .content(content)
                            .contentLength(content != null ? content.length() : 0)
                            .build();
                },
                docId, userId, safeSize, safePage * safeSize
        );

        return DocumentChunksDto.builder()
                .documentId(documentId)
                .fileName(metadata.getFilename())
                .page(safePage)
                .size(safeSize)
                .totalChunks(total != null ? total : 0L)
                .chunks(chunks)
                .build();
    }

    private Integer toInt(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return Integer.valueOf(value.trim());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    //  Content-Disposition inline lets the browser preview a PDF instead of downloading it
    public record DownloadPayload(Resource resource, String fileName, String contentType) {
    }

    public DownloadPayload download(UUID id, User user) {
        DocumentMetadata metadata = documentMetadataRepo.findByIdAndUser(id, user)
                .orElseThrow(() -> new ResourceNotFoundException("Document with given id not found !!"));

        if (!fileStorageService.exists(metadata.getStoragePath())) {
            throw new ResourceNotFoundException("The original file for this document is no longer stored");
        }

        return new DownloadPayload(
                fileStorageService.asResource(metadata.getStoragePath()),
                metadata.getFilename(),
                metadata.getContentType()
        );
    }

    /**
     * Re-runs the pipeline from the stored original. This is what makes a chunking change
     * (chunk size, overlap, embedding model) applicable to documents already in the system.
     */
    public DocumentResponseDto reindex(UUID id, User user) {
        DocumentMetadata metadata = documentMetadataRepo.findByIdAndUser(id, user)
                .orElseThrow(() -> new ResourceNotFoundException("Document with given id not found !!"));

        if (!fileStorageService.exists(metadata.getStoragePath())) {
            throw new DocumentProcessingException(
                    "The original file is no longer stored, so this document cannot be re-indexed. Upload it again.");
        }

        int purged = purgeVectors(id, user);
        log.info("Re-indexing document {} ({} old chunks purged)", id, purged);

        metadata.setStatus(DocumentStatus.UPLOADING);
        metadata.setTotalChunks(null);
        metadata.setErrorMessage(null);
        metadata.setUpdatedAt(LocalDateTime.now());
        documentMetadataRepo.save(metadata);

        ingestionService.ingestAsync(id);

        return DocumentResponseDto.builder()
                .id(metadata.getId())
                .fileName(metadata.getFilename())
                .fileSize(metadata.getFileSize())
                .chunksCreated(0)
                .status(metadata.getStatus())
                .message("Re-indexing in the background.")
                .userId(user.getId())
                .build();
    }

    //  scoped by userId as well, so a wrong id can never touch somebody else's chunks
    private int purgeVectors(UUID documentId, User user) {
        try {
            return jdbcTemplate.update(
                    "DELETE FROM vector_store WHERE metadata->>'documentId' = ? AND metadata->>'userId' = ?",
                    documentId.toString(), user.getId().toString());
        } catch (Exception e) {
            log.warn("could not delete vectors from vector store directly: {}", e.getMessage());
            return 0;
        }
    }

    @Transactional
    public void deleteDocument(UUID id, User user) {
        DocumentMetadata documentMetadata = documentMetadataRepo.findByIdAndUser(id, user)
                .orElseThrow(() -> new ResourceNotFoundException("Document with given id not found !!"));

        String storagePath = documentMetadata.getStoragePath();

        documentMetadataRepo.delete(documentMetadata);

        int deleted = purgeVectors(id, user);
        log.info("Deleted {} vector chunks for document id {} ", deleted, id);

        //  and the original file, so deleting really deletes
        fileStorageService.delete(storagePath);
    }

}
