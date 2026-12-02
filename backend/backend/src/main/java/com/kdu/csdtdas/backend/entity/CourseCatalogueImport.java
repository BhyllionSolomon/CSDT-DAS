package com.kdu.csdtdas.backend.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "course_catalogue_imports")
public class CourseCatalogueImport {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false, length = 200) private String sourceFilename;
    @Column(nullable = false, length = 30) private String academicSession;
    @Column(nullable = false, length = 20) private String semester;
    @Lob @Column(nullable = false) private byte[] sourceDocument;
    @Column(nullable = false, columnDefinition = "TEXT") private String rowsJson;
    @Column(columnDefinition = "TEXT") private String sectionSummariesJson;
    @Column(nullable = false, length = 20) private String status = "PREVIEW";
    @Column(nullable = false) private LocalDateTime createdAt;
    private LocalDateTime confirmedAt;

    public CourseCatalogueImport() {}
    @PrePersist public void prePersist() { if (createdAt == null) createdAt = LocalDateTime.now(); }
    public Long getId() { return id; }
    public String getSourceFilename() { return sourceFilename; }
    public void setSourceFilename(String v) { sourceFilename = v; }
    public String getAcademicSession() { return academicSession; }
    public void setAcademicSession(String v) { academicSession = v; }
    public String getSemester() { return semester; }
    public void setSemester(String v) { semester = v; }
    public byte[] getSourceDocument() { return sourceDocument; }
    public void setSourceDocument(byte[] v) { sourceDocument = v; }
    public String getRowsJson() { return rowsJson; }
    public void setRowsJson(String v) { rowsJson = v; }
    public String getSectionSummariesJson() { return sectionSummariesJson; }
    public void setSectionSummariesJson(String v) { sectionSummariesJson = v; }
    public String getStatus() { return status; }
    public void setStatus(String v) { status = v; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getConfirmedAt() { return confirmedAt; }
    public void setConfirmedAt(LocalDateTime v) { confirmedAt = v; }
}
