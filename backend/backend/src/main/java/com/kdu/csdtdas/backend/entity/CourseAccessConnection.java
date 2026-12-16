package com.kdu.csdtdas.backend.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "course_access_connections", uniqueConstraints = @UniqueConstraint(
        columnNames = {"student_id", "course_id", "academic_session_id", "semester"}))
public class CourseAccessConnection {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name = "student_id", nullable = false) private Long studentId;
    @Column(name = "course_id", nullable = false) private Long courseId;
    @Column(name = "academic_session_id", nullable = false) private Long academicSessionId;
    @Column(nullable = false, length = 20) private String semester;
    @Column(nullable = false) private LocalDateTime connectedAt;

    public CourseAccessConnection() {}
    @PrePersist public void prePersist() { if (connectedAt == null) connectedAt = LocalDateTime.now(); }
    public Long getId() { return id; }
    public Long getStudentId() { return studentId; }
    public void setStudentId(Long value) { studentId = value; }
    public Long getCourseId() { return courseId; }
    public void setCourseId(Long value) { courseId = value; }
    public Long getAcademicSessionId() { return academicSessionId; }
    public void setAcademicSessionId(Long value) { academicSessionId = value; }
    public String getSemester() { return semester; }
    public void setSemester(String value) { semester = value; }
    public LocalDateTime getConnectedAt() { return connectedAt; }
}
