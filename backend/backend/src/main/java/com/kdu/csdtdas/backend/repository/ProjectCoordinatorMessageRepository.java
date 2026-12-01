package com.kdu.csdtdas.backend.repository;

import com.kdu.csdtdas.backend.entity.ProjectCoordinatorMessage;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ProjectCoordinatorMessageRepository extends JpaRepository<ProjectCoordinatorMessage, Long> {
    long countByRecipientIdAndReadAtIsNull(Long recipientId);
    ProjectCoordinatorMessage findFirstByAcademicSessionIdAndSupervisorIdOrderByCreatedAtDesc(
            Long sessionId, Long supervisorId);
    List<ProjectCoordinatorMessage> findByAcademicSessionIdAndSupervisorIdAndCoordinatorIdOrderByCreatedAtAsc(
            Long sessionId, Long supervisorId, Long coordinatorId);
}