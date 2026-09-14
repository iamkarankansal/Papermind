package com.papermind.service;

import com.papermind.config.AppProperties;
import com.papermind.dto.DocumentResponseDto;
import com.papermind.entity.DocumentMetadata;
import com.papermind.entity.DocumentStatus;
import com.papermind.entity.Role;
import com.papermind.entity.User;
import com.papermind.exception.DuplicateDocumentException;
import com.papermind.exception.UnsupportedDocumentTypeException;
import com.papermind.repository.DocumentMetadataRepo;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.modelmapper.ModelMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;

import java.nio.charset.StandardCharsets;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * Both guards here exist to stop money being spent: an unsupported file and a re-upload of the
 * same bytes must be refused before a single embedding call is made.
 */
@ExtendWith(MockitoExtension.class)
class DocumentUploadGuardsTest {

    @Mock
    private DocumentMetadataRepo documentMetadataRepo;
    @Mock
    private DocumentIngestionService ingestionService;
    @Mock
    private ModelMapper modelMapper;
    @Mock
    private JdbcTemplate jdbcTemplate;
    @Mock
    private FileStorageService fileStorageService;

    private final AppProperties appProperties = new AppProperties();

    private DocumentMetadataService service;

    @BeforeEach
    void setUp() {
        service = new DocumentMetadataService(
                documentMetadataRepo,
                ingestionService,
                modelMapper,
                jdbcTemplate,
                fileStorageService,
                appProperties
        );
    }

    private User user() {
        return User.builder()
                .id(7L)
                .username("alice")
                .email("alice@test.com")
                .password("irrelevant")
                .role(Role.USER)
                .build();
    }

    private MockMultipartFile file(String name, String contentType, String body) {
        return new MockMultipartFile("file", name, contentType, body.getBytes(StandardCharsets.UTF_8));
    }

    @Test
    @DisplayName("an unsupported file type never reaches storage or indexing")
    void rejectsUnsupportedFileTypes() {
        assertThatThrownBy(() -> service.uploadAndProcess(file("notes.rtf", "text/rtf", "hello"), user()))
                .isInstanceOf(UnsupportedDocumentTypeException.class)
                .hasMessageContaining("pdf");

        verifyNoInteractions(documentMetadataRepo, fileStorageService, ingestionService);
    }

    @Test
    @DisplayName("the same bytes cannot be uploaded twice by the same user")
    void rejectsDuplicateUploads() {
        when(documentMetadataRepo.findByUserAndFileHash(any(User.class), anyString()))
                .thenReturn(Optional.of(DocumentMetadata.builder().filename("sample.pdf").build()));

        assertThatThrownBy(() -> service.uploadAndProcess(file("renamed.pdf", "application/pdf", "%PDF-1.4 body"), user()))
                .isInstanceOf(DuplicateDocumentException.class)
                .hasMessageContaining("sample.pdf");

        verifyNoInteractions(fileStorageService, ingestionService);
    }

    @Test
    @DisplayName("an empty file is refused")
    void rejectsEmptyFiles() {
        assertThatThrownBy(() -> service.uploadAndProcess(file("empty.pdf", "application/pdf", ""), user()))
                .isInstanceOf(RuntimeException.class);

        verifyNoInteractions(fileStorageService, ingestionService);
    }

    @Test
    @DisplayName("an accepted upload is stored and queued, not indexed inline")
    void queuesAcceptedUploads() {
        when(documentMetadataRepo.findByUserAndFileHash(any(User.class), anyString()))
                .thenReturn(Optional.empty());
        when(documentMetadataRepo.save(any(DocumentMetadata.class))).thenAnswer(invocation -> {
            DocumentMetadata saved = invocation.getArgument(0);
            if (saved.getId() == null) {
                saved.setId(UUID.randomUUID());
            }
            return saved;
        });
        when(fileStorageService.store(any(UUID.class), anyLong(), anyString(), any(byte[].class)))
                .thenReturn("7/stored.pdf");

        DocumentResponseDto response =
                service.uploadAndProcess(file("sample.pdf", "application/pdf", "%PDF-1.4 body"), user());

        assertThat(response.getStatus()).isEqualTo(DocumentStatus.UPLOADING);
        assertThat(response.getChunksCreated()).isZero();
        assertThat(response.getMessage()).contains("background");

        verify(ingestionService).ingestAsync(any(UUID.class));
    }
}
