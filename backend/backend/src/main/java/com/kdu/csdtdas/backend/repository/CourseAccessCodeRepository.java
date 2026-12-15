package com.kdu.csdtdas.backend.repository;

import com.kdu.csdtdas.backend.entity.CourseAccessCode;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface CourseAccessCodeRepository extends JpaRepository<CourseAccessCode, Long> {
    Optional<CourseAccessCode> findByCourseIdAndAcademicSessionIdAndSemester(Long courseId, Long sessionId, String semester);
}