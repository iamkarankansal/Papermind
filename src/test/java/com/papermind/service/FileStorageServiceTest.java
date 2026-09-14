package com.papermind.service;

import com.papermind.config.AppProperties;
import com.papermind.exception.DocumentProcessingException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class FileStorageServiceTest {

    @TempDir
    Path tempDir;

    private FileStorageService storage;

    @BeforeEach
    void setUp() {
        AppProperties properties = new AppProperties();
        properties.getUpload().setDir(tempDir.toString());
        storage = new FileStorageService(properties);
    }

    @Test
    @DisplayName("stores, reads back and deletes an original file")
    void storesReadsAndDeletes() {
        byte[] bytes = "hello document".getBytes(StandardCharsets.UTF_8);
        String path = storage.store(UUID.randomUUID(), 7L, "contract.pdf", bytes);

        assertThat(storage.exists(path)).isTrue();
        assertThat(storage.read(path)).isEqualTo(bytes);

        storage.delete(path);
        assertThat(storage.exists(path)).isFalse();
    }

    @Test
    @DisplayName("files are kept per user, named by document id")
    void filesAreNamespacedByUser() {
        UUID documentId = UUID.randomUUID();
        String path = storage.store(documentId, 7L, "contract.pdf", "x".getBytes(StandardCharsets.UTF_8));

        assertThat(path).startsWith("7").contains(documentId.toString()).endsWith("contract.pdf");
    }

    @Test
    @DisplayName("a hostile filename cannot escape the storage root")
    void sanitisesFilenames() {
        String path = storage.store(UUID.randomUUID(), 1L, "../../../etc/passwd", "x".getBytes(StandardCharsets.UTF_8));

        assertThat(path).doesNotContain("..");
        assertThat(storage.exists(path)).isTrue();
    }

    @Test
    @DisplayName("a hostile stored path cannot be read")
    void refusesPathsOutsideTheRoot() {
        assertThatThrownBy(() -> storage.read("../../../etc/passwd"))
                .isInstanceOf(DocumentProcessingException.class);
    }

    @Test
    @DisplayName("a missing file is reported, not silently empty")
    void missingFileIsReported() {
        assertThat(storage.exists("7/nope.pdf")).isFalse();
        assertThatThrownBy(() -> storage.read("7/nope.pdf"))
                .isInstanceOf(DocumentProcessingException.class);
    }
}
