package com.kdu.csdtdas.backend.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "course_access_codes", uniqueConstraints = @UniqueConstraint(
        columnNames = {"course_id", "academic_session_id", "semester"}))
public class CourseAccessCode {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name="course_id", nullable=false) private Long courseId;
    @Column(name="academic_session_id", nullable=false) private Long academicSessionId;
    @Column(nullable=false, length=20) private String semester;
    @Column(nullable=false, length=100) private String codeHash;
    @Column(nullable=false) private Long issuedBy;
    @Column(nullable=false) private Boolean active = true;
    @Column(nullable=false) private LocalDateTime createdAt;
    public CourseAccessCode() {}
    @PrePersist public void prePersist() { createdAt = LocalDateTime.now(); if(active==null) active=true; }
    public Long getId(){return id;}
    public Long getCourseId(){return courseId;} public void setCourseId(Long v){courseId=v;}
    public Long getAcademicSessionId(){return academicSessionId;} public void setAcademicSessionId(Long v){academicSessionId=v;}
    public String getSemester(){return semester;} public void setSemester(String v){semester=v;}
    public String getCodeHash(){return codeHash;} public void setCodeHash(String v){codeHash=v;}
    public Long getIssuedBy(){return issuedBy;} public void setIssuedBy(Long v){issuedBy=v;}
    public Boolean getActive(){return active;} public void setActive(Boolean v){active=v;}
    public LocalDateTime getCreatedAt(){return createdAt;}
}