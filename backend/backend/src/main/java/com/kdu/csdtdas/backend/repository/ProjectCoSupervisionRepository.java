package com.kdu.csdtdas.backend.repository;

import com.kdu.csdtdas.backend.entity.ProjectCoSupervision;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;

public interface ProjectCoSupervisionRepository extends JpaRepository<ProjectCoSupervision, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from ProjectCoSupervision c where c.invitationCodeHash = :hash and c.redeemedAt is null")
    Optional<ProjectCoSupervision> findPendingInvitationForUpdate(@Param("hash") String hash);
    Optional<ProjectCoSupervision> findByStudent_IdAndCoSupervisor_IdAndAcademicSession_Id(Long studentId, Long supervisorId, Long sessionId);
    List<ProjectCoSupervision> findByCoSupervisor_IdAndAcademicSession_IdAndRedeemedAtIsNotNullOrderByStudent_FullName(Long supervisorId, Long sessionId);
    List<ProjectCoSupervision> findByStudent_IdAndRedeemedAtIsNotNull(Long studentId);
}
