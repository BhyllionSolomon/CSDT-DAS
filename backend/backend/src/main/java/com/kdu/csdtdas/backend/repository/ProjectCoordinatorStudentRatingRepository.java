package com.kdu.csdtdas.backend.repository;

import com.kdu.csdtdas.backend.entity.ProjectCoordinatorStudentRating;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface ProjectCoordinatorStudentRatingRepository extends JpaRepository<ProjectCoordinatorStudentRating, Long> {
    Optional<ProjectCoordinatorStudentRating> findBySupervisionIdAndCoordinatorId(Long supervisionId, Long coordinatorId);
}