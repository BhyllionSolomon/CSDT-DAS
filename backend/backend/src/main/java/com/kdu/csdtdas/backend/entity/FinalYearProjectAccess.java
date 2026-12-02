package com.kdu.csdtdas.backend.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "final_year_project_access", uniqueConstraints = @UniqueConstraint(columnNames = "student_id"))
public class FinalYearProjectAccess {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "student_id", nullable = false, unique = true)
    private Student student;
    @Column(nullable = false, length = 20) private String projectStatus = "NOT_SUBMITTED";
    @Column(nullable = false, length = 20) private String paymentStatus = "PENDING";
    @Column(length = 500) private String rejectionReason;
    private LocalDateTime submittedAt;
    private LocalDateTime projectApprovedAt;
    @Column(length = 100) private String projectApprovedBy;
    private LocalDateTime paymentClearedAt;
    @Column(length = 100) private String paymentClearedBy;
    @Column(nullable = false) private LocalDateTime updatedAt;

    public FinalYearProjectAccess() {}
    @PrePersist @PreUpdate public void touch() { updatedAt = LocalDateTime.now(); }
    public Long getId(){return id;} public Student getStudent(){return student;} public void setStudent(Student v){student=v;}
    public String getProjectStatus(){return projectStatus;} public void setProjectStatus(String v){projectStatus=v;}
    public String getPaymentStatus(){return paymentStatus;} public void setPaymentStatus(String v){paymentStatus=v;}
    public String getRejectionReason(){return rejectionReason;} public void setRejectionReason(String v){rejectionReason=v;}
    public LocalDateTime getSubmittedAt(){return submittedAt;} public void setSubmittedAt(LocalDateTime v){submittedAt=v;}
    public LocalDateTime getProjectApprovedAt(){return projectApprovedAt;} public void setProjectApprovedAt(LocalDateTime v){projectApprovedAt=v;}
    public String getProjectApprovedBy(){return projectApprovedBy;} public void setProjectApprovedBy(String v){projectApprovedBy=v;}
    public LocalDateTime getPaymentClearedAt(){return paymentClearedAt;} public void setPaymentClearedAt(LocalDateTime v){paymentClearedAt=v;}
    public String getPaymentClearedBy(){return paymentClearedBy;} public void setPaymentClearedBy(String v){paymentClearedBy=v;}
}