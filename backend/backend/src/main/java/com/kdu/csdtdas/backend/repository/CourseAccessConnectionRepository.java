package com.kdu.csdtdas.backend.repository;

import com.kdu.csdtdas.backend.entity.CourseAccessConnection;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface CourseAccessConnectionRepository extends JpaRepository<CourseAccessConnection, Long> {
    Optional<CourseAccessConnection> findByStudentIdAndCourseIdAndAcademicSessionIdAndSemester(
            Long studentId, Long courseId, Long academicSessionId, String semester);
    List<CourseAccessConnection> findByCourseIdAndAcademicSessionIdAndSemester(
            Long courseId, Long academicSessionId, String semester);
}
