package com.papermind.service;

import com.papermind.config.AppProperties;
import com.papermind.exception.DocumentProcessingException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardOpenOption;
import java.util.UUID;

/**
 * Keeps the original uploaded bytes on disk. Without this the app could only ever show
 * chunks: no preview, no download, and no way to re-index after a chunking change.
 */
@Slf4j
@Service
public class FileStorageService {

    private final Path root;

    public FileStorageService(AppProperties appProperties) {
        this.root = Paths.get(appProperties.getUpload().getDir()).toAbsolutePath().normalize();
        try {
            Files.createDirectories(root);
            log.info("Document storage root: {}", root);
        } catch (IOException e) {
            throw new IllegalStateException("Could not create upload directory: " + root, e);
        }
    }

    /**
     * @return the stored path, relative to the storage root
     */
    public String store(UUID documentId, Long userId, String originalName, byte[] bytes) {
        String safeName = sanitize(originalName);
        Path userDir = root.resolve(String.valueOf(userId));
        Path target = userDir.resolve(documentId + "-" + safeName);

        try {
            Files.createDirectories(userDir);
            Files.write(target, bytes, StandardOpenOption.CREATE, StandardOpenOption.TRUNCATE_EXISTING);
        } catch (IOException e) {
            throw new DocumentProcessingException("Could not store uploaded file: " + safeName, e);
        }

        return root.relativize(target).toString();
    }

    public byte[] read(String storagePath) {
        try {
            return Files.readAllBytes(resolve(storagePath));
        } catch (IOException e) {
            throw new DocumentProcessingException("Stored file is missing or unreadable: " + storagePath, e);
        }
    }

    public Resource asResource(String storagePath) {
        return new ByteArrayResource(read(storagePath));
    }

    public boolean exists(String storagePath) {
        return storagePath != null && Files.exists(resolve(storagePath));
    }

    public void delete(String storagePath) {
        if (storagePath == null) {
            return;
        }
        try {
            Files.deleteIfExists(resolve(storagePath));
        } catch (IOException e) {
            log.warn("Could not delete stored file {}: {}", storagePath, e.getMessage());
        }
    }

    //  never let a crafted filename escape the storage root
    private Path resolve(String storagePath) {
        Path resolved = root.resolve(storagePath).normalize();
        if (!resolved.startsWith(root)) {
            throw new DocumentProcessingException("Illegal storage path: " + storagePath);
        }
        return resolved;
    }

    private String sanitize(String originalName) {
        String name = originalName == null || originalName.isBlank() ? "document" : originalName;
        name = Paths.get(name).getFileName().toString();
        name = name.replaceAll("[^A-Za-z0-9._-]", "_");
        return name.length() > 120 ? name.substring(name.length() - 120) : name;
    }
}
