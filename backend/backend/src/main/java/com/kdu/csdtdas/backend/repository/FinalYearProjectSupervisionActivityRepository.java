package com.kdu.csdtdas.backend.repository;
import com.kdu.csdtdas.backend.entity.FinalYearProjectSupervisionActivity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
public interface FinalYearProjectSupervisionActivityRepository extends JpaRepository<FinalYearProjectSupervisionActivity,Long> {
 List<FinalYearProjectSupervisionActivity> findBySupervisionIdOrderByActivityDateDesc(Long supervisionId);
 List<FinalYearProjectSupervisionActivity> findByStatusOrderByActivityDateAsc(String status);
 List<FinalYearProjectSupervisionActivity> findByStatusAndSupervisionAcademicSessionIdOrderByActivityDateAsc(String status,Long sessionId);
}