package com.kdu.csdtdas.backend.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "project_student_message_attachments")
public class ProjectStudentMessageAttachment {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "message_id", nullable = false, unique = true)
    private ProjectStudentMessage message;
    @Column(nullable = false, columnDefinition = "bytea") private byte[] data;
    public ProjectStudentMessageAttachment() {}
    public ProjectStudentMessageAttachment(ProjectStudentMessage message, byte[] data) { this.message = message; this.data = data; }
    public Long getId() { return id; }
    public ProjectStudentMessage getMessage() { return message; }
    public byte[] getData() { return data; }
}