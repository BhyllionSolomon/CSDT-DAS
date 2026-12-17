package com.kdu.csdtdas.backend.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "project_coordinator_student_ratings",
       uniqueConstraints = @UniqueConstraint(columnNames = {"supervision_id", "coordinator_id"}))
public class ProjectCoordinatorStudentRating {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "supervision_id", nullable = false)
    private ProjectSupervision supervision;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "coordinator_id", nullable = false)
    private User coordinator;

    private Integer diligence;
    private Integer communication;
    private Integer initiative;
    private Integer conduct;

    @Column(length = 600)
    private String comment;

    @Column(length = 100)
    private String updatedBy;

    private LocalDateTime updatedAt;

    public ProjectCoordinatorStudentRating() {}
    public Long getId() { return id; }
    public ProjectSupervision getSupervision() { return supervision; }
    public void setSupervision(ProjectSupervision supervision) { this.supervision = supervision; }
    public User getCoordinator() { return coordinator; }
    public void setCoordinator(User coordinator) { this.coordinator = coordinator; }
    public Integer getDiligence() { return diligence; }
    public void setDiligence(Integer diligence) { this.diligence = diligence; }
    public Integer getCommunication() { return communication; }
    public void setCommunication(Integer communication) { this.communication = communication; }
    public Integer getInitiative() { return initiative; }
    public void setInitiative(Integer initiative) { this.initiative = initiative; }
    public Integer getConduct() { return conduct; }
    public void setConduct(Integer conduct) { this.conduct = conduct; }
    public String getComment() { return comment; }
    public void setComment(String comment) { this.comment = comment; }
    public String getUpdatedBy() { return updatedBy; }
    public void setUpdatedBy(String updatedBy) { this.updatedBy = updatedBy; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}