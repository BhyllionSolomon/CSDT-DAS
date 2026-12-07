package com.kdu.csdtdas.backend.repository;

import com.kdu.csdtdas.backend.entity.CourseRegistration;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface CourseRegistrationRepository extends JpaRepository<CourseRegistration, Long> {

    @Query("""
        SELECT cr
        FROM CourseRegistration cr
        JOIN FETCH cr.student st
        JOIN FETCH cr.course c
        JOIN FETCH cr.academicSession s
        WHERE st.id = :studentId
        ORDER BY s.startDate DESC, cr.semester, c.code
    """)
    List<CourseRegistration> findByStudentId(@Param("studentId") Long studentId);

    @Query("""
        SELECT cr
        FROM CourseRegistration cr
        JOIN FETCH cr.student st
        JOIN FETCH cr.course c
        JOIN FETCH cr.academicSession s
        WHERE st.id = :studentId
          AND s.id = :academicSessionId
        ORDER BY cr.semester, c.code
    """)
    List<CourseRegistration> findByStudentIdAndAcademicSessionId(
            @Param("studentId") Long studentId,
            @Param("academicSessionId") Long academicSessionId
    );

    @Query("""
        SELECT cr
        FROM CourseRegistration cr
        JOIN FETCH cr.student st
        JOIN FETCH cr.course c
        JOIN FETCH cr.academicSession s
        WHERE c.id = :courseId
          AND s.id = :academicSessionId
          AND cr.semester = :semester
          AND cr.status = 'REGISTERED'
        ORDER BY st.matricNumber
    """)
    List<CourseRegistration> findByCourseIdAndAcademicSessionIdAndSemester(
            @Param("courseId") Long courseId,
            @Param("academicSessionId") Long academicSessionId,
            @Param("semester") String semester
    );

    @Query("""
        SELECT CASE WHEN COUNT(cr) > 0 THEN true ELSE false END
        FROM CourseRegistration cr
        WHERE cr.student.id = :studentId
          AND cr.course.id = :courseId
          AND cr.academicSession.id = :academicSessionId
          AND UPPER(cr.semester) = UPPER(:semester)
          AND cr.status = 'REGISTERED'
    """)
    boolean existsActiveRegistration(
            @Param("studentId") Long studentId,
            @Param("courseId") Long courseId,
            @Param("academicSessionId") Long academicSessionId,
            @Param("semester") String semester
    );

    @Query("""
    SELECT cr
    FROM CourseRegistration cr
    JOIN FETCH cr.student s
    JOIN FETCH cr.course c
    WHERE s.programme.id = :programmeId
      AND s.level.id = :levelId
      AND cr.academicSession.id = :academicSessionId
      AND cr.semester = :semester
      AND cr.status = 'REGISTERED'
""")
    List<CourseRegistration> findByProgrammeAndLevelAndSessionAndSemester(
            @Param("programmeId") Long programmeId,
            @Param("levelId") Long levelId,
            @Param("academicSessionId") Long academicSessionId,
            @Param("semester") String semester
    );

}