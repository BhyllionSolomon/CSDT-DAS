package com.kdu.csdtdas.backend.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "prep_presentation_assessments")
public class PrepPresentationAssessment {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "supervision_id", nullable = false)
    private ProjectSupervision supervision;

    @Column(nullable = false, length = 100)
    private String assessedBy;

    @Lob
    @Column(nullable = false, columnDefinition = "TEXT")
    private String metricsJson;

    @Column(length = 2000)
    private String generalComment;

    @Column(nullable = false)
    private LocalDateTime createdAt;

    public PrepPresentationAssessment() {}
    @PrePersist public void prePersist() { createdAt = LocalDateTime.now(); }
    public Long getId() { return id; }
    public ProjectSupervision getSupervision() { return supervision; }
    public void setSupervision(ProjectSupervision supervision) { this.supervision = supervision; }
    public String getAssessedBy() { return assessedBy; }
    public void setAssessedBy(String assessedBy) { this.assessedBy = assessedBy; }
    public String getMetricsJson() { return metricsJson; }
    public void setMetricsJson(String metricsJson) { this.metricsJson = metricsJson; }
    public String getGeneralComment() { return generalComment; }
    public void setGeneralComment(String generalComment) { this.generalComment = generalComment; }
    public LocalDateTime getCreatedAt() { return createdAt; }
}