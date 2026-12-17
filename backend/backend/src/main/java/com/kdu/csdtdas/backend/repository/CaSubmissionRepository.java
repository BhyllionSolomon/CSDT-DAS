package com.kdu.csdtdas.backend.repository;

import com.kdu.csdtdas.backend.entity.CaSubmission;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.Optional;

public interface CaSubmissionRepository extends JpaRepository<CaSubmission, Long> {
    Optional<CaSubmission> findByItemIdAndStudentId(Long itemId, Long studentId);
    List<CaSubmission> findByItemIdOrderBySubmittedAtAsc(Long itemId);
    void deleteByItemId(Long itemId);

    @Query("""
        SELECT s FROM CaSubmission s
        JOIN FETCH s.item i
        JOIN FETCH s.student st
        WHERE i.course.id = :courseId
          AND i.academicSession.id = :sessionId
          AND i.semester = :semester
    """)
    List<CaSubmission> findForCourse(@Param("courseId") Long courseId,
                                     @Param("sessionId") Long sessionId,
                                     @Param("semester") String semester);
}