package com.kdu.csdtdas.backend.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name="project_co_supervision_messages", indexes=@Index(name="idx_cosup_message_thread", columnList="co_supervision_id,created_at"))
public class ProjectCoSupervisionMessage {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 @ManyToOne(fetch=FetchType.LAZY,optional=false) @JoinColumn(name="co_supervision_id",nullable=false) private ProjectCoSupervision coSupervision;
 @ManyToOne(fetch=FetchType.LAZY,optional=false) @JoinColumn(name="sender_id",nullable=false) private User sender;
 @Column(length=2000) private String content;
 @Column(length=255) private String attachmentName;
 @Column(length=120) private String attachmentType;
 @Column(columnDefinition="bytea") private byte[] attachmentData;
 @Column(nullable=false) private LocalDateTime createdAt;
 private LocalDateTime editedAt;
 @PrePersist public void prePersist(){if(createdAt==null)createdAt=LocalDateTime.now();}
 public Long getId(){return id;} public ProjectCoSupervision getCoSupervision(){return coSupervision;} public void setCoSupervision(ProjectCoSupervision v){coSupervision=v;}
 public User getSender(){return sender;} public void setSender(User v){sender=v;} public String getContent(){return content;} public void setContent(String v){content=v;}
 public String getAttachmentName(){return attachmentName;} public void setAttachmentName(String v){attachmentName=v;}
 public String getAttachmentType(){return attachmentType;} public void setAttachmentType(String v){attachmentType=v;}
 public byte[] getAttachmentData(){return attachmentData;} public void setAttachmentData(byte[] v){attachmentData=v;}
 public LocalDateTime getCreatedAt(){return createdAt;} public LocalDateTime getEditedAt(){return editedAt;} public void setEditedAt(LocalDateTime v){editedAt=v;}
}