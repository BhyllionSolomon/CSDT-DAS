package com.kdu.csdtdas.backend.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "final_year_project_evidence")
public class FinalYearProjectEvidence {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "access_id", nullable = false) private FinalYearProjectAccess access;
    @Column(nullable = false, length = 255) private String originalName;
    @Column(nullable = false, unique = true, length = 100) private String storageKey;
    @Column(nullable = false, length = 100) private String contentType;
    @Column(nullable = false) private long sizeBytes;
    @Column(nullable = false, length = 100) private String uploadedBy;
    @Column(nullable = false) private LocalDateTime uploadedAt;
    public FinalYearProjectEvidence() {}
    @PrePersist public void stamp(){uploadedAt=LocalDateTime.now();}
    public Long getId(){return id;} public FinalYearProjectAccess getAccess(){return access;} public void setAccess(FinalYearProjectAccess v){access=v;}
    public String getOriginalName(){return originalName;} public void setOriginalName(String v){originalName=v;}
    public String getStorageKey(){return storageKey;} public void setStorageKey(String v){storageKey=v;}
    public String getContentType(){return contentType;} public void setContentType(String v){contentType=v;}
    public long getSizeBytes(){return sizeBytes;} public void setSizeBytes(long v){sizeBytes=v;}
    public String getUploadedBy(){return uploadedBy;} public void setUploadedBy(String v){uploadedBy=v;}
    public LocalDateTime getUploadedAt(){return uploadedAt;}
}