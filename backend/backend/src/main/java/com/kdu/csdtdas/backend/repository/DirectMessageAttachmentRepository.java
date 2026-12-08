package com.kdu.csdtdas.backend.repository;

import com.kdu.csdtdas.backend.entity.DirectMessageAttachment;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface DirectMessageAttachmentRepository extends JpaRepository<DirectMessageAttachment,Long> {
    Optional<DirectMessageAttachment> findByMessage_Id(Long messageId);
}