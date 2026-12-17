package com.kdu.csdtdas.backend.entity;

import jakarta.persistence.*;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name="final_year_project_supervision_activities")
public class FinalYearProjectSupervisionActivity {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 @ManyToOne(fetch=FetchType.LAZY,optional=false) @JoinColumn(name="supervision_id",nullable=false) private ProjectSupervision supervision;
 @Column(nullable=false) private LocalDate activityDate;
 @Column(nullable=false,length=60) private String category;
 @Column(nullable=false) private int durationMinutes;
 @Column(nullable=false,length=3000) private String notes;
 @Column(nullable=false,length=20) private String status="PENDING";
 @Column(length=100) private String verifiedBy;
 private LocalDateTime verifiedAt;
 @Column(length=500) private String decisionNote;
 @Column(nullable=false,length=100) private String loggedBy;
 @Column(nullable=false) private LocalDateTime createdAt;
 public FinalYearProjectSupervisionActivity(){}
 @PrePersist public void stamp(){createdAt=LocalDateTime.now();}
 public Long getId(){return id;} public ProjectSupervision getSupervision(){return supervision;} public void setSupervision(ProjectSupervision v){supervision=v;}
 public LocalDate getActivityDate(){return activityDate;} public void setActivityDate(LocalDate v){activityDate=v;}
 public String getCategory(){return category;} public void setCategory(String v){category=v;}
 public int getDurationMinutes(){return durationMinutes;} public void setDurationMinutes(int v){durationMinutes=v;}
 public String getNotes(){return notes;} public void setNotes(String v){notes=v;}
 public String getStatus(){return status;} public void setStatus(String v){status=v;}
 public String getVerifiedBy(){return verifiedBy;} public void setVerifiedBy(String v){verifiedBy=v;}
 public LocalDateTime getVerifiedAt(){return verifiedAt;} public void setVerifiedAt(LocalDateTime v){verifiedAt=v;}
 public String getDecisionNote(){return decisionNote;} public void setDecisionNote(String v){decisionNote=v;}
 public String getLoggedBy(){return loggedBy;} public void setLoggedBy(String v){loggedBy=v;}
 public LocalDateTime getCreatedAt(){return createdAt;}
}