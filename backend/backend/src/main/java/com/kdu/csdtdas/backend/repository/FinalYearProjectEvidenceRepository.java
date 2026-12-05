package com.kdu.csdtdas.backend.repository;

import com.kdu.csdtdas.backend.entity.FinalYearProjectEvidence;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface FinalYearProjectEvidenceRepository extends JpaRepository<FinalYearProjectEvidence, Long> {
    List<FinalYearProjectEvidence> findByAccessIdOrderByUploadedAtDesc(Long accessId);
}