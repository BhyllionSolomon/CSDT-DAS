package com.kdu.csdtdas.backend.repository;

import com.kdu.csdtdas.backend.entity.ProjectStudentMessage;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ProjectStudentMessageRepository extends JpaRepository<ProjectStudentMessage, Long> {
    List<ProjectStudentMessage> findBySupervision_IdOrderByCreatedAtAsc(Long supervisionId);
    List<ProjectStudentMessage> findByRecipient_IdAndReadAtIsNullOrderByCreatedAtDesc(Long recipientId);
    List<ProjectStudentMessage> findByRecipient_IdOrderByCreatedAtDesc(Long recipientId);
    ProjectStudentMessage findFirstBySupervision_IdOrderByCreatedAtDesc(Long supervisionId);
}
