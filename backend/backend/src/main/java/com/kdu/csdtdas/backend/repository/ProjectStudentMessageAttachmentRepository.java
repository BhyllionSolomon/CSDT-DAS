package com.kdu.csdtdas.backend.repository;

import com.kdu.csdtdas.backend.entity.ProjectStudentMessageAttachment;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface ProjectStudentMessageAttachmentRepository extends JpaRepository<ProjectStudentMessageAttachment, Long> {
    Optional<ProjectStudentMessageAttachment> findByMessage_Id(Long messageId);
}