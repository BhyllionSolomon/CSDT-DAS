package com.kdu.csdtdas.backend.repository;

import com.kdu.csdtdas.backend.entity.ProjectGroupMessageAttachment;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface ProjectGroupMessageAttachmentRepository extends JpaRepository<ProjectGroupMessageAttachment,Long> {
    Optional<ProjectGroupMessageAttachment> findByMessage_Id(Long messageId);
}