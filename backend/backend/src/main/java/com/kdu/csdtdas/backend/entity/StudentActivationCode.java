package com.kdu.csdtdas.backend.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/** A one-time code the department hands to a student, so a matric number alone cannot create an account. */
@Entity
@Table(name = "student_activation_codes", uniqueConstraints = @UniqueConstraint(columnNames = "student_id"))
public class StudentActivationCode {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "student_id", nullable = false)
    private Student student;

    /** The code itself is never stored, only this one-way hash. */
    @Column(nullable = false, length = 64)
    private String codeHash;

    @Column(length = 100)
    private String issuedBy;

    @Column(nullable = false)
    private LocalDateTime issuedAt;

    private LocalDateTime usedAt;

    private int failedAttempts;

    private LocalDateTime lockedUntil;

    /** Separate one-time code for unlocking the FYP module after a student account exists. */
    @Column(length = 64)
    private String fypModuleCodeHash;
    @Column(length = 100)
    private String fypModuleIssuedBy;
    private LocalDateTime fypModuleIssuedAt;
    private LocalDateTime fypModuleUsedAt;
    private Integer fypModuleFailedAttempts;
    private LocalDateTime fypModuleLockedUntil;

    public StudentActivationCode() {}

    public Long getId() { return id; }
    public Student getStudent() { return student; }
    public void setStudent(Student student) { this.student = student; }
    public String getCodeHash() { return codeHash; }
    public void setCodeHash(String codeHash) { this.codeHash = codeHash; }
    public String getIssuedBy() { return issuedBy; }
    public void setIssuedBy(String issuedBy) { this.issuedBy = issuedBy; }
    public LocalDateTime getIssuedAt() { return issuedAt; }
    public void setIssuedAt(LocalDateTime issuedAt) { this.issuedAt = issuedAt; }
    public LocalDateTime getUsedAt() { return usedAt; }
    public void setUsedAt(LocalDateTime usedAt) { this.usedAt = usedAt; }
    public int getFailedAttempts() { return failedAttempts; }
    public void setFailedAttempts(int failedAttempts) { this.failedAttempts = failedAttempts; }
    public LocalDateTime getLockedUntil() { return lockedUntil; }
    public void setLockedUntil(LocalDateTime lockedUntil) { this.lockedUntil = lockedUntil; }
    public String getFypModuleCodeHash() { return fypModuleCodeHash; }
    public void setFypModuleCodeHash(String value) { fypModuleCodeHash = value; }
    public String getFypModuleIssuedBy() { return fypModuleIssuedBy; }
    public void setFypModuleIssuedBy(String value) { fypModuleIssuedBy = value; }
    public LocalDateTime getFypModuleIssuedAt() { return fypModuleIssuedAt; }
    public void setFypModuleIssuedAt(LocalDateTime value) { fypModuleIssuedAt = value; }
    public LocalDateTime getFypModuleUsedAt() { return fypModuleUsedAt; }
    public void setFypModuleUsedAt(LocalDateTime value) { fypModuleUsedAt = value; }
    public int getFypModuleFailedAttempts() { return fypModuleFailedAttempts == null ? 0 : fypModuleFailedAttempts; }
    public void setFypModuleFailedAttempts(int value) { fypModuleFailedAttempts = value; }
    public LocalDateTime getFypModuleLockedUntil() { return fypModuleLockedUntil; }
    public void setFypModuleLockedUntil(LocalDateTime value) { fypModuleLockedUntil = value; }
}