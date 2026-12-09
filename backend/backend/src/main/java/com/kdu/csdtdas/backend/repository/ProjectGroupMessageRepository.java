package com.kdu.csdtdas.backend.repository;

import com.kdu.csdtdas.backend.entity.ProjectGroupMessage;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ProjectGroupMessageRepository extends JpaRepository<ProjectGroupMessage, Long> {
    List<ProjectGroupMessage> findBySupervision_IdOrderByCreatedAtAsc(Long supervisionId);
    List<ProjectGroupMessage> findBySupervision_IdInOrderByCreatedAtAsc(List<Long> supervisionIds);
}