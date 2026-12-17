package com.kdu.csdtdas.backend.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name="direct_message_attachments")
public class DirectMessageAttachment {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
    @OneToOne(fetch=FetchType.LAZY,optional=false) @JoinColumn(name="message_id",nullable=false,unique=true)
    private DirectMessage message;
    @Column(nullable=false,columnDefinition="bytea") private byte[] data;
    @Column(nullable=false) private LocalDateTime createdAt;
    public DirectMessageAttachment() {}
    public DirectMessageAttachment(DirectMessage message,byte[] data){this.message=message;this.data=data;}
    @PrePersist public void prePersist(){if(createdAt==null)createdAt=LocalDateTime.now();}
    public Long getId(){return id;} public DirectMessage getMessage(){return message;} public byte[] getData(){return data;}
}