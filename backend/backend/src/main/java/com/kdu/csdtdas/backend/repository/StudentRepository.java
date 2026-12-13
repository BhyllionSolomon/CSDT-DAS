package com.kdu.csdtdas.backend.repository;

import com.kdu.csdtdas.backend.entity.Student;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface StudentRepository extends JpaRepository<Student, Long> {


    @Query("""
        SELECT s
        FROM Student s
        WHERE UPPER(s.status) = 'ACTIVE'
          AND s.department.id = :departmentId
          AND s.level.id = :levelId
          AND s.academicSession.id = :sessionId
          AND s.programme.id IN :programmeIds
        ORDER BY s.matricNumber
    """)
    List<Student> findActiveCourseCohort(
            @Param("departmentId") Long departmentId,
            @Param("levelId") Long levelId,
            @Param("sessionId") Long sessionId,
            @Param("programmeIds") List<Long> programmeIds
    );

    @Query("""
        SELECT COUNT(st) > 0
        FROM Student st, Course c
        JOIN c.programmes p
        WHERE st.id = :studentId
          AND c.id = :courseId
          AND st.department.id = c.department.id
          AND st.level.id = c.level.id
          AND st.academicSession.id = :sessionId
          AND p.id = st.programme.id
          AND UPPER(st.status) = 'ACTIVE'
    """)
    boolean existsActiveStudentInCourseCohort(
            @Param("studentId") Long studentId,
            @Param("courseId") Long courseId,
            @Param("sessionId") Long sessionId
    );

    Optional<Student> findByMatricNumber(String matricNumber);

    Optional<Student> findByUserUsername(String username);

    boolean existsByMatricNumber(String matricNumber);



    @Query("""
        SELECT s
        FROM Student s
        JOIN FETCH s.department d
        JOIN FETCH s.programme p
        JOIN FETCH s.level l
        JOIN FETCH s.academicSession a
        LEFT JOIN FETCH s.admissionSession ads
        WHERE s.id = :id
    """)
    Optional<Student> findByIdWithDetails(@Param("id") Long id);

    @Query("""
        SELECT s
        FROM Student s
        JOIN FETCH s.department d
        JOIN FETCH s.programme p
        JOIN FETCH s.level l
        JOIN FETCH s.academicSession a
        LEFT JOIN FETCH s.admissionSession ads
        ORDER BY s.matricNumber
    """)
    List<Student> findAllWithDetails();
}