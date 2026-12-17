package com.kdu.csdtdas.backend.repository;
import com.kdu.csdtdas.backend.entity.FinalYearProjectWorkSession;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
public interface FinalYearProjectWorkSessionRepository extends JpaRepository<FinalYearProjectWorkSession,Long> {
 List<FinalYearProjectWorkSession> findByStudentIdOrderByStartedAtDesc(Long studentId);
 boolean existsByStudentIdAndStatus(Long studentId,String status);
}