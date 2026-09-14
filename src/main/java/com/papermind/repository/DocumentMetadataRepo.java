package com.papermind.repository;

import com.papermind.entity.DocumentMetadata;
import com.papermind.entity.DocumentStatus;
import com.papermind.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface DocumentMetadataRepo extends JpaRepository<DocumentMetadata, UUID> {

    List<DocumentMetadata> findByStatus(DocumentStatus status);

    List<DocumentMetadata> findAllByOrderByCreatedAtDesc();


    List<DocumentMetadata> findByUserOrderByCreatedAtDesc(User user);

    Optional<DocumentMetadata> findByIdAndUser(UUID id, User user);

    //  same bytes, same owner - an accidental double upload
    Optional<DocumentMetadata> findByUserAndFileHash(User user, String fileHash);

}
