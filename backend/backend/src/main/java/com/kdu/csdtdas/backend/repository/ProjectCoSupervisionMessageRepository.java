package com.kdu.csdtdas.backend.repository;
import com.kdu.csdtdas.backend.entity.ProjectCoSupervisionMessage;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
public interface ProjectCoSupervisionMessageRepository extends JpaRepository<ProjectCoSupervisionMessage,Long>{
 List<ProjectCoSupervisionMessage> findByCoSupervision_IdOrderByCreatedAtAsc(Long coSupervisionId);
}