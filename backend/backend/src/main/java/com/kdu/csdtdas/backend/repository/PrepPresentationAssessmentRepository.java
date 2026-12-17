package com.kdu.csdtdas.backend.repository;

import com.kdu.csdtdas.backend.entity.PrepPresentationAssessment;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface PrepPresentationAssessmentRepository extends JpaRepository<PrepPresentationAssessment, Long> {
    List<PrepPresentationAssessment> findBySupervisionIdOrderByCreatedAtDesc(Long supervisionId);
}