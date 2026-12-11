package com.kdu.csdtdas.backend.repository;

import com.kdu.csdtdas.backend.entity.ProjectCoSupervision;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface ProjectCoSupervisionRepository extends JpaRepository<ProjectCoSupervision, Long> {
    Optional<ProjectCoSupervision> findByInvitationCodeHashAndRedeemedAtIsNull(String hash);
    Optional<ProjectCoSupervision> findByStudent_IdAndCoSupervisor_IdAndAcademicSession_Id(Long studentId, Long supervisorId, Long sessionId);
    List<ProjectCoSupervision> findByCoSupervisor_IdAndAcademicSession_IdAndRedeemedAtIsNotNullOrderByStudent_FullName(Long supervisorId, Long sessionId);
    List<ProjectCoSupervision> findByStudent_IdAndRedeemedAtIsNotNull(Long studentId);
}
