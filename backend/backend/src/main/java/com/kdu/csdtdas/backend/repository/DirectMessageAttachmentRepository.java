package com.kdu.csdtdas.backend.repository;

import com.kdu.csdtdas.backend.entity.DirectMessageAttachment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Optional;

public interface DirectMessageAttachmentRepository extends JpaRepository<DirectMessageAttachment,Long> {
    @Query("select a.id from DirectMessageAttachment a where a.message.id=:messageId")
    Optional<Long> findAttachmentIdByMessageId(@Param("messageId") Long messageId);
}