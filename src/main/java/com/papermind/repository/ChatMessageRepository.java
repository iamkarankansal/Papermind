package com.papermind.repository;

import com.papermind.entity.ChatMessage;
import com.papermind.entity.MessageType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface ChatMessageRepository extends JpaRepository<ChatMessage, Long> {
    List<ChatMessage> findByConversation_IdOrderByCreatedAtAsc(String conversationId);

    //    jpql query banaiega
    @Query(value = "SELECT * FROM chat_messages WHERE conversation_id = :conversationId ORDER BY created_at DESC LIMIT :lastN", nativeQuery = true)
    List<ChatMessage> findLastNMessages(@Param("conversationId") String conversationId, @Param("lastN") int lastN);
    void deleteByConversation_Id(String conversationId);

    //  the newest assistant row for a conversation - used to attach citations to the
    //  answer the chat memory advisor just persisted
    Optional<ChatMessage> findFirstByConversation_IdAndMessageTypeOrderByCreatedAtDesc(
            String conversationId, MessageType messageType);
}
