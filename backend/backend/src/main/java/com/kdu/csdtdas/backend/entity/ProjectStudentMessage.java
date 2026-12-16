package com.kdu.csdtdas.backend.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/**
 * Private messages exchanged only between a student and their allocated project supervisor.
 * Kept separate from coordinator-supervisor correspondence.
 */
@Entity
@Table(name = "project_student_messages", indexes = {
        @Index(name = "idx_project_student_thread", columnList = "academic_session_id,supervision_id,created_at")
})
public class ProjectStudentMessage {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "academic_session_id", nullable = false)
    private AcademicSession academicSession;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "supervision_id", nullable = false)
    private ProjectSupervision supervision;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "sender_id", nullable = false)
    private User sender;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "recipient_id", nullable = false)
    private User recipient;

    @Column(nullable = false, length = 2000)
    private String content;

    @Column(length = 255) private String attachmentName;
    @Column(length = 120) private String attachmentType;

    @Column(nullable = false)
    private LocalDateTime createdAt;

    private LocalDateTime readAt;
    private LocalDateTime editedAt;

    public ProjectStudentMessage() {}
    @PrePersist public void prePersist() { if (createdAt == null) createdAt = LocalDateTime.now(); }
    public Long getId() { return id; }
    public AcademicSession getAcademicSession() { return academicSession; }
    public void setAcademicSession(AcademicSession value) { academicSession = value; }
    public ProjectSupervision getSupervision() { return supervision; }
    public void setSupervision(ProjectSupervision value) { supervision = value; }
    public User getSender() { return sender; }
    public void setSender(User value) { sender = value; }
    public User getRecipient() { return recipient; }
    public void setRecipient(User value) { recipient = value; }
    public String getContent() { return content; }
    public void setContent(String value) { content = value; }
    public String getAttachmentName() { return attachmentName; }
    public void setAttachmentName(String value) { attachmentName = value; }
    public String getAttachmentType() { return attachmentType; }
    public void setAttachmentType(String value) { attachmentType = value; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getReadAt() { return readAt; }
    public LocalDateTime getEditedAt() { return editedAt; }
    public void setEditedAt(LocalDateTime value) { editedAt = value; }
    public void setReadAt(LocalDateTime value) { readAt = value; }
}
