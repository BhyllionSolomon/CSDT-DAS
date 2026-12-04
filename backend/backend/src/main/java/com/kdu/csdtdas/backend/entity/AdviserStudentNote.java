package com.kdu.csdtdas.backend.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "adviser_student_notes", indexes = {
    @Index(name = "idx_adviser_note_student", columnList = "student_id"),
    @Index(name = "idx_adviser_note_session", columnList = "academic_session")
})
public class AdviserStudentNote {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "student_id", nullable = false)
    private Student student;
    @Column(name = "academic_session", nullable = false, length = 30)
    private String academicSession;
    @Column(nullable = false, length = 40)
    private String category;
    @Column(nullable = false, length = 4000)
    private String note;
    @Column(nullable = false, length = 30)
    private String status = "OPEN";
    @Column(nullable = false, length = 120)
    private String adviserUsername;
    @Column(nullable = false)
    private LocalDateTime createdAt;
    @Column(nullable = false)
    private LocalDateTime updatedAt;
    @PrePersist void created() { createdAt = updatedAt = LocalDateTime.now(); }
    @PreUpdate void updated() { updatedAt = LocalDateTime.now(); }
    public Long getId(){return id;} public Student getStudent(){return student;}
    public void setStudent(Student s){student=s;} public String getAcademicSession(){return academicSession;}
    public void setAcademicSession(String s){academicSession=s;} public String getCategory(){return category;}
    public void setCategory(String s){category=s;} public String getNote(){return note;}
    public void setNote(String s){note=s;} public String getStatus(){return status;}
    public void setStatus(String s){status=s;} public String getAdviserUsername(){return adviserUsername;}
    public void setAdviserUsername(String s){adviserUsername=s;} public LocalDateTime getCreatedAt(){return createdAt;}
    public LocalDateTime getUpdatedAt(){return updatedAt;}
}