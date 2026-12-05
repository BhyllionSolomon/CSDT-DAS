package com.kdu.csdtdas.backend.entity;

import jakarta.persistence.*;

@Entity
@Table(name="project_group_message_attachments")
public class ProjectGroupMessageAttachment {
    @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
    @OneToOne(fetch=FetchType.LAZY, optional=false) @JoinColumn(name="message_id",nullable=false,unique=true) private ProjectGroupMessage message;
    @Column(nullable=false,columnDefinition="bytea") private byte[] data;
    public ProjectGroupMessageAttachment() {}
    public ProjectGroupMessageAttachment(ProjectGroupMessage message, byte[] data){this.message=message;this.data=data;}
    public Long getId(){return id;} public ProjectGroupMessage getMessage(){return message;} public byte[] getData(){return data;}
}