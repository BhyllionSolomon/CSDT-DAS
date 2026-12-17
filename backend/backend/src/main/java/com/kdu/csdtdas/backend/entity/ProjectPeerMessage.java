package com.kdu.csdtdas.backend.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "project_peer_messages", indexes = {
    @Index(name = "idx_project_peer_conversation", columnList = "academic_session_id,sender_id,recipient_id,created_at")
})
public class ProjectPeerMessage {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "academic_session_id", nullable = false)
    private AcademicSession academicSession;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "sender_id", nullable = false)
    private User sender;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "recipient_id", nullable = false)
    private User recipient;
    @Column(nullable = false, length = 2000)
    private String content;
    @Column(nullable = false)
    private LocalDateTime createdAt;
    private LocalDateTime readAt;
    private LocalDateTime editedAt;
    public ProjectPeerMessage() {}
    @PrePersist public void prePersist() { if (createdAt == null) createdAt = LocalDateTime.now(); }
    public Long getId(){return id;}
    public AcademicSession getAcademicSession(){return academicSession;}
    public void setAcademicSession(AcademicSession v){academicSession=v;}
    public User getSender(){return sender;}
    public void setSender(User v){sender=v;}
    public User getRecipient(){return recipient;}
    public void setRecipient(User v){recipient=v;}
    public String getContent(){return content;}
    public void setContent(String v){content=v;}
    public LocalDateTime getCreatedAt(){return createdAt;}
    public LocalDateTime getReadAt(){return readAt;}
    public LocalDateTime getEditedAt(){return editedAt;}
    public void setEditedAt(LocalDateTime v){editedAt=v;}
    public void setReadAt(LocalDateTime v){readAt=v;}
}
