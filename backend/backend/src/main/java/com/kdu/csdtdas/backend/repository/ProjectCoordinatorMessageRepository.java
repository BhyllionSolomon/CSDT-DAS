package com.kdu.csdtdas.backend.repository;

import com.kdu.csdtdas.backend.entity.ProjectCoordinatorMessage;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ProjectCoordinatorMessageRepository extends JpaRepository<ProjectCoordinatorMessage, Long> {
    List<ProjectCoordinatorMessage> findByAcademicSessionIdAndSupervisorIdAndCoordinatorIdOrderByCreatedAtAsc(
            Long sessionId, Long supervisorId, Long coordinatorId);
    List<ProjectCoordinatorMessage> findByAcademicSessionIdAndSupervisorIdOrderByIdAsc(Long sessionId, Long supervisorId);
    ProjectCoordinatorMessage findFirstByAcademicSessionIdAndSupervisorIdOrderByIdDesc(
            Long sessionId, Long supervisorId);
    List<ProjectCoordinatorMessage> findByRecipient_IdAndReadAtIsNullOrderByCreatedAtDesc(Long recipientId);
    List<ProjectCoordinatorMessage> findByRecipient_IdOrderByCreatedAtDesc(Long recipientId);

}