package com.kdu.csdtdas.backend.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "project_co_supervisions", uniqueConstraints = {
    @UniqueConstraint(name = "uk_project_cosup_student_supervisor_session",
        columnNames = {"student_id", "co_supervisor_id", "academic_session_id"})
}, indexes = {
    @Index(name = "idx_project_cosup_student_session", columnList = "student_id, academic_session_id"),
    @Index(name = "idx_project_cosup_supervisor_session", columnList = "co_supervisor_id, academic_session_id")
})
public class ProjectCoSupervision {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "student_id", nullable = false)
    private Student student;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "co_supervisor_id", nullable = false)
    private User coSupervisor;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "academic_session_id", nullable = false)
    private AcademicSession academicSession;

    @Column(nullable = false, length = 64)
    private String invitationCodeHash;

    @Column(nullable = false)
    private LocalDateTime issuedAt;

    @Column(nullable = false)
    private LocalDateTime expiresAt;

    private LocalDateTime redeemedAt;

    @Column(nullable = false)
    private int failedAttempts = 0;

    public ProjectCoSupervision() {}
    public Long getId() { return id; }
    public Student getStudent() { return student; }
    public void setStudent(Student student) { this.student = student; }
    public User getCoSupervisor() { return coSupervisor; }
    public void setCoSupervisor(User user) { this.coSupervisor = user; }
    public AcademicSession getAcademicSession() { return academicSession; }
    public void setAcademicSession(AcademicSession session) { this.academicSession = session; }
    public String getInvitationCodeHash() { return invitationCodeHash; }
    public void setInvitationCodeHash(String hash) { this.invitationCodeHash = hash; }
    public LocalDateTime getIssuedAt() { return issuedAt; }
    public void setIssuedAt(LocalDateTime value) { this.issuedAt = value; }
    public LocalDateTime getExpiresAt() { return expiresAt; }
    public void setExpiresAt(LocalDateTime value) { this.expiresAt = value; }
    public LocalDateTime getRedeemedAt() { return redeemedAt; }
    public void setRedeemedAt(LocalDateTime value) { this.redeemedAt = value; }
    public int getFailedAttempts() { return failedAttempts; }
    public void setFailedAttempts(int value) { this.failedAttempts = value; }
}
