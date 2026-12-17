package com.kdu.csdtdas.backend.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "direct_messages", indexes = {
    @Index(name = "idx_direct_message_sender", columnList = "sender_id,created_at"),
    @Index(name = "idx_direct_message_recipient", columnList = "recipient_id,created_at")
})
public class DirectMessage {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false) @JoinColumn(name = "sender_id", nullable = false)
    private User sender;
    @ManyToOne(fetch = FetchType.LAZY, optional = false) @JoinColumn(name = "recipient_id", nullable = false)
    private User recipient;
    @Column(nullable = false, length = 2000) private String content;
    @Column(length=255) private String attachmentName;
    @Column(length=120) private String attachmentType;
    private Long attachmentSize;
    @Column(nullable = false) private LocalDateTime createdAt;
    private LocalDateTime editedAt;
    private LocalDateTime readAt;
    public DirectMessage() {}
    @PrePersist public void prePersist() { if (createdAt == null) createdAt = LocalDateTime.now(); }
    public Long getId(){return id;}
    public User getSender(){return sender;} public void setSender(User v){sender=v;}
    public User getRecipient(){return recipient;} public void setRecipient(User v){recipient=v;}
    public String getContent(){return content;} public void setContent(String v){content=v;}
    public String getAttachmentName(){return attachmentName;} public void setAttachmentName(String v){attachmentName=v;}
    public String getAttachmentType(){return attachmentType;} public void setAttachmentType(String v){attachmentType=v;}
    public Long getAttachmentSize(){return attachmentSize;} public void setAttachmentSize(Long v){attachmentSize=v;}
    public LocalDateTime getCreatedAt(){return createdAt;}
    public LocalDateTime getEditedAt(){return editedAt;} public void setEditedAt(LocalDateTime v){editedAt=v;}
    public LocalDateTime getReadAt(){return readAt;} public void setReadAt(LocalDateTime v){readAt=v;}
}