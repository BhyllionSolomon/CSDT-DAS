package com.kdu.csdtdas.backend.repository;

import com.kdu.csdtdas.backend.entity.FinalYearProjectAccess;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface FinalYearProjectAccessRepository extends JpaRepository<FinalYearProjectAccess, Long> {
    Optional<FinalYearProjectAccess> findByStudentId(Long studentId);
    List<FinalYearProjectAccess> findAllByOrderBySubmittedAtDesc();
}